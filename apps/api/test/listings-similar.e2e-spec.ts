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
 * Specs TDD — GET /listings/:id/similar (biens similaires, endpoint public)
 * ------------------------------------------------------------------------------
 * Phase RED : la route `GET /listings/:id/similar` n'existe pas encore dans
 * `ListingsController` / `ListingsService`. Cette suite DOIT donc échouer
 * maintenant (404 Not Found côté routing Nest — la route est inconnue),
 * pas à cause d'un mauvais scénario de test.
 *
 * Règle métier attendue :
 *  - même ville que le listing de référence
 *  - prix dans ±20% du prix de référence
 *  - exclut le listing de référence lui-même
 *  - limité à N résultats
 *  - endpoint public, sans guard JWT (comme GET /listings et GET /listings/:id)
 *
 * Choix de N = 4 :
 *  - Borne réaliste pour un carrousel "biens similaires" affiché sous une fiche
 *    annonce : suffisamment de choix pour donner un vrai signal de comparaison
 *    à l'utilisateur, sans surcharger visuellement la fiche (un carrousel de
 *    10+ cartes serait contre-productif en UX sur ce type de bloc secondaire).
 *    4 est cohérent avec les patterns usuels de blocs "produits similaires"
 *    (grille 2x2 ou ligne de 4 cartes en desktop).
 *
 * Listing de référence : Paris, 500 000€. Fourchette ±20% => [400 000€, 600 000€].
 * Fixtures volontairement à 420 000€ / 580 000€ pour rester nettement DANS la
 * fourchette (marge de sécurité par rapport aux bornes exactes).
 */

jest.setTimeout(30_000);

describe('GET /listings/:id/similar (e2e) — biens similaires (public)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;

  const N = 4;

  const owner = {
    email: 'listings-similar-owner@immovision.io',
    password: 'Owner123!',
    fullName: 'Listings Similar Owner',
  };

  const testUser = {
    email: 'listings-similar-user@immovision.io',
    password: 'Password123!',
    fullName: 'Listings Similar User',
  };

  let ownerId: string;
  let userId: string;
  let validToken: string;

  let referenceListingId: string;
  const matchingListingIds: string[] = [];
  let differentCityListingId: string;
  let priceOutOfRangeListingId: string;
  const extraMatchingListingIds: string[] = [];

  const createdListingIds: string[] = [];

  const createListing = (params: {
    title: string;
    price: number;
    city: string;
    status?: 'ACTIVE' | 'DRAFT' | 'UNDER_OFFER' | 'SOLD' | 'RENTED';
  }) =>
    prisma.listing.create({
      data: {
        ownerId,
        title: params.title,
        price: new Prisma.Decimal(params.price),
        surfaceM2: new Prisma.Decimal(70),
        rooms: 3,
        bedrooms: 2,
        city: params.city,
        address: '1 rue des Biens Similaires',
        type: 'SALE',
        // Fixtures en statut ACTIVE (non-DRAFT) par cohérence avec findAll(),
        // qui exclut les DRAFT. Aucune indication contraire trouvée pour
        // /similar : on suppose la même règle de visibilité que la liste
        // publique standard (un bien en DRAFT ne doit pas apparaître comme
        // "similaire" puisqu'il n'est pas publié).
        status: params.status ?? 'ACTIVE',
      },
    });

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

    const userPasswordHash = await bcrypt.hash(testUser.password, 12);
    const userRecord = await prisma.user.upsert({
      where: { email: testUser.email },
      update: {},
      create: {
        email: testUser.email,
        passwordHash: userPasswordHash,
        fullName: testUser.fullName,
      },
    });
    userId = userRecord.id;
    validToken = jwt.sign({ sub: userRecord.id, email: userRecord.email });

    // Listing de référence : Paris, 500 000€
    const reference = await createListing({
      title: 'Listing de référence Paris 500k',
      price: 500000,
      city: 'Paris',
    });
    referenceListingId = reference.id;
    createdListingIds.push(reference.id);

    // 3 listings qui DOIVENT apparaître : même ville, prix dans ±20% ([400k, 600k])
    const match1 = await createListing({
      title: 'Similaire Paris 420k',
      price: 420000,
      city: 'Paris',
    });
    const match2 = await createListing({
      title: 'Similaire Paris 480k',
      price: 480000,
      city: 'Paris',
    });
    const match3 = await createListing({
      title: 'Similaire Paris 580k',
      price: 580000,
      city: 'Paris',
    });
    matchingListingIds.push(match1.id, match2.id, match3.id);
    createdListingIds.push(match1.id, match2.id, match3.id);

    // Ne doit PAS apparaître : ville différente, même si prix dans la fourchette
    const differentCity = await createListing({
      title: 'Similaire prix OK mais Lyon',
      price: 450000,
      city: 'Lyon',
    });
    differentCityListingId = differentCity.id;
    createdListingIds.push(differentCity.id);

    // Ne doit PAS apparaître : même ville, prix largement hors fourchette (+100% du prix de référence)
    const priceOutOfRange = await createListing({
      title: 'Similaire ville OK mais prix trop haut',
      price: 1000000,
      city: 'Paris',
    });
    priceOutOfRangeListingId = priceOutOfRange.id;
    createdListingIds.push(priceOutOfRange.id);

    // Pour le test de limite N : strictement plus de N (4) listings valides
    // supplémentaires (même ville + prix dans la fourchette), en plus des 3
    // "match" déjà créés ci-dessus => total de 3 + 3 = 6 candidats valides > N.
    const extra1 = await createListing({
      title: 'Similaire Paris extra 1',
      price: 410000,
      city: 'Paris',
    });
    const extra2 = await createListing({
      title: 'Similaire Paris extra 2',
      price: 440000,
      city: 'Paris',
    });
    const extra3 = await createListing({
      title: 'Similaire Paris extra 3',
      price: 560000,
      city: 'Paris',
    });
    extraMatchingListingIds.push(extra1.id, extra2.id, extra3.id);
    createdListingIds.push(extra1.id, extra2.id, extra3.id);
  });

  afterAll(async () => {
    await prisma.listing
      .deleteMany({ where: { id: { in: createdListingIds } } })
      .catch(() => undefined);
    await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: ownerId } }).catch(() => undefined);
    await app.close();
  });

  describe('Règle métier — ville + fourchette de prix ±20% + exclusion de la référence', () => {
    it('inclut les listings de même ville avec un prix dans ±20% de la référence', async () => {
      const res = await request(app.getHttpServer()).get(
        `/listings/${referenceListingId}/similar`,
      );

      expect(res.status).toBe(200);
      const ids = (res.body.data as Array<{ id: string }>).map((l) => l.id);

      // Au moins les 3 "match" de base doivent être potentiellement présents
      // (la borne N=4 est vérifiée séparément ci-dessous avec un jeu de
      // fixtures dédié qui dépasse strictement N).
      matchingListingIds.forEach((id) => {
        expect(ids).toContain(id);
      });
    });

    it('exclut le listing de référence lui-même du résultat', async () => {
      const res = await request(app.getHttpServer()).get(
        `/listings/${referenceListingId}/similar`,
      );

      expect(res.status).toBe(200);
      const ids = (res.body.data as Array<{ id: string }>).map((l) => l.id);

      expect(ids).not.toContain(referenceListingId);
    });

    it('exclut les listings de ville différente même si le prix est dans la fourchette', async () => {
      const res = await request(app.getHttpServer()).get(
        `/listings/${referenceListingId}/similar`,
      );

      expect(res.status).toBe(200);
      const ids = (res.body.data as Array<{ id: string }>).map((l) => l.id);

      expect(ids).not.toContain(differentCityListingId);
    });

    it('exclut les listings de même ville mais avec un prix hors fourchette ±20%', async () => {
      const res = await request(app.getHttpServer()).get(
        `/listings/${referenceListingId}/similar`,
      );

      expect(res.status).toBe(200);
      const ids = (res.body.data as Array<{ id: string }>).map((l) => l.id);

      expect(ids).not.toContain(priceOutOfRangeListingId);
    });
  });

  describe(`Limite de résultats — N = ${N}`, () => {
    it(`retourne exactement ${N} résultats alors que plus de ${N} listings valides existent`, async () => {
      const res = await request(app.getHttpServer()).get(
        `/listings/${referenceListingId}/similar`,
      );

      expect(res.status).toBe(200);

      const totalValidCandidates =
        matchingListingIds.length + extraMatchingListingIds.length;
      expect(totalValidCandidates).toBeGreaterThan(N);

      expect(res.body.data).toHaveLength(N);
    });
  });

  describe('Accessibilité publique — pas de guard JWT', () => {
    it('est accessible sans token (ni 401 ni 403)', async () => {
      const res = await request(app.getHttpServer()).get(
        `/listings/${referenceListingId}/similar`,
      );

      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(403);
    });

    it('reste accessible avec un token valide (backward compatible)', async () => {
      const res = await request(app.getHttpServer())
        .get(`/listings/${referenceListingId}/similar`)
        .set('Authorization', `Bearer ${validToken}`);

      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(403);
    });
  });

  describe('Cas 404 — listing de référence inexistant', () => {
    it('retourne 404 avec un UUID valide mais inexistant en base', async () => {
      const nonExistentUUID = '550e8400-e29b-41d4-a716-446655440099';

      const res = await request(app.getHttpServer()).get(
        `/listings/${nonExistentUUID}/similar`,
      );

      expect(res.status).toBe(404);
    });
  });
});
