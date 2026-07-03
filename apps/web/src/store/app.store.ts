'use client';

import { create } from 'zustand';
import { listingsApi } from '@/lib/api';
import type { SearchFilters, ViewMode } from '@/types';

interface AuthUser {
  id: string;
  email: string;
  fullName?: string;
  role: string;
}

interface AppState {
  searchFilters: SearchFilters;
  viewMode: ViewMode;
  favoriteIds: Set<string>;
  user: AuthUser | null;
  setSearchFilters: (filters: Partial<SearchFilters>) => void;
  setViewMode: (mode: ViewMode) => void;
  toggleFavorite: (id: string) => void;
  isFavorite: (id: string) => boolean;
  setUser: (user: AuthUser | null) => void;
  hydrateFavorites: () => Promise<void>;
  logout: () => void;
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
  viewMode: 'split',
  favoriteIds: new Set<string>(),
  user: null,

  setSearchFilters: (filters) =>
    set((state) => ({
      searchFilters: { ...state.searchFilters, ...filters },
    })),

  setViewMode: (mode) => set({ viewMode: mode }),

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

  logout: () => {
    if (typeof window !== 'undefined') localStorage.removeItem('iv_token');
    set({ user: null });
  },
}));
