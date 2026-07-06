import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, InvestStatus, DealStatus } from '@prisma/client';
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
    return this.prisma.$transaction(async (tx) => {
      // SELECT ... FOR UPDATE locks this deal row for the duration of the
      // transaction: a concurrent create() on the same deal blocks until
      // this one commits, closing the overfunding race window rather than
      // just narrowing it (plain read-then-write under READ COMMITTED would
      // let two simultaneous investments both read the pre-update
      // raisedAmount and jointly exceed targetAmount).
      const [deal] = await tx.$queryRaw<
        Array<{
          id: string;
          status: DealStatus;
          targetAmount: Prisma.Decimal;
          raisedAmount: Prisma.Decimal;
          minTicket: Prisma.Decimal;
        }>
      >`SELECT "id", "status", "targetAmount", "raisedAmount", "minTicket"
        FROM "pe"."deals" WHERE "id" = ${dto.dealId} FOR UPDATE`;

      if (!deal) {
        throw new NotFoundException(`Deal ${dto.dealId} introuvable`);
      }

      if (deal.status !== DealStatus.OPEN) {
        throw new ConflictException(
          `Deal ${dto.dealId} n'est pas ouvert aux investissements`,
        );
      }

      const amount = new Prisma.Decimal(dto.amount);
      const minTicket = new Prisma.Decimal(deal.minTicket);
      if (amount.lessThan(minTicket)) {
        throw new ConflictException(
          `Ticket minimum pour ce deal : ${minTicket.toString()} €`,
        );
      }

      const targetAmount = new Prisma.Decimal(deal.targetAmount);
      const newRaised = new Prisma.Decimal(deal.raisedAmount).plus(amount);
      if (newRaised.greaterThan(targetAmount)) {
        throw new ConflictException(
          `Montant restant insuffisant sur ce deal (capacité dépassée)`,
        );
      }

      await tx.deal.update({
        where: { id: dto.dealId },
        data: {
          raisedAmount: newRaised,
          status: newRaised.greaterThanOrEqualTo(targetAmount)
            ? DealStatus.CLOSED
            : deal.status,
        },
      });

      return tx.investment.create({
        data: {
          investorId,
          dealId: dto.dealId,
          amount: dto.amount,
          nav: dto.nav,
          status: 'ACTIVE',
        },
        include: { deal: true },
      });
    });
  }

  async getPortfolioSummary(investorId: string) {
    const investments = await this.prisma.investment.findMany({
      where: { investorId },
      include: { deal: true },
    });

    if (investments.length === 0) {
      return {
        totalInvested: 0,
        totalNav: 0,
        totalIRR: 0,
        totalDistributed: 0,
        nbDeals: 0,
        activeDeals: 0,
        performance: 0,
      };
    }

    const totalInvested = investments.reduce(
      (sum, inv) => sum + Number(inv.amount),
      0,
    );
    const totalNav = investments.reduce(
      (sum, inv) => sum + Number(inv.nav ?? inv.amount),
      0,
    );
    const totalDistributed = investments.reduce(
      (sum, inv) => sum + Number(inv.totalDistributed),
      0,
    );
    const avgIrr =
      investments.reduce(
        (sum, inv) => sum + Number(inv.deal.expectedIrr ?? 0),
        0,
      ) / investments.length;
    const activeDeals = investments.filter(
      (inv) => inv.status === 'ACTIVE',
    ).length;
    const performance =
      totalInvested > 0
        ? ((totalNav - totalInvested) / totalInvested) * 100
        : 0;

    const totalIRR = Math.round(avgIrr * 100) / 100;
    const roundedPerformance = Math.round(performance * 100) / 100;
    const roundedDistributed = Math.round(totalDistributed * 100) / 100;

    await this.prisma.portfolioSnapshot.create({
      data: {
        investorId,
        totalNav: new Prisma.Decimal(totalNav),
        totalInvested: new Prisma.Decimal(totalInvested),
        totalIrr: new Prisma.Decimal(totalIRR),
        performance: new Prisma.Decimal(roundedPerformance),
      },
    });

    return {
      totalInvested,
      totalNav,
      totalIRR,
      totalDistributed: roundedDistributed,
      nbDeals: investments.length,
      activeDeals,
      performance: roundedPerformance,
    };
  }

  async getPortfolioHistory(investorId: string) {
    return this.prisma.portfolioSnapshot.findMany({
      where: { investorId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async getUpcomingEvents(investorId: string) {
    const activeInvestments = await this.prisma.investment.findMany({
      where: { investorId, status: InvestStatus.ACTIVE },
      select: { dealId: true },
    });

    const dealIds = activeInvestments.map((inv) => inv.dealId);

    if (dealIds.length === 0) {
      return [];
    }

    return this.prisma.dealUpdate.findMany({
      where: {
        dealId: { in: dealIds },
        scheduledAt: { gt: new Date() },
      },
      orderBy: { scheduledAt: 'asc' },
    });
  }
}
