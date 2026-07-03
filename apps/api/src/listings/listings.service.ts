import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ListingStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateListingDto } from './dto/create-listing.dto';
import { FilterListingsDto } from './dto/filter-listings.dto';
import { UpdateListingDto } from './dto/update-listing.dto';

@Injectable()
export class ListingsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(filters: FilterListingsDto) {
    const { type, city, priceMax, surfaceMin, rooms, sort, page = 1, limit = 12 } = filters;

    const where: Prisma.ListingWhereInput = {
      status: { not: ListingStatus.DRAFT },
    };

    if (type) where.type = type;
    if (city) where.city = { contains: city, mode: 'insensitive' };
    if (priceMax) where.price = { lte: priceMax };
    if (surfaceMin) where.surfaceM2 = { gte: surfaceMin };
    if (rooms) where.rooms = { gte: rooms };

    let orderBy: Prisma.ListingOrderByWithRelationInput = { createdAt: 'desc' };

    if (sort === 'price_asc') orderBy = { price: 'asc' };
    else if (sort === 'price_desc') orderBy = { price: 'desc' };
    else if (sort === 'score') orderBy = { aiScore: 'desc' };

    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      this.prisma.listing.findMany({ where, orderBy, skip, take: limit }),
      this.prisma.listing.count({ where }),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findSaved(userId: string) {
    const saved = await this.prisma.savedListing.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      include: { listing: true },
    });

    return { data: saved.map((s) => s.listing) };
  }

  async findSimilar(id: string) {
    const reference = await this.prisma.listing.findFirst({
      where: { id, status: { not: ListingStatus.DRAFT } },
    });
    if (!reference) {
      throw new NotFoundException(`Listing ${id} introuvable`);
    }

    const price = new Prisma.Decimal(reference.price);
    const minPrice = price.mul(0.8);
    const maxPrice = price.mul(1.2);

    const data = await this.prisma.listing.findMany({
      where: {
        id: { not: reference.id },
        city: reference.city,
        status: { not: ListingStatus.DRAFT },
        price: { gte: minPrice, lte: maxPrice },
      },
      orderBy: { createdAt: 'asc' },
      take: 4,
    });

    return { data };
  }

  async findOne(id: string) {
    const listing = await this.prisma.listing.findUnique({ where: { id } });

    if (!listing) {
      throw new NotFoundException(`Listing ${id} introuvable`);
    }

    return listing;
  }

  async create(dto: CreateListingDto) {
    return this.prisma.listing.create({ data: dto as unknown as Parameters<typeof this.prisma.listing.create>[0]['data'] });
  }

  async update(id: string, dto: UpdateListingDto) {
    await this.findOne(id);

    return this.prisma.listing.update({ where: { id }, data: dto as Parameters<typeof this.prisma.listing.update>[0]['data'] });
  }

  async softDelete(id: string) {
    await this.findOne(id);

    return this.prisma.listing.update({
      where: { id },
      data: { status: ListingStatus.DRAFT },
    });
  }

  async save(userId: string, listingId: string) {
    await this.findOne(listingId);

    try {
      return await this.prisma.savedListing.create({
        data: { userId, listingId },
      });
    } catch {
      throw new ConflictException('Bien déjà sauvegardé');
    }
  }

  async unsave(userId: string, listingId: string) {
    const saved = await this.prisma.savedListing.findUnique({
      where: { userId_listingId: { userId, listingId } },
    });

    if (!saved) {
      throw new NotFoundException('Bien non trouvé dans vos favoris');
    }

    return this.prisma.savedListing.delete({
      where: { userId_listingId: { userId, listingId } },
    });
  }
}
