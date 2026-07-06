import { Injectable, Logger } from '@nestjs/common';
import { LeadSource, ListingType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EstimateDto, EstimateLeadDto } from './dto/estimate.dto';
import {
  AdHocEstimate,
  AdHocEstimateInput,
  MarketAnalysisService,
} from './market-analysis.service';

export interface EstimateLeadResult {
  leadId: string;
  status: string;
  estimate: AdHocEstimate;
}

/**
 * Service de la page publique d'estimation (E1 — /estimate).
 * - `estimate()` : estimation instantanée d'un bien saisi ad hoc (aucun PII requis).
 * - `captureLead()` : recalcule l'estimation côté serveur (source de vérité) et
 *   persiste un lead `ContactRequest` (source = ESTIMATE) transmis aux agents.
 */
@Injectable()
export class EstimateService {
  private readonly logger = new Logger(EstimateService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly marketAnalysis: MarketAnalysisService,
  ) {}

  async estimate(dto: EstimateDto): Promise<AdHocEstimate> {
    return this.marketAnalysis.estimateAdHoc(this.toInput(dto));
  }

  async captureLead(dto: EstimateLeadDto): Promise<EstimateLeadResult> {
    // Recalcul serveur : on ne fait pas confiance à une estimation fournie par
    // le client.
    const estimate = await this.marketAnalysis.estimateAdHoc(this.toInput(dto));

    const message = this.buildLeadMessage(dto, estimate);
    const metadata = {
      input: this.toInput(dto),
      estimate: {
        low: estimate.estimate.low,
        mid: estimate.estimate.mid,
        high: estimate.estimate.high,
        confidence: estimate.estimate.confidence,
        pricePerM2: estimate.pricePerM2,
        basedOn: estimate.basedOn,
        model: estimate.estimate.model,
      },
    } satisfies Record<string, unknown>;

    const lead = await this.prisma.contactRequest.create({
      data: {
        listingId: null,
        userId: null,
        name: dto.name,
        email: dto.email,
        phone: dto.phone ?? null,
        message,
        source: LeadSource.ESTIMATE,
        metadata: metadata as unknown as Prisma.InputJsonValue,
      },
    });

    return { leadId: lead.id, status: lead.status, estimate };
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────
  private toInput(dto: EstimateDto): AdHocEstimateInput {
    return {
      city: dto.city,
      type: dto.type ?? ListingType.SALE,
      surface: dto.surface,
      rooms: dto.rooms,
      condition: dto.condition,
      address: dto.address,
      postalCode: dto.postalCode,
    };
  }

  private buildLeadMessage(dto: EstimateLeadDto, e: AdHocEstimate): string {
    const fmt = (n: number) =>
      new Intl.NumberFormat('fr-FR', {
        style: 'currency',
        currency: 'EUR',
        maximumFractionDigits: 0,
      }).format(n);

    const location =
      dto.address ??
      `${dto.city}${dto.postalCode ? ` (${dto.postalCode})` : ''}`;
    return (
      `Demande d'estimation — ${location}, ${dto.surface} m²` +
      `${dto.rooms ? `, ${dto.rooms} pièces` : ''}. ` +
      `Estimation IA : ${fmt(e.estimate.low)} – ${fmt(e.estimate.high)} ` +
      `(médiane ${fmt(e.estimate.mid)}, ${e.basedOn}).`
    );
  }
}
