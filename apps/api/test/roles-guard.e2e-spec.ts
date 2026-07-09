import { Test, TestingModule } from '@nestjs/testing';
import {
  ExecutionContext,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { DealType, DealStatus, UserRole } from '@prisma/client';
import { RolesGuard } from '../src/common/guards/roles.guard';
import { ROLES_KEY } from '../src/common/decorators/roles.decorator';

/**
 * Specs TDD — RolesGuard générique + décorateur @Roles(...)
 * ----------------------------------------------------------
 * Phase RED : ni `RolesGuard` (src/common/guards/roles.guard.ts) ni le
 * décorateur `@Roles` / la clé de métadonnées `ROLES_KEY`
 * (src/common/decorators/roles.decorator.ts) n'existent encore.
 * `deals.controller.ts` n'a PAS non plus été modifié pour enforcer
 * `@Roles('ADMIN')` sur `POST /deals` (seul `JwtAuthGuard` y est appliqué
 * aujourd'hui). Ces imports et ces attentes de comportement DOIVENT donc
 * échouer tant que l'implémentation n'existe pas (RED attendu).
 *
 * Hypothèse documentée sur la restitution de `req.user` :
 * Comme l'implémentation exacte de `JwtStrategy` n'est pas connue avec
 * certitude, cette suite privilégie la création de l'utilisateur de test
 * EN BASE avec le champ `role` Prisma correct (BUYER, ADMIN, SELLER, ...),
 * et signe le token JWT avec le même payload que les specs existantes
 * (`{ sub: user.id, email: user.email }`, voir jwt-auth-hotfix.e2e-spec.ts
 * et deals-hotfix.e2e-spec.ts). On suppose que la future `JwtStrategy`
 * recharge l'utilisateur complet depuis Prisma via `sub` et peuple
 * `req.user` (donc `req.user.role`) à partir de cet enregistrement — de
 * façon cohérente avec le pattern `@CurrentUser()` déjà en place qui lit
 * `req.user` directement.
 *
 * Objectif :
 *  A. POST /deals protégé par un futur `@Roles('ADMIN')` :
 *     1. Sans Bearer token → 401 (JwtAuthGuard doit s'exécuter avant RolesGuard)
 *     2. Bearer valide mais role=BUYER → 403 Forbidden
 *     3. Bearer valide et role=ADMIN → succès (ni 401 ni 403)
 *     4. Bearer valide avec role=SELLER (ni BUYER ni ADMIN) → 403 également
 *  B. Réutilisabilité du guard avec plusieurs rôles autorisés
 *     (`@Roles('ADMIN', 'AGENT')`) : test UNITAIRE direct sur `RolesGuard`
 *     avec un `Reflector` mocké, car aucun endpoint réel n'expose ce cas
 *     aujourd'hui dans le code exploré. `canActivate` doit retourner true
 *     si `req.user.role` fait partie des rôles autorisés, false sinon.
 */

jest.setTimeout(30_000);

describe('RolesGuard (e2e) — @Roles(...) enforcement sur POST /deals', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;

  const testBuyer = {
    email: 'roles-guard-buyer@immovision.io',
    password: 'Password123!',
    fullName: 'Roles Guard Buyer',
  };
  const testAdmin = {
    email: 'roles-guard-admin@immovision.io',
    password: 'Password123!',
    fullName: 'Roles Guard Admin',
  };
  const testSeller = {
    email: 'roles-guard-seller@immovision.io',
    password: 'Password123!',
    fullName: 'Roles Guard Seller',
  };

  let buyerId: string;
  let adminId: string;
  let sellerId: string;
  let buyerToken: string;
  let adminToken: string;
  let sellerToken: string;

  const validUUID = '550e8400-e29b-41d4-a716-446655440000';

  const createDealPayload = () => ({
    title: 'Test Deal - RolesGuard',
    type: DealType.RESIDENTIAL,
    description: 'Test deal pour la validation du RolesGuard',
    expectedIrr: 12.5,
    expectedMoic: 1.8,
    durationMonths: 36,
    minTicket: 50000,
    targetAmount: 5000000,
    raisedAmount: 3400000,
    aiDealScore: 4,
    status: DealStatus.OPEN,
    promoterId: validUUID,
    images: [],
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

    // Utilisateur BUYER (rôle par défaut, non autorisé pour POST /deals)
    const buyerPasswordHash = await bcrypt.hash(testBuyer.password, 12);
    const buyer = await prisma.user.upsert({
      where: { email: testBuyer.email },
      update: { role: UserRole.BUYER },
      create: {
        email: testBuyer.email,
        passwordHash: buyerPasswordHash,
        fullName: testBuyer.fullName,
        role: UserRole.BUYER,
      },
    });
    buyerId = buyer.id;
    buyerToken = jwt.sign({ sub: buyer.id, email: buyer.email });

    // Utilisateur ADMIN (autorisé pour POST /deals)
    const adminPasswordHash = await bcrypt.hash(testAdmin.password, 12);
    const admin = await prisma.user.upsert({
      where: { email: testAdmin.email },
      update: { role: UserRole.ADMIN },
      create: {
        email: testAdmin.email,
        passwordHash: adminPasswordHash,
        fullName: testAdmin.fullName,
        role: UserRole.ADMIN,
      },
    });
    adminId = admin.id;
    adminToken = jwt.sign({ sub: admin.id, email: admin.email });

    // Utilisateur SELLER (ni BUYER ni ADMIN, doit rester non autorisé)
    const sellerPasswordHash = await bcrypt.hash(testSeller.password, 12);
    const seller = await prisma.user.upsert({
      where: { email: testSeller.email },
      update: { role: UserRole.SELLER },
      create: {
        email: testSeller.email,
        passwordHash: sellerPasswordHash,
        fullName: testSeller.fullName,
        role: UserRole.SELLER,
      },
    });
    sellerId = seller.id;
    sellerToken = jwt.sign({ sub: seller.id, email: seller.email });
  });

  afterAll(async () => {
    // Nettoie les deals créés par le POST /deals admin (sinon pollution de la
    // base réelle : le endpoint crée un vrai deal à chaque run). On supprime par
    // titre exact — enfants d'abord (Investment n'a pas de cascade sur Deal).
    const leftoverDeals = await prisma.deal.findMany({
      where: { title: 'Test Deal - RolesGuard' },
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
    await prisma.user.delete({ where: { id: buyerId } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: adminId } }).catch(() => undefined);
    await prisma.user
      .delete({ where: { id: sellerId } })
      .catch(() => undefined);
    await app.close();
  });

  describe('POST /deals — accès non authentifié', () => {
    it('retourne 401 Unauthorized sans Bearer token (JwtAuthGuard prioritaire sur RolesGuard)', async () => {
      const res = await request(app.getHttpServer())
        .post('/deals')
        .send(createDealPayload());

      expect(res.status).toBe(401);
    });
  });

  describe('POST /deals — accès authentifié mais rôle non autorisé', () => {
    it('retourne 403 Forbidden pour un utilisateur authentifié avec role=BUYER', async () => {
      const res = await request(app.getHttpServer())
        .post('/deals')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send(createDealPayload());

      expect(res.status).toBe(403);
    });

    it('retourne 403 Forbidden pour un utilisateur authentifié avec role=SELLER', async () => {
      const res = await request(app.getHttpServer())
        .post('/deals')
        .set('Authorization', `Bearer ${sellerToken}`)
        .send(createDealPayload());

      expect(res.status).toBe(403);
    });
  });

  describe('POST /deals — accès authentifié avec rôle autorisé', () => {
    it('autorise un utilisateur authentifié avec role=ADMIN (ni 401 ni 403)', async () => {
      const res = await request(app.getHttpServer())
        .post('/deals')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(createDealPayload());

      // 201 (créé) ou éventuelle erreur métier (ex: 400) mais PAS 401 ni 403
      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(403);
    });
  });
});

describe('RolesGuard (unit) — Réutilisabilité avec plusieurs rôles autorisés', () => {
  /**
   * Test unitaire direct du guard, indépendant de tout endpoint HTTP réel.
   * Choisi plutôt qu'un test e2e sur un endpoint fictif car aucun endpoint
   * du controller actuel n'utilise `@Roles('ADMIN', 'AGENT')` — seul
   * `POST /deals` avec `@Roles('ADMIN')` seul est visé par l'implémentation
   * anticipée. Ce test vérifie que `RolesGuard.canActivate` :
   *  - retourne `true` si `req.user.role` fait partie des rôles déclarés
   *    via `ROLES_KEY` sur le handler/la classe (ex: ADMIN ou AGENT)
   *  - retourne `false` (ou lève une exception) sinon
   * en mockant `Reflector` pour contrôler les métadonnées `@Roles(...)`.
   */

  const buildMockContext = (
    userRole: UserRole | undefined,
  ): ExecutionContext => {
    const req = { user: userRole ? { role: userRole } : undefined };
    return {
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => ({}),
        getNext: () => ({}),
      }),
      getHandler: () => jest.fn(),
      getClass: () => jest.fn(),
      getArgs: () => [],
      getArgByIndex: () => undefined,
      switchToRpc: () => ({ getContext: () => ({}), getData: () => ({}) }),
      switchToWs: () => ({ getClient: () => ({}), getData: () => ({}) }),
      getType: () => 'http',
    } as unknown as ExecutionContext;
  };

  const buildMockReflector = (
    allowedRoles: UserRole[] | undefined,
  ): Reflector => {
    return {
      getAllAndOverride: jest.fn().mockReturnValue(allowedRoles),
      get: jest.fn().mockReturnValue(allowedRoles),
      getAll: jest.fn().mockReturnValue(allowedRoles ? [allowedRoles] : []),
      getAllAndMerge: jest.fn().mockReturnValue(allowedRoles ?? []),
    };
  };

  it('expose une clé de métadonnées ROLES_KEY et un décorateur Roles cohérents avec le style Nest', () => {
    expect(ROLES_KEY).toBeDefined();
    expect(typeof ROLES_KEY).toBe('string');
  });

  it("canActivate retourne true si req.user.role est dans la liste des rôles autorisés (@Roles('ADMIN', 'AGENT'))", () => {
    const reflector = buildMockReflector([UserRole.ADMIN, UserRole.AGENT]);
    const guard = new RolesGuard(reflector);
    const context = buildMockContext(UserRole.AGENT);

    const result = guard.canActivate(context);

    expect(result).toBe(true);
  });

  it('canActivate retourne true pour le second rôle autorisé de la liste (ADMIN)', () => {
    const reflector = buildMockReflector([UserRole.ADMIN, UserRole.AGENT]);
    const guard = new RolesGuard(reflector);
    const context = buildMockContext(UserRole.ADMIN);

    const result = guard.canActivate(context);

    expect(result).toBe(true);
  });

  it("canActivate retourne false (ou lève) si req.user.role n'est pas dans la liste des rôles autorisés", () => {
    const reflector = buildMockReflector([UserRole.ADMIN, UserRole.AGENT]);
    const guard = new RolesGuard(reflector);
    const context = buildMockContext(UserRole.BUYER);

    let result: boolean | undefined;
    let thrown: unknown;
    try {
      result = guard.canActivate(context);
    } catch (err) {
      thrown = err;
    }

    if (thrown) {
      expect(thrown).toBeDefined();
    } else {
      expect(result).toBe(false);
    }
  });

  it("canActivate retourne true si aucun rôle n'est requis par le décorateur (pas de @Roles(...) sur le handler)", () => {
    const reflector = buildMockReflector(undefined);
    const guard = new RolesGuard(reflector);
    const context = buildMockContext(UserRole.BUYER);

    const result = guard.canActivate(context);

    expect(result).toBe(true);
  });
});
