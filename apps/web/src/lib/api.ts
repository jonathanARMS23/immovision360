import axios from 'axios';
import type { Listing, Deal, Investment } from '@/types';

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
  } as unknown as Listing;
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
};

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
