import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';

/**
 * Specs E2E — GET /listings/:id expose l'agent enrichi (B8).
 * Vérifie que le détail d'un bien inclut son owner + AgentProfile
 * (isVerifiedPro, rating, reviewCount, salesCount, avgResponseMinutes) pour la
 * card agent enrichie de la fiche annonce.
 */

jest.setTimeout(30_000);

describe('GET /listings/:id (e2e) — agent enrichi (B8)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const agent = {
    email: 'listings-agent-b8@immovision.io',
    password: 'Agent123!',
    fullName: 'Agent B8 Test',
  };

  let agentId: string;
  let listingId: string;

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

    const passwordHash = await bcrypt.hash(agent.password, 12);
    const agentRecord = await prisma.user.upsert({
      where: { email: agent.email },
      update: {},
      create: {
        email: agent.email,
        passwordHash,
        fullName: agent.fullName,
        role: 'AGENT',
        isVerified: true,
        agentProfile: {
          create: {
            agencyName: 'Agence B8',
            rating: new Prisma.Decimal(4.8),
            reviewCount: 52,
            listingCount: 10,
            salesCount: 27,
            avgResponseMinutes: 90,
            isVerifiedPro: true,
          },
        },
      },
    });
    agentId = agentRecord.id;

    const listing = await prisma.listing.create({
      data: {
        ownerId: agentId,
        title: 'Bien avec agent enrichi',
        price: new Prisma.Decimal(750000),
        surfaceM2: new Prisma.Decimal(90),
        rooms: 4,
        bedrooms: 3,
        city: 'Paris',
        address: "3 rue de l'Agent",
        type: 'SALE',
        status: 'ACTIVE',
      },
    });
    listingId = listing.id;
  });

  afterAll(async () => {
    await prisma.listing
      .delete({ where: { id: listingId } })
      .catch(() => undefined);
    await prisma.agentProfile
      .deleteMany({ where: { userId: agentId } })
      .catch(() => undefined);
    await prisma.user.delete({ where: { id: agentId } }).catch(() => undefined);
    await app.close();
  });

  it('expose owner + agentProfile avec les métriques B8', async () => {
    const res = await request(app.getHttpServer()).get(
      `/listings/${listingId}`,
    );

    expect(res.status).toBe(200);
    expect(res.body.owner).toBeDefined();
    expect(res.body.owner.fullName).toBe('Agent B8 Test');

    const profile = res.body.owner.agentProfile;
    expect(profile).toBeDefined();
    expect(profile.isVerifiedPro).toBe(true);
    expect(Number(profile.rating)).toBe(4.8);
    expect(profile.reviewCount).toBe(52);
    expect(profile.salesCount).toBe(27);
    expect(profile.avgResponseMinutes).toBe(90);
  });

  it("n'expose pas de champs sensibles de l'owner (passwordHash, email)", async () => {
    const res = await request(app.getHttpServer()).get(
      `/listings/${listingId}`,
    );

    expect(res.status).toBe(200);
    expect(res.body.owner.passwordHash).toBeUndefined();
    expect(res.body.owner.email).toBeUndefined();
  });
});
