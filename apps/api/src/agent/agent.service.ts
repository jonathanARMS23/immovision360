import { Injectable } from '@nestjs/common';
import { LeadSource, LeadStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface AgentLead {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  source: LeadSource;
  status: LeadStatus;
  offerAmount: number | null;
  createdAt: Date;
  listing: { id: string; title: string } | null;
}

export interface AgentLeadsStats {
  total: number;
  byStatus: Record<LeadStatus, number>;
  bySource: Record<LeadSource, number>;
  /**
   * Taux de réponse = part des leads « traités » (statut != NEW) sur le total,
   * en %. Un lead reste NEW tant que l'agent ne l'a pas pris en charge ; dès
   * qu'il passe CONTACTED/CONVERTED/CLOSED il est compté comme répondu.
   */
  responseRatePct: number;
}

export interface AgentLeadsResult {
  data: AgentLead[];
  meta: { total: number; page: number; limit: number; totalPages: number };
  stats: AgentLeadsStats;
}

@Injectable()
export class AgentService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Leads (`ContactRequest`) reçus sur les annonces de l'agent connecté.
   *
   * Rattachement : un lead appartient à l'agent si son `listing.ownerId` est
   * l'agent. Les leads d'estimation ad hoc (E1, `source = ESTIMATE`, sans
   * `listingId`) ne sont donc PAS attribués à un agent — ils n'apparaissent pas
   * ici (voir docs/features/agent-leads.md). Les agrégats sont calculés en base
   * (`groupBy`) plutôt qu'en ramenant tous les leads.
   */
  async getLeads(
    agentId: string,
    page = 1,
    limit = 20,
  ): Promise<AgentLeadsResult> {
    const where: Prisma.ContactRequestWhereInput = {
      listing: { is: { ownerId: agentId } },
    };

    const skip = (page - 1) * limit;

    const [rows, total, statusGroups, sourceGroups] = await Promise.all([
      this.prisma.contactRequest.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          source: true,
          status: true,
          offerAmount: true,
          createdAt: true,
          listing: { select: { id: true, title: true } },
        },
      }),
      this.prisma.contactRequest.count({ where }),
      this.prisma.contactRequest.groupBy({
        by: ['status'],
        where,
        _count: { _all: true },
      }),
      this.prisma.contactRequest.groupBy({
        by: ['source'],
        where,
        _count: { _all: true },
      }),
    ]);

    const byStatus = this.emptyStatusCounts();
    for (const g of statusGroups) byStatus[g.status] = g._count._all;

    const bySource = this.emptySourceCounts();
    for (const g of sourceGroups) bySource[g.source] = g._count._all;

    const answered = total - byStatus[LeadStatus.NEW];
    const responseRatePct =
      total > 0 ? Math.round((answered / total) * 1000) / 10 : 0;

    const data: AgentLead[] = rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      phone: r.phone,
      source: r.source,
      status: r.status,
      offerAmount: r.offerAmount === null ? null : Number(r.offerAmount),
      createdAt: r.createdAt,
      listing: r.listing,
    }));

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
      stats: { total, byStatus, bySource, responseRatePct },
    };
  }

  private emptyStatusCounts(): Record<LeadStatus, number> {
    return {
      [LeadStatus.NEW]: 0,
      [LeadStatus.CONTACTED]: 0,
      [LeadStatus.CONVERTED]: 0,
      [LeadStatus.CLOSED]: 0,
    };
  }

  private emptySourceCounts(): Record<LeadSource, number> {
    return {
      [LeadSource.CONTACT]: 0,
      [LeadSource.OFFER]: 0,
      [LeadSource.ESTIMATE]: 0,
    };
  }
}
