import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { Prisma, UserRole } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';

/**
 * Specs E2E — GET /agent/leads (#21).
 * - RBAC AGENT|ADMIN (401 sans token, 403 non-agent).
 * - Rattachement par listing.ownerId : isolation entre agents.
 * - Les leads ESTIMATE (listingId null) ne sont attribués à aucun agent.
 * - Agrégats status/source + taux de réponse (part des non-NEW).
 */
jest.setTimeout(30_000);

describe('GET /agent/leads (e2e) — #21', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;

  const createUser = async (email: string, role: UserRole) => {
    const passwordHash = await bcrypt.hash('Password123!', 12);
    const user = await prisma.user.upsert({
      where: { email },
      update: { role },
      create: { email, passwordHash, fullName: email, role },
    });
    const token = jwt.sign({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
    return { id: user.id, token };
  };

  let agentA: { id: string; token: string };
  let agentB: { id: string; token: string };
  let buyer: { id: string; token: string };
  let listingAId: string;

  const createdLeadIds: string[] = [];
  const createdListingIds: string[] = [];
  const createdUserIds: string[] = [];

  const createLead = async (params: {
    listingId: string | null;
    status: 'NEW' | 'CONTACTED' | 'CONVERTED' | 'CLOSED';
    source: 'CONTACT' | 'OFFER' | 'ESTIMATE';
    offerAmount?: number;
  }) => {
    const lead = await prisma.contactRequest.create({
      data: {
        listingId: params.listingId,
        name: 'Lead Test',
        email: 'lead@example.com',
        status: params.status,
        source: params.source,
        offerAmount:
          params.offerAmount != null
            ? new Prisma.Decimal(params.offerAmount)
            : null,
      },
    });
    createdLeadIds.push(lead.id);
    return lead;
  };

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
    jwt = moduleFixture.get(JwtService);

    agentA = await createUser('leads-agent-a@immovision.io', UserRole.AGENT);
    agentB = await createUser('leads-agent-b@immovision.io', UserRole.AGENT);
    buyer = await createUser('leads-buyer@immovision.io', UserRole.BUYER);
    createdUserIds.push(agentA.id, agentB.id, buyer.id);

    const listingA = await prisma.listing.create({
      data: {
        ownerId: agentA.id,
        title: 'Bien agent A',
        price: new Prisma.Decimal(500000),
        surfaceM2: new Prisma.Decimal(60),
        rooms: 3,
        bedrooms: 2,
        city: 'Lyon',
        status: 'ACTIVE',
      },
    });
    listingAId = listingA.id;
    const listingB = await prisma.listing.create({
      data: {
        ownerId: agentB.id,
        title: 'Bien agent B',
        price: new Prisma.Decimal(400000),
        surfaceM2: new Prisma.Decimal(50),
        rooms: 2,
        bedrooms: 1,
        city: 'Lyon',
        status: 'ACTIVE',
      },
    });
    createdListingIds.push(listingA.id, listingB.id);

    // 3 leads pour agentA : NEW/CONTACT, CONTACTED/OFFER, CONVERTED/CONTACT.
    await createLead({
      listingId: listingAId,
      status: 'NEW',
      source: 'CONTACT',
    });
    await createLead({
      listingId: listingAId,
      status: 'CONTACTED',
      source: 'OFFER',
      offerAmount: 480000,
    });
    await createLead({
      listingId: listingAId,
      status: 'CONVERTED',
      source: 'CONTACT',
    });
    // 1 lead pour agentB (isolation).
    await createLead({
      listingId: listingB.id,
      status: 'NEW',
      source: 'CONTACT',
    });
    // 1 lead d'estimation sans listing (non attribué).
    await createLead({ listingId: null, status: 'NEW', source: 'ESTIMATE' });
  });

  afterAll(async () => {
    await prisma.contactRequest
      .deleteMany({ where: { id: { in: createdLeadIds } } })
      .catch(() => undefined);
    await prisma.listing
      .deleteMany({ where: { id: { in: createdListingIds } } })
      .catch(() => undefined);
    await prisma.user
      .deleteMany({ where: { id: { in: createdUserIds } } })
      .catch(() => undefined);
    await app.close();
  });

  it('401 sans token', async () => {
    const res = await request(app.getHttpServer()).get('/agent/leads');
    expect(res.status).toBe(401);
  });

  it('403 si le rôle n’est pas AGENT/ADMIN', async () => {
    const res = await request(app.getHttpServer())
      .get('/agent/leads')
      .set('Authorization', `Bearer ${buyer.token}`);
    expect(res.status).toBe(403);
  });

  it('retourne les leads + agrégats de l’agent connecté (isolation)', async () => {
    const res = await request(app.getHttpServer())
      .get('/agent/leads')
      .set('Authorization', `Bearer ${agentA.token}`);

    expect(res.status).toBe(200);
    expect(res.body.stats.total).toBe(3);
    expect(res.body.stats.byStatus).toEqual({
      NEW: 1,
      CONTACTED: 1,
      CONVERTED: 1,
      CLOSED: 0,
    });
    expect(res.body.stats.bySource).toEqual({
      CONTACT: 2,
      OFFER: 1,
      ESTIMATE: 0,
    });
    // 2 leads non-NEW sur 3 → 66.7 %
    expect(res.body.stats.responseRatePct).toBeCloseTo(66.7, 1);

    // La liste ne contient que des leads du bien de l'agent A.
    expect(res.body.data).toHaveLength(3);
    for (const lead of res.body.data as Array<{ listing: { id: string } }>) {
      expect(lead.listing.id).toBe(listingAId);
    }
  });

  it('un autre agent voit ses propres agrégats (pas ceux de A)', async () => {
    const res = await request(app.getHttpServer())
      .get('/agent/leads')
      .set('Authorization', `Bearer ${agentB.token}`);
    expect(res.status).toBe(200);
    expect(res.body.stats.total).toBe(1);
    expect(res.body.stats.responseRatePct).toBe(0); // le seul lead est NEW
  });
});
