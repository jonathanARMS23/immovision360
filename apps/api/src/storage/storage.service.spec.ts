import { Test, TestingModule } from '@nestjs/testing';
import { InternalServerErrorException } from '@nestjs/common';
import { StorageService } from './storage.service';
import { SUPABASE_CLIENT, StorageBucket } from './storage.constants';

/**
 * Specs unitaires StorageService — le client Supabase est mocké, aucun réseau.
 * On vérifie le happy-path et la remontée d'erreur en exception applicative.
 */
describe('StorageService', () => {
  let service: StorageService;

  const bucketApi = {
    upload: jest.fn(),
    createSignedUrl: jest.fn(),
    getPublicUrl: jest.fn(),
    remove: jest.fn(),
  };

  const supabaseMock = {
    storage: {
      from: jest.fn(() => bucketApi),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        StorageService,
        { provide: SUPABASE_CLIENT, useValue: supabaseMock },
      ],
    }).compile();

    service = moduleRef.get(StorageService);
  });

  describe('upload', () => {
    it('upload dans le bon bucket et retourne le path', async () => {
      bucketApi.upload.mockResolvedValue({
        data: { path: 'user/doc.pdf' },
        error: null,
      });

      const result = await service.upload({
        bucket: StorageBucket.KYC_DOCUMENTS,
        path: 'user/doc.pdf',
        file: Buffer.from('x'),
        contentType: 'application/pdf',
      });

      expect(supabaseMock.storage.from).toHaveBeenCalledWith('kyc-documents');
      expect(result).toEqual({ path: 'user/doc.pdf' });
    });

    it('lève InternalServerErrorException si Supabase renvoie une erreur', async () => {
      bucketApi.upload.mockResolvedValue({
        data: null,
        error: { message: 'quota exceeded' },
      });

      await expect(
        service.upload({
          bucket: StorageBucket.KYC_DOCUMENTS,
          path: 'user/doc.pdf',
          file: Buffer.from('x'),
          contentType: 'application/pdf',
        }),
      ).rejects.toBeInstanceOf(InternalServerErrorException);
    });
  });

  describe('createSignedUrl', () => {
    it("retourne l'URL signée", async () => {
      bucketApi.createSignedUrl.mockResolvedValue({
        data: { signedUrl: 'https://signed.example/x' },
        error: null,
      });

      const url = await service.createSignedUrl(
        StorageBucket.KYC_DOCUMENTS,
        'user/doc.pdf',
        900,
      );

      expect(bucketApi.createSignedUrl).toHaveBeenCalledWith(
        'user/doc.pdf',
        900,
      );
      expect(url).toBe('https://signed.example/x');
    });

    it('lève InternalServerErrorException sur erreur', async () => {
      bucketApi.createSignedUrl.mockResolvedValue({
        data: null,
        error: { message: 'not found' },
      });

      await expect(
        service.createSignedUrl(StorageBucket.KYC_DOCUMENTS, 'nope'),
      ).rejects.toBeInstanceOf(InternalServerErrorException);
    });
  });

  describe('getPublicUrl', () => {
    it("retourne l'URL publique", () => {
      bucketApi.getPublicUrl.mockReturnValue({
        data: { publicUrl: 'https://pub.example/listings/1.jpg' },
      });

      const url = service.getPublicUrl(StorageBucket.LISTINGS, '1.jpg');

      expect(supabaseMock.storage.from).toHaveBeenCalledWith('listings');
      expect(url).toBe('https://pub.example/listings/1.jpg');
    });
  });
});
