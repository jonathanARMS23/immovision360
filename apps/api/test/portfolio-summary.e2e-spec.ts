import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { Prisma, DealType, DealStatus, InvestStatus } from '@prisma/client';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';

/**
 * Specs TDD — GET /investments/portfolio-summary (extension)
 * ------------------------------------------------------------------------------
 * Phase RED : la route `GET /investments/portfolio-summary` EXISTE déjà
 * (InvestmentsController.portfolioSummary / InvestmentsService.getPortfolioSummary)
 * mais son comportement actuel NE couvre PAS :
 *   1. Un champ `totalDistributed` dans la réponse (somme exacte des
 *      `Investment.totalDistributed` de l'investisseur connecté — champ
 *      Decimal ajouté sur `Investment`, default 0, PAS recalculé depuis
 *      amount/nav).
 *   2. La création d'une ligne `PortfolioSnapshot` à CHAQUE appel (effet de
 *      bord d'historisation, pas d'upsert — un insert par appel).
 *
 * Ces deux comportements doivent donc échouer maintenant :
 *  - `totalDistributed` sera `undefined` dans la réponse actuelle.
 *  - Aucune ligne `PortfolioSnapshot` ne sera créée par
 *    `InvestmentsService.getPortfolioSummary` (méthode actuelle ne touche
 *    jamais au modèle `PortfolioSnapshot`).
 *
 * Hypothèse documentée — statut "actif" d'un investissement :
 * Dans `investments.service.ts` (`getPortfolioSummary` existant), `activeDeals`
 * est calculé via `investments.filter((inv) => inv.status === 'ACTIVE')`, et
 * `InvestmentsService.create` positionne `status: 'ACTIVE'` à la création.
 * L'enum Prisma réel est `InvestStatus` (PENDING, ACTIVE, EXITED, DEFAULTED).
 * On retient donc `InvestStatus.ACTIVE` comme unique statut "actif" pour tout
 * le reste de cette suite (et pour upcoming-events.e2e-spec.ts).
 */

jest.setTimeout(30_000);

describe('GET /investments/portfolio-summary (e2e) — extension totalDistributed + snapshot', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;

  const investorA = {
    email: 'portfolio-summary-investor-a@immovision.io',
    password: 'Password123!',
    fullName: 'Portfolio Summary Investor A',
  };
  const investorB = {
    email: 'portfolio-summary-investor-b@immovision.io',
    password: 'Password123!',
    fullName: 'Portfolio Summary Investor B',
  };
  const promoter = {
    email: 'portfolio-summary-promoter@immovision.io',
    password: 'Promoter123!',
    fullName: 'Portfolio Summary Promoter',
  };

  let investorAId: string;
  let investorBId: string;
  let promoterId: string;
  let investorAToken: string;
  let investorBToken: string;

  let dealAId: string;
  let dealA2Id: string;
  let dealBId: string;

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

  const createDeal = async (title: string) =>
    prisma.deal.create({
      data: {
        promoterId,
        title,
        type: DealType.RESIDENTIAL,
        status: DealStatus.OPEN,
        targetAmount: new Prisma.Decimal(5_000_000),
        raisedAmount: new Prisma.Decimal(1_000_000),
        minTicket: new Prisma.Decimal(10_000),
        expectedIrr: new Prisma.Decimal(10),
        expectedMoic: new Prisma.Decimal(1.5),
        durationMonths: 36,
        images: [],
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

    const promoterRecord = await createUser(promoter);
    promoterId = promoterRecord.id;

    const investorARecord = await createUser(investorA);
    investorAId = investorARecord.id;
    investorAToken = jwt.sign({
      sub: investorARecord.id,
      email: investorARecord.email,
    });

    const investorBRecord = await createUser(investorB);
    investorBId = investorBRecord.id;
    investorBToken = jwt.sign({
      sub: investorBRecord.id,
      email: investorBRecord.email,
    });

    const dealA = await createDeal('Deal Portfolio Summary A1');
    dealAId = dealA.id;
    const dealA2 = await createDeal('Deal Portfolio Summary A2');
    dealA2Id = dealA2.id;
    const dealB = await createDeal('Deal Portfolio Summary B1');
    dealBId = dealB.id;

    // Investisseur A : 2 investissements, totalDistributed différents (0 et non-nul)
    await prisma.investment.create({
      data: {
        investorId: investorAId,
        dealId: dealAId,
        amount: new Prisma.Decimal(50_000),
        nav: new Prisma.Decimal(52_000),
        totalDistributed: new Prisma.Decimal(0),
        status: InvestStatus.ACTIVE,
      },
    });
    await prisma.investment.create({
      data: {
        investorId: investorAId,
        dealId: dealA2Id,
        amount: new Prisma.Decimal(30_000),
        nav: new Prisma.Decimal(31_500),
        totalDistributed: new Prisma.Decimal(2_500.75),
        status: InvestStatus.ACTIVE,
      },
    });

    // Investisseur B : 1 investissement avec un totalDistributed bien distinct
    await prisma.investment.create({
      data: {
        investorId: investorBId,
        dealId: dealBId,
        amount: new Prisma.Decimal(100_000),
        nav: new Prisma.Decimal(99_000),
        totalDistributed: new Prisma.Decimal(9_999.99),
        status: InvestStatus.ACTIVE,
      },
    });
  });

  afterAll(async () => {
    await prisma.portfolioSnapshot
      .deleteMany({ where: { investorId: { in: [investorAId, investorBId] } } })
      .catch(() => undefined);
    await prisma.investment
      .deleteMany({ where: { investorId: { in: [investorAId, investorBId] } } })
      .catch(() => undefined);
    await prisma.deal
      .deleteMany({ where: { id: { in: [dealAId, dealA2Id, dealBId] } } })
      .catch(() => undefined);
    await prisma.user
      .delete({ where: { id: investorAId } })
      .catch(() => undefined);
    await prisma.user
      .delete({ where: { id: investorBId } })
      .catch(() => undefined);
    await prisma.user
      .delete({ where: { id: promoterId } })
      .catch(() => undefined);
    await app.close();
  });

  describe('Authentification requise', () => {
    it('retourne 401 Unauthorized sans Bearer token', async () => {
      const res = await request(app.getHttpServer()).get(
        '/investments/portfolio-summary',
      );

      expect(res.status).toBe(401);
    });
  });

  describe('Champ totalDistributed — somme exacte, non recalculée', () => {
    it("retourne totalDistributed = somme exacte des Investment.totalDistributed de l'investisseur A (0 + 2500.75)", async () => {
      const res = await request(app.getHttpServer())
        .get('/investments/portfolio-summary')
        .set('Authorization', `Bearer ${investorAToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('totalDistributed');
      expect(Number(res.body.totalDistributed)).toBeCloseTo(2_500.75, 2);
    });

    it("retourne totalDistributed = 9999.99 pour l'investisseur B (isolation des montants)", async () => {
      const res = await request(app.getHttpServer())
        .get('/investments/portfolio-summary')
        .set('Authorization', `Bearer ${investorBToken}`);

      expect(res.status).toBe(200);
      expect(Number(res.body.totalDistributed)).toBeCloseTo(9_999.99, 2);
    });
  });

  describe('Isolation stricte entre investisseurs', () => {
    it("la réponse de l'investisseur A ne contient aucune donnée de l'investisseur B", async () => {
      const resA = await request(app.getHttpServer())
        .get('/investments/portfolio-summary')
        .set('Authorization', `Bearer ${investorAToken}`);

      expect(resA.status).toBe(200);
      // totalInvested de A = 50000 + 30000 = 80000, ne doit pas inclure les 100000 de B
      expect(Number(resA.body.totalInvested)).toBeCloseTo(80_000, 2);
      expect(Number(resA.body.totalDistributed)).not.toBeCloseTo(9_999.99, 2);
    });

    it("la réponse de l'investisseur B ne contient aucune donnée de l'investisseur A", async () => {
      const resB = await request(app.getHttpServer())
        .get('/investments/portfolio-summary')
        .set('Authorization', `Bearer ${investorBToken}`);

      expect(resB.status).toBe(200);
      expect(Number(resB.body.totalInvested)).toBeCloseTo(100_000, 2);
      expect(Number(resB.body.totalDistributed)).not.toBeCloseTo(2_500.75, 2);
    });
  });

  describe("Effet de bord — création d'un PortfolioSnapshot à chaque appel", () => {
    it('crée exactement 1 nouveau PortfolioSnapshot pour investorA après 1 appel (pas upsert)', async () => {
      // Ne pas supposer un compteur à 0 : les describe précédents de ce
      // fichier appellent déjà GET /portfolio-summary pour investorA, et
      // chaque appel doit insérer un snapshot (exigence testée ici même).
      // On vérifie donc un delta de +1, pas une valeur absolue.
      const before = await prisma.portfolioSnapshot.count({
        where: { investorId: investorAId },
      });

      const res = await request(app.getHttpServer())
        .get('/investments/portfolio-summary')
        .set('Authorization', `Bearer ${investorAToken}`);

      expect(res.status).toBe(200);

      const after = await prisma.portfolioSnapshot.count({
        where: { investorId: investorAId },
      });
      expect(after).toBe(before + 1);

      const snapshot = await prisma.portfolioSnapshot.findFirst({
        where: { investorId: investorAId },
      });
      expect(snapshot).not.toBeNull();
      expect(Number(snapshot?.totalNav)).toBeCloseTo(
        Number(res.body.totalNav),
        2,
      );
      expect(Number(snapshot?.totalInvested)).toBeCloseTo(
        Number(res.body.totalInvested),
        2,
      );
      expect(Number(snapshot?.totalIrr)).toBeCloseTo(
        Number(res.body.totalIRR ?? res.body.totalIrr),
        2,
      );
      expect(Number(snapshot?.performance)).toBeCloseTo(
        Number(res.body.performance),
        2,
      );
    });

    it('crée une 2e ligne PortfolioSnapshot (total 2) après un 2e appel successif — pas de mise à jour de la première', async () => {
      await request(app.getHttpServer())
        .get('/investments/portfolio-summary')
        .set('Authorization', `Bearer ${investorAToken}`);

      const afterFirst = await prisma.portfolioSnapshot.count({
        where: { investorId: investorAId },
      });

      await request(app.getHttpServer())
        .get('/investments/portfolio-summary')
        .set('Authorization', `Bearer ${investorAToken}`);

      const afterSecond = await prisma.portfolioSnapshot.count({
        where: { investorId: investorAId },
      });

      expect(afterSecond).toBe(afterFirst + 1);
    });

    it("un appel par l'investisseur B ne crée pas de snapshot pour l'investisseur A", async () => {
      const beforeA = await prisma.portfolioSnapshot.count({
        where: { investorId: investorAId },
      });

      await request(app.getHttpServer())
        .get('/investments/portfolio-summary')
        .set('Authorization', `Bearer ${investorBToken}`);

      const afterA = await prisma.portfolioSnapshot.count({
        where: { investorId: investorAId },
      });

      expect(afterA).toBe(beforeA);
    });
  });
});
