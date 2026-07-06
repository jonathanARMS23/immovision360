import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Listing, ListingStatus, ListingType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from './ai.service';

/**
 * Analyse de marché IA enrichie (Epic B5).
 *
 * Produit, pour un `Listing`, une estimation de prix, un rendement locatif, un
 * délai de vente moyen du quartier, 3 comparables, une comparaison prix/m² au
 * quartier et une sparkline 12 mois. Persiste le résultat dans
 * `ai.PriceEstimate`.
 *
 * Principe de conception : l'estimation est PILOTÉE PAR L'HEURISTIQUE sur les
 * comparables en base (donc vérifiable et reproductible). Ollama ne fournit
 * qu'un ajustement BORNÉ à l'intérieur de la fourchette heuristique ; s'il est
 * injoignable ou renvoie une valeur invalide, on retombe sur le point médian
 * heuristique. Aucune valeur n'est « inventée » par le LLM seul.
 */

// ── Constantes documentées (hypothèses métier explicites) ───────────────────
/** Tolérance de surface pour retenir un comparable (±%). */
const COMPARABLE_SURFACE_TOLERANCE = 0.3;
/** Nombre de comparables retournés (spec §4.5 : « 3 biens similaires »). */
const COMPARABLES_COUNT = 3;
/** Taille max de l'échantillon « quartier » pour la moyenne prix/m². */
const NEIGHBORHOOD_SAMPLE_SIZE = 50;
/** Demi-fourchette d'estimation, bornée (min 5 %, max 15 %). */
const MIN_PRICE_BAND = 0.05;
const MAX_PRICE_BAND = 0.15;
/**
 * Rendement locatif brut par défaut si aucune annonce de location comparable
 * n'existe dans la ville (hypothèse marché premium FR ≈ 3,5 %/an brut).
 */
const DEFAULT_GROSS_YIELD = 0.035;
/**
 * Délai de vente par défaut (jours) si aucune vente réelle (SOLD) n'est
 * disponible dans la ville. Ordre de grandeur marché résidentiel FR.
 */
const DEFAULT_SELLING_DAYS = 75;
const MIN_SELLING_DAYS = 15;
const MAX_SELLING_DAYS = 365;
/**
 * Croissance annuelle utilisée pour la sparkline 12 mois. La base ne stocke
 * PAS d'historique de prix réel : la série est donc SYNTHÉTIQUE et illustrative
 * (interpolation déterministe se terminant sur l'estimation médiane).
 */
const SYNTHETIC_ANNUAL_GROWTH = 0.03;
const SPARKLINE_MONTHS = 12;

/**
 * Facteur multiplicatif selon l'état du bien (E1). Hypothèses documentées,
 * appliquées à l'estimation issue des comparables (qui reflètent un état moyen).
 */
const CONDITION_FACTORS: Record<string, number> = {
  NEW: 1.08,
  RENOVATED: 1.04,
  GOOD: 1.0,
  TO_REFRESH: 0.95,
  TO_RENOVATE: 0.85,
};

const ESTIMATE_DISCLAIMER =
  'Estimation indicative générée automatiquement à partir de biens comparables ' +
  'et d’un modèle IA. Elle ne constitue ni une expertise immobilière ni une ' +
  'offre. Pour une évaluation précise, faites appel à un professionnel.';

export interface ComparableListing {
  id: string;
  title: string;
  price: number;
  surfaceM2: number;
  pricePerM2: number;
  city: string;
  district: string | null;
  /** Écart de prix/m² du comparable vs le bien de référence, en %. */
  pricePerM2DeltaPct: number;
}

export interface PriceEstimate {
  low: number;
  mid: number;
  high: number;
  /** Indice de confiance 0–1. */
  confidence: number;
  /** Provenance : `heuristic` seul, ou `<model>+heuristic` si Ollama a affiné. */
  model: string;
}

/** Contexte minimal (sans dépendre d'un Listing) pour le prompt d'estimation. */
export interface EstimatePromptContext {
  title: string;
  city: string;
  type: ListingType;
  dpe: string;
}

/**
 * État du bien pour l'estimation ad hoc (E1). Facteur multiplicatif appliqué au
 * prix estimé — hypothèses documentées, non contractuelles.
 */
export enum PropertyCondition {
  NEW = 'NEW',
  RENOVATED = 'RENOVATED',
  GOOD = 'GOOD',
  TO_REFRESH = 'TO_REFRESH',
  TO_RENOVATE = 'TO_RENOVATE',
}

/** Saisie ad hoc pour `POST /ai/estimate` (aucun Listing en base). */
export interface AdHocEstimateInput {
  city: string;
  type: ListingType;
  surface: number;
  rooms?: number;
  condition?: PropertyCondition;
  address?: string;
  postalCode?: string;
}

export interface AdHocEstimate {
  estimate: PriceEstimate;
  /** Prix/m² estimé (médiane comparables ou moyenne quartier). */
  pricePerM2: number;
  comparablesCount: number;
  neighborhoodAvgPricePerM2: number;
  condition: PropertyCondition;
  /** Facteur appliqué selon l'état du bien. */
  conditionFactor: number;
  /** Sur quoi repose l'estimation : comparables, quartier, ou données insuffisantes. */
  basedOn: 'comparables' | 'neighborhood' | 'insufficient';
  disclaimer: string;
  generatedAt: string;
}

export interface RentalYield {
  monthlyRentEstimate: number;
  annualRentEstimate: number;
  grossYieldPct: number;
  /** `comparables` = dérivé de vraies annonces RENT ; `default` = hypothèse. */
  source: 'comparables' | 'default';
}

export interface SellingTime {
  averageDays: number;
  source: 'city_sold' | 'default';
  sampleSize: number;
}

export interface PricePoint {
  /** Mois au format ISO `YYYY-MM`. */
  month: string;
  price: number;
}

/** Snapshot des features utilisées pour l'estimation (persisté en Json). */
interface EstimateFeatures {
  surface: number;
  displayedPrice: number;
  pricePerM2: number;
  comparableIds: string[];
  neighborhoodAvgPricePerM2: number;
  rentalYield: RentalYield;
  sellingTime: SellingTime;
}

export interface MarketAnalysis {
  listingId: string;
  displayedPrice: number;
  pricePerM2: number;
  estimate: PriceEstimate;
  /** Écart estimation vs prix affiché (positif = affiché sous l'estimation). */
  estimateVsDisplayedPct: number;
  estimateVerdict: 'under' | 'fair' | 'over';
  rentalYield: RentalYield;
  sellingTime: SellingTime;
  comparables: ComparableListing[];
  neighborhood: {
    avgPricePerM2: number;
    /** Écart du bien vs moyenne quartier, en % (positif = plus cher). */
    pricePerM2DeltaPct: number;
    sampleSize: number;
  };
  /** Sparkline 12 mois — série SYNTHÉTIQUE (pas d'historique réel en base). */
  priceHistory: PricePoint[];
  syntheticPriceHistory: true;
  generatedAt: string;
}

@Injectable()
export class MarketAnalysisService {
  private readonly logger = new Logger(MarketAnalysisService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
  ) {}

  async analyze(listingId: string): Promise<MarketAnalysis> {
    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
    });
    if (!listing) {
      throw new NotFoundException(`Listing ${listingId} introuvable`);
    }

    const surface = this.toNumber(listing.surfaceM2);
    const displayedPrice = this.toNumber(listing.price);
    const pricePerM2 = this.referencePricePerM2(
      listing,
      surface,
      displayedPrice,
    );

    const comparables = await this.findComparables({
      city: listing.city,
      type: listing.type,
      surface,
      refPpm2: pricePerM2,
      excludeId: listing.id,
    });
    const neighborhood = await this.neighborhoodStats({
      city: listing.city,
      type: listing.type,
      referencePpm2: pricePerM2,
      excludeId: listing.id,
    });
    const estimate = await this.estimatePrice({
      ctx: {
        title: listing.title,
        city: listing.city,
        type: listing.type,
        dpe: String(listing.dpe),
      },
      surface,
      anchorPrice: displayedPrice,
      neighborhoodAvgPpm2: neighborhood.avgPricePerM2,
      comparables,
    });
    const rentalYield = await this.estimateRentalYield(
      listing,
      surface,
      estimate.mid,
    );
    const sellingTime = await this.averageSellingTime(listing);
    const priceHistory = this.buildSyntheticHistory(estimate.mid);

    const estimateVsDisplayedPct =
      displayedPrice > 0
        ? this.round(
            ((estimate.mid - displayedPrice) / displayedPrice) * 100,
            1,
          )
        : 0;

    await this.persist(listing.id, estimate, {
      surface,
      displayedPrice,
      pricePerM2,
      comparableIds: comparables.map((c) => c.id),
      neighborhoodAvgPricePerM2: neighborhood.avgPricePerM2,
      rentalYield,
      sellingTime,
    });

    return {
      listingId: listing.id,
      displayedPrice,
      pricePerM2,
      estimate,
      estimateVsDisplayedPct,
      estimateVerdict: this.verdict(estimateVsDisplayedPct),
      rentalYield,
      sellingTime,
      comparables,
      neighborhood,
      priceHistory,
      syntheticPriceHistory: true,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Estimation sur saisie AD HOC (E1 — /estimate), sans Listing en base.
   * Réutilise les mêmes helpers comparables/quartier/estimation que `analyze()`.
   * Applique en plus un facteur selon l'état du bien. Ne persiste rien (pas de
   * `listingId`) : la capture éventuelle du lead est gérée par `EstimateService`.
   */
  async estimateAdHoc(input: AdHocEstimateInput): Promise<AdHocEstimate> {
    const surface = input.surface;
    const condition = input.condition ?? PropertyCondition.GOOD;
    const conditionFactor = CONDITION_FACTORS[condition] ?? 1.0;

    // Prix/m² de référence quartier (pour trier les comparables). On part de la
    // moyenne quartier : pas de prix de référence propre au bien ici.
    const neighborhood = await this.neighborhoodStats({
      city: input.city,
      type: input.type,
      referencePpm2: 0,
    });
    const refPpm2 = neighborhood.avgPricePerM2;

    const comparables = await this.findComparables({
      city: input.city,
      type: input.type,
      surface,
      refPpm2,
    });

    const baseEstimate = await this.estimatePrice({
      ctx: {
        title: input.address ?? `Bien à ${input.city}`,
        city: input.city,
        type: input.type,
        dpe: 'NC',
      },
      surface,
      anchorPrice: 0,
      neighborhoodAvgPpm2: neighborhood.avgPricePerM2,
      comparables,
    });

    const basedOn: AdHocEstimate['basedOn'] =
      comparables.length > 0
        ? 'comparables'
        : neighborhood.avgPricePerM2 > 0
          ? 'neighborhood'
          : 'insufficient';

    // Application du facteur d'état sur toute la fourchette.
    const estimate: PriceEstimate = {
      low: this.round(baseEstimate.low * conditionFactor, 0),
      mid: this.round(baseEstimate.mid * conditionFactor, 0),
      high: this.round(baseEstimate.high * conditionFactor, 0),
      confidence:
        basedOn === 'insufficient'
          ? this.round(Math.min(baseEstimate.confidence, 0.3), 3)
          : baseEstimate.confidence,
      model: baseEstimate.model,
    };

    const pricePerM2 = surface > 0 ? this.round(estimate.mid / surface, 0) : 0;

    return {
      estimate,
      pricePerM2,
      comparablesCount: comparables.length,
      neighborhoodAvgPricePerM2: neighborhood.avgPricePerM2,
      condition,
      conditionFactor,
      basedOn,
      disclaimer: ESTIMATE_DISCLAIMER,
      generatedAt: new Date().toISOString(),
    };
  }

  // ── Comparables ───────────────────────────────────────────────────────────
  /**
   * Comparables : même ville, même type, hors DRAFT, surface ±30 %, triés par
   * proximité de prix/m². Prolonge la logique de `GET /listings/:id/similar`
   * (A6) en ciblant la surface plutôt que le prix brut, plus pertinent pour un
   * calcul de prix/m².
   */
  private async findComparables(params: {
    city: string;
    type: ListingType;
    surface: number;
    refPpm2: number;
    excludeId?: string;
  }): Promise<ComparableListing[]> {
    const { city, type, surface, refPpm2, excludeId } = params;
    const minSurface = new Prisma.Decimal(
      surface * (1 - COMPARABLE_SURFACE_TOLERANCE),
    );
    const maxSurface = new Prisma.Decimal(
      surface * (1 + COMPARABLE_SURFACE_TOLERANCE),
    );

    const rows = await this.prisma.listing.findMany({
      where: {
        ...(excludeId ? { id: { not: excludeId } } : {}),
        city,
        type,
        status: { not: ListingStatus.DRAFT },
        surfaceM2: { gte: minSurface, lte: maxSurface },
      },
      orderBy: { createdAt: 'desc' },
      take: NEIGHBORHOOD_SAMPLE_SIZE,
    });

    return rows
      .map((row) => {
        const s = this.toNumber(row.surfaceM2);
        const price = this.toNumber(row.price);
        const ppm2 = s > 0 ? price / s : 0;
        return {
          id: row.id,
          title: row.title,
          price,
          surfaceM2: s,
          pricePerM2: this.round(ppm2, 0),
          city: row.city,
          district: row.district,
          pricePerM2DeltaPct:
            refPpm2 > 0 ? this.round(((ppm2 - refPpm2) / refPpm2) * 100, 1) : 0,
        };
      })
      .sort(
        (a, b) =>
          Math.abs(a.pricePerM2DeltaPct) - Math.abs(b.pricePerM2DeltaPct),
      )
      .slice(0, COMPARABLES_COUNT);
  }

  // ── Quartier ──────────────────────────────────────────────────────────────
  private async neighborhoodStats(params: {
    city: string;
    type: ListingType;
    referencePpm2: number;
    excludeId?: string;
  }): Promise<MarketAnalysis['neighborhood']> {
    const { city, type, referencePpm2, excludeId } = params;
    const rows = await this.prisma.listing.findMany({
      where: {
        ...(excludeId ? { id: { not: excludeId } } : {}),
        city,
        type,
        status: { not: ListingStatus.DRAFT },
      },
      take: NEIGHBORHOOD_SAMPLE_SIZE,
    });

    const ppm2s = rows
      .map((r) => {
        const s = this.toNumber(r.surfaceM2);
        return s > 0 ? this.toNumber(r.price) / s : 0;
      })
      .filter((v) => v > 0);

    const avg = ppm2s.length > 0 ? this.mean(ppm2s) : referencePpm2;

    return {
      avgPricePerM2: this.round(avg, 0),
      pricePerM2DeltaPct:
        avg > 0 ? this.round(((referencePpm2 - avg) / avg) * 100, 1) : 0,
      sampleSize: ppm2s.length,
    };
  }

  // ── Estimation de prix ────────────────────────────────────────────────────
  private async estimatePrice(params: {
    ctx: EstimatePromptContext;
    surface: number;
    anchorPrice: number;
    neighborhoodAvgPpm2: number;
    comparables: ComparableListing[];
  }): Promise<PriceEstimate> {
    const { ctx, surface, anchorPrice, neighborhoodAvgPpm2, comparables } =
      params;
    let mid: number;
    let band: number;

    if (comparables.length > 0) {
      const ppm2s = comparables.map((c) => c.pricePerM2).filter((v) => v > 0);
      const medianPpm2 = this.median(ppm2s);
      mid = medianPpm2 * surface;

      // Dispersion des comparables → largeur de fourchette, bornée.
      const spread = this.relativeSpread(ppm2s);
      band = this.clamp(spread, MIN_PRICE_BAND, MAX_PRICE_BAND);
    } else if (anchorPrice > 0) {
      // Cas B5 : bien existant sans comparable → ancrage sur le prix affiché.
      mid = anchorPrice;
      band = MAX_PRICE_BAND;
    } else {
      // Cas E1 (ad hoc, pas de prix affiché) → moyenne prix/m² du quartier.
      mid = neighborhoodAvgPpm2 * surface;
      band = MAX_PRICE_BAND;
    }

    const low = mid * (1 - band);
    const high = mid * (1 + band);

    // Confiance : plus il y a de comparables et moins ils sont dispersés,
    // plus la confiance est élevée. Bornée à [0.4, 0.85].
    const confidence = this.clamp(
      0.5 + 0.1 * comparables.length - (band - MIN_PRICE_BAND),
      0.4,
      0.85,
    );

    // Ajustement Ollama optionnel, BORNÉ dans [low, high].
    const { point, model } = await this.aiAdjustedMidpoint(
      ctx,
      surface,
      mid,
      low,
      high,
      comparables,
    );

    return {
      low: this.round(low, 0),
      mid: this.round(point, 0),
      high: this.round(high, 0),
      confidence: this.round(confidence, 3),
      model,
    };
  }

  /**
   * Demande à Ollama un point d'estimation dans la fourchette heuristique.
   * Le résultat est systématiquement clampé à [low, high] ; toute erreur ou
   * valeur non exploitable retombe sur le médian heuristique.
   */
  private async aiAdjustedMidpoint(
    ctx: EstimatePromptContext,
    surface: number,
    heuristicMid: number,
    low: number,
    high: number,
    comparables: ComparableListing[],
  ): Promise<{ point: number; model: string }> {
    const comparablesText =
      comparables.length > 0
        ? comparables
            .map(
              (c) =>
                `- ${c.surfaceM2} m² à ${c.price} € (${c.pricePerM2} €/m²)`,
            )
            .join('\n')
        : 'Aucun comparable direct.';

    const prompt = `Tu es un expert en estimation immobilière.
Bien à estimer : "${ctx.title}" à ${ctx.city}, ${surface} m², type ${ctx.type}, DPE ${ctx.dpe}.
Comparables récents dans le secteur :
${comparablesText}

Fourchette heuristique calculée : entre ${this.round(low, 0)} € et ${this.round(high, 0)} €.
Donne TON estimation ponctuelle en euros, STRICTEMENT dans cette fourchette.
Réponds UNIQUEMENT par un nombre entier (le prix en euros), sans texte ni symbole.`;

    try {
      const { response } = await this.ai.chat({ message: prompt });
      const parsed = this.parseNumber(response);
      if (parsed !== null && Number.isFinite(parsed)) {
        return {
          point: this.clamp(parsed, low, high),
          model: `${this.aiModelName()}+heuristic`,
        };
      }
      this.logger.warn(
        'market-analysis: Ollama a renvoyé une valeur non numérique, fallback heuristique',
      );
    } catch (err) {
      this.logger.warn(
        `market-analysis: Ollama injoignable (${(err as Error).message}), fallback heuristique`,
      );
    }
    return { point: heuristicMid, model: 'heuristic' };
  }

  // ── Rendement locatif ─────────────────────────────────────────────────────
  /**
   * Rendement locatif brut. Priorité aux vraies annonces de location (type
   * RENT, même ville) pour dériver un loyer/m² ; sinon hypothèse par défaut
   * (`DEFAULT_GROSS_YIELD`). Brut = (loyer annuel / prix estimé) × 100.
   */
  private async estimateRentalYield(
    listing: Listing,
    surface: number,
    estimatedPrice: number,
  ): Promise<RentalYield> {
    const rentals = await this.prisma.listing.findMany({
      where: {
        city: listing.city,
        type: ListingType.RENT,
        status: { not: ListingStatus.DRAFT },
      },
      take: NEIGHBORHOOD_SAMPLE_SIZE,
    });

    const rentPerM2s = rentals
      .map((r) => {
        const s = this.toNumber(r.surfaceM2);
        return s > 0 ? this.toNumber(r.price) / s : 0;
      })
      .filter((v) => v > 0);

    let monthlyRent: number;
    let source: RentalYield['source'];

    if (rentPerM2s.length > 0) {
      monthlyRent = this.mean(rentPerM2s) * surface;
      source = 'comparables';
    } else {
      monthlyRent = (estimatedPrice * DEFAULT_GROSS_YIELD) / 12;
      source = 'default';
    }

    const annualRent = monthlyRent * 12;
    const grossYield =
      estimatedPrice > 0 ? (annualRent / estimatedPrice) * 100 : 0;

    return {
      monthlyRentEstimate: this.round(monthlyRent, 0),
      annualRentEstimate: this.round(annualRent, 0),
      grossYieldPct: this.round(grossYield, 2),
      source,
    };
  }

  // ── Délai de vente ────────────────────────────────────────────────────────
  /**
   * Délai de vente moyen : moyenne de (updatedAt − createdAt) sur les biens
   * SOLD de la ville (proxy du temps sur le marché — pas de champ `soldAt`
   * dédié en base). Fallback documenté si aucun SOLD.
   */
  private async averageSellingTime(listing: Listing): Promise<SellingTime> {
    const sold = await this.prisma.listing.findMany({
      where: { city: listing.city, status: ListingStatus.SOLD },
      select: { createdAt: true, updatedAt: true },
      take: NEIGHBORHOOD_SAMPLE_SIZE,
    });

    const durations = sold
      .map(
        (s) =>
          (s.updatedAt.getTime() - s.createdAt.getTime()) /
          (1000 * 60 * 60 * 24),
      )
      .filter((d) => d > 0);

    if (durations.length === 0) {
      return {
        averageDays: DEFAULT_SELLING_DAYS,
        source: 'default',
        sampleSize: 0,
      };
    }

    const avg = this.clamp(
      this.mean(durations),
      MIN_SELLING_DAYS,
      MAX_SELLING_DAYS,
    );
    return {
      averageDays: this.round(avg, 0),
      source: 'city_sold',
      sampleSize: durations.length,
    };
  }

  // ── Sparkline synthétique ─────────────────────────────────────────────────
  /**
   * Série 12 mois SYNTHÉTIQUE : la base ne conserve pas d'historique de prix.
   * On interpole de façon déterministe une croissance annuelle constante
   * (`SYNTHETIC_ANNUAL_GROWTH`) se terminant sur l'estimation médiane du mois
   * courant. Purement illustratif (cf. `syntheticPriceHistory: true`).
   */
  private buildSyntheticHistory(currentEstimate: number): PricePoint[] {
    const points: PricePoint[] = [];
    const now = new Date();
    const startValue = currentEstimate / (1 + SYNTHETIC_ANNUAL_GROWTH); // valeur il y a 12 mois

    for (let i = SPARKLINE_MONTHS - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthsAgo = i;
      const factor =
        1 -
        (monthsAgo / SPARKLINE_MONTHS) *
          (SYNTHETIC_ANNUAL_GROWTH / (1 + SYNTHETIC_ANNUAL_GROWTH));
      points.push({
        month: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        price: this.round(
          startValue * (1 + SYNTHETIC_ANNUAL_GROWTH) * factor,
          0,
        ),
      });
    }
    // Garantit que le dernier point vaut l'estimation courante.
    points[points.length - 1].price = this.round(currentEstimate, 0);
    return points;
  }

  // ── Persistance ───────────────────────────────────────────────────────────
  private async persist(
    listingId: string,
    estimate: PriceEstimate,
    featuresUsed: EstimateFeatures,
  ): Promise<void> {
    try {
      await this.prisma.priceEstimate.create({
        data: {
          listingId,
          estimatedPrice: new Prisma.Decimal(estimate.mid),
          confidence: new Prisma.Decimal(estimate.confidence),
          model: estimate.model,
          // `featuresUsed` est un objet plat sérialisable → colonne Json.
          featuresUsed: featuresUsed as unknown as Prisma.InputJsonValue,
        },
      });
    } catch (err) {
      // La persistance ne doit jamais faire échouer la réponse d'analyse.
      this.logger.warn(
        `market-analysis: échec persistance PriceEstimate (${(err as Error).message})`,
      );
    }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────
  private referencePricePerM2(
    listing: Listing,
    surface: number,
    price: number,
  ): number {
    const features = listing.features as Prisma.JsonObject | null;
    const declared = features?.priceM2;
    if (typeof declared === 'number' && declared > 0) {
      return this.round(declared, 0);
    }
    return surface > 0 ? this.round(price / surface, 0) : 0;
  }

  private aiModelName(): string {
    return process.env.OLLAMA_MODEL ?? 'qwen2:latest';
  }

  private parseNumber(text: string): number | null {
    const cleaned = text.replace(/[^\d]/g, '');
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  private toNumber(value: Prisma.Decimal | number | string): number {
    return typeof value === 'number' ? value : Number(value);
  }

  private mean(values: number[]): number {
    return values.reduce((a, b) => a + b, 0) / values.length;
  }

  private median(values: number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
      ? (sorted[mid - 1] + sorted[mid]) / 2
      : sorted[mid];
  }

  /** Écart-type relatif (coefficient de variation) borné à [0, 1]. */
  private relativeSpread(values: number[]): number {
    if (values.length < 2) return MIN_PRICE_BAND;
    const m = this.mean(values);
    if (m === 0) return MIN_PRICE_BAND;
    const variance =
      values.reduce((a, b) => a + (b - m) ** 2, 0) / values.length;
    return Math.min(Math.sqrt(variance) / m, 1);
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
  }

  private round(value: number, decimals: number): number {
    const f = 10 ** decimals;
    return Math.round(value * f) / f;
  }

  private verdict(deltaPct: number): 'under' | 'fair' | 'over' {
    if (deltaPct > 5) return 'under'; // estimation > prix affiché ⇒ bien sous-évalué
    if (deltaPct < -5) return 'over';
    return 'fair';
  }
}
