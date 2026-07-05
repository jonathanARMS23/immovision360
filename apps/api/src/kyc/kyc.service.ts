import { Injectable, NotFoundException } from '@nestjs/common';
import {
  KycDocStatus,
  KycDocType,
  KycStatus,
  KycDocument,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateKycDocumentDto } from './dto/create-kyc-document.dto';
import { ReviewKycDocumentDto } from './dto/review-kyc-document.dto';

@Injectable()
export class KycService {
  constructor(private readonly prisma: PrismaService) {}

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

    // Seul NONE -> PENDING. On ne fait jamais régresser un VERIFIED ou tout
    // autre statut existant sur simple soumission d'un document.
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

    return document;
  }

  async getStatus(
    userId: string,
  ): Promise<{ kycStatus: KycStatus; documents: KycDocument[] }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { kycStatus: true },
    });

    const documents = await this.prisma.kycDocument.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    return {
      kycStatus: user?.kycStatus ?? KycStatus.NONE,
      documents,
    };
  }

  async reviewDocument(
    documentId: string,
    dto: ReviewKycDocumentDto,
  ): Promise<KycDocument> {
    const existing = await this.prisma.kycDocument.findUnique({
      where: { id: documentId },
    });

    if (!existing) {
      throw new NotFoundException(`Document KYC ${documentId} introuvable`);
    }

    const updated = await this.prisma.kycDocument.update({
      where: { id: documentId },
      data: {
        status: dto.status,
        reviewedAt: new Date(),
      },
    });

    await this.recomputeUserKycStatus(existing.userId);

    return updated;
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
      nextStatus = hasExplicitRejection ? KycStatus.REJECTED : KycStatus.PENDING;
    }

    if (nextStatus && nextStatus !== user.kycStatus) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { kycStatus: nextStatus },
      });
    }
  }
}
