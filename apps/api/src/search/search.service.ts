import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(q: string) {
    if (!q || q.trim().length === 0) {
      return { listings: [], deals: [] };
    }

    const terms = q
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 1);

    const listingWhere: Prisma.ListingWhereInput = {
      OR: terms.flatMap((term) => [
        { title: { contains: term, mode: 'insensitive' as const } },
        { description: { contains: term, mode: 'insensitive' as const } },
        { city: { contains: term, mode: 'insensitive' as const } },
        { district: { contains: term, mode: 'insensitive' as const } },
        { badge: { contains: term, mode: 'insensitive' as const } },
      ]),
      status: { not: 'DRAFT' },
    };

    const dealWhere: Prisma.DealWhereInput = {
      OR: terms.flatMap((term) => [
        { title: { contains: term, mode: 'insensitive' as const } },
        { description: { contains: term, mode: 'insensitive' as const } },
        { promoteur: { contains: term, mode: 'insensitive' as const } },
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

    return { listings, deals, query: q, total: listings.length + deals.length };
  }
}
