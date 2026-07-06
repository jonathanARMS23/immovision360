import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';

/**
 * Specs E2E — GET /listings/:id/market-analysis (analyse de marché IA, B5)
 * ------------------------------------------------------------------------------
 * Endpoint public. L'estimation est pilotée par l'heuristique sur comparables ;
 * Ollama n'est PAS requis (s'il est injoignable, `estimate.model === 'heuristic'`
 * et la réponse reste complète). Ces tests ne dépendent donc pas d'Ollama.
 *
 * Fixtures : ville "MarketAnalysisVille" isolée pour ne pas polluer/être polluée
 * par d'autres jeux de données. Référence 100 m² à 1 000 000 € (10 000 €/m²),
 * 3 comparables SALE de même surface autour de 10 000 €/m².
 */

jest.setTimeout(60_000);

describe('GET /listings/:id/market-analysis (e2e) — analyse de marché (public)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const CITY = 'MarketAnalysisVille';
  const owner = {
    email: 'market-analysis-owner@immovision.io',
    password: 'Owner123!',
    fullName: 'Market Analysis Owner',
  };

  let ownerId: string;
  let referenceId: string;
  const createdListingIds: string[] = [];

  const createListing = (params: {
    title: string;
    price: number;
    surface: number;
    type?: 'SALE' | 'RENT';
    status?: 'ACTIVE' | 'DRAFT' | 'SOLD';
  }) =>
    prisma.listing.create({
      data: {
        ownerId,
        title: params.title,
        price: new Prisma.Decimal(params.price),
        surfaceM2: new Prisma.Decimal(params.surface),
        rooms: 4,
        bedrooms: 3,
        city: CITY,
        address: '1 rue du Marché',
        type: params.type ?? 'SALE',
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

    const reference = await createListing({
      title: 'Référence 100m² 1M€',
      price: 1_000_000,
      surface: 100,
    });
    referenceId = reference.id;
    createdListingIds.push(reference.id);

    // Comparables SALE de même surface autour de 10 000 €/m²
    for (const [i, price] of [980_000, 1_020_000, 1_000_000].entries()) {
      const c = await createListing({
        title: `Comparable ${i}`,
        price,
        surface: 100,
      });
      createdListingIds.push(c.id);
    }

    // Annonces de location pour dériver le rendement locatif
    const rent = await createListing({
      title: 'Location comparable',
      price: 3_000,
      surface: 100,
      type: 'RENT',
    });
    createdListingIds.push(rent.id);
  });

  afterAll(async () => {
    // onDelete: Cascade sur PriceEstimate → suppression auto des estimations.
    await prisma.listing
      .deleteMany({ where: { id: { in: createdListingIds } } })
      .catch(() => undefined);
    await prisma.user.delete({ where: { id: ownerId } }).catch(() => undefined);
    await app.close();
  });

  it('retourne 200 avec la structure complète de l’analyse', async () => {
    const res = await request(app.getHttpServer()).get(
      `/listings/${referenceId}/market-analysis`,
    );

    expect(res.status).toBe(200);
    const body = res.body;

    expect(body.listingId).toBe(referenceId);
    expect(body.displayedPrice).toBe(1_000_000);
    expect(body.pricePerM2).toBe(10_000);

    // Estimation cohérente : low <= mid <= high
    expect(body.estimate.low).toBeLessThanOrEqual(body.estimate.mid);
    expect(body.estimate.mid).toBeLessThanOrEqual(body.estimate.high);
    expect(body.estimate.confidence).toBeGreaterThan(0);
    // Ollama injoignable dans l'env de test → heuristique pure
    expect(typeof body.estimate.model).toBe('string');

    // 3 comparables max, tous de la même ville
    expect(Array.isArray(body.comparables)).toBe(true);
    expect(body.comparables.length).toBeLessThanOrEqual(3);

    // Quartier
    expect(body.neighborhood.avgPricePerM2).toBeGreaterThan(0);
    expect(typeof body.neighborhood.pricePerM2DeltaPct).toBe('number');

    // Rendement locatif dérivé des annonces RENT (3 000 €/mois)
    expect(body.rentalYield.source).toBe('comparables');
    expect(body.rentalYield.monthlyRentEstimate).toBe(3_000);
    expect(body.rentalYield.grossYieldPct).toBeGreaterThan(0);

    // Délai de vente (défaut si aucun SOLD)
    expect(body.sellingTime.averageDays).toBeGreaterThan(0);

    // Sparkline 12 mois synthétique
    expect(body.priceHistory).toHaveLength(12);
    expect(body.syntheticPriceHistory).toBe(true);
    expect(body.priceHistory[11].price).toBe(body.estimate.mid);
  });

  it('persiste un PriceEstimate en base', async () => {
    await request(app.getHttpServer()).get(
      `/listings/${referenceId}/market-analysis`,
    );

    const estimates = await prisma.priceEstimate.findMany({
      where: { listingId: referenceId },
    });
    expect(estimates.length).toBeGreaterThanOrEqual(1);
  });

  it('est accessible sans token (endpoint public)', async () => {
    const res = await request(app.getHttpServer()).get(
      `/listings/${referenceId}/market-analysis`,
    );
    expect(res.status).not.toBe(401);
    expect(res.status).not.toBe(403);
  });

  it('retourne 404 pour un bien inexistant', async () => {
    const res = await request(app.getHttpServer()).get(
      `/listings/550e8400-e29b-41d4-a716-446655440099/market-analysis`,
    );
    expect(res.status).toBe(404);
  });
});
