import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { ListingStatus, ListingType } from '@prisma/client';
import { MarketAnalysisService } from './market-analysis.service';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from './ai.service';

/**
 * Specs unitaires B5 — analyse de marché IA.
 * PrismaService et AiService (Ollama) sont mockés : l'estimation reste
 * pilotée par l'heuristique, on vérifie le fallback quand Ollama est down.
 */
describe('MarketAnalysisService', () => {
  let service: MarketAnalysisService;

  const prismaMock = {
    listing: { findUnique: jest.fn(), findMany: jest.fn() },
    priceEstimate: { create: jest.fn() },
  };
  const aiMock = { chat: jest.fn() };

  const REF_ID = 'ref-1';

  const makeListing = (over: Partial<Record<string, unknown>> = {}) => ({
    id: REF_ID,
    ownerId: 'owner-1',
    title: 'Appartement Test',
    description: null,
    price: 1_000_000,
    surfaceM2: 100,
    rooms: 4,
    bedrooms: 3,
    bathrooms: 2,
    floor: 3,
    totalFloors: 6,
    dpe: 'C',
    type: ListingType.SALE,
    status: ListingStatus.ACTIVE,
    address: null,
    city: 'Paris',
    district: '16e',
    country: 'FR',
    lat: null,
    lng: null,
    aiScore: null,
    priceEstimate: null,
    yearBuilt: null,
    yearRenovated: null,
    features: {},
    images: [],
    badge: null,
    viewCount: 0,
    saveCount: 0,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...over,
  });

  const comparable = (id: string, price: number, surface: number) =>
    makeListing({ id, price, surfaceM2: surface, title: `Comp ${id}` });

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        MarketAnalysisService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: AiService, useValue: aiMock },
      ],
    }).compile();
    service = moduleRef.get(MarketAnalysisService);
    prismaMock.priceEstimate.create.mockResolvedValue({ id: 'pe-1' });
    // Par défaut : Ollama down.
    aiMock.chat.mockRejectedValue(new Error('ARIA_UNAVAILABLE'));
  });

  it('lève NotFound si le bien n’existe pas', async () => {
    prismaMock.listing.findUnique.mockResolvedValue(null);
    await expect(service.analyze('nope')).rejects.toThrow(NotFoundException);
  });

  describe('avec comparables et Ollama down (fallback heuristique)', () => {
    beforeEach(() => {
      prismaMock.listing.findUnique.mockResolvedValue(makeListing());
      // findMany appelé plusieurs fois (comparables, quartier, RENT, SOLD).
      prismaMock.listing.findMany.mockImplementation(
        (args: { where?: Record<string, unknown> }) => {
          const where = args.where ?? {};
          if (where.type === ListingType.RENT) return Promise.resolve([]);
          if (where.status === ListingStatus.SOLD) return Promise.resolve([]);
          // comparables + quartier : 3 biens autour de 10 000 €/m²
          return Promise.resolve([
            comparable('c1', 980_000, 100), // 9 800 €/m²
            comparable('c2', 1_020_000, 100), // 10 200 €/m²
            comparable('c3', 1_000_000, 100), // 10 000 €/m²
          ]);
        },
      );
    });

    it('retourne une estimation heuristique cohérente', async () => {
      const res = await service.analyze(REF_ID);
      expect(res.estimate.model).toBe('heuristic');
      expect(res.estimate.mid).toBeGreaterThanOrEqual(res.estimate.low);
      expect(res.estimate.mid).toBeLessThanOrEqual(res.estimate.high);
      // médiane prix/m² = 10 000 × 100 m² = 1 000 000
      expect(res.estimate.mid).toBe(1_000_000);
      expect(res.estimate.confidence).toBeGreaterThan(0);
      expect(res.estimate.confidence).toBeLessThanOrEqual(0.85);
    });

    it('retourne exactement 3 comparables triés par proximité prix/m²', async () => {
      const res = await service.analyze(REF_ID);
      expect(res.comparables).toHaveLength(3);
      expect(res.comparables[0].id).toBe('c3'); // 0 % d'écart en premier
    });

    it('calcule prix/m² de référence et écart quartier', async () => {
      const res = await service.analyze(REF_ID);
      expect(res.pricePerM2).toBe(10_000);
      expect(res.neighborhood.avgPricePerM2).toBe(10_000);
      expect(res.neighborhood.pricePerM2DeltaPct).toBe(0);
    });

    it('rendement locatif par défaut si aucune annonce RENT', async () => {
      const res = await service.analyze(REF_ID);
      expect(res.rentalYield.source).toBe('default');
      expect(res.rentalYield.grossYieldPct).toBeCloseTo(3.5, 1);
    });

    it('délai de vente par défaut si aucun SOLD', async () => {
      const res = await service.analyze(REF_ID);
      expect(res.sellingTime.source).toBe('default');
      expect(res.sellingTime.averageDays).toBe(75);
    });

    it('sparkline 12 mois synthétique se terminant sur l’estimation', async () => {
      const res = await service.analyze(REF_ID);
      expect(res.priceHistory).toHaveLength(12);
      expect(res.syntheticPriceHistory).toBe(true);
      expect(res.priceHistory[11].price).toBe(res.estimate.mid);
    });

    it('persiste un PriceEstimate', async () => {
      await service.analyze(REF_ID);
      expect(prismaMock.priceEstimate.create).toHaveBeenCalledTimes(1);
      const arg = prismaMock.priceEstimate.create.mock.calls[0][0];
      expect(arg.data.listingId).toBe(REF_ID);
      expect(arg.data.model).toBe('heuristic');
    });
  });

  describe('ajustement Ollama borné', () => {
    beforeEach(() => {
      prismaMock.listing.findUnique.mockResolvedValue(makeListing());
      prismaMock.listing.findMany.mockImplementation(
        (args: { where?: Record<string, unknown> }) => {
          const where = args.where ?? {};
          if (where.type === ListingType.RENT) {
            return Promise.resolve([comparable('r1', 3_000, 100)]); // 30 €/m²/mois
          }
          if (where.status === ListingStatus.SOLD) {
            return Promise.resolve([
              {
                createdAt: new Date('2026-01-01T00:00:00Z'),
                updatedAt: new Date('2026-03-02T00:00:00Z'), // ~60 j
              },
            ]);
          }
          return Promise.resolve([
            comparable('c1', 980_000, 100),
            comparable('c2', 1_020_000, 100),
          ]);
        },
      );
    });

    it('clampe une estimation Ollama hors fourchette', async () => {
      aiMock.chat.mockResolvedValue({ response: '5000000 €' }); // hors [low, high]
      const res = await service.analyze(REF_ID);
      expect(res.estimate.model).toContain('+heuristic');
      expect(res.estimate.mid).toBe(res.estimate.high); // clampé au plafond
    });

    it('rendement dérivé des annonces RENT', async () => {
      const res = await service.analyze(REF_ID);
      expect(res.rentalYield.source).toBe('comparables');
      expect(res.rentalYield.monthlyRentEstimate).toBe(3_000);
    });

    it('délai de vente dérivé des SOLD de la ville', async () => {
      const res = await service.analyze(REF_ID);
      expect(res.sellingTime.source).toBe('city_sold');
      expect(res.sellingTime.averageDays).toBe(60);
    });
  });

  describe('sans comparable', () => {
    beforeEach(() => {
      prismaMock.listing.findUnique.mockResolvedValue(makeListing());
      prismaMock.listing.findMany.mockResolvedValue([]);
    });

    it('ancre l’estimation sur le prix affiché', async () => {
      const res = await service.analyze(REF_ID);
      expect(res.comparables).toHaveLength(0);
      expect(res.estimate.mid).toBe(1_000_000);
      expect(res.estimate.low).toBeLessThan(1_000_000);
      expect(res.estimate.high).toBeGreaterThan(1_000_000);
    });
  });

  describe('estimateAdHoc (E1) — Ollama down', () => {
    it('estime depuis les comparables (médiane prix/m² × surface)', async () => {
      prismaMock.listing.findMany.mockImplementation(
        (args: { where?: Record<string, unknown> }) => {
          const where = args.where ?? {};
          // 1er appel = neighborhoodStats (pas de filtre surface), 2e = comparables
          if (where.surfaceM2) {
            return Promise.resolve([
              comparable('c1', 980_000, 100),
              comparable('c2', 1_020_000, 100),
              comparable('c3', 1_000_000, 100),
            ]);
          }
          return Promise.resolve([comparable('n1', 1_000_000, 100)]);
        },
      );

      const res = await service.estimateAdHoc({
        city: 'Paris',
        type: ListingType.SALE,
        surface: 100,
      });

      expect(res.basedOn).toBe('comparables');
      expect(res.comparablesCount).toBe(3);
      expect(res.estimate.mid).toBe(1_000_000); // 10 000 €/m² × 100
      expect(res.estimate.low).toBeLessThanOrEqual(res.estimate.mid);
      expect(res.disclaimer).toContain('indicative');
      expect(res.condition).toBe('GOOD');
      expect(res.conditionFactor).toBe(1.0);
    });

    it('applique le facteur d’état (TO_RENOVATE = 0.85)', async () => {
      prismaMock.listing.findMany.mockImplementation(
        (args: { where?: Record<string, unknown> }) => {
          const where = args.where ?? {};
          if (where.surfaceM2) {
            return Promise.resolve([comparable('c1', 1_000_000, 100)]);
          }
          return Promise.resolve([comparable('n1', 1_000_000, 100)]);
        },
      );

      const good = await service.estimateAdHoc({
        city: 'Paris',
        type: ListingType.SALE,
        surface: 100,
      });
      const bad = await service.estimateAdHoc({
        city: 'Paris',
        type: ListingType.SALE,
        surface: 100,

        condition: 'TO_RENOVATE' as any,
      });
      expect(bad.conditionFactor).toBe(0.85);
      expect(bad.estimate.mid).toBe(Math.round(good.estimate.mid * 0.85));
    });

    it('retombe sur la moyenne quartier si aucun comparable de surface', async () => {
      prismaMock.listing.findMany.mockImplementation(
        (args: { where?: Record<string, unknown> }) => {
          const where = args.where ?? {};
          if (where.surfaceM2) return Promise.resolve([]); // pas de comparable surface
          return Promise.resolve([comparable('n1', 1_200_000, 100)]); // quartier 12 000 €/m²
        },
      );

      const res = await service.estimateAdHoc({
        city: 'Lyon',
        type: ListingType.SALE,
        surface: 100,
      });
      expect(res.basedOn).toBe('neighborhood');
      expect(res.estimate.mid).toBe(1_200_000);
    });

    it('signale des données insuffisantes si rien en base', async () => {
      prismaMock.listing.findMany.mockResolvedValue([]);
      const res = await service.estimateAdHoc({
        city: 'Nulle-Part',
        type: ListingType.SALE,
        surface: 100,
      });
      expect(res.basedOn).toBe('insufficient');
      expect(res.estimate.confidence).toBeLessThanOrEqual(0.3);
    });
  });
});
