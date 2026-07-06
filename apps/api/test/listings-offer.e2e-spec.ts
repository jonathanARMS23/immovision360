import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';

/**
 * Specs E2E — POST /listings/:id/offer (formulaire d'offre inline, B7)
 * ------------------------------------------------------------------------------
 * Une offre est persistée comme un `ContactRequest` (lead) avec `offerAmount`
 * renseigné — pas de table `Offer`/`Transaction` dédiée dans le schéma, voir
 * docs/features/b7-inline-offer-form.md.
 *
 * Règles attendues :
 *  - endpoint public (comme le contact d'un bien) : pas de guard JWT
 *  - crée un ContactRequest lié au listing, avec offerAmount = montant proposé
 *  - valide le payload (offerAmount numérique > 0, email valide, name requis)
 *  - 404 si le bien n'existe pas
 */

jest.setTimeout(30_000);

describe('POST /listings/:id/offer (e2e) — offre inline (public)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const owner = {
    email: 'listings-offer-owner@immovision.io',
    password: 'Owner123!',
    fullName: 'Listings Offer Owner',
  };

  let ownerId: string;
  let listingId: string;
  const createdContactRequestIds: string[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();

    prisma = moduleFixture.get(PrismaService);

    const ownerPasswordHash = await bcrypt.hash(owner.password, 12);
    const ownerRecord = await prisma.user.upsert({
      where: { email: owner.email },
      update: {},
      create: {
        email: owner.email,
        passwordHash: ownerPasswordHash,
        fullName: owner.fullName,
      },
    });
    ownerId = ownerRecord.id;

    const listing = await prisma.listing.create({
      data: {
        ownerId,
        title: 'Bien pour offre inline',
        price: new Prisma.Decimal(1000000),
        surfaceM2: new Prisma.Decimal(80),
        rooms: 4,
        bedrooms: 3,
        city: 'Paris',
        address: "1 rue de l'Offre",
        type: 'SALE',
        status: 'ACTIVE',
      },
    });
    listingId = listing.id;
  });

  afterAll(async () => {
    await prisma.contactRequest
      .deleteMany({ where: { id: { in: createdContactRequestIds } } })
      .catch(() => undefined);
    await prisma.listing
      .delete({ where: { id: listingId } })
      .catch(() => undefined);
    await prisma.user.delete({ where: { id: ownerId } }).catch(() => undefined);
    await app.close();
  });

  it('crée un ContactRequest avec offerAmount (endpoint public, 201)', async () => {
    const res = await request(app.getHttpServer())
      .post(`/listings/${listingId}/offer`)
      .send({
        offerAmount: 960000,
        name: 'Acheteur Test',
        email: 'acheteur@example.com',
        phone: '+33 6 00 00 00 00',
      });

    expect(res.status).toBe(201);
    expect(res.status).not.toBe(401);
    expect(res.body.id).toBeDefined();
    expect(res.body.listingId).toBe(listingId);
    expect(Number(res.body.offerAmount)).toBe(960000);
    expect(res.body.status).toBe('NEW');
    createdContactRequestIds.push(res.body.id);

    // Vérifie la persistance réelle en base
    const persisted = await prisma.contactRequest.findUnique({
      where: { id: res.body.id },
    });
    expect(persisted).not.toBeNull();
    expect(Number(persisted?.offerAmount)).toBe(960000);
  });

  it('génère un message par défaut mentionnant le bien si non fourni', async () => {
    const res = await request(app.getHttpServer())
      .post(`/listings/${listingId}/offer`)
      .send({
        offerAmount: 950000,
        name: 'Acheteur Sans Message',
        email: 'acheteur2@example.com',
      });

    expect(res.status).toBe(201);
    createdContactRequestIds.push(res.body.id);
    expect(res.body.message).toContain('Bien pour offre inline');
  });

  it('rejette un payload invalide (offerAmount manquant) avec 400', async () => {
    const res = await request(app.getHttpServer())
      .post(`/listings/${listingId}/offer`)
      .send({ name: 'X', email: 'x@example.com' });

    expect(res.status).toBe(400);
  });

  it('rejette un email invalide avec 400', async () => {
    const res = await request(app.getHttpServer())
      .post(`/listings/${listingId}/offer`)
      .send({ offerAmount: 900000, name: 'X', email: 'pas-un-email' });

    expect(res.status).toBe(400);
  });

  it('retourne 404 si le bien est inexistant', async () => {
    const nonExistentUUID = '550e8400-e29b-41d4-a716-446655440099';
    const res = await request(app.getHttpServer())
      .post(`/listings/${nonExistentUUID}/offer`)
      .send({ offerAmount: 900000, name: 'X', email: 'x@example.com' });

    expect(res.status).toBe(404);
  });
});
