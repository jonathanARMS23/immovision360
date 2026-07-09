import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { DealType, DealStatus, UserRole } from '@prisma/client';

/**
 * Specs TDD — Hotfix validation: POST /deals DTO renaming
 * -------------------------------------------------------
 * Regression test suite pour le changement de champ dans CreateDealDto :
 *  - OLD: promoteur (string, non validé)
 *  - NEW: promoterId (UUID avec @IsUUID())
 *
 * Objectif :
 *  - Confirmer que POST /deals accepte promoterId (UUID)
 *  - Valider qu'une UUID valide est acceptée
 *  - Valider qu'une UUID invalide est rejetée (400)
 *  - Valider qu'une chaîne non-UUID est rejetée (400)
 */

jest.setTimeout(30_000);

describe('Deals Hotfix (e2e) — POST /deals promoterId validation', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;

  const testAdmin = {
    email: 'deals-admin@immovision.io',
    password: 'Password123!',
    fullName: 'Deals Admin',
  };

  let adminToken: string;
  let adminId: string;

  const validUUID = '550e8400-e29b-41d4-a716-446655440000';
  const invalidUUID = 'not-a-uuid';
  const partialUUID = '550e8400-e29b-41d4';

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

    // Crée un utilisateur admin pour créer des deals
    // (role: UserRole.ADMIN requis depuis l'ajout du RolesGuard + @Roles(UserRole.ADMIN)
    // sur POST /deals — sans quoi le RolesGuard renvoie 403 avant le ValidationPipe)
    const passwordHash = await bcrypt.hash(testAdmin.password, 12);
    const user = await prisma.user.upsert({
      where: { email: testAdmin.email },
      update: { role: UserRole.ADMIN },
      create: {
        email: testAdmin.email,
        passwordHash,
        fullName: testAdmin.fullName,
        role: UserRole.ADMIN,
      },
    });
    adminId = user.id;
    adminToken = jwt.sign({ sub: user.id, email: user.email });
  });

  afterAll(async () => {
    // Nettoie les deals créés par les POST /deals valides (le endpoint crée un
    // vrai deal en base à chaque run). Suppression par titre exact — enfants
    // d'abord (Investment n'a pas de cascade onDelete sur Deal).
    const leftoverDeals = await prisma.deal.findMany({
      where: { title: 'Test Deal - Regression Hotfix' },
      select: { id: true },
    });
    const leftoverIds = leftoverDeals.map((d) => d.id);
    if (leftoverIds.length > 0) {
      await prisma.investment
        .deleteMany({ where: { dealId: { in: leftoverIds } } })
        .catch(() => undefined);
      await prisma.deal
        .deleteMany({ where: { id: { in: leftoverIds } } })
        .catch(() => undefined);
    }
    await prisma.user.delete({ where: { id: adminId } }).catch(() => undefined);
    await app.close();
  });

  const createDealPayload = (promoterId: string) => ({
    title: 'Test Deal - Regression Hotfix',
    type: DealType.RESIDENTIAL,
    description: 'Test deal for promoterId UUID validation',
    expectedIrr: 12.5,
    expectedMoic: 1.8,
    durationMonths: 36,
    minTicket: 50000,
    targetAmount: 5000000,
    raisedAmount: 3400000,
    aiDealScore: 4,
    status: DealStatus.OPEN,
    promoterId,
    images: [],
  });

  describe('POST /deals — promoterId (UUID) validation', () => {
    it('accepte une promoterId valide (UUID v4 bien formée)', async () => {
      const res = await request(app.getHttpServer())
        .post('/deals')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(createDealPayload(validUUID));

      // 201 (créé) ou 400 (validation métier échouée) mais PAS de 400 pour format UUID
      expect(res.status).not.toBe(400);
      if (res.status === 400) {
        // Si 400, le message ne doit pas mentionner "promoterId" ou "UUID"
        expect((res.body.message || '').toLowerCase()).not.toContain(
          'promoterid',
        );
        expect((res.body.message || '').toLowerCase()).not.toContain('uuid');
      }
    });

    it('rejette une promoterId non-UUID avec message de validation', async () => {
      const res = await request(app.getHttpServer())
        .post('/deals')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(createDealPayload(invalidUUID));

      expect(res.status).toBe(400);
      // Le message d'erreur doit mentionner promoterId ou UUID invalide
      const errorMsg = JSON.stringify(res.body).toLowerCase();
      expect(errorMsg).toMatch(/promoterid|uuid|invalid/i);
    });

    it('rejette une promoterId partielle (UUID tronquée)', async () => {
      const res = await request(app.getHttpServer())
        .post('/deals')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(createDealPayload(partialUUID));

      expect(res.status).toBe(400);
    });

    it('rejette un payload sans promoterId (champ requis)', async () => {
      const { promoterId, ...payload } = createDealPayload(validUUID);

      const res = await request(app.getHttpServer())
        .post('/deals')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(payload);

      expect(res.status).toBe(400);
      expect(JSON.stringify(res.body).toLowerCase()).toMatch(
        /promoterid|required/i,
      );
    });

    it('rejette un payload avec l\'ancien champ "promoteur" (ne doit plus être accepté)', async () => {
      const { promoterId, ...payloadWithoutPromoterId } =
        createDealPayload(validUUID);
      // Simule l'ancien DTO : ancien format sans promoterId mais avec promoteur
      const oldPayload: Record<string, unknown> = {
        ...payloadWithoutPromoterId,
        promoteur: 'Jean Dupont',
      };

      const res = await request(app.getHttpServer())
        .post('/deals')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(oldPayload);

      // 400 car promoterId manquant (requis), et promoteur ignoré (forbidNonWhitelisted)
      expect(res.status).toBe(400);
    });

    it("valide le format strict de l'UUID (rejette les formats invalides)", async () => {
      const invalidFormats = [
        '550e8400e29b41d4a716446655440000', // Sans tirets
        '{550e8400-e29b-41d4-a716-446655440000}', // Avec accolades
      ];

      for (const invalidFormat of invalidFormats) {
        const res = await request(app.getHttpServer())
          .post('/deals')
          .set('Authorization', `Bearer ${adminToken}`)
          .send(createDealPayload(invalidFormat));

        expect(res.status).toBe(400);
      }
    });

    it('accepte les variantes de UUID valides (case-insensitive)', async () => {
      const validVariants = [
        '550e8400-e29b-41d4-a716-446655440000', // minuscule
        '550E8400-E29B-41D4-A716-446655440000', // MAJUSCULE
      ];

      for (const uuid of validVariants) {
        const res = await request(app.getHttpServer())
          .post('/deals')
          .set('Authorization', `Bearer ${adminToken}`)
          .send(createDealPayload(uuid));

        // Pas de 400 pour validation UUID (peut être 201 ou autre erreur métier)
        expect(res.status).not.toBe(400);
      }
    });
  });

  describe('POST /deals — Structure du payload complète', () => {
    it('accepte le payload complet avec promoterId au bon format', async () => {
      const res = await request(app.getHttpServer())
        .post('/deals')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(createDealPayload(validUUID));

      // Pas de 400 pour validation de format UUID
      expect(res.status).not.toBe(400);
    });
  });
});
