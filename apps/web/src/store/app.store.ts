'use client';

import { create } from 'zustand';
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

  toggleFavorite: (id) =>
    set((state) => {
      const next = new Set(state.favoriteIds);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return { favoriteIds: next };
    }),

  isFavorite: (id) => get().favoriteIds.has(id),

  setUser: (user) => set({ user }),

  logout: () => {
    if (typeof window !== 'undefined') localStorage.removeItem('iv_token');
    set({ user: null });
  },
}));
