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
 * Specs TDD — GET /listings/saved (liste des favoris de l'utilisateur courant)
 * ------------------------------------------------------------------------------
 * Phase RED : ni la route `GET /listings/saved` ni son handler dans
 * `ListingsController` / `ListingsService` n'existent encore aujourd'hui.
 * Seuls `POST /:id/save` et `DELETE /:id/save` existent (listings.controller.ts).
 * Cette suite DOIT donc échouer maintenant (404 Not Found côté routing Nest,
 * la route étant inconnue), pas à cause d'un mauvais scénario de test.
 *
 * Point d'attention pour la phase GREEN (documenté, non corrigé ici) :
 * `GET /:id` est déclaré dans `ListingsController` sans route littérale
 * `/saved` avant lui. Si `GET /listings/saved` est ajouté APRÈS `@Get(':id')`,
 * Nest interprétera `saved` comme une valeur du paramètre `:id` et la requête
 * n'atteindra jamais le bon handler. Le futur `@Get('saved')` DOIT donc être
 * déclaré AVANT `@Get(':id')` dans le controller.
 *
 * Décision de pagination pour cet endpoint — { data: Listing[] } SANS enveloppe
 * de pagination (ni offset/limit, ni cursor) :
 *   - La convention "officielle" du projet est le curseur (created_at, id) avec
 *     réponse { data, nextCursor }, à utiliser par défaut pour toute liste.
 *   - Cependant, l'endpoint existant `GET /listings` (ListingsService.findAll)
 *     n'applique déjà PAS cette convention : il utilise une pagination
 *     page/limit (offset-based) avec enveloppe { data, meta }. La convention
 *     cursor n'est donc pas respectée par l'existant réel du code, ce qui est
 *     documenté ici pour éviter toute ambiguïté sur "ce qui existe vraiment".
 *   - Pour `GET /listings/saved` spécifiquement, ni offset/limit ni cursor ne
 *     sont retenus : le volume de favoris par utilisateur est structurellement
 *     petit et borné par l'usage humain (un utilisateur sauvegarde au mieux
 *     quelques dizaines de biens, jamais des milliers), et il n'existe aucun
 *     cas d'usage de scroll infini sur ses propres favoris. Une réponse simple
 *     `{ data: Listing[] }` est donc suffisante et plus simple côté client.
 *   - Si ce volume borné devait un jour ne plus être garanti (ex: favoris
 *     partagés, agrégation cross-utilisateurs), il faudrait revenir sur cette
 *     décision et appliquer la convention cursor standard du projet.
 */

jest.setTimeout(30_000);

describe("GET /listings/saved (e2e) — favoris de l'utilisateur courant", () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;

  const userA = {
    email: 'listings-saved-user-a@immovision.io',
    password: 'Password123!',
    fullName: 'Listings Saved User A',
  };
  const userB = {
    email: 'listings-saved-user-b@immovision.io',
    password: 'Password123!',
    fullName: 'Listings Saved User B',
  };
  const userC = {
    email: 'listings-saved-user-c@immovision.io',
    password: 'Password123!',
    fullName: 'Listings Saved User C (sans favoris)',
  };
  const owner = {
    email: 'listings-saved-owner@immovision.io',
    password: 'Owner123!',
    fullName: 'Listings Saved Owner',
  };

  let userAId: string;
  let userBId: string;
  let userCId: string;
  let ownerId: string;
  let userAToken: string;
  let userBToken: string;
  let userCToken: string;

  let listingA1Id: string;
  let listingA2Id: string;
  let listingB1Id: string;

  const createUser = async (u: {
    email: string;
    password: string;
    fullName: string;
  }) => {
    const passwordHash = await bcrypt.hash(u.password, 12);
    return prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        email: u.email,
        passwordHash,
        fullName: u.fullName,
      },
    });
  };

  const createListing = async (title: string) =>
    prisma.listing.create({
      data: {
        ownerId,
        title,
        price: new Prisma.Decimal(300000),
        surfaceM2: new Prisma.Decimal(60),
        rooms: 2,
        bedrooms: 1,
        city: 'Lyon',
        address: '10 rue des Favoris',
        type: 'SALE',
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

    const ownerRecord = await createUser(owner);
    ownerId = ownerRecord.id;

    const userARecord = await createUser(userA);
    userAId = userARecord.id;
    userAToken = jwt.sign({ sub: userARecord.id, email: userARecord.email });

    const userBRecord = await createUser(userB);
    userBId = userBRecord.id;
    userBToken = jwt.sign({ sub: userBRecord.id, email: userBRecord.email });

    const userCRecord = await createUser(userC);
    userCId = userCRecord.id;
    userCToken = jwt.sign({ sub: userCRecord.id, email: userCRecord.email });

    // Listings appartenant à l'owner, sauvegardés ensuite par A ou B
    const listingA1 = await createListing('Appartement favori A1');
    listingA1Id = listingA1.id;
    const listingA2 = await createListing('Appartement favori A2');
    listingA2Id = listingA2.id;
    const listingB1 = await createListing('Appartement favori B1');
    listingB1Id = listingB1.id;

    // A sauvegarde 2 listings, B en sauvegarde 1 différent, C n'en sauvegarde aucun
    await prisma.savedListing.create({
      data: { userId: userAId, listingId: listingA1Id },
    });
    await prisma.savedListing.create({
      data: { userId: userAId, listingId: listingA2Id },
    });
    await prisma.savedListing.create({
      data: { userId: userBId, listingId: listingB1Id },
    });
  });

  afterAll(async () => {
    await prisma.savedListing
      .deleteMany({ where: { userId: { in: [userAId, userBId, userCId] } } })
      .catch(() => undefined);
    await prisma.listing
      .deleteMany({
        where: { id: { in: [listingA1Id, listingA2Id, listingB1Id] } },
      })
      .catch(() => undefined);
    await prisma.user.delete({ where: { id: userAId } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: userBId } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: userCId } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: ownerId } }).catch(() => undefined);
    await app.close();
  });

  describe('Authentification requise', () => {
    it('retourne 401 Unauthorized sans Bearer token', async () => {
      const res = await request(app.getHttpServer()).get('/listings/saved');

      expect(res.status).toBe(401);
    });

    it('retourne 401 Unauthorized avec un Bearer token invalide', async () => {
      const res = await request(app.getHttpServer())
        .get('/listings/saved')
        .set('Authorization', 'Bearer invalid_token_xyz');

      expect(res.status).toBe(401);
    });
  });

  describe('Isolation par utilisateur', () => {
    it("retourne uniquement les favoris de l'utilisateur A (ni ceux de B, ni d'autres)", async () => {
      const res = await request(app.getHttpServer())
        .get('/listings/saved')
        .set('Authorization', `Bearer ${userAToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);

      const ids = (res.body.data as Array<{ id: string }>).map((l) => l.id);

      expect(ids).toContain(listingA1Id);
      expect(ids).toContain(listingA2Id);
      expect(ids).not.toContain(listingB1Id);
      expect(res.body.data).toHaveLength(2);
    });

    it("retourne uniquement le favori de l'utilisateur B (pas ceux de A)", async () => {
      const res = await request(app.getHttpServer())
        .get('/listings/saved')
        .set('Authorization', `Bearer ${userBToken}`);

      expect(res.status).toBe(200);

      const ids = (res.body.data as Array<{ id: string }>).map((l) => l.id);

      expect(ids).toEqual([listingB1Id]);
    });

    it('retourne une liste vide pour un utilisateur sans aucun favori', async () => {
      const res = await request(app.getHttpServer())
        .get('/listings/saved')
        .set('Authorization', `Bearer ${userCToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data).toHaveLength(0);
    });

    it('ne retourne pas une enveloppe de pagination meta/nextCursor (décision volume petit et borné)', async () => {
      const res = await request(app.getHttpServer())
        .get('/listings/saved')
        .set('Authorization', `Bearer ${userAToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('data');
      expect(res.body).not.toHaveProperty('meta');
      expect(res.body).not.toHaveProperty('nextCursor');
    });
  });
});
