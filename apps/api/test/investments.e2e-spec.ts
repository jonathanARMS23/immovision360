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
 * Specs TDD — POST /investments : validation métier (RED attendu)
 * ------------------------------------------------------------------------------
 * Phase RED : `InvestmentsController.create` (src/investments/investments.controller.ts)
 * n'applique aujourd'hui QUE `@UseGuards(JwtAuthGuard)` au niveau du controller —
 * aucun `@Roles(UserRole.PE_INVESTOR)` + `RolesGuard`. `InvestmentsService.create`
 * (src/investments/investments.service.ts) vérifie uniquement que le deal existe
 * (`NotFoundException` si absent) puis crée l'investissement sans jamais contrôler :
 *   - le rôle de l'utilisateur (PE_INVESTOR requis),
 *   - le montant minimum (`amount >= 10000`, règle métier ticket PE),
 *   - le statut du deal ciblé (`DealStatus.OPEN` requis),
 * et `dto.dealId`/`dto.amount` sont acceptés tels quels sans dérivation
 * exclusive de `investorId` depuis le JWT pour la sécurité applicative (en
 * réalité le service ignore déjà `dto.investorId` puisqu'il n'existe pas sur
 * le DTO, mais rien n'empêche aujourd'hui qu'une évolution future du DTO
 * n'introduise une régression — ce test fige donc explicitement l'exigence).
 *
 * Ces comportements DOIVENT donc échouer tant que la validation métier
 * n'est pas implémentée côté src/investments/* (aucune modification
 * apportée ici à src/, uniquement ce fichier de test).
 *
 * Rappel enum Prisma DealStatus (schema.prisma ~L113) :
 *   DRAFT, OPEN, LAST_TICKETS, FUNDED, CLOSED, EXITED
 * Rappel enum Prisma UserRole (schema.prisma ~L16) :
 *   BUYER, SELLER, AGENT, PROMOTER, PE_INVESTOR, ADMIN
 *
 * Choix du code HTTP pour "deal non OPEN" — 409 Conflict :
 * Un précédent existe dans le codebase pour un état de ressource incompatible
 * avec l'opération demandée : `listings.service.ts` lève
 * `throw new ConflictException('Bien déjà sauvegardé')` (déjà sauvegardé =
 * état de la ressource incompatible avec un nouvel ajout). Un deal dont le
 * statut n'est pas OPEN (ex: CLOSED, FUNDED) est structurellement analogue :
 * la ressource existe et est valide, mais son état actuel est incompatible
 * avec la création d'un nouvel investissement → 409 Conflict est donc retenu
 * ici plutôt que 400 Bad Request (qui est réservé aux erreurs de validation
 * de la requête elle-même, ex: amount < 10000).
 *
 * Précédent 404 : le service actuel lève déjà `NotFoundException` pour un
 * `dealId` inexistant (comportement réel confirmé en lisant
 * investments.service.ts ligne ~33). Ce n'est donc pas une exigence nouvelle
 * à implémenter mais un comportement à couvrir en non-régression — aucun
 * fichier e2e existant ne teste spécifiquement POST /investments avec un
 * dealId absent, donc pas de doublon.
 */

jest.setTimeout(30_000);

describe('POST /investments (e2e) — validation métier PE (rôle, ticket min, statut deal)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;

  const testInvestor = {
    email: 'investments-create-investor@immovision.io',
    password: 'Password123!',
    fullName: 'Investments Create Investor',
  };
  const testBuyer = {
    email: 'investments-create-buyer@immovision.io',
    password: 'Password123!',
    fullName: 'Investments Create Buyer',
  };
  const testPromoter = {
    email: 'investments-create-promoter@immovision.io',
    password: 'Password123!',
    fullName: 'Investments Create Promoter',
  };
  const otherInvestor = {
    email: 'investments-create-other-investor@immovision.io',
    password: 'Password123!',
    fullName: 'Investments Create Other Investor',
  };

  let investorId: string;
  let buyerId: string;
  let promoterId: string;
  let otherInvestorId: string;

  let investorToken: string;
  let buyerToken: string;

  let openDealId: string;
  let closedDealId: string;
  let nearCapacityDealId: string;
  let highMinTicketDealId: string;

  const nonExistentDealId = '9f8b6e2a-1c3d-4e5f-8a7b-0c1d2e3f4a5b';

  const createdInvestmentIds: string[] = [];

  const baseDealData = {
    type: DealType.RESIDENTIAL,
    targetAmount: new Prisma.Decimal(5_000_000),
    raisedAmount: new Prisma.Decimal(1_000_000),
    minTicket: new Prisma.Decimal(10_000),
    expectedIrr: new Prisma.Decimal(10),
    expectedMoic: new Prisma.Decimal(1.5),
    durationMonths: 36,
    images: [] as string[],
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();

    prisma = moduleFixture.get(PrismaService);
    jwt = moduleFixture.get(JwtService);

    // Promoteur propriétaire des deals de test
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

    // Investisseur PE_INVESTOR valide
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

    // Utilisateur BUYER (rôle non autorisé pour POST /investments)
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

    // Autre investisseur PE_INVESTOR — utilisé uniquement comme "faux" investorId
    // injecté dans le body pour prouver que investorId vient du JWT, pas du body.
    const otherInvestorPasswordHash = await bcrypt.hash(otherInvestor.password, 12);
    const otherInvestorRecord = await prisma.user.upsert({
      where: { email: otherInvestor.email },
      update: { role: UserRole.PE_INVESTOR },
      create: {
        email: otherInvestor.email,
        passwordHash: otherInvestorPasswordHash,
        fullName: otherInvestor.fullName,
        role: UserRole.PE_INVESTOR,
      },
    });
    otherInvestorId = otherInvestorRecord.id;

    // Deal OPEN — cas nominal et cas amount < 10000
    const openDeal = await prisma.deal.create({
      data: {
        ...baseDealData,
        promoterId,
        title: 'Test Deal - POST investments (OPEN)',
        status: DealStatus.OPEN,
      },
    });
    openDealId = openDeal.id;

    // Deal CLOSED — cas "deal non OPEN"
    const closedDeal = await prisma.deal.create({
      data: {
        ...baseDealData,
        promoterId,
        title: 'Test Deal - POST investments (CLOSED)',
        status: DealStatus.CLOSED,
      },
    });
    closedDealId = closedDeal.id;

    // Deal presque entièrement levé — cas overfunding (4 990 000 levés sur
    // une cible de 5 000 000, il ne reste que 10 000 de capacité).
    const nearCapacityDeal = await prisma.deal.create({
      data: {
        ...baseDealData,
        promoterId,
        title: 'Test Deal - POST investments (near capacity)',
        status: DealStatus.OPEN,
        raisedAmount: new Prisma.Decimal(4_990_000),
      },
    });
    nearCapacityDealId = nearCapacityDeal.id;

    // Deal avec un ticket minimum spécifique supérieur au plancher global
    // (10 000€) — pour distinguer la validation DTO (@Min(10000)) de la
    // règle métier par deal (deal.minTicket).
    const highMinTicketDeal = await prisma.deal.create({
      data: {
        ...baseDealData,
        promoterId,
        title: 'Test Deal - POST investments (high minTicket)',
        status: DealStatus.OPEN,
        minTicket: new Prisma.Decimal(50_000),
      },
    });
    highMinTicketDealId = highMinTicketDeal.id;
  });

  afterAll(async () => {
    const allTestDealIds = [openDealId, closedDealId, nearCapacityDealId, highMinTicketDealId];
    if (createdInvestmentIds.length > 0) {
      await prisma.investment.deleteMany({ where: { id: { in: createdInvestmentIds } } }).catch(() => undefined);
    }
    await prisma.investment.deleteMany({ where: { dealId: { in: allTestDealIds } } }).catch(() => undefined);
    await prisma.deal.deleteMany({ where: { id: { in: allTestDealIds } } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: investorId } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: buyerId } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: otherInvestorId } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: promoterId } }).catch(() => undefined);
    await app.close();
  });

  describe('1. Authentification requise', () => {
    it('retourne 401 Unauthorized sans Bearer token', async () => {
      const res = await request(app.getHttpServer())
        .post('/investments')
        .send({ dealId: openDealId, amount: 15_000 });

      expect(res.status).toBe(401);
    });
  });

  describe('2. Rôle requis — PE_INVESTOR uniquement', () => {
    it('retourne 403 Forbidden pour un utilisateur authentifié avec role=BUYER', async () => {
      const res = await request(app.getHttpServer())
        .post('/investments')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ dealId: openDealId, amount: 15_000 });

      expect(res.status).toBe(403);
    });
  });

  describe('3. Ticket minimum PE — 10 000€', () => {
    it('retourne 400 Bad Request si amount < 10000 (PE_INVESTOR valide, deal OPEN)', async () => {
      const res = await request(app.getHttpServer())
        .post('/investments')
        .set('Authorization', `Bearer ${investorToken}`)
        .send({ dealId: openDealId, amount: 5_000 });

      expect(res.status).toBe(400);
    });
  });

  describe('4. Statut du deal — doit être OPEN', () => {
    // 409 Conflict retenu (et non 400) car le deal existe et la requête est
    // syntaxiquement valide : c'est l'ÉTAT de la ressource ciblée (status
    // CLOSED) qui est incompatible avec l'opération de création d'un
    // investissement — précédent direct dans listings.service.ts
    // (ConflictException('Bien déjà sauvegardé') pour un état de ressource
    // incompatible avec l'action demandée).
    it('retourne 409 Conflict si le deal ciblé existe mais son statut n\'est pas OPEN (CLOSED)', async () => {
      const res = await request(app.getHttpServer())
        .post('/investments')
        .set('Authorization', `Bearer ${investorToken}`)
        .send({ dealId: closedDealId, amount: 15_000 });

      expect(res.status).toBe(409);
    });
  });

  describe('5. Deal inexistant', () => {
    it('retourne 404 Not Found si dealId ne correspond à aucun deal existant', async () => {
      const res = await request(app.getHttpServer())
        .post('/investments')
        .set('Authorization', `Bearer ${investorToken}`)
        .send({ dealId: nonExistentDealId, amount: 15_000 });

      expect(res.status).toBe(404);
    });
  });

  describe('7. Capacité du deal — pas de dépassement (overfunding)', () => {
    it("retourne 409 Conflict si le montant dépasse la capacité restante du deal (raisedAmount + amount > targetAmount)", async () => {
      // nearCapacityDeal : raisedAmount=4 990 000, targetAmount=5 000 000 → 10 000 restants.
      const res = await request(app.getHttpServer())
        .post('/investments')
        .set('Authorization', `Bearer ${investorToken}`)
        .send({ dealId: nearCapacityDealId, amount: 15_000 });

      expect(res.status).toBe(409);

      const deal = await prisma.deal.findUnique({ where: { id: nearCapacityDealId } });
      expect(Number(deal?.raisedAmount)).toBe(4_990_000);
    });

    it('accepte un montant qui comble exactement la capacité restante et clôture le deal (raisedAmount == targetAmount => CLOSED)', async () => {
      const res = await request(app.getHttpServer())
        .post('/investments')
        .set('Authorization', `Bearer ${investorToken}`)
        .send({ dealId: nearCapacityDealId, amount: 10_000 });

      expect(res.status).toBe(201);
      const createdId = (res.body as { id?: string }).id;
      if (createdId) createdInvestmentIds.push(createdId);

      const deal = await prisma.deal.findUnique({ where: { id: nearCapacityDealId } });
      expect(Number(deal?.raisedAmount)).toBe(5_000_000);
      expect(deal?.status).toBe(DealStatus.CLOSED);
    });
  });

  describe('8. Ticket minimum spécifique au deal (deal.minTicket > plancher global 10 000€)', () => {
    it('retourne 409 Conflict si amount >= 10000 (plancher DTO OK) mais < deal.minTicket', async () => {
      const res = await request(app.getHttpServer())
        .post('/investments')
        .set('Authorization', `Bearer ${investorToken}`)
        .send({ dealId: highMinTicketDealId, amount: 15_000 });

      expect(res.status).toBe(409);
    });

    it('accepte un montant >= deal.minTicket', async () => {
      const res = await request(app.getHttpServer())
        .post('/investments')
        .set('Authorization', `Bearer ${investorToken}`)
        .send({ dealId: highMinTicketDealId, amount: 50_000 });

      expect(res.status).toBe(201);
      const createdId = (res.body as { id?: string }).id;
      if (createdId) createdInvestmentIds.push(createdId);
    });
  });

  describe('6. Cas nominal — création + investorId dérivé du JWT (pas du body)', () => {
    it('crée un investissement (201) et ignore un investorId différent envoyé dans le body', async () => {
      const res = await request(app.getHttpServer())
        .post('/investments')
        .set('Authorization', `Bearer ${investorToken}`)
        .send({
          dealId: openDealId,
          amount: 15_000,
          // Tentative de spoofing : investorId d'un autre utilisateur dans le body.
          investorId: otherInvestorId,
        });

      expect(res.status).toBe(201);

      const createdId = (res.body as { id?: string }).id;
      expect(typeof createdId).toBe('string');
      if (createdId) {
        createdInvestmentIds.push(createdId);
      }

      // L'investorId doit provenir du token (sub = investorId), jamais du body.
      const bodyInvestorId = (res.body as { investorId?: string }).investorId;
      if (bodyInvestorId !== undefined) {
        expect(bodyInvestorId).toBe(investorId);
        expect(bodyInvestorId).not.toBe(otherInvestorId);
      }

      const investmentInDb = await prisma.investment.findUnique({
        where: { id: createdId },
      });
      expect(investmentInDb).not.toBeNull();
      expect(investmentInDb?.investorId).toBe(investorId);
      expect(investmentInDb?.investorId).not.toBe(otherInvestorId);
      expect(investmentInDb?.dealId).toBe(openDealId);
      expect(Number(investmentInDb?.amount)).toBe(15_000);
    });
  });
});
