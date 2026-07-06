'use client';

import { create } from 'zustand';
import { listingsApi } from '@/lib/api';
import type { SearchFilters, ViewMode, ParsedSearchQuery } from '@/types';

interface AuthUser {
  id: string;
  email: string;
  fullName?: string;
  role: string;
}

interface AppState {
  searchFilters: SearchFilters;
  /** Filtres NLP détectés pour la dernière requête (chips). `null` = pas de requête. */
  parsedFilters: ParsedSearchQuery | null;
  viewMode: ViewMode;
  favoriteIds: Set<string>;
  user: AuthUser | null;
  setSearchFilters: (filters: Partial<SearchFilters>) => void;
  setParsedFilters: (parsed: ParsedSearchQuery | null) => void;
  setViewMode: (mode: ViewMode) => void;
  toggleFavorite: (id: string) => void;
  isFavorite: (id: string) => boolean;
  setUser: (user: AuthUser | null) => void;
  hydrateFavorites: () => Promise<void>;
  hydrateViewMode: () => void;
  logout: () => void;
}

const VIEW_MODE_STORAGE_KEY = 'iv_view_mode';
const VIEW_MODES: readonly ViewMode[] = ['split', 'list', 'map'];

function isViewMode(value: string | null): value is ViewMode {
  return value !== null && (VIEW_MODES as readonly string[]).includes(value);
}

export const useAppStore = create<AppState>((set, get) => ({
  searchFilters: {
    query: '',
    transactionType: 'all',
    priceMax: 5_000_000,
    surfaceMin: 0,
    roomsMin: 0,
    sort: 'relevance',
  },
  parsedFilters: null,
  viewMode: 'split',
  favoriteIds: new Set<string>(),
  user: null,

  setSearchFilters: (filters) =>
    set((state) => ({
      searchFilters: { ...state.searchFilters, ...filters },
    })),

  setParsedFilters: (parsed) => set({ parsedFilters: parsed }),

  setViewMode: (mode) => {
    // Persist the chosen view so it survives reloads. localStorage (not the
    // querystring) is used deliberately: it avoids wrapping the client page in
    // a Suspense boundary for `useSearchParams` (Next 15 CSR-bailout) while
    // still surviving reloads. Mirrors the `iv_token` pattern already used here.
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
      } catch {
        // Storage unavailable (private mode / quota) — keep in-memory state only.
      }
    }
    set({ viewMode: mode });
  },

  toggleFavorite: (id) => {
    const { user, favoriteIds } = get();
    const wasFav = favoriteIds.has(id);

    // Optimistic update
    set((state) => {
      const next = new Set(state.favoriteIds);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { favoriteIds: next };
    });

    // Persist to API when authenticated — rollback on failure
    if (user) {
      void (wasFav ? listingsApi.unsave(id) : listingsApi.save(id)).catch(() => {
        set((state) => {
          const next = new Set(state.favoriteIds);
          if (wasFav) next.add(id);
          else next.delete(id);
          return { favoriteIds: next };
        });
      });
    }
  },

  isFavorite: (id) => get().favoriteIds.has(id),

  setUser: (user) => set({ user }),

  hydrateFavorites: async () => {
    if (typeof window === 'undefined' || !localStorage.getItem('iv_token')) return;
    try {
      const saved = await listingsApi.getSaved();
      set({ favoriteIds: new Set(saved.map((listing) => listing.id)) });
    } catch {
      // Silent failure — favorites stay as-is (e.g. optimistic local state)
    }
  },

  hydrateViewMode: () => {
    if (typeof window === 'undefined') return;
    try {
      const stored = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
      if (isViewMode(stored)) set({ viewMode: stored });
    } catch {
      // Storage unavailable — keep the default view mode.
    }
  },

  logout: () => {
    if (typeof window !== 'undefined') localStorage.removeItem('iv_token');
    set({ user: null });
  },
}));
