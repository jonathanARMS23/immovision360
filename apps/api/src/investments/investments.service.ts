import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateInvestmentDto } from './dto/create-investment.dto';

@Injectable()
export class InvestmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async findMyInvestments(investorId: string) {
    return this.prisma.investment.findMany({
      where: { investorId },
      include: {
        deal: {
          select: {
            id: true,
            title: true,
            type: true,
            expectedIrr: true,
            expectedMoic: true,
            status: true,
            images: true,
          },
        },
      },
      orderBy: { signedAt: 'desc' },
    });
  }

  async create(investorId: string, dto: CreateInvestmentDto) {
    const deal = await this.prisma.deal.findUnique({ where: { id: dto.dealId } });

    if (!deal) {
      throw new NotFoundException(`Deal ${dto.dealId} introuvable`);
    }

    return this.prisma.investment.create({
      data: {
        investorId,
        dealId: dto.dealId,
        amount: dto.amount,
        nav: dto.nav,
        status: 'ACTIVE',
      },
      include: { deal: true },
    });
  }

  async getPortfolioSummary(investorId: string) {
    const investments = await this.prisma.investment.findMany({
      where: { investorId },
      include: { deal: true },
    });

    if (investments.length === 0) {
      return { totalInvested: 0, totalNav: 0, totalIRR: 0, nbDeals: 0, activeDeals: 0, performance: 0 };
    }

    const totalInvested = investments.reduce((sum, inv) => sum + Number(inv.amount), 0);
    const totalNav = investments.reduce((sum, inv) => sum + Number(inv.nav ?? inv.amount), 0);
    const avgIrr =
      investments.reduce((sum, inv) => sum + Number(inv.deal.expectedIrr ?? 0), 0) / investments.length;
    const activeDeals = investments.filter((inv) => inv.status === 'ACTIVE').length;
    const performance = totalInvested > 0 ? ((totalNav - totalInvested) / totalInvested) * 100 : 0;

    return {
      totalInvested,
      totalNav,
      totalIRR: Math.round(avgIrr * 100) / 100,
      nbDeals: investments.length,
      activeDeals,
      performance: Math.round(performance * 100) / 100,
    };
  }
}
