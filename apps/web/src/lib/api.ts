import axios from 'axios';
import type { Listing, Deal, Investment, AgentInfo, ParsedSearchQuery } from '@/types';

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001',
  timeout: 10_000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('iv_token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Error enrichie avec le status HTTP pour un traitement différencié côté UI.
export class ApiError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

api.interceptors.response.use(
  (res) => res,
  (error: unknown) => {
    if (axios.isAxiosError(error)) {
      const message = (error.response?.data as { message?: string } | undefined)?.message ?? error.message;
      return Promise.reject(new ApiError(message, error.response?.status));
    }
    return Promise.reject(error);
  }
);

// ── Adapters ──────────────────────────────────────

function adaptListing(raw: Record<string, unknown>): Listing {
  return {
    ...raw,
    type: raw.type === 'SALE' ? 'Vente' : 'Location',
    score: (raw.aiScore as number) ?? (raw.score as number) ?? 0,
    beds: (raw.bedrooms as number) ?? (raw.beds as number) ?? 0,
    images: (raw.images as string[]) ?? [],
    priceM2: (raw.priceM2 as number) ?? 0,
    agent: adaptAgent(raw.owner as Record<string, unknown> | undefined),
  } as unknown as Listing;
}

/**
 * Mappe l'owner (User + AgentProfile) renvoyé par l'API vers AgentInfo (B8).
 * Renvoie undefined si aucun owner n'est fourni (ex. liste paginée qui n'inclut
 * pas la relation) — la card agent affichera alors un état générique.
 * Aucune valeur factice : rating/avgResponseMinutes restent undefined si null.
 */
function adaptAgent(owner?: Record<string, unknown>): AgentInfo | undefined {
  if (!owner) return undefined;
  const profile = owner.agentProfile as Record<string, unknown> | null | undefined;
  const rating = profile?.rating != null ? Number(profile.rating) : undefined;
  const avgResponseMinutes =
    profile?.avgResponseMinutes != null ? Number(profile.avgResponseMinutes) : undefined;
  return {
    name: (owner.fullName as string) ?? 'Agent ImmoVision',
    avatarUrl: (owner.avatarUrl as string) ?? undefined,
    agencyName: (profile?.agencyName as string) ?? undefined,
    isVerified: Boolean(profile?.isVerifiedPro ?? owner.isVerified ?? false),
    rating,
    reviewCount: (profile?.reviewCount as number) ?? 0,
    salesCount: (profile?.salesCount as number) ?? 0,
    avgResponseMinutes,
  };
}

const INVEST_STATUS_LABEL: Record<string, Investment['status']> = {
  ACTIVE: 'Actif',
  PENDING: 'Actif',
  EXITED: 'Liquidé',
  DEFAULTED: 'Liquidé',
};

function adaptInvestment(raw: Record<string, unknown>): Investment {
  const deal = raw.deal as Record<string, unknown> | undefined;
  const amount = Number(raw.amount ?? 0);
  const nav = raw.nav != null ? Number(raw.nav) : amount;
  const dateSource = (raw.signedAt as string) ?? (raw.createdAt as string);
  return {
    id: raw.id as string,
    dealTitle: (deal?.title as string) ?? '',
    type: (deal?.type as string) ?? '',
    invested: amount,
    currentValue: nav,
    irr: Number(raw.realizedIrr ?? deal?.expectedIrr ?? 0),
    moic: Number(deal?.expectedMoic ?? 0),
    status: INVEST_STATUS_LABEL[raw.status as string] ?? 'Actif',
    date: dateSource ? new Date(dateSource).toLocaleDateString('fr-FR') : '—',
    distributions: Number(raw.totalDistributed ?? 0),
    dealId: raw.dealId as string,
    amount,
    nav,
    deal: deal as Deal | undefined,
  };
}

function adaptDeal(raw: Record<string, unknown>): Deal {
  const raisedAmount = (raw.raisedAmount as number) ?? (raw.raised as number) ?? 0;
  const targetAmount = (raw.targetAmount as number) ?? (raw.total as number) ?? 0;
  return {
    ...raw,
    ticket: (raw.minTicket as number) ?? (raw.ticket as number) ?? 0,
    raised: targetAmount > 0 ? Math.round((raisedAmount / targetAmount) * 100) : 0,
    total: targetAmount,
    raisedAmount,
    targetAmount,
  } as unknown as Deal;
}

// ── Query types ───────────────────────────────────

export interface ListingsQuery {
  type?: 'SALE' | 'RENT';
  city?: string;
  priceMax?: number;
  surfaceMin?: number;
  rooms?: number;
  sort?: 'price_asc' | 'price_desc' | 'score';
  page?: number;
  limit?: number;
}

export interface PaginatedListings {
  data: Listing[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

// ── API services ──────────────────────────────────

export const listingsApi = {
  getAll: async (query: ListingsQuery = {}): Promise<PaginatedListings> => {
    const { data } = await api.get<{ data: Record<string, unknown>[]; meta: PaginatedListings['meta'] }>(
      '/listings',
      { params: query }
    );
    return { ...data, data: data.data.map(adaptListing) };
  },
  getById: async (id: string): Promise<Listing> => {
    const { data } = await api.get<Record<string, unknown>>(`/listings/${id}`);
    return adaptListing(data);
  },
  save: (listingId: string): Promise<void> =>
    api.post(`/listings/${listingId}/save`).then(() => undefined),
  unsave: (listingId: string): Promise<void> =>
    api.delete(`/listings/${listingId}/save`).then(() => undefined),
  getSaved: async (): Promise<Listing[]> => {
    const { data } = await api.get<{ data: Record<string, unknown>[] }>('/listings/saved');
    return data.data.map(adaptListing);
  },
  getSimilar: async (id: string): Promise<Listing[]> => {
    const { data } = await api.get<{ data: Record<string, unknown>[] }>(`/listings/${id}/similar`);
    return data.data.map(adaptListing);
  },
  // B5 backend — analyse de marché IA (estimation, rendement, comparables…).
  // Consommée par B6 (widget fair value) ; réutilisable par C3/E1.
  getMarketAnalysis: async (id: string): Promise<MarketAnalysis> => {
    const { data } = await api.get<MarketAnalysis>(`/listings/${id}/market-analysis`);
    return data;
  },
  // B7 — dépose une offre d'achat inline. Persistée côté backend comme un
  // ContactRequest (lead) avec offerAmount renseigné.
  makeOffer: (listingId: string, payload: OfferPayload): Promise<void> =>
    api.post(`/listings/${listingId}/offer`, payload).then(() => undefined),
};

// ── Analyse de marché IA (B5 backend, consommée par B6/C3/E1) ─────────────

export type EstimateVerdict = 'under' | 'fair' | 'over';

export interface MarketAnalysisEstimate {
  low: number;
  mid: number;
  high: number;
  confidence: number;
  model: string;
}

export interface MarketAnalysisComparable {
  id: string;
  title: string;
  price: number;
  surfaceM2: number;
  pricePerM2: number;
  city: string;
  district: string | null;
  pricePerM2DeltaPct: number;
}

export interface MarketAnalysisRentalYield {
  monthlyRentEstimate: number;
  annualRentEstimate: number;
  grossYieldPct: number;
  source: string;
}

export interface MarketAnalysisSellingTime {
  averageDays: number;
  source: string;
  sampleSize: number;
}

export interface MarketAnalysisNeighborhood {
  avgPricePerM2: number;
  pricePerM2DeltaPct: number;
  sampleSize: number;
}

export interface MarketAnalysisPricePoint {
  month: string;
  price: number;
}

export interface MarketAnalysis {
  listingId: string;
  displayedPrice: number;
  pricePerM2: number;
  estimate: MarketAnalysisEstimate;
  estimateVsDisplayedPct: number;
  estimateVerdict: EstimateVerdict;
  rentalYield: MarketAnalysisRentalYield;
  sellingTime: MarketAnalysisSellingTime;
  comparables: MarketAnalysisComparable[];
  neighborhood: MarketAnalysisNeighborhood;
  priceHistory: MarketAnalysisPricePoint[];
  syntheticPriceHistory: boolean;
  generatedAt: string;
}

export interface OfferPayload {
  offerAmount: number;
  name: string;
  email: string;
  phone?: string;
  message?: string;
}

export const dealsApi = {
  getAll: async (): Promise<Deal[]> => {
    const { data } = await api.get<Record<string, unknown>[]>('/deals');
    return data.map(adaptDeal);
  },
  getById: async (id: string): Promise<Deal> => {
    const { data } = await api.get<Record<string, unknown>>(`/deals/${id}`);
    return adaptDeal(data);
  },
};

export const searchApi = {
  query: async (q: string): Promise<{ listings: Listing[]; deals: Deal[] }> => {
    const { data } = await api.get<{ listings?: Record<string, unknown>[]; deals?: Record<string, unknown>[] }>(
      '/search',
      { params: { q } }
    );
    return {
      listings: (data.listings ?? []).map(adaptListing),
      deals: (data.deals ?? []).map(adaptDeal),
    };
  },

  // Parsing NLP seul (pas de requête DB) — alimente les chips de filtres
  // détectés avant/pendant la recherche. Voir B2 backend.
  parse: async (q: string): Promise<ParsedSearchQuery> => {
    const { data } = await api.get<Partial<ParsedSearchQuery>>('/search/parse', { params: { q } });
    return {
      city: data.city,
      rooms: data.rooms,
      priceMax: data.priceMax,
      priceMin: data.priceMin,
      surfaceMin: data.surfaceMin,
      type: data.type,
      postalCode: data.postalCode,
      features: Array.isArray(data.features) ? data.features : [],
      freeText: typeof data.freeText === 'string' ? data.freeText : '',
      source: data.source ?? 'heuristic',
    };
  },
};

// ── Estimation publique ad hoc (E1 — /estimate) ──────────────────────────
// Endpoints publics (sans auth) : POST /ai/estimate (throttle 10/min) et
// POST /ai/estimate/lead (throttle 5/min). Voir docs/features/e1-estimate-backend.md.

/** État du bien — miroir de `PropertyCondition` (backend market-analysis). */
export type PropertyCondition = 'NEW' | 'RENOVATED' | 'GOOD' | 'TO_REFRESH' | 'TO_RENOVATE';

export interface EstimateInput {
  city: string;
  postalCode?: string;
  address?: string;
  type?: 'SALE' | 'RENT';
  surface: number;
  rooms?: number;
  condition?: PropertyCondition;
}

/** Réponse de `POST /ai/estimate` — miroir de `AdHocEstimate` (backend). */
export interface AdHocEstimate {
  estimate: { low: number; mid: number; high: number; confidence: number; model: string };
  pricePerM2: number;
  comparablesCount: number;
  neighborhoodAvgPricePerM2: number;
  condition: PropertyCondition;
  conditionFactor: number;
  /** Sur quoi repose l'estimation ; `insufficient` = pas de fourchette fiable. */
  basedOn: 'comparables' | 'neighborhood' | 'insufficient';
  disclaimer: string;
  generatedAt: string;
}

export interface EstimateLeadInput extends EstimateInput {
  name: string;
  email: string;
  phone?: string;
}

export interface EstimateLeadResult {
  leadId: string;
  status: string;
  estimate: AdHocEstimate;
}

export const estimateApi = {
  estimate: async (input: EstimateInput): Promise<AdHocEstimate> => {
    const { data } = await api.post<AdHocEstimate>('/ai/estimate', input);
    return data;
  },
  captureLead: async (input: EstimateLeadInput): Promise<EstimateLeadResult> => {
    const { data } = await api.post<EstimateLeadResult>('/ai/estimate/lead', input);
    return data;
  },
};

export const authApi = {
  login: async (email: string, password: string) => {
    const { data } = await api.post<{ token?: string; access_token?: string; user: unknown }>('/auth/login', { email, password });
    const token = data.token ?? data.access_token;
    if (token && typeof window !== 'undefined') {
      localStorage.setItem('iv_token', token);
    }
    return data;
  },
  register: async (email: string, password: string, fullName: string) => {
    const { data } = await api.post('/auth/register', { email, password, fullName });
    return data;
  },
  me: async () => {
    const { data } = await api.get('/auth/me');
    return data;
  },
  logout: () => {
    if (typeof window !== 'undefined') localStorage.removeItem('iv_token');
  },
};

export interface PortfolioSummary {
  totalInvested: number;
  totalNav: number;
  totalIRR: number;
  totalDistributed: number;
  nbDeals: number;
  activeDeals: number;
  performance: number;
}

export interface PortfolioSnapshotPoint {
  id: string;
  totalNav: number;
  totalInvested: number;
  totalIrr: number;
  performance: number;
  createdAt: string;
}

export type UpcomingEventType =
  | 'CALL_OF_FUNDS'
  | 'DISTRIBUTION'
  | 'SHAREHOLDERS_MEETING'
  | 'CONSTRUCTION_UPDATE'
  | 'REPORT'
  | 'OTHER';

export interface UpcomingEvent {
  id: string;
  dealId: string;
  title: string;
  content: string;
  type: UpcomingEventType;
  scheduledAt: string;
  amount: number | null;
}

export interface CreateInvestmentInput {
  dealId: string;
  amount: number;
}

export const investmentsApi = {
  create: async (input: CreateInvestmentInput): Promise<Investment> => {
    const { data } = await api.post<Record<string, unknown>>('/investments', input);
    return adaptInvestment(data);
  },
  getMy: async (): Promise<Investment[]> => {
    const { data } = await api.get<Record<string, unknown>[]>('/investments/my');
    return data.map(adaptInvestment);
  },
  getSummary: async (): Promise<PortfolioSummary> => {
    const { data } = await api.get<PortfolioSummary>('/investments/portfolio-summary');
    return data;
  },
  getHistory: async (): Promise<PortfolioSnapshotPoint[]> => {
    const { data } = await api.get<Record<string, unknown>[]>('/investments/portfolio-history');
    return data.map((s) => ({
      id: s.id as string,
      totalNav: Number(s.totalNav),
      totalInvested: Number(s.totalInvested),
      totalIrr: Number(s.totalIrr),
      performance: Number(s.performance),
      createdAt: s.createdAt as string,
    }));
  },
  getUpcomingEvents: async (): Promise<UpcomingEvent[]> => {
    const { data } = await api.get<Record<string, unknown>[]>('/investments/upcoming-events');
    return data.map((e) => ({
      id: e.id as string,
      dealId: e.dealId as string,
      title: e.title as string,
      content: e.content as string,
      type: e.type as UpcomingEventType,
      scheduledAt: e.scheduledAt as string,
      amount: e.amount != null ? Number(e.amount) : null,
    }));
  },
};

// ── Agent (espace pro) ────────────────────────────

export type AgentListingStatus = 'DRAFT' | 'ACTIVE' | 'UNDER_OFFER' | 'SOLD' | 'RENTED';

/**
 * Vue de gestion d'une annonce côté agent — dérivée des lignes brutes renvoyées
 * par `GET /agent/listings` (tous statuts, DRAFT inclus). Distincte de `Listing`
 * (vue publique) : pas d'`agent`/`score` ici, mais le `status` et `viewCount`
 * réels, utiles au tableau de bord.
 */
export interface AgentListing {
  id: string;
  title: string;
  city: string;
  price: number;
  type: 'Vente' | 'Location';
  status: AgentListingStatus;
  viewCount: number;
  images: string[];
  createdAt: string;
}

function adaptAgentListing(raw: Record<string, unknown>): AgentListing {
  return {
    id: raw.id as string,
    title: (raw.title as string) ?? '',
    city: (raw.city as string) ?? '',
    price: Number(raw.price ?? 0),
    type: raw.type === 'RENT' ? 'Location' : 'Vente',
    status: (raw.status as AgentListingStatus) ?? 'DRAFT',
    viewCount: Number(raw.viewCount ?? 0),
    images: (raw.images as string[]) ?? [],
    createdAt: (raw.createdAt as string) ?? '',
  };
}

/** Payload de création d'annonce — miroir de `CreateListingDto` (C3). */
export interface CreateListingInput {
  title: string;
  price: number;
  city: string;
  surface: number;
  rooms: number;
  bedrooms: number;
  description?: string;
  district?: string;
  bathrooms?: number;
  type?: 'SALE' | 'RENT';
  status?: AgentListingStatus;
  dpe?: string;
  lat?: number;
  lng?: number;
  images?: string[];
  // Équipements (miroir de CreateListingDto) — utilisés par le wizard C3.
  floor?: number;
  totalFloors?: number;
  parking?: number;
  cellar?: boolean;
  balcony?: boolean;
  terrace?: boolean;
  pool?: boolean;
  elevator?: boolean;
}

// ── Agent leads (#21) ─────────────────────────────
export type LeadStatus = 'NEW' | 'CONTACTED' | 'CONVERTED' | 'CLOSED';
export type LeadSource = 'CONTACT' | 'OFFER' | 'ESTIMATE';

export interface AgentLead {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  source: LeadSource;
  status: LeadStatus;
  offerAmount: number | null;
  createdAt: string;
  listing: { id: string; title: string } | null;
}

export interface AgentLeadsStats {
  total: number;
  byStatus: Record<LeadStatus, number>;
  bySource: Record<LeadSource, number>;
  responseRatePct: number;
}

export interface AgentLeadsResponse {
  data: AgentLead[];
  meta: { total: number; page: number; limit: number; totalPages: number };
  stats: AgentLeadsStats;
}

export const agentApi = {
  getMyListings: async (): Promise<AgentListing[]> => {
    const { data } = await api.get<{ data: Record<string, unknown>[] }>('/agent/listings');
    return (data.data ?? []).map(adaptAgentListing);
  },
  getLeads: async (): Promise<AgentLeadsResponse> => {
    const { data } = await api.get<AgentLeadsResponse>('/agent/leads');
    return data;
  },
  uploadPhotos: async (files: File[]): Promise<string[]> => {
    const form = new FormData();
    files.forEach((file) => form.append('files', file));
    const { data } = await api.post<{ urls: string[] }>('/listings/photos', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.urls;
  },
  createListing: async (input: CreateListingInput): Promise<AgentListing> => {
    const { data } = await api.post<Record<string, unknown>>('/listings', input);
    return adaptAgentListing(data);
  },
};

// ── KYC ───────────────────────────────────────────

export type KycStatus = 'NONE' | 'PENDING' | 'VERIFIED' | 'REJECTED';
export type KycDocType = 'ID_CARD' | 'PASSPORT' | 'PROOF_ADDR' | 'BANK_STMT';
export type KycDocStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED';

export interface KycDocument {
  id: string;
  type: KycDocType;
  status: KycDocStatus;
  fileUrl: string;
  createdAt?: string;
}

export interface KycStatusResponse {
  kycStatus: KycStatus;
  documents: KycDocument[];
}

export const kycApi = {
  getStatus: async (): Promise<KycStatusResponse> => {
    const { data } = await api.get<KycStatusResponse>('/kyc/status');
    return data;
  },
  submitDocument: async (input: { type: KycDocType; fileUrl: string }): Promise<KycDocument> => {
    const { data } = await api.post<KycDocument>('/kyc/documents', input);
    return data;
  },
};

export default api;
