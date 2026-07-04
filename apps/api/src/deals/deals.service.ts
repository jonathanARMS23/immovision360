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
      include: {
        investments: { select: { amount: true } },
        // Endpoint public sans guard : on ne remonte QUE les documents
        // publics. Filtrage au niveau DB (where sur la relation) plutôt
        // qu'un filtre post-fetch : aucun document privé ne quitte la base,
        // approche déclarative et sans logique de tableau dans le service.
        documents: {
          where: { isPublic: true },
          select: {
            id: true,
            name: true,
            type: true,
            url: true,
            isPublic: true,
          },
        },
      },
    });

    if (!deal) {
      throw new NotFoundException(`Deal ${id} introuvable`);
    }

    return deal;
  }

  async create(dto: CreateDealDto) {
    return this.prisma.deal.create({
      data: dto as unknown as Parameters<typeof this.prisma.deal.create>[0]['data'],
    });
  }
}
