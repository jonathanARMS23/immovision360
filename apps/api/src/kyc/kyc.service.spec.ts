import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import {
  KycDocStatus,
  KycDocType,
  KycStatus,
  KycDocument,
} from '@prisma/client';
import { KycService } from './kyc.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { StorageBucket } from '../storage/storage.constants';

/**
 * Specs unitaires — review KYC (traçabilité `reviewedBy`) + upload réel vers
 * Supabase Storage. PrismaService et StorageService sont entièrement mockés
 * (aucune DB, aucun réseau).
 */
describe('KycService', () => {
  let service: KycService;

  const prismaMock = {
    kycDocument: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };

  const storageMock = {
    upload: jest.fn(),
    createSignedUrl: jest.fn(),
    getPublicUrl: jest.fn(),
    remove: jest.fn(),
  };

  const ADMIN_ID = 'admin-uuid-1';
  const SUBJECT_ID = 'subject-uuid-1';
  const DOC_ID = 'doc-uuid-1';

  const buildDoc = (overrides: Partial<KycDocument> = {}): KycDocument => ({
    id: DOC_ID,
    userId: SUBJECT_ID,
    type: KycDocType.ID_CARD,
    status: KycDocStatus.PENDING,
    fileUrl: 'https://storage.example.com/doc.png',
    storagePath: null,
    onfidoCheckId: null,
    reviewedAt: null,
    reviewedBy: null,
    expiresAt: null,
    createdAt: new Date('2026-07-05T00:00:00Z'),
    ...overrides,
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        KycService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: StorageService, useValue: storageMock },
      ],
    }).compile();

    service = moduleRef.get(KycService);
  });

  describe('reviewDocument', () => {
    it('lève NotFoundException si le document est introuvable', async () => {
      prismaMock.kycDocument.findUnique.mockResolvedValue(null);

      await expect(
        service.reviewDocument(
          DOC_ID,
          { status: KycDocStatus.APPROVED },
          ADMIN_ID,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prismaMock.kycDocument.update).not.toHaveBeenCalled();
    });

    it("renseigne reviewedBy avec l'id de l'admin sur APPROVED (transition VERIFIED)", async () => {
      prismaMock.kycDocument.findUnique.mockResolvedValue(buildDoc());
      prismaMock.kycDocument.update.mockResolvedValue(
        buildDoc({
          status: KycDocStatus.APPROVED,
          reviewedBy: ADMIN_ID,
          reviewedAt: new Date(),
        }),
      );
      prismaMock.kycDocument.findMany.mockResolvedValue([]);
      prismaMock.user.findUnique.mockResolvedValue({
        kycStatus: KycStatus.PENDING,
      });

      const result = await service.reviewDocument(
        DOC_ID,
        { status: KycDocStatus.APPROVED },
        ADMIN_ID,
      );

      expect(prismaMock.kycDocument.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: DOC_ID },
          data: expect.objectContaining({
            status: KycDocStatus.APPROVED,
            reviewedBy: ADMIN_ID,
            reviewedAt: expect.any(Date),
          }),
        }),
      );
      expect(result.reviewedBy).toBe(ADMIN_ID);
    });

    it("renseigne reviewedBy avec l'id de l'admin sur REJECTED (refus explicite)", async () => {
      prismaMock.kycDocument.findUnique.mockResolvedValue(buildDoc());
      prismaMock.kycDocument.update.mockResolvedValue(
        buildDoc({
          status: KycDocStatus.REJECTED,
          reviewedBy: ADMIN_ID,
          reviewedAt: new Date(),
        }),
      );
      prismaMock.kycDocument.findMany.mockResolvedValue([]);
      prismaMock.user.findUnique.mockResolvedValue({
        kycStatus: KycStatus.PENDING,
      });

      const result = await service.reviewDocument(
        DOC_ID,
        { status: KycDocStatus.REJECTED },
        ADMIN_ID,
      );

      expect(prismaMock.kycDocument.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: KycDocStatus.REJECTED,
            reviewedBy: ADMIN_ID,
          }),
        }),
      );
      expect(result.reviewedBy).toBe(ADMIN_ID);
    });
  });

  describe('createDocument', () => {
    it('crée un document PENDING sans reviewedBy (jamais review à la soumission)', async () => {
      prismaMock.kycDocument.create.mockResolvedValue(buildDoc());
      prismaMock.user.findUnique.mockResolvedValue({
        kycStatus: KycStatus.NONE,
      });
      prismaMock.user.update.mockResolvedValue({});

      const result = await service.createDocument(SUBJECT_ID, {
        type: KycDocType.ID_CARD,
        fileUrl: 'https://storage.example.com/doc.png',
      });

      expect(result.reviewedBy).toBeNull();
      // La création ne fixe jamais reviewedBy.
      expect(prismaMock.kycDocument.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.not.objectContaining({ reviewedBy: expect.anything() }),
        }),
      );
    });
  });

  describe('uploadDocument', () => {
    const buildFile = (
      overrides: Partial<Express.Multer.File> = {},
    ): Express.Multer.File => ({
      fieldname: 'file',
      originalname: 'id-card.pdf',
      encoding: '7bit',
      mimetype: 'application/pdf',
      size: 1024,
      buffer: Buffer.from('fake-pdf-bytes'),
      stream: undefined as never,
      destination: '',
      filename: '',
      path: '',
      ...overrides,
    });

    it('upload vers le bucket privé kyc-documents, persiste storagePath et retourne une URL signée', async () => {
      const storagePath = `${SUBJECT_ID}/generated.pdf`;
      storageMock.upload.mockResolvedValue({ path: storagePath });
      storageMock.createSignedUrl.mockResolvedValue(
        'https://signed.example/kyc',
      );
      prismaMock.kycDocument.create.mockResolvedValue(
        buildDoc({ fileUrl: storagePath, storagePath }),
      );
      prismaMock.user.findUnique.mockResolvedValue({
        kycStatus: KycStatus.NONE,
      });
      prismaMock.user.update.mockResolvedValue({});

      const result = await service.uploadDocument(
        SUBJECT_ID,
        KycDocType.ID_CARD,
        buildFile(),
      );

      // Upload dans le bon bucket, avec le buffer et le content-type du fichier.
      expect(storageMock.upload).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: StorageBucket.KYC_DOCUMENTS,
          contentType: 'application/pdf',
          file: expect.any(Buffer),
        }),
      );
      // storagePath persisté en base.
      expect(prismaMock.kycDocument.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ storagePath }),
        }),
      );
      // URL signée retournée, storagePath/reviewedBy masqués de la réponse.
      expect(result.signedUrl).toBe('https://signed.example/kyc');
      expect(result).not.toHaveProperty('storagePath');
      expect(result).not.toHaveProperty('reviewedBy');
    });

    it("ne crée aucun document si l'upload Storage échoue", async () => {
      storageMock.upload.mockRejectedValue(new Error('storage down'));

      await expect(
        service.uploadDocument(SUBJECT_ID, KycDocType.ID_CARD, buildFile()),
      ).rejects.toThrow('storage down');
      expect(prismaMock.kycDocument.create).not.toHaveBeenCalled();
    });
  });

  describe('getSignedUrlForReview', () => {
    it('retourne une URL signée pour un document uploadé', async () => {
      prismaMock.kycDocument.findUnique.mockResolvedValue({
        storagePath: `${SUBJECT_ID}/doc.pdf`,
      });
      storageMock.createSignedUrl.mockResolvedValue(
        'https://signed.example/review',
      );

      const result = await service.getSignedUrlForReview(DOC_ID);

      expect(result.signedUrl).toBe('https://signed.example/review');
      expect(storageMock.createSignedUrl).toHaveBeenCalledWith(
        StorageBucket.KYC_DOCUMENTS,
        `${SUBJECT_ID}/doc.pdf`,
        expect.any(Number),
      );
    });

    it('lève NotFound pour un document soumis par URL externe (sans storagePath)', async () => {
      prismaMock.kycDocument.findUnique.mockResolvedValue({
        storagePath: null,
      });

      await expect(
        service.getSignedUrlForReview(DOC_ID),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
