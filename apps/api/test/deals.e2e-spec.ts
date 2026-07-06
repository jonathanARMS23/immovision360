import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { Prisma, DealType, DealStatus, UserRole } from '@prisma/client';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';

/**
 * Specs TDD — GET /deals/:id : documents + scores IA + non-régression accès public
 * ------------------------------------------------------------------------------
 * Phase RED : `DealsService.findOne` (src/deals/deals.service.ts) ne fait
 * actuellement PAS `include: { documents: true }` dans sa requête Prisma.
 * `res.body.documents` est donc `undefined` aujourd'hui — les assertions sur
 * la présence et le contenu de ce tableau DOIVENT échouer tant que le
 * `include` n'est pas ajouté côté service (aucune modification apportée ici
 * à `src/`, uniquement ce fichier de test).
 *
 * Hypothèse documentée — sémantique du champ `isPublic` sur `DealDocument` :
 * Il n'existe aucun commentaire `///` sur ce champ dans schema.prisma. On
 * s'appuie sur une preuve indirecte : `prisma/seed.ts` crée des documents de
 * type `offering_memorandum` (mémorandum d'offre — document financier
 * confidentiel réservé aux investisseurs qualifiés dans un contexte PE) avec
 * `isPublic: false` explicitement. On en déduit l'hypothèse raisonnable
 * (mais non certaine à 100%) : `isPublic: true` = document visible par tout
 * appelant (y compris non authentifié), `isPublic: false` = document
 * sensible qui ne doit JAMAIS apparaître dans la réponse `GET /deals/:id`,
 * même pour un investisseur authentifié non-admin (role PE_INVESTOR). Cette
 * suite teste cette hypothèse pour un appelant anonyme ET pour un appelant
 * PE_INVESTOR authentifié — dans les deux cas, aucun document privé ne doit
 * fuiter.
 *
 * Hypothèse sur l'accès de l'endpoint :
 * `DealsController.findOne` (GET /deals/:id) n'a aujourd'hui AUCUN guard
 * (pas de `JwtAuthGuard`) : l'endpoint est PUBLIC. Ce comportement est
 * volontairement conservé (non-régression, voir test (e)) — seule la
 * visibilité des documents sensibles doit être filtrée, pas l'accès à
 * l'endpoint lui-même.
 *
 * Objectif des tests :
 *  a. `documents` doit être un tableau de 2 éléments avec les champs
 *     `id, name, type, url, isPublic` — échoue aujourd'hui (`undefined`).
 *  b. Sans Authorization : aucun document `isPublic === false` ne doit
 *     apparaître, l'id du document privé ne doit pas être présent, le
 *     document public doit lui être présent.
 *  c. Avec Authorization Bearer d'un investisseur PE_INVESTOR authentifié :
 *     mêmes assertions qu'en (b) — un investisseur non-admin ne doit pas
 *     voir les documents privés non plus.
 *  d. Les 4 scores IA (`locationScore`, `valuationScore`, `promoterScore`,
 *     `marketRiskScore`) valent `null` quand ils sont `null` en base — ce
 *     comportement est déjà supporté par le service actuel (colonnes
 *     scalaires sans select restrictif), conservé ici en non-régression.
 *  e. GET /deals/:id sans Authorization → 200 (pas 401) : non-régression du
 *     caractère public de l'endpoint. Aucun test existant ne couvre
 *     GET /deals/:id à ce jour, donc pas de doublon.
 *  f. GET /deals/:id avec un UUID inexistant → 404 (comportement réel déjà
 *     confirmé dans deals.service.ts via NotFoundException). Aucun fichier
 *     existant ne teste ce cas précis pour /deals/:id, donc pas de doublon.
 */

jest.setTimeout(30_000);

describe('GET /deals/:id (e2e) — documents filtrés + scores IA + accès public', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;

  const testPromoter = {
    email: 'deals-getbyid-promoter@immovision.io',
    password: 'Password123!',
    fullName: 'Deals GetById Promoter',
  };
  const testInvestor = {
    email: 'deals-getbyid-investor@immovision.io',
    password: 'Password123!',
    fullName: 'Deals GetById Investor',
  };

  let promoterId: string;
  let investorId: string;
  let investorToken: string;

  let dealId: string;
  let publicDocId: string;
  let privateDocId: string;

  const nonExistentUUID = '9f8b6e2a-1c3d-4e5f-8a7b-0c1d2e3f4a5b';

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

    // Promoteur propriétaire du deal de test
    const promoterPasswordHash = await bcrypt.hash(testPromoter.password, 12);
    const promoter = await prisma.user.upsert({
      where: { email: testPromoter.email },
      update: { role: UserRole.PROMOTER },
      create: {
        email: testPromoter.email,
        passwordHash: promoterPasswordHash,
        fullName: testPromoter.fullName,
        role: UserRole.PROMOTER,
      },
    });
    promoterId = promoter.id;

    // Investisseur PE_INVESTOR authentifié, non-admin
    const investorPasswordHash = await bcrypt.hash(testInvestor.password, 12);
    const investor = await prisma.user.upsert({
      where: { email: testInvestor.email },
      update: { role: UserRole.PE_INVESTOR },
      create: {
        email: testInvestor.email,
        passwordHash: investorPasswordHash,
        fullName: testInvestor.fullName,
        role: UserRole.PE_INVESTOR,
      },
    });
    investorId = investor.id;
    investorToken = jwt.sign({ sub: investor.id, email: investor.email });

    // Deal de test avec les 4 scores IA explicitement null
    const deal = await prisma.deal.upsert({
      where: { id: '00000000-0000-4000-8000-000000000001' },
      update: {
        promoterId,
        locationScore: null,
        valuationScore: null,
        promoterScore: null,
        marketRiskScore: null,
      },
      create: {
        id: '00000000-0000-4000-8000-000000000001',
        promoterId,
        title: 'Test Deal - GET by id',
        type: DealType.RESIDENTIAL,
        status: DealStatus.OPEN,
        targetAmount: new Prisma.Decimal(5_000_000),
        raisedAmount: new Prisma.Decimal(1_000_000),
        minTicket: new Prisma.Decimal(10_000),
        expectedIrr: new Prisma.Decimal(10),
        expectedMoic: new Prisma.Decimal(1.5),
        durationMonths: 36,
        locationScore: null,
        valuationScore: null,
        promoterScore: null,
        marketRiskScore: null,
        images: [],
      },
    });
    dealId = deal.id;

    // Documents liés : un public, un privé
    const publicDoc = await prisma.dealDocument.create({
      data: {
        dealId,
        name: 'Brochure commerciale',
        type: 'brochure',
        url: 'https://cdn.immovision.io/deals/test/brochure.pdf',
        isPublic: true,
      },
    });
    publicDocId = publicDoc.id;

    const privateDoc = await prisma.dealDocument.create({
      data: {
        dealId,
        name: "Note d'information confidentielle",
        type: 'offering_memorandum',
        url: 'https://cdn.immovision.io/deals/test/offering-memorandum.pdf',
        isPublic: false,
      },
    });
    privateDocId = privateDoc.id;
  });

  afterAll(async () => {
    // onDelete: Cascade sur DealDocument.deal → la suppression du deal
    // suffit à cascader les documents, mais on reste explicite et sûr.
    await prisma.dealDocument
      .deleteMany({ where: { dealId } })
      .catch(() => undefined);
    await prisma.deal.delete({ where: { id: dealId } }).catch(() => undefined);
    await prisma.user
      .delete({ where: { id: investorId } })
      .catch(() => undefined);
    await prisma.user
      .delete({ where: { id: promoterId } })
      .catch(() => undefined);
    await app.close();
  });

  describe('a. Présence et structure du tableau documents', () => {
    it('retourne 200 avec res.body.documents = tableau de 1 élément public {id, name, type, url, isPublic}', async () => {
      // Le fixture crée 1 document public + 1 document privé (ligne ~164-184).
      // L'endpoint filtre isPublic:true, donc la longueur attendue est 1, pas 2 —
      // le privé est vérifié absent séparément par les tests b/c ci-dessous.
      const res = await request(app.getHttpServer()).get(`/deals/${dealId}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.documents)).toBe(true);
      expect(res.body.documents).toHaveLength(1);

      type DocumentShape = {
        id: string;
        name: string;
        type: string;
        url: string;
        isPublic: boolean;
      };
      for (const doc of res.body.documents as DocumentShape[]) {
        expect(doc).toHaveProperty('id');
        expect(doc).toHaveProperty('name');
        expect(doc).toHaveProperty('type');
        expect(doc).toHaveProperty('url');
        expect(doc).toHaveProperty('isPublic');
      }
    });
  });

  describe('b. Filtrage des documents privés — appelant anonyme (sans Authorization)', () => {
    it("n'expose aucun document isPublic=false et n'inclut pas l'id du document privé, mais inclut le document public", async () => {
      const res = await request(app.getHttpServer()).get(`/deals/${dealId}`);

      expect(res.status).toBe(200);
      const documents = (res.body.documents ?? []) as Array<{
        id: string;
        isPublic: boolean;
      }>;

      const privateVisible = documents.filter((doc) => doc.isPublic === false);
      expect(privateVisible).toHaveLength(0);

      const ids = documents.map((doc) => doc.id);
      expect(ids).not.toContain(privateDocId);
      expect(ids).toContain(publicDocId);
    });
  });

  describe('c. Filtrage des documents privés — investisseur PE_INVESTOR authentifié', () => {
    it('un investisseur non-admin authentifié ne voit pas non plus les documents privés', async () => {
      const res = await request(app.getHttpServer())
        .get(`/deals/${dealId}`)
        .set('Authorization', `Bearer ${investorToken}`);

      expect(res.status).toBe(200);
      const documents = (res.body.documents ?? []) as Array<{
        id: string;
        isPublic: boolean;
      }>;

      const privateVisible = documents.filter((doc) => doc.isPublic === false);
      expect(privateVisible).toHaveLength(0);

      const ids = documents.map((doc) => doc.id);
      expect(ids).not.toContain(privateDocId);
      expect(ids).toContain(publicDocId);
    });
  });

  describe('d. Scores IA nullables — non-régression', () => {
    it('retourne locationScore, valuationScore, promoterScore, marketRiskScore = null quand ils le sont en base', async () => {
      const res = await request(app.getHttpServer()).get(`/deals/${dealId}`);

      expect(res.status).toBe(200);
      expect(res.body.locationScore).toBeNull();
      expect(res.body.valuationScore).toBeNull();
      expect(res.body.promoterScore).toBeNull();
      expect(res.body.marketRiskScore).toBeNull();
    });
  });

  describe('e. Non-régression — endpoint public (aucun test existant ne couvre GET /deals/:id)', () => {
    it('retourne 200 (pas 401) sans header Authorization', async () => {
      const res = await request(app.getHttpServer()).get(`/deals/${dealId}`);

      expect(res.status).toBe(200);
    });
  });

  describe('f. Deal inexistant — 404 (comportement réel déjà confirmé, non dupliqué ailleurs)', () => {
    it('retourne 404 pour un UUID valide mais absent en base', async () => {
      const res = await request(app.getHttpServer()).get(
        `/deals/${nonExistentUUID}`,
      );

      expect(res.status).toBe(404);
    });
  });
});
