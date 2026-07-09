import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { Prisma, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';

/**
 * Specs e2e — Fix IDOR sur les hotspots de tours (OWASP A01)
 * ----------------------------------------------------------
 * Avant le fix, createHotspot/updateHotspot/deleteHotspot ignoraient
 * totalement la propriété : n'importe quel compte authentifié pouvait muter
 * les hotspots d'un tour appartenant à un autre agent.
 *
 * Chaîne de propriété vérifiée : Hotspot -> Room -> VirtualTour -> Listing ->
 * ownerId, comparée à l'id de l'utilisateur courant (@CurrentUser()). Un non
 * propriétaire qui n'est pas ADMIN reçoit 403 Forbidden (cohérent avec le
 * pattern RolesGuard/@Roles du projet).
 *
 * Ce que la suite prouve :
 *  1. L'agent B (non propriétaire) NE PEUT PAS créer/modifier/supprimer les
 *     hotspots d'un tour de l'agent A -> 403.
 *  2. L'agent A (propriétaire légitime) PEUT toujours le faire -> pas de 403.
 *  3. Un ADMIN PEUT toujours le faire (bypass légitime) -> pas de 403.
 */

jest.setTimeout(30_000);

describe('Tours IDOR (e2e) — propriété des hotspots', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;

  const agentA = {
    email: 'idor-agent-a@immovision.io',
    fullName: 'IDOR Agent A',
  };
  const agentB = {
    email: 'idor-agent-b@immovision.io',
    fullName: 'IDOR Agent B',
  };
  const adminUser = {
    email: 'idor-admin@immovision.io',
    fullName: 'IDOR Admin',
  };

  let agentAId: string;
  let agentBId: string;
  let adminId: string;
  let tokenA: string;
  let tokenB: string;
  let adminToken: string;

  let listingId: string;
  let tourId: string;
  let roomId: string;
  let hotspotId: string;

  const createUser = async (
    email: string,
    fullName: string,
    role: UserRole,
  ) => {
    const passwordHash = await bcrypt.hash('Password123!', 12);
    return prisma.user.upsert({
      where: { email },
      update: { role },
      create: { email, passwordHash, fullName, role },
    });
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

    const a = await createUser(agentA.email, agentA.fullName, UserRole.AGENT);
    agentAId = a.id;
    tokenA = jwt.sign({ sub: a.id, email: a.email });

    const b = await createUser(agentB.email, agentB.fullName, UserRole.AGENT);
    agentBId = b.id;
    tokenB = jwt.sign({ sub: b.id, email: b.email });

    const admin = await createUser(
      adminUser.email,
      adminUser.fullName,
      UserRole.ADMIN,
    );
    adminId = admin.id;
    adminToken = jwt.sign({ sub: admin.id, email: admin.email });

    // Listing appartenant à l'agent A
    const listing = await prisma.listing.create({
      data: {
        ownerId: agentAId,
        title: 'IDOR Test Listing (owned by Agent A)',
        price: new Prisma.Decimal(500000),
        surfaceM2: new Prisma.Decimal(100),
        rooms: 3,
        bedrooms: 2,
        city: 'Paris',
        address: '1 Rue de la Propriété',
        type: 'SALE',
      },
    });
    listingId = listing.id;

    const tour = await prisma.virtualTour.create({
      data: {
        listingId,
        title: 'IDOR Test Tour',
        type: 'PANORAMA',
        status: 'DRAFT',
      },
    });
    tourId = tour.id;

    const room = await prisma.room.create({
      data: { tourId, name: 'IDOR Test Room', type: 'LIVING', orderIndex: 0 },
    });
    roomId = room.id;

    const hotspot = await prisma.hotspot.create({
      data: {
        roomId,
        type: 'INFO',
        position: { lon: 2.3522, lat: 48.8566 },
        title: 'IDOR Test Hotspot',
        content: 'Owned by Agent A',
      },
    });
    hotspotId = hotspot.id;
  });

  afterAll(async () => {
    await prisma.hotspot
      .deleteMany({ where: { room: { tourId } } })
      .catch(() => undefined);
    await prisma.room
      .deleteMany({ where: { tourId } })
      .catch(() => undefined);
    await prisma.virtualTour
      .deleteMany({ where: { id: tourId } })
      .catch(() => undefined);
    await prisma.listing
      .delete({ where: { id: listingId } })
      .catch(() => undefined);
    await prisma.user.delete({ where: { id: agentAId } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: agentBId } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: adminId } }).catch(() => undefined);
    await app.close();
  });

  describe('Agent B (non propriétaire) — accès refusé', () => {
    it('403 sur PATCH /tours/hotspots/:id du tour de l’agent A', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/tours/hotspots/${hotspotId}`)
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ title: 'Hijacked by Agent B' });

      expect(res.status).toBe(403);
    });

    it('403 sur DELETE /tours/hotspots/:id du tour de l’agent A', async () => {
      const res = await request(app.getHttpServer())
        .delete(`/tours/hotspots/${hotspotId}`)
        .set('Authorization', `Bearer ${tokenB}`);

      expect(res.status).toBe(403);
    });

    it('403 sur POST /tours/hotspots dans une room de l’agent A', async () => {
      const res = await request(app.getHttpServer())
        .post('/tours/hotspots')
        .set('Authorization', `Bearer ${tokenB}`)
        .send({
          roomId,
          type: 'INFO',
          position: { lon: 2.35, lat: 48.85 },
          title: 'Injected by Agent B',
        });

      expect(res.status).toBe(403);
    });

    it('le hotspot de l’agent A est resté intact après les tentatives de l’agent B', async () => {
      const hotspot = await prisma.hotspot.findUnique({
        where: { id: hotspotId },
      });
      expect(hotspot).not.toBeNull();
      expect(hotspot?.title).toBe('IDOR Test Hotspot');
    });
  });

  describe('Agent A (propriétaire) — accès autorisé (pas de régression)', () => {
    it('peut PATCH son propre hotspot (pas 401/403)', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/tours/hotspots/${hotspotId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Updated by owner' });

      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(403);
    });

    it('peut POST un hotspot dans sa propre room (pas 401/403)', async () => {
      const res = await request(app.getHttpServer())
        .post('/tours/hotspots')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          roomId,
          type: 'VIEW',
          position: { lon: 2.36, lat: 48.86 },
          title: 'Added by owner',
        });

      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(403);
    });

    it('peut DELETE son propre hotspot (pas 401/403)', async () => {
      const temp = await prisma.hotspot.create({
        data: {
          roomId,
          type: 'INFO',
          position: { lon: 2.3522, lat: 48.8566 },
          title: 'Temp owned by A',
          content: 'to delete',
        },
      });

      const res = await request(app.getHttpServer())
        .delete(`/tours/hotspots/${temp.id}`)
        .set('Authorization', `Bearer ${tokenA}`);

      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(403);
    });
  });

  describe('ADMIN — bypass légitime (pas de régression)', () => {
    it('peut PATCH le hotspot d’un tour qu’il ne possède pas (pas 401/403)', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/tours/hotspots/${hotspotId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ title: 'Moderated by admin' });

      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(403);
    });

    it('peut DELETE un hotspot qu’il ne possède pas (pas 401/403)', async () => {
      const temp = await prisma.hotspot.create({
        data: {
          roomId,
          type: 'INFO',
          position: { lon: 2.3522, lat: 48.8566 },
          title: 'Temp for admin delete',
          content: 'to delete by admin',
        },
      });

      const res = await request(app.getHttpServer())
        .delete(`/tours/hotspots/${temp.id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(403);
    });
  });
});
