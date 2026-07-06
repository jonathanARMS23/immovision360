import { Test, TestingModule } from '@nestjs/testing';
import { ListingType } from '@prisma/client';
import { SearchService } from './search.service';
import { PrismaService } from '../prisma/prisma.service';
import { NlpSearchService, ParsedSearchQuery } from '../ai/nlp-search.service';

/**
 * Specs unitaires B2 — intégration parsing → where structuré.
 * Prisma et NlpSearchService sont mockés : on vérifie le `where` construit,
 * et le fallback substring quand aucun signal structuré n'est détecté.
 */
describe('SearchService', () => {
  let service: SearchService;

  const prismaMock = {
    listing: { findMany: jest.fn() },
    deal: { findMany: jest.fn() },
  };
  const nlpMock = { parse: jest.fn() };

  const emptyParsed: ParsedSearchQuery = {
    features: [],
    freeText: '',
    source: 'heuristic',
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        SearchService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: NlpSearchService, useValue: nlpMock },
      ],
    }).compile();
    service = moduleRef.get(SearchService);
    prismaMock.listing.findMany.mockResolvedValue([]);
    prismaMock.deal.findMany.mockResolvedValue([]);
  });

  it('retourne un résultat vide sans requête DB pour q vide', async () => {
    const res = await service.search('  ');
    expect(res.total).toBe(0);
    expect(prismaMock.listing.findMany).not.toHaveBeenCalled();
    expect(nlpMock.parse).not.toHaveBeenCalled();
  });

  it('construit un where structuré (ville, pièces, prix, type, features)', async () => {
    nlpMock.parse.mockResolvedValue({
      city: 'Paris',
      rooms: 3,
      priceMax: 500_000,
      type: ListingType.SALE,
      features: ['terrace'],
      freeText: '',
      source: 'heuristic',
    } satisfies ParsedSearchQuery);

    await service.search('3 pièces Paris terrasse < 500k vente');

    const where = prismaMock.listing.findMany.mock.calls[0][0].where;
    expect(where.city).toEqual({ contains: 'Paris', mode: 'insensitive' });
    expect(where.rooms).toEqual({ gte: 3 });
    expect(where.type).toBe(ListingType.SALE);
    expect(String(where.price.lte)).toBe('500000');
    expect(where.AND).toEqual(
      expect.arrayContaining([
        { features: { path: ['terrace'], equals: true } },
      ]),
    );
    expect(where.status).toEqual({ not: 'DRAFT' });
  });

  it('gère priceMin et postalCode', async () => {
    nlpMock.parse.mockResolvedValue({
      priceMin: 300_000,
      postalCode: '75011',
      features: [],
      freeText: '',
      source: 'heuristic',
    } satisfies ParsedSearchQuery);

    await service.search('à partir de 300k 75011');

    const where = prismaMock.listing.findMany.mock.calls[0][0].where;
    expect(String(where.price.gte)).toBe('300000');
    // le code postal alimente un OR substring
    const orGroup = where.AND.find((c: { OR?: unknown }) => c.OR);
    expect(JSON.stringify(orGroup)).toContain('75011');
  });

  it('retombe sur la recherche substring si aucun signal structuré', async () => {
    nlpMock.parse.mockResolvedValue(emptyParsed);

    await service.search('penthouse lumineux');

    const where = prismaMock.listing.findMany.mock.calls[0][0].where;
    // pas de filtres structurés → OR substring sur plusieurs colonnes
    expect(Array.isArray(where.OR)).toBe(true);
    expect(where.city).toBeUndefined();
    expect(where.rooms).toBeUndefined();
    expect(JSON.stringify(where.OR)).toContain('penthouse');
  });

  it('parseQuery délègue au parser NLP', async () => {
    nlpMock.parse.mockResolvedValue(emptyParsed);
    await service.parseQuery('studio Lyon');
    expect(nlpMock.parse).toHaveBeenCalledWith('studio Lyon');
  });
});
