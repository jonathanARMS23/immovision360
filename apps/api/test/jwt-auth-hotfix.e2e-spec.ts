import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';

/**
 * Specs TDD — Hotfix validation: JWT Auth Guards on tours endpoints
 * ------------------------------------------------------------------
 * Regression test suite pour l'ajout de @UseGuards(JwtAuthGuard) sur :
 *  - POST /tours/hotspots (createHotspot)
 *  - PATCH /tours/hotspots/:id (updateHotspot)
 *  - DELETE /tours/hotspots/:id (deleteHotspot)
 *
 * Endpoints public (ne doivent PAS avoir de régression) :
 *  - POST /tours/:tourId/sessions (createSession) — accessible sans token
 *  - GET /tours/listing/:listingId/public (getPublishedTourByListing) — accessible sans token
 *
 * Objectif :
 *  - Confirmer que les 3 endpoints protégés retournent 401 sans Bearer token
 *  - Confirmer que les 2 endpoints publics restent accessibles sans token
 *  - Vérifier que les protections JWT fonctionnent correctement avec token valide
 */

jest.setTimeout(30_000);

describe('JWT Auth Hotfix (e2e) — Tours endpoints JWT Guards', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;

  const testUser = {
    email: 'jwt-hotfix-test@immovision.io',
    password: 'Password123!',
    fullName: 'JWT Hotfix User',
  };

  let userId: string;
  let validToken: string;

  // Test data
  let testListingId: string;
  let testTourId: string;
  let testRoomId: string;
  let testHotspotId: string;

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

    // Crée un utilisateur de test
    const passwordHash = await bcrypt.hash(testUser.password, 12);
    const user = await prisma.user.upsert({
      where: { email: testUser.email },
      update: {},
      create: {
        email: testUser.email,
        passwordHash,
        fullName: testUser.fullName,
      },
    });
    userId = user.id;
    validToken = jwt.sign({ sub: user.id, email: user.email });

    // Crée un utilisateur propriétaire pour la listing
    const ownerPasswordHash = await bcrypt.hash('Owner123!', 12);
    const owner = await prisma.user.create({
      data: {
        email: 'jwt-listing-owner@immovision.io',
        passwordHash: ownerPasswordHash,
        fullName: 'Listing Owner',
      },
    });

    // Crée une annonce (listing) de test
    const listing = await prisma.listing.create({
      data: {
        ownerId: owner.id,
        title: 'Test Listing for JWT Auth',
        price: new Prisma.Decimal(500000),
        surfaceM2: new Prisma.Decimal(100),
        rooms: 3,
        bedrooms: 2,
        city: 'Paris',
        address: '123 Test Street',
        type: 'SALE',
      },
    });
    testListingId = listing.id;

    // Crée un virtual tour
    const tour = await prisma.virtualTour.create({
      data: {
        listingId: testListingId,
        title: 'Test Tour',
        type: 'PANORAMA',
        status: 'DRAFT',
      },
    });
    testTourId = tour.id;

    // Crée une room
    const room = await prisma.room.create({
      data: {
        tourId: testTourId,
        name: 'Test Room',
        type: 'LIVING',
        orderIndex: 0,
      },
    });
    testRoomId = room.id;

    // Crée une session de test (nécessaire en base pour le contexte du test)
    await prisma.tourSession.create({
      data: {
        tourId: testTourId,
        visitorToken: `token_${Math.random().toString(36).substr(2, 9)}`,
      },
    });

    // Crée un hotspot de test
    const hotspot = await prisma.hotspot.create({
      data: {
        roomId: testRoomId,
        type: 'INFO',
        position: { lon: 2.3522, lat: 48.8566 },
        title: 'Test Hotspot',
        content: 'Test hotspot content',
      },
    });
    testHotspotId = hotspot.id;
  });

  afterAll(async () => {
    // Cleanup
    await prisma.hotspot
      .deleteMany({ where: { roomId: testRoomId } })
      .catch(() => undefined);
    await prisma.room
      .deleteMany({ where: { tourId: testTourId } })
      .catch(() => undefined);
    await prisma.tourSession
      .deleteMany({ where: { tourId: testTourId } })
      .catch(() => undefined);
    await prisma.virtualTour
      .deleteMany({ where: { id: testTourId } })
      .catch(() => undefined);
    await prisma.listing
      .delete({ where: { id: testListingId } })
      .catch(() => undefined);
    await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
    // Clean up owner
    const owner = await prisma.user.findUnique({
      where: { email: 'jwt-listing-owner@immovision.io' },
    });
    if (owner) {
      await prisma.user
        .delete({ where: { id: owner.id } })
        .catch(() => undefined);
    }
    await app.close();
  });

  describe('Protected Endpoints — JWT Guards active', () => {
    describe('POST /tours/hotspots (createHotspot)', () => {
      it('retourne 401 Unauthorized sans Bearer token', async () => {
        const res = await request(app.getHttpServer())
          .post('/tours/hotspots')
          .send({
            roomId: testRoomId,
            type: 'INFO',
            position: { lon: 2.35, lat: 48.85 },
            title: 'New Hotspot',
          });

        expect(res.status).toBe(401);
      });

      it('retourne 401 Unauthorized avec un Bearer token invalide', async () => {
        const res = await request(app.getHttpServer())
          .post('/tours/hotspots')
          .set('Authorization', 'Bearer invalid_token_xyz')
          .send({
            roomId: testRoomId,
            type: 'INFO',
            position: { lon: 2.35, lat: 48.85 },
            title: 'New Hotspot',
          });

        expect(res.status).toBe(401);
      });

      it('accepte le endpoint avec un Bearer token valide', async () => {
        const res = await request(app.getHttpServer())
          .post('/tours/hotspots')
          .set('Authorization', `Bearer ${validToken}`)
          .send({
            roomId: testRoomId,
            type: 'VIEW',
            position: { lon: 2.36, lat: 48.86 },
            title: 'New Hotspot With Auth',
          });

        // 201 (créé) ou 400 (validation métier) mais PAS 401
        expect(res.status).not.toBe(401);
        expect(res.status).not.toBe(403);
      });
    });

    describe('PATCH /tours/hotspots/:id (updateHotspot)', () => {
      it('retourne 401 Unauthorized sans Bearer token', async () => {
        const res = await request(app.getHttpServer())
          .patch(`/tours/hotspots/${testHotspotId}`)
          .send({
            title: 'Updated Title',
          });

        expect(res.status).toBe(401);
      });

      it('retourne 401 Unauthorized avec un Bearer token invalide', async () => {
        const res = await request(app.getHttpServer())
          .patch(`/tours/hotspots/${testHotspotId}`)
          .set('Authorization', 'Bearer invalid_token_xyz')
          .send({
            title: 'Updated Title',
          });

        expect(res.status).toBe(401);
      });

      it('accepte le endpoint avec un Bearer token valide', async () => {
        const res = await request(app.getHttpServer())
          .patch(`/tours/hotspots/${testHotspotId}`)
          .set('Authorization', `Bearer ${validToken}`)
          .send({
            title: 'Updated With Auth',
          });

        // 200 (OK) ou 400 (validation métier) mais PAS 401
        expect(res.status).not.toBe(401);
        expect(res.status).not.toBe(403);
      });
    });

    describe('DELETE /tours/hotspots/:id (deleteHotspot)', () => {
      it('retourne 401 Unauthorized sans Bearer token', async () => {
        const res = await request(app.getHttpServer()).delete(
          `/tours/hotspots/${testHotspotId}`,
        );

        expect(res.status).toBe(401);
      });

      it('retourne 401 Unauthorized avec un Bearer token invalide', async () => {
        const res = await request(app.getHttpServer())
          .delete(`/tours/hotspots/${testHotspotId}`)
          .set('Authorization', 'Bearer invalid_token_xyz');

        expect(res.status).toBe(401);
      });

      it('accepte le endpoint avec un Bearer token valide', async () => {
        // Crée un hotspot temporaire pour la suppression
        const tempHotspot = await prisma.hotspot.create({
          data: {
            roomId: testRoomId,
            type: 'INFO',
            position: { lon: 2.3522, lat: 48.8566 },
            title: 'Temp Hotspot to Delete',
            content: 'Temp content',
          },
        });

        const res = await request(app.getHttpServer())
          .delete(`/tours/hotspots/${tempHotspot.id}`)
          .set('Authorization', `Bearer ${validToken}`);

        // 200 (OK) ou 400 (validation métier) mais PAS 401
        expect(res.status).not.toBe(401);
        expect(res.status).not.toBe(403);
      });
    });
  });

  describe('Public Endpoints — No regression (accessible without token)', () => {
    describe('POST /tours/:tourId/sessions (createSession)', () => {
      it('accepte les appels SANS Bearer token (endpoint public)', async () => {
        const res = await request(app.getHttpServer())
          .post(`/tours/${testTourId}/sessions`)
          .send({
            visitorProfile: {
              source: 'web',
              device: 'mobile',
            },
          });

        // Doit être accessible : 201 (créé) ou 400 (validation métier) mais PAS 401
        expect(res.status).not.toBe(401);
        expect(res.status).not.toBe(403);
      });

      it('accepte les appels AVEC Bearer token (backward compatible)', async () => {
        const res = await request(app.getHttpServer())
          .post(`/tours/${testTourId}/sessions`)
          .set('Authorization', `Bearer ${validToken}`)
          .send({
            visitorProfile: {
              source: 'web',
              device: 'desktop',
            },
          });

        // Doit toujours fonctionner si un token est envoyé (backward compatible)
        expect(res.status).not.toBe(401);
        expect(res.status).not.toBe(403);
      });
    });

    describe('GET /tours/listing/:listingId/public (getPublishedTourByListing)', () => {
      it('accepte les appels SANS Bearer token (endpoint public)', async () => {
        const res = await request(app.getHttpServer()).get(
          `/tours/listing/${testListingId}/public`,
        );

        // Doit être accessible : 200 (OK) ou 404 (pas trouvé) mais PAS 401
        expect(res.status).not.toBe(401);
        expect(res.status).not.toBe(403);
      });

      it('accepte les appels AVEC Bearer token (backward compatible)', async () => {
        const res = await request(app.getHttpServer())
          .get(`/tours/listing/${testListingId}/public`)
          .set('Authorization', `Bearer ${validToken}`);

        // Doit toujours fonctionner si un token est envoyé (backward compatible)
        expect(res.status).not.toBe(401);
        expect(res.status).not.toBe(403);
      });
    });
  });

  describe('Regression checks — No unexpected 401 on other endpoints', () => {
    it('GET /tours/listing/:listingId reste accessible (non protégé)', async () => {
      const res = await request(app.getHttpServer()).get(
        `/tours/listing/${testListingId}`,
      );

      // Doit être accessible : 200 (OK) ou 404 (pas trouvé) mais PAS 401
      expect(res.status).not.toBe(401);
    });

    it('GET /tours/:tourId/rooms reste accessible (non protégé)', async () => {
      const res = await request(app.getHttpServer()).get(
        `/tours/${testTourId}/rooms`,
      );

      // Doit être accessible : 200 (OK) ou 404 (pas trouvé) mais PAS 401
      expect(res.status).not.toBe(401);
    });
  });
});
