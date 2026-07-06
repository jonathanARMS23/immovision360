import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';

/**
 * Specs E2E — E1 estimation publique (POST /ai/estimate + /ai/estimate/lead).
 * ------------------------------------------------------------------------------
 * Endpoints publics (sans auth). Estimation pilotée par l'heuristique sur
 * comparables → ne dépend pas d'Ollama. Le lead est persisté comme
 * `ContactRequest` (source=ESTIMATE, listingId=null).
 *
 * Ville de test isolée pour maîtriser les comparables.
 */

jest.setTimeout(60_000);

describe('POST /ai/estimate (e2e) — estimation publique ad hoc', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const CITY = 'EstimateVille';
  const owner = {
    email: 'estimate-owner@immovision.io',
    password: 'Owner123!',
    fullName: 'Estimate Owner',
  };

  let ownerId: string;
  const createdListingIds: string[] = [];
  const createdLeadIds: string[] = [];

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

    const hash = await bcrypt.hash(owner.password, 12);
    const rec = await prisma.user.upsert({
      where: { email: owner.email },
      update: {},
      create: {
        email: owner.email,
        passwordHash: hash,
        fullName: owner.fullName,
      },
    });
    ownerId = rec.id;

    // Comparables 100 m² autour de 10 000 €/m² dans la ville de test.
    for (const [i, price] of [980_000, 1_000_000, 1_020_000].entries()) {
      const l = await prisma.listing.create({
        data: {
          ownerId,
          title: `Estimate comp ${i}`,
          price: new Prisma.Decimal(price),
          surfaceM2: new Prisma.Decimal(100),
          rooms: 4,
          bedrooms: 3,
          city: CITY,
          address: '3 rue de l’Estimation',
          type: 'SALE',
          status: 'ACTIVE',
        },
      });
      createdListingIds.push(l.id);
    }
  });

  afterAll(async () => {
    await prisma.contactRequest
      .deleteMany({ where: { id: { in: createdLeadIds } } })
      .catch(() => undefined);
    await prisma.listing
      .deleteMany({ where: { id: { in: createdListingIds } } })
      .catch(() => undefined);
    await prisma.user.delete({ where: { id: ownerId } }).catch(() => undefined);
    await app.close();
  });

  it('retourne une fourchette d’estimation + disclaimer (200, sans PII)', async () => {
    const res = await request(app.getHttpServer())
      .post('/ai/estimate')
      .send({ city: CITY, type: 'SALE', surface: 100, rooms: 4 });

    expect(res.status).toBe(200);
    expect(res.body.basedOn).toBe('comparables');
    expect(res.body.comparablesCount).toBe(3);
    expect(res.body.estimate.mid).toBe(1_000_000);
    expect(res.body.estimate.low).toBeLessThanOrEqual(res.body.estimate.mid);
    expect(res.body.estimate.high).toBeGreaterThanOrEqual(
      res.body.estimate.mid,
    );
    expect(res.body.disclaimer).toContain('indicative');
    expect(res.body.conditionFactor).toBe(1.0);
  });

  it('applique le facteur d’état (TO_RENOVATE réduit l’estimation)', async () => {
    const res = await request(app.getHttpServer()).post('/ai/estimate').send({
      city: CITY,
      type: 'SALE',
      surface: 100,
      condition: 'TO_RENOVATE',
    });

    expect(res.status).toBe(200);
    expect(res.body.conditionFactor).toBe(0.85);
    expect(res.body.estimate.mid).toBe(Math.round(1_000_000 * 0.85));
  });

  it('valide le payload (400 si surface manquante)', async () => {
    const res = await request(app.getHttpServer())
      .post('/ai/estimate')
      .send({ city: CITY });
    expect(res.status).toBe(400);
  });

  it('POST /ai/estimate/lead crée un ContactRequest source=ESTIMATE (201)', async () => {
    const res = await request(app.getHttpServer())
      .post('/ai/estimate/lead')
      .send({
        city: CITY,
        postalCode: '75011',
        surface: 100,
        rooms: 4,
        name: 'Jean Dupont',
        email: 'jean.estimate@example.com',
        phone: '+33612345678',
      });

    expect(res.status).toBe(201);
    expect(res.body.leadId).toBeDefined();
    expect(res.body.estimate.estimate.mid).toBe(1_000_000);
    createdLeadIds.push(res.body.leadId);

    const lead = await prisma.contactRequest.findUnique({
      where: { id: res.body.leadId },
    });
    expect(lead).not.toBeNull();
    expect(lead?.source).toBe('ESTIMATE');
    expect(lead?.listingId).toBeNull();
    expect(lead?.email).toBe('jean.estimate@example.com');
  });

  it('valide le lead (400 si email invalide)', async () => {
    const res = await request(app.getHttpServer())
      .post('/ai/estimate/lead')
      .send({ city: CITY, surface: 100, name: 'X', email: 'not-an-email' });
    expect(res.status).toBe(400);
  });
});
