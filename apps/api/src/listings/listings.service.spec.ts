import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ListingsService } from './listings.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { StorageBucket } from '../storage/storage.constants';
import { CreateOfferDto } from './dto/create-offer.dto';

/**
 * Specs unitaires — dépôt d'offre inline (B7) + backend agent (C1).
 * PrismaService et StorageService sont mockés.
 */
describe('ListingsService', () => {
  let service: ListingsService;

  const prismaMock = {
    listing: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
    },
    contactRequest: {
      create: jest.fn(),
    },
  };

  const storageMock = {
    upload: jest.fn(),
    createSignedUrl: jest.fn(),
    getPublicUrl: jest.fn(),
    remove: jest.fn(),
  };

  const LISTING_ID = 'listing-uuid-1';
  const USER_ID = 'user-uuid-1';

  const baseDto: CreateOfferDto = {
    offerAmount: 1200000,
    name: 'Jean Dupont',
    email: 'jean.dupont@example.com',
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        ListingsService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: StorageService, useValue: storageMock },
      ],
    }).compile();
    service = moduleRef.get(ListingsService);
    prismaMock.contactRequest.create.mockImplementation(({ data }) => ({
      id: 'cr-1',
      status: 'NEW',
      createdAt: new Date('2026-07-05T00:00:00Z'),
      ...data,
    }));
  });

  describe('createOffer', () => {
    it('persiste un ContactRequest avec offerAmount et message par défaut', async () => {
      prismaMock.listing.findUnique.mockResolvedValue({
        id: LISTING_ID,
        title: 'Appartement Paris 8e',
      });

      await service.createOffer(LISTING_ID, baseDto);

      expect(prismaMock.contactRequest.create).toHaveBeenCalledTimes(1);
      const arg = prismaMock.contactRequest.create.mock.calls[0][0];
      expect(arg.data.listingId).toBe(LISTING_ID);
      expect(arg.data.name).toBe('Jean Dupont');
      expect(arg.data.email).toBe('jean.dupont@example.com');
      expect(arg.data.userId).toBeNull();
      // offerAmount est un Prisma.Decimal égal au montant fourni
      expect(arg.data.offerAmount).toBeInstanceOf(Prisma.Decimal);
      expect(new Prisma.Decimal(arg.data.offerAmount).toNumber()).toBe(1200000);
      // message auto-généré mentionne le titre du bien
      expect(arg.data.message).toContain('Appartement Paris 8e');
      expect(arg.data.message).toContain("Offre d'achat");
    });

    it("conserve le message fourni par l'acheteur", async () => {
      prismaMock.listing.findUnique.mockResolvedValue({
        id: LISTING_ID,
        title: 'Loft Lyon',
      });

      await service.createOffer(LISTING_ID, {
        ...baseDto,
        message: 'Offre soumise à financement.',
      });

      const arg = prismaMock.contactRequest.create.mock.calls[0][0];
      expect(arg.data.message).toBe('Offre soumise à financement.');
    });

    it('rattache userId quand fourni (acheteur authentifié)', async () => {
      prismaMock.listing.findUnique.mockResolvedValue({
        id: LISTING_ID,
        title: 'Villa Nice',
      });

      await service.createOffer(LISTING_ID, baseDto, USER_ID);

      const arg = prismaMock.contactRequest.create.mock.calls[0][0];
      expect(arg.data.userId).toBe(USER_ID);
    });

    it('lève NotFoundException si le bien est introuvable', async () => {
      prismaMock.listing.findUnique.mockResolvedValue(null);

      await expect(
        service.createOffer('unknown', baseDto),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prismaMock.contactRequest.create).not.toHaveBeenCalled();
    });
  });

  describe('create', () => {
    it('mappe surface→surfaceM2, extras→features, force ownerId (ignore agentId du body)', async () => {
      prismaMock.listing.create.mockImplementation(({ data }) => ({
        id: 'l-1',
        ...data,
      }));

      await service.create(USER_ID, {
        title: 'Bien test',
        price: 500000,
        city: 'Paris',
        surface: 80,
        rooms: 3,
        bedrooms: 2,
        priceM2: 6250,
        parking: 1,
        balcony: true,
        dpe: 'B',
        images: ['https://pub/x.png'],
        agentId: 'someone-else',
      });

      const arg = prismaMock.listing.create.mock.calls[0][0];
      expect(arg.data.ownerId).toBe(USER_ID);
      expect(arg.data.ownerId).not.toBe('someone-else');
      expect(arg.data).not.toHaveProperty('agentId');
      expect(arg.data).not.toHaveProperty('surface');
      expect(arg.data.surfaceM2).toBe(80);
      expect(arg.data.dpe).toBe('B');
      expect(arg.data.images).toEqual(['https://pub/x.png']);
      expect(arg.data.features).toMatchObject({
        priceM2: 6250,
        parking: 1,
        balcony: true,
      });
    });

    it('images par défaut = [] si non fourni', async () => {
      prismaMock.listing.create.mockImplementation(({ data }) => ({
        id: 'l-2',
        ...data,
      }));

      await service.create(USER_ID, {
        title: 'Sans photos',
        price: 300000,
        city: 'Lille',
        surface: 50,
        rooms: 2,
        bedrooms: 1,
      });

      const arg = prismaMock.listing.create.mock.calls[0][0];
      expect(arg.data.images).toEqual([]);
    });
  });

  describe('uploadPhotos', () => {
    const buildFile = (mimetype: string, size = 1024): Express.Multer.File => ({
      fieldname: 'files',
      originalname: 'p.png',
      encoding: '7bit',
      mimetype,
      size,
      buffer: Buffer.from('img'),
      stream: undefined as never,
      destination: '',
      filename: '',
      path: '',
    });

    it('upload chaque photo vers le bucket listings et retourne les URLs publiques', async () => {
      storageMock.upload.mockImplementation(async (p: { path: string }) => ({
        path: p.path,
      }));
      storageMock.getPublicUrl.mockImplementation(
        (_b: string, path: string) => `https://pub.example/${path}`,
      );

      const result = await service.uploadPhotos(USER_ID, [
        buildFile('image/png'),
        buildFile('image/jpeg'),
      ]);

      expect(storageMock.upload).toHaveBeenCalledTimes(2);
      expect(storageMock.upload).toHaveBeenCalledWith(
        expect.objectContaining({ bucket: StorageBucket.LISTINGS }),
      );
      expect(result.urls).toHaveLength(2);
      expect(
        result.urls.every((u) => u.startsWith('https://pub.example/')),
      ).toBe(true);
    });

    it('BadRequest si aucun fichier', async () => {
      await expect(service.uploadPhotos(USER_ID, [])).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('BadRequest si type MIME non-image', async () => {
      await expect(
        service.uploadPhotos(USER_ID, [buildFile('application/pdf')]),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(storageMock.upload).not.toHaveBeenCalled();
    });

    it('BadRequest si photo trop lourde (>5 Mo)', async () => {
      await expect(
        service.uploadPhotos(USER_ID, [
          buildFile('image/png', 6 * 1024 * 1024),
        ]),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('findByAgent', () => {
    it("retourne les biens de l'agent (tous statuts)", async () => {
      prismaMock.listing.findMany.mockResolvedValue([
        { id: 'l-1', ownerId: USER_ID },
      ]);

      const result = await service.findByAgent(USER_ID);

      expect(prismaMock.listing.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { ownerId: USER_ID } }),
      );
      expect(result.data).toHaveLength(1);
    });
  });
});
