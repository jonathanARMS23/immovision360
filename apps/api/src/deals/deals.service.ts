import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDealDto } from './dto/create-deal.dto';
import { FilterDealsDto } from './dto/filter-deals.dto';

@Injectable()
export class DealsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(filters: FilterDealsDto) {
    const where: Prisma.DealWhereInput = {};

    if (filters.status) where.status = filters.status;

    return this.prisma.deal.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const deal = await this.prisma.deal.findUnique({
      where: { id },
      include: { investments: { select: { amount: true } } },
    });

    if (!deal) {
      throw new NotFoundException(`Deal ${id} introuvable`);
    }

    return deal;
  }

  async create(dto: CreateDealDto) {
    const { documents, ...rest } = dto;
    return this.prisma.deal.create({
      data: {
        ...rest,
        // Cast needed: Prisma Json field expects InputJsonValue, object is compatible at runtime
        ...(documents !== undefined && { documents: documents as Parameters<typeof this.prisma.deal.create>[0]['data']['documents'] }),
      },
    });
  }
}
