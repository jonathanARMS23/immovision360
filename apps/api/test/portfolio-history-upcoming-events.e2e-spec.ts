import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import {
  Prisma,
  DealType,
  DealStatus,
  InvestStatus,
  DealUpdateType,
} from '@prisma/client';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';

/**
 * Specs TDD — GET /investments/portfolio-history & GET /investments/upcoming-events
 * ------------------------------------------------------------------------------
 * Phase RED : ni la route `GET /investments/portfolio-history` ni
 * `GET /investments/upcoming-events` n'existent aujourd'hui dans
 * `InvestmentsController` (seules `GET /investments/my`, `GET
 * /investments/portfolio-summary` et `POST /investments` existent). Cette
 * suite DOIT donc échouer maintenant (404 routing Nest), pas à cause d'un
 * mauvais scénario de test.
 *
 * Hypothèse documentée — statut "actif" d'un investissement :
 * Voir portfolio-summary.e2e-spec.ts : `InvestmentsService.getPortfolioSummary`
 * et `.create()` utilisent la valeur `'ACTIVE'` de l'enum Prisma `InvestStatus`
 * (PENDING, ACTIVE, EXITED, DEFAULTED) pour désigner un investissement actif.
 * `GET /investments/upcoming-events` doit donc restreindre les DealUpdate aux
 * deals où l'investisseur connecté a AU MOINS un Investment avec
 * `status: InvestStatus.ACTIVE`.
 *
 * Décision de tri — portfolio-history : ordre croissant par `createdAt` (ASC).
 * Choisi explicitement pour alimenter un graphe chronologique (évolution du
 * NAV/performance dans le temps, lu de gauche à droite comme un graphe de
 * série temporelle classique) plutôt qu'un flux "dernier en premier".
 *
 * Décision de tri — upcoming-events : ordre croissant par `scheduledAt` (ASC),
 * l'événement le plus proche dans le temps en premier (cas d'usage : agenda /
 * prochaines échéances de l'investisseur).
 */

jest.setTimeout(30_000);

describe('GET /investments/portfolio-history (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;

  const investorA = {
    email: 'portfolio-history-investor-a@immovision.io',
    password: 'Password123!',
    fullName: 'Portfolio History Investor A',
  };
  const investorB = {
    email: 'portfolio-history-investor-b@immovision.io',
    password: 'Password123!',
    fullName: 'Portfolio History Investor B',
  };
  const investorC = {
    email: 'portfolio-history-investor-c@immovision.io',
    password: 'Password123!',
    fullName: 'Portfolio History Investor C (sans snapshot)',
  };

  let investorAId: string;
  let investorBId: string;
  let investorCId: string;
  let investorAToken: string;
  let investorBToken: string;
  let investorCToken: string;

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

  const createSnapshot = async (
    investorId: string,
    values: {
      totalNav: number;
      totalInvested: number;
      totalIrr: number;
      performance: number;
    },
    createdAt: Date,
  ) =>
    prisma.portfolioSnapshot.create({
      data: {
        investorId,
        totalNav: new Prisma.Decimal(values.totalNav),
        totalInvested: new Prisma.Decimal(values.totalInvested),
        totalIrr: new Prisma.Decimal(values.totalIrr),
        performance: new Prisma.Decimal(values.performance),
        createdAt,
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

    const investorCRecord = await createUser(investorC);
    investorCId = investorCRecord.id;
    investorCToken = jwt.sign({
      sub: investorCRecord.id,
      email: investorCRecord.email,
    });

    // Investisseur A : 3 snapshots créés dans le désordre chronologique pour
    // vérifier le tri ASC par createdAt (pas l'ordre d'insertion).
    const day1 = new Date('2026-01-01T10:00:00.000Z');
    const day2 = new Date('2026-02-01T10:00:00.000Z');
    const day3 = new Date('2026-03-01T10:00:00.000Z');

    await createSnapshot(
      investorAId,
      { totalNav: 80_000, totalInvested: 80_000, totalIrr: 10, performance: 0 },
      day3,
    );
    await createSnapshot(
      investorAId,
      { totalNav: 60_000, totalInvested: 60_000, totalIrr: 9, performance: 0 },
      day1,
    );
    await createSnapshot(
      investorAId,
      {
        totalNav: 70_000,
        totalInvested: 60_000,
        totalIrr: 9.5,
        performance: 16.67,
      },
      day2,
    );

    // Investisseur B : 1 snapshot distinct, pour vérifier l'isolation
    await createSnapshot(
      investorBId,
      {
        totalNav: 200_000,
        totalInvested: 190_000,
        totalIrr: 12,
        performance: 5.26,
      },
      day1,
    );

    // Investisseur C : jamais aucun snapshot déclenché
  });

  afterAll(async () => {
    await prisma.portfolioSnapshot
      .deleteMany({
        where: { investorId: { in: [investorAId, investorBId, investorCId] } },
      })
      .catch(() => undefined);
    await prisma.user
      .delete({ where: { id: investorAId } })
      .catch(() => undefined);
    await prisma.user
      .delete({ where: { id: investorBId } })
      .catch(() => undefined);
    await prisma.user
      .delete({ where: { id: investorCId } })
      .catch(() => undefined);
    await app.close();
  });

  describe('Authentification requise', () => {
    it('retourne 401 Unauthorized sans Bearer token', async () => {
      const res = await request(app.getHttpServer()).get(
        '/investments/portfolio-history',
      );

      expect(res.status).toBe(401);
    });
  });

  describe('Isolation stricte entre investisseurs', () => {
    it("retourne uniquement les PortfolioSnapshot de l'investisseur A (3 lignes, pas celles de B)", async () => {
      const res = await request(app.getHttpServer())
        .get('/investments/portfolio-history')
        .set('Authorization', `Bearer ${investorAToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toHaveLength(3);

      const navs = (res.body as Array<{ totalNav: number | string }>).map((s) =>
        Number(s.totalNav),
      );
      expect(navs).not.toContain(200_000);
    });

    it("retourne uniquement le PortfolioSnapshot de l'investisseur B (1 ligne, pas celles de A)", async () => {
      const res = await request(app.getHttpServer())
        .get('/investments/portfolio-history')
        .set('Authorization', `Bearer ${investorBToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(Number(res.body[0].totalNav)).toBeCloseTo(200_000, 2);
    });
  });

  describe('Tri chronologique croissant (createdAt ASC — graphe chronologique)', () => {
    it("retourne les snapshots de l'investisseur A triés par createdAt croissant (60k, 70k, 80k)", async () => {
      const res = await request(app.getHttpServer())
        .get('/investments/portfolio-history')
        .set('Authorization', `Bearer ${investorAToken}`);

      expect(res.status).toBe(200);
      const navs = (res.body as Array<{ totalNav: number | string }>).map((s) =>
        Number(s.totalNav),
      );
      expect(navs).toEqual([60_000, 70_000, 80_000]);

      const dates = (res.body as Array<{ createdAt: string }>).map((s) =>
        new Date(s.createdAt).getTime(),
      );
      const sortedDates = [...dates].sort((a, b) => a - b);
      expect(dates).toEqual(sortedDates);
    });
  });

  describe('Champs exposés par item', () => {
    it('chaque item contient totalNav, totalInvested, totalIrr, performance, createdAt', async () => {
      const res = await request(app.getHttpServer())
        .get('/investments/portfolio-history')
        .set('Authorization', `Bearer ${investorAToken}`);

      expect(res.status).toBe(200);
      for (const item of res.body as Array<Record<string, unknown>>) {
        expect(item).toHaveProperty('totalNav');
        expect(item).toHaveProperty('totalInvested');
        expect(item).toHaveProperty('totalIrr');
        expect(item).toHaveProperty('performance');
        expect(item).toHaveProperty('createdAt');
      }
    });
  });

  describe('Cas liste vide', () => {
    it("retourne un tableau vide pour un investisseur n'ayant jamais déclenché de snapshot", async () => {
      const res = await request(app.getHttpServer())
        .get('/investments/portfolio-history')
        .set('Authorization', `Bearer ${investorCToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toHaveLength(0);
    });
  });
});

describe('GET /investments/upcoming-events (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;

  const investorActive = {
    email: 'upcoming-events-investor-active@immovision.io',
    password: 'Password123!',
    fullName: 'Upcoming Events Investor Active',
  };
  const investorInactive = {
    email: 'upcoming-events-investor-inactive@immovision.io',
    password: 'Password123!',
    fullName: 'Upcoming Events Investor Inactive',
  };
  const investorNone = {
    email: 'upcoming-events-investor-none@immovision.io',
    password: 'Password123!',
    fullName: 'Upcoming Events Investor None',
  };
  const promoter = {
    email: 'upcoming-events-promoter@immovision.io',
    password: 'Promoter123!',
    fullName: 'Upcoming Events Promoter',
  };

  let investorActiveId: string;
  let investorInactiveId: string;
  let investorNoneId: string;
  let promoterId: string;
  let investorActiveToken: string;
  let investorInactiveToken: string;
  let investorNoneToken: string;

  // Deal où investorActive a un investissement ACTIVE
  let dealActiveId: string;
  // Deal où investorInactive a un investissement PENDING (non actif)
  let dealPendingId: string;
  // Deal où investorInactive a un investissement EXITED (non actif)
  let dealExitedId: string;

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

  const inOneMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const inTwoMonths = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
  const oneMonthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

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

    const investorActiveRecord = await createUser(investorActive);
    investorActiveId = investorActiveRecord.id;
    investorActiveToken = jwt.sign({
      sub: investorActiveRecord.id,
      email: investorActiveRecord.email,
    });

    const investorInactiveRecord = await createUser(investorInactive);
    investorInactiveId = investorInactiveRecord.id;
    investorInactiveToken = jwt.sign({
      sub: investorInactiveRecord.id,
      email: investorInactiveRecord.email,
    });

    const investorNoneRecord = await createUser(investorNone);
    investorNoneId = investorNoneRecord.id;
    investorNoneToken = jwt.sign({
      sub: investorNoneRecord.id,
      email: investorNoneRecord.email,
    });

    const dealActive = await createDeal(
      'Deal Upcoming Events — Active Investment',
    );
    dealActiveId = dealActive.id;
    const dealPending = await createDeal(
      'Deal Upcoming Events — Pending Investment',
    );
    dealPendingId = dealPending.id;
    const dealExited = await createDeal(
      'Deal Upcoming Events — Exited Investment',
    );
    dealExitedId = dealExited.id;

    // investorActive a un investissement ACTIVE sur dealActive
    await prisma.investment.create({
      data: {
        investorId: investorActiveId,
        dealId: dealActiveId,
        amount: new Prisma.Decimal(50_000),
        status: InvestStatus.ACTIVE,
      },
    });

    // investorInactive a un investissement PENDING sur dealPending
    await prisma.investment.create({
      data: {
        investorId: investorInactiveId,
        dealId: dealPendingId,
        amount: new Prisma.Decimal(20_000),
        status: InvestStatus.PENDING,
      },
    });

    // investorInactive a également un investissement EXITED sur dealExited
    await prisma.investment.create({
      data: {
        investorId: investorInactiveId,
        dealId: dealExitedId,
        amount: new Prisma.Decimal(20_000),
        status: InvestStatus.EXITED,
      },
    });

    // DealUpdates sur dealActive : 2 futurs (dans le désordre) + 1 passé + 1 sans scheduledAt
    await prisma.dealUpdate.create({
      data: {
        dealId: dealActiveId,
        title: 'AG des porteurs de parts',
        content: 'Convocation assemblée générale',
        type: DealUpdateType.SHAREHOLDERS_MEETING,
        scheduledAt: inTwoMonths,
      },
    });
    await prisma.dealUpdate.create({
      data: {
        dealId: dealActiveId,
        title: 'Appel de fonds T2',
        content: 'Prochain appel de fonds',
        type: DealUpdateType.CALL_OF_FUNDS,
        scheduledAt: inOneMonth,
      },
    });
    await prisma.dealUpdate.create({
      data: {
        dealId: dealActiveId,
        title: 'Distribution passée',
        content: 'Distribution déjà versée',
        type: DealUpdateType.DISTRIBUTION,
        scheduledAt: oneMonthAgo,
      },
    });
    await prisma.dealUpdate.create({
      data: {
        dealId: dealActiveId,
        title: 'Rapport sans date planifiée',
        content: 'Update sans scheduledAt',
        type: DealUpdateType.REPORT,
        scheduledAt: null,
      },
    });

    // DealUpdate futur sur dealPending (investissement non actif) — doit être exclu
    await prisma.dealUpdate.create({
      data: {
        dealId: dealPendingId,
        title: 'Appel de fonds — deal non actif pour cet investisseur',
        content: 'Ne doit pas apparaître (statut PENDING)',
        type: DealUpdateType.CALL_OF_FUNDS,
        scheduledAt: inOneMonth,
      },
    });

    // DealUpdate futur sur dealExited (investissement non actif) — doit être exclu
    await prisma.dealUpdate.create({
      data: {
        dealId: dealExitedId,
        title: 'AG — deal exited pour cet investisseur',
        content: 'Ne doit pas apparaître (statut EXITED)',
        type: DealUpdateType.SHAREHOLDERS_MEETING,
        scheduledAt: inTwoMonths,
      },
    });
  });

  afterAll(async () => {
    await prisma.dealUpdate
      .deleteMany({
        where: { dealId: { in: [dealActiveId, dealPendingId, dealExitedId] } },
      })
      .catch(() => undefined);
    await prisma.investment
      .deleteMany({
        where: {
          investorId: {
            in: [investorActiveId, investorInactiveId, investorNoneId],
          },
        },
      })
      .catch(() => undefined);
    await prisma.deal
      .deleteMany({
        where: { id: { in: [dealActiveId, dealPendingId, dealExitedId] } },
      })
      .catch(() => undefined);
    await prisma.user
      .delete({ where: { id: investorActiveId } })
      .catch(() => undefined);
    await prisma.user
      .delete({ where: { id: investorInactiveId } })
      .catch(() => undefined);
    await prisma.user
      .delete({ where: { id: investorNoneId } })
      .catch(() => undefined);
    await prisma.user
      .delete({ where: { id: promoterId } })
      .catch(() => undefined);
    await app.close();
  });

  describe('Authentification requise', () => {
    it('retourne 401 Unauthorized sans Bearer token', async () => {
      const res = await request(app.getHttpServer()).get(
        '/investments/upcoming-events',
      );

      expect(res.status).toBe(401);
    });
  });

  describe('Filtrage par investissement actif (InvestStatus.ACTIVE) et par date future', () => {
    it('retourne les 2 DealUpdate futurs du deal actif, triés par scheduledAt croissant', async () => {
      const res = await request(app.getHttpServer())
        .get('/investments/upcoming-events')
        .set('Authorization', `Bearer ${investorActiveToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toHaveLength(2);

      const titles = (res.body as Array<{ title: string }>).map((e) => e.title);
      expect(titles).toEqual(['Appel de fonds T2', 'AG des porteurs de parts']);

      const scheduledDates = (res.body as Array<{ scheduledAt: string }>).map(
        (e) => new Date(e.scheduledAt).getTime(),
      );
      const sorted = [...scheduledDates].sort((a, b) => a - b);
      expect(scheduledDates).toEqual(sorted);
    });

    it('exclut les DealUpdate avec scheduledAt dans le passé', async () => {
      const res = await request(app.getHttpServer())
        .get('/investments/upcoming-events')
        .set('Authorization', `Bearer ${investorActiveToken}`);

      expect(res.status).toBe(200);
      const titles = (res.body as Array<{ title: string }>).map((e) => e.title);
      expect(titles).not.toContain('Distribution passée');
    });

    it('exclut les DealUpdate avec scheduledAt null', async () => {
      const res = await request(app.getHttpServer())
        .get('/investments/upcoming-events')
        .set('Authorization', `Bearer ${investorActiveToken}`);

      expect(res.status).toBe(200);
      const titles = (res.body as Array<{ title: string }>).map((e) => e.title);
      expect(titles).not.toContain('Rapport sans date planifiée');
    });

    it("exclut les deals où l'investisseur n'a qu'un investissement PENDING ou EXITED (pas ACTIVE)", async () => {
      const res = await request(app.getHttpServer())
        .get('/investments/upcoming-events')
        .set('Authorization', `Bearer ${investorInactiveToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toHaveLength(0);
    });

    it('retourne un tableau vide pour un investisseur sans aucun investissement', async () => {
      const res = await request(app.getHttpServer())
        .get('/investments/upcoming-events')
        .set('Authorization', `Bearer ${investorNoneToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toHaveLength(0);
    });
  });

  describe('Isolation stricte entre investisseurs', () => {
    it("les événements de l'investisseur actif ne fuitent pas vers l'investisseur inactif/none", async () => {
      const resInactive = await request(app.getHttpServer())
        .get('/investments/upcoming-events')
        .set('Authorization', `Bearer ${investorInactiveToken}`);
      const resNone = await request(app.getHttpServer())
        .get('/investments/upcoming-events')
        .set('Authorization', `Bearer ${investorNoneToken}`);

      const titlesInactive = (resInactive.body as Array<{ title: string }>).map(
        (e) => e.title,
      );
      const titlesNone = (resNone.body as Array<{ title: string }>).map(
        (e) => e.title,
      );

      expect(titlesInactive).not.toContain('Appel de fonds T2');
      expect(titlesInactive).not.toContain('AG des porteurs de parts');
      expect(titlesNone).not.toContain('Appel de fonds T2');
      expect(titlesNone).not.toContain('AG des porteurs de parts');
    });
  });
});
