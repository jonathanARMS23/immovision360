import { randomUUID } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import {
  KycDocStatus,
  KycDocType,
  KycStatus,
  KycDocument,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { StorageBucket } from '../storage/storage.constants';
import { CreateKycDocumentDto } from './dto/create-kyc-document.dto';
import { ReviewKycDocumentDto } from './dto/review-kyc-document.dto';

/** Durée de validité des URLs signées servies pour les pièces KYC (privées). */
const KYC_SIGNED_URL_TTL_SECONDS = 60 * 15; // 15 min

/** Extensions autorisées, dérivées du MIME type validé côté controller. */
const MIME_EXTENSION: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

export type KycDocumentResponse = Omit<
  KycDocument,
  'reviewedBy' | 'storagePath'
>;

@Injectable()
export class KycService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async createDocument(
    userId: string,
    dto: CreateKycDocumentDto,
  ): Promise<KycDocument> {
    const document = await this.prisma.kycDocument.create({
      data: {
        userId,
        type: dto.type,
        fileUrl: dto.fileUrl,
        status: KycDocStatus.PENDING,
      },
    });

    await this.promoteFromNone(userId);

    return document;
  }

  /**
   * Upload réel d'une pièce KYC vers le bucket privé `kyc-documents` puis
   * persistance du document. Le fichier n'est jamais lisible publiquement :
   * `storagePath` est stocké et une URL signée à durée limitée est générée à
   * la demande (réponse d'upload, statut investisseur, review admin).
   */
  async uploadDocument(
    userId: string,
    type: KycDocType,
    file: Express.Multer.File,
  ): Promise<KycDocumentResponse & { signedUrl: string }> {
    const ext = MIME_EXTENSION[file.mimetype] ?? 'bin';
    const path = `${userId}/${randomUUID()}.${ext}`;

    const { path: storagePath } = await this.storage.upload({
      bucket: StorageBucket.KYC_DOCUMENTS,
      path,
      file: file.buffer,
      contentType: file.mimetype,
    });

    const signedUrl = await this.storage.createSignedUrl(
      StorageBucket.KYC_DOCUMENTS,
      storagePath,
      KYC_SIGNED_URL_TTL_SECONDS,
    );

    const document = await this.prisma.kycDocument.create({
      data: {
        userId,
        type,
        // `fileUrl` conserve la référence de stockage (chemin dans le bucket).
        // La consultation passe toujours par une URL signée fraîche, jamais
        // par cette valeur brute (bucket privé).
        fileUrl: storagePath,
        storagePath,
        status: KycDocStatus.PENDING,
      },
    });

    await this.promoteFromNone(userId);

    return { ...this.toResponse(document), signedUrl };
  }

  async getStatus(
    userId: string,
  ): Promise<{ kycStatus: KycStatus; documents: KycDocumentResponse[] }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { kycStatus: true },
    });

    const documents = await this.prisma.kycDocument.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    const documentsWithUrls = await Promise.all(
      documents.map((doc) => this.toResponseWithSignedUrl(doc)),
    );

    return {
      kycStatus: user?.kycStatus ?? KycStatus.NONE,
      documents: documentsWithUrls,
    };
  }

  async reviewDocument(
    documentId: string,
    dto: ReviewKycDocumentDto,
    reviewerId: string,
  ): Promise<KycDocument> {
    const existing = await this.prisma.kycDocument.findUnique({
      where: { id: documentId },
    });

    if (!existing) {
      throw new NotFoundException(`Document KYC ${documentId} introuvable`);
    }

    // Traçabilité admin (conformité AML/LCB-FT) : on horodate la décision et on
    // enregistre QUEL admin l'a prise, à chaque transition VERIFIED/REJECTED.
    const updated = await this.prisma.kycDocument.update({
      where: { id: documentId },
      data: {
        status: dto.status,
        reviewedAt: new Date(),
        reviewedBy: reviewerId,
      },
    });

    await this.recomputeUserKycStatus(existing.userId);

    return updated;
  }

  /**
   * Retourne une URL signée fraîche pour qu'un admin puisse consulter la pièce
   * lors de la review (bucket privé). NotFound si le document n'existe pas ou
   * n'a pas été uploadé via le pipeline Storage (pas de `storagePath`).
   */
  async getSignedUrlForReview(
    documentId: string,
  ): Promise<{ signedUrl: string }> {
    const doc = await this.prisma.kycDocument.findUnique({
      where: { id: documentId },
      select: { storagePath: true },
    });

    if (!doc) {
      throw new NotFoundException(`Document KYC ${documentId} introuvable`);
    }
    if (!doc.storagePath) {
      throw new NotFoundException(
        `Document KYC ${documentId} sans fichier stocké (soumis par URL externe)`,
      );
    }

    const signedUrl = await this.storage.createSignedUrl(
      StorageBucket.KYC_DOCUMENTS,
      doc.storagePath,
      KYC_SIGNED_URL_TTL_SECONDS,
    );
    return { signedUrl };
  }

  /** NONE -> PENDING à la première soumission ; ne fait jamais régresser un statut existant. */
  private async promoteFromNone(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { kycStatus: true },
    });

    if (user?.kycStatus === KycStatus.NONE) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { kycStatus: KycStatus.PENDING },
      });
    }
  }

  /**
   * Masque les champs internes (`reviewedBy` : identité admin AML ;
   * `storagePath` : détail de stockage). Pour les pièces uploadées (bucket
   * privé), `fileUrl` est remplacé par une URL signée fraîche ; pour les pièces
   * soumises par URL externe, `fileUrl` est conservé tel quel.
   */
  private async toResponseWithSignedUrl(
    doc: KycDocument,
  ): Promise<KycDocumentResponse> {
    const base = this.toResponse(doc);
    if (!doc.storagePath) {
      return base;
    }
    const signedUrl = await this.storage.createSignedUrl(
      StorageBucket.KYC_DOCUMENTS,
      doc.storagePath,
      KYC_SIGNED_URL_TTL_SECONDS,
    );
    return { ...base, fileUrl: signedUrl };
  }

  private toResponse(doc: KycDocument): KycDocumentResponse {
    const { reviewedBy: _reviewedBy, storagePath: _storagePath, ...rest } = doc;
    return rest;
  }

  private async recomputeUserKycStatus(userId: string): Promise<void> {
    const documents = await this.prisma.kycDocument.findMany({
      where: { userId },
    });

    const hasIdentity = documents.some(
      (doc) =>
        doc.status === KycDocStatus.APPROVED &&
        (doc.type === KycDocType.ID_CARD || doc.type === KycDocType.PASSPORT),
    );
    const hasProofAddr = documents.some(
      (doc) =>
        doc.status === KycDocStatus.APPROVED &&
        doc.type === KycDocType.PROOF_ADDR,
    );

    const complete = hasIdentity && hasProofAddr;

    // Un document d'identité/domicile activement REJECTED est un vrai refus
    // (signal explicite d'un admin) -> REJECTED. En revanche perdre la
    // combinaison complète pour une autre raison (document EXPIRED, ou
    // encore PENDING de review) n'est pas un refus : ça se recompose vers
    // PENDING, pas REJECTED, pour ne pas bloquer rétroactivement et
    // silencieusement un investisseur déjà VERIFIED sans qu'aucun admin
    // n'ait explicitement rejeté quoi que ce soit (ex: expiration automatique).
    const hasExplicitRejection = documents.some(
      (doc) =>
        doc.status === KycDocStatus.REJECTED &&
        (doc.type === KycDocType.ID_CARD ||
          doc.type === KycDocType.PASSPORT ||
          doc.type === KycDocType.PROOF_ADDR),
    );

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { kycStatus: true },
    });

    if (!user) {
      return;
    }

    let nextStatus: KycStatus | undefined;
    if (complete) {
      nextStatus = KycStatus.VERIFIED;
    } else if (user.kycStatus === KycStatus.VERIFIED) {
      // Le statut VERIFIED n'est plus justifié : distingue un refus actif
      // (REJECTED) d'une simple incomplétude (PENDING, à recompléter).
      nextStatus = hasExplicitRejection
        ? KycStatus.REJECTED
        : KycStatus.PENDING;
    }

    if (nextStatus && nextStatus !== user.kycStatus) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { kycStatus: nextStatus },
      });
    }
  }
}
