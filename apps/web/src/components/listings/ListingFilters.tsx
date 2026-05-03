'use client';

import { useState } from 'react';
import { Search, SlidersHorizontal, ChevronDown, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Btn } from '@/components/ui';
import { useAppStore } from '@/store/app.store';
import type { SortOption } from '@/types';

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'relevance', label: 'Pertinence' },
  { value: 'price-asc', label: 'Prix croissant' },
  { value: 'price-desc', label: 'Prix décroissant' },
  { value: 'surface', label: 'Surface' },
  { value: 'score', label: 'Score IA' },
];

export function ListingFilters() {
  const { searchFilters, setSearchFilters } = useAppStore();
  const [showFilters, setShowFilters] = useState(false);

  return (
    <div className="space-y-3">
      {/* Search + filter toggle */}
      <div className="flex gap-2">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-tertiary)]" />
          <input
            type="text"
            placeholder="Appartement Paris 75006, lumineux, calme..."
            value={searchFilters.query}
            onChange={(e) => setSearchFilters({ query: e.target.value })}
            className={cn(
              'w-full pl-9 pr-4 py-2.5 text-sm rounded-[var(--radius-md)]',
              'bg-[var(--color-bg-elevated)] border border-[var(--color-border-default)]',
              'text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)]',
              'focus:outline-none focus:border-[var(--color-accent-primary)] focus:ring-1 focus:ring-[var(--color-accent-primary)]/30',
              'transition-colors duration-200'
            )}
          />
          {searchFilters.query && (
            <button
              onClick={() => setSearchFilters({ query: '' })}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <Btn
          variant={showFilters ? 'primary' : 'secondary'}
          size="md"
          onClick={() => setShowFilters((v) => !v)}
          icon={<SlidersHorizontal className="w-4 h-4" />}
        >
          Filtres
        </Btn>
      </div>

      {/* Expanded filters */}
      {showFilters && (
        <div
          className="rounded-[var(--radius-lg)] border border-[var(--color-border-default)] p-4 animate-drop-in"
          style={{ background: 'var(--color-bg-elevated)' }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Transaction type */}
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1.5">
                Type
              </label>
              <div className="flex gap-1">
                {(['all', 'Vente', 'Location'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setSearchFilters({ transactionType: t })}
                    className={cn(
                      'flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer',
                      searchFilters.transactionType === t
                        ? 'bg-[var(--color-accent-primary)] text-white'
                        : 'bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)] hover:bg-[var(--color-border-default)]'
                    )}
                  >
                    {t === 'all' ? 'Tous' : t}
                  </button>
                ))}
              </div>
            </div>

            {/* Price max */}
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1.5">
                Prix max :{' '}
                <span className="text-[var(--color-text-primary)] font-semibold">
                  {(searchFilters.priceMax / 1_000_000).toFixed(1)} M€
                </span>
              </label>
              <input
                type="range"
                min={50_000}
                max={5_000_000}
                step={50_000}
                value={searchFilters.priceMax}
                onChange={(e) => setSearchFilters({ priceMax: Number(e.target.value) })}
                className="w-full accent-[var(--color-accent-primary)]"
              />
            </div>

            {/* Surface min */}
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1.5">
                Surface min :{' '}
                <span className="text-[var(--color-text-primary)] font-semibold">
                  {searchFilters.surfaceMin} m²
                </span>
              </label>
              <input
                type="range"
                min={0}
                max={300}
                step={10}
                value={searchFilters.surfaceMin}
                onChange={(e) => setSearchFilters({ surfaceMin: Number(e.target.value) })}
                className="w-full accent-[var(--color-accent-primary)]"
              />
            </div>

            {/* Rooms min */}
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1.5">
                Pièces min
              </label>
              <div className="flex gap-1">
                {[0, 1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    onClick={() => setSearchFilters({ roomsMin: n })}
                    className={cn(
                      'flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer',
                      searchFilters.roomsMin === n
                        ? 'bg-[var(--color-accent-primary)] text-white'
                        : 'bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)] hover:bg-[var(--color-border-default)]'
                    )}
                  >
                    {n === 0 ? 'Tous' : `${n}+`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sort */}
      <div className="flex items-center gap-2">
        <span className="text-xs text-[var(--color-text-tertiary)]">Trier par :</span>
        <div className="relative">
          <select
            value={searchFilters.sort}
            onChange={(e) => setSearchFilters({ sort: e.target.value as SortOption })}
            className={cn(
              'text-xs pr-6 pl-2 py-1.5 rounded-md appearance-none cursor-pointer',
              'bg-[var(--color-surface-subtle)] border border-[var(--color-border-default)]',
              'text-[var(--color-text-secondary)] focus:outline-none focus:border-[var(--color-accent-primary)]'
            )}
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <ChevronDown className="absolute right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 text-[var(--color-text-tertiary)] pointer-events-none" />
        </div>
      </div>
    </div>
  );
}
