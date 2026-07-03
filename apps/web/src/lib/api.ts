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

api.interceptors.response.use(
  (res) => res,
  (error: unknown) => {
    if (axios.isAxiosError(error)) {
      return Promise.reject(new Error(error.response?.data?.message ?? error.message));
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

export const investmentsApi = {
  getMy: async (): Promise<Investment[]> => {
    const { data } = await api.get<Investment[]>('/investments/my');
    return data;
  },
  getSummary: async () => {
    const { data } = await api.get('/investments/portfolio-summary');
    return data;
  },
};

export default api;
