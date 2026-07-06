import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NlpSearchService, ParsedSearchQuery } from '../ai/nlp-search.service';

@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly nlp: NlpSearchService,
  ) {}

  async search(q: string) {
    if (!q || q.trim().length === 0) {
      return {
        listings: [],
        deals: [],
        query: q,
        total: 0,
        filters: { features: [], freeText: '', source: 'heuristic' as const },
      };
    }

    // Parsing NLP → filtres structurés (Ollama + fallback heuristique, B2).
    const filters = await this.nlp.parse(q);

    const listingWhere = this.buildListingWhere(q, filters);

    // Les deals n'ont pas de champs ville/pièces : on conserve la recherche
    // substring historique sur titre/description (aucune régression).
    const terms = this.tokenize(q);
    const dealWhere: Prisma.DealWhereInput = {
      OR: terms.flatMap((term) => [
        { title: { contains: term, mode: 'insensitive' as const } },
        { description: { contains: term, mode: 'insensitive' as const } },
      ]),
    };

    const [listings, deals] = await Promise.all([
      this.prisma.listing.findMany({
        where: listingWhere,
        take: 20,
        orderBy: { aiScore: 'desc' },
      }),
      this.prisma.deal.findMany({
        where: dealWhere,
        take: 10,
        orderBy: { aiDealScore: 'desc' },
      }),
    ]);

    return {
      listings,
      deals,
      query: q,
      total: listings.length + deals.length,
      filters,
    };
  }

  /** Exposé pour le frontend (chips de filtres) : parsing seul, sans requête DB. */
  async parseQuery(q: string): Promise<ParsedSearchQuery> {
    return this.nlp.parse(q ?? '');
  }

  // ── Construction du where listings ──────────────────────────────────────────
  private buildListingWhere(
    q: string,
    filters: ParsedSearchQuery,
  ): Prisma.ListingWhereInput {
    const hasStructured =
      filters.city !== undefined ||
      filters.rooms !== undefined ||
      filters.priceMax !== undefined ||
      filters.priceMin !== undefined ||
      filters.surfaceMin !== undefined ||
      filters.type !== undefined ||
      filters.postalCode !== undefined ||
      filters.features.length > 0;

    // Aucun signal structuré → comportement substring historique (zéro régression).
    if (!hasStructured) {
      const terms = this.tokenize(q);
      return {
        status: { not: 'DRAFT' },
        OR: terms.flatMap((term) => [
          { title: { contains: term, mode: 'insensitive' as const } },
          { description: { contains: term, mode: 'insensitive' as const } },
          { city: { contains: term, mode: 'insensitive' as const } },
          { district: { contains: term, mode: 'insensitive' as const } },
          { badge: { contains: term, mode: 'insensitive' as const } },
        ]),
      };
    }

    const where: Prisma.ListingWhereInput = { status: { not: 'DRAFT' } };
    const and: Prisma.ListingWhereInput[] = [];

    if (filters.city) {
      where.city = { contains: filters.city, mode: 'insensitive' };
    }
    if (filters.rooms !== undefined) {
      where.rooms = { gte: filters.rooms };
    }
    if (filters.surfaceMin !== undefined) {
      where.surfaceM2 = { gte: new Prisma.Decimal(filters.surfaceMin) };
    }
    if (filters.type !== undefined) {
      where.type = filters.type;
    }
    if (filters.priceMax !== undefined || filters.priceMin !== undefined) {
      const price: Prisma.DecimalFilter = {};
      if (filters.priceMax !== undefined)
        price.lte = new Prisma.Decimal(filters.priceMax);
      if (filters.priceMin !== undefined)
        price.gte = new Prisma.Decimal(filters.priceMin);
      where.price = price;
    }

    // Équipements : filtre sur la colonne Json `features` (path = true).
    for (const feature of filters.features) {
      and.push({ features: { path: [feature], equals: true } });
    }

    // Texte résiduel + code postal → OR substring (district/adresse/titre).
    const textTerms = [
      ...this.tokenize(filters.freeText),
      ...(filters.postalCode ? [filters.postalCode] : []),
    ];
    if (textTerms.length > 0) {
      and.push({
        OR: textTerms.flatMap((term) => [
          { title: { contains: term, mode: 'insensitive' as const } },
          { description: { contains: term, mode: 'insensitive' as const } },
          { district: { contains: term, mode: 'insensitive' as const } },
          { address: { contains: term, mode: 'insensitive' as const } },
        ]),
      });
    }

    if (and.length > 0) where.AND = and;
    return where;
  }

  private tokenize(q: string): string[] {
    return q
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 1);
  }
}
