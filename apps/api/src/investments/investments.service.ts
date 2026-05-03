import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateInvestmentDto } from './dto/create-investment.dto';

@Injectable()
export class InvestmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async findMyInvestments(userId: string) {
    return this.prisma.investment.findMany({
      where: { userId },
      include: {
        deal: {
          select: {
            id: true,
            title: true,
            type: true,
            irr: true,
            moic: true,
            status: true,
            images: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(userId: string, dto: CreateInvestmentDto) {
    const deal = await this.prisma.deal.findUnique({ where: { id: dto.dealId } });

    if (!deal) {
      throw new NotFoundException(`Deal ${dto.dealId} introuvable`);
    }

    return this.prisma.investment.create({
      data: {
        userId,
        dealId: dto.dealId,
        amount: dto.amount,
        nav: dto.nav,
        irr: dto.irr ?? deal.irr,
        status: dto.status ?? 'Actif',
      },
      include: { deal: true },
    });
  }

  async getPortfolioSummary(userId: string) {
    const investments = await this.prisma.investment.findMany({
      where: { userId },
      include: { deal: true },
    });

    if (investments.length === 0) {
      return {
        totalInvested: 0,
        totalNav: 0,
        avgIrr: 0,
        activeDeals: 0,
        performance: 0,
      };
    }

    const totalInvested = investments.reduce((sum, inv) => sum + inv.amount, 0);
    const totalNav = investments.reduce((sum, inv) => sum + (inv.nav ?? inv.amount), 0);
    const avgIrr =
      investments.reduce((sum, inv) => sum + (inv.irr ?? 0), 0) / investments.length;
    const activeDeals = investments.filter((inv) => inv.status === 'Actif').length;
    const performance = totalInvested > 0 ? ((totalNav - totalInvested) / totalInvested) * 100 : 0;

    return {
      totalInvested,
      totalNav,
      avgIrr: Math.round(avgIrr * 100) / 100,
      activeDeals,
      performance: Math.round(performance * 100) / 100,
      investmentCount: investments.length,
    };
  }
}
