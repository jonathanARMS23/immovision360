'use client';

import { useState, useEffect, useCallback } from 'react';
import { LayoutGrid, Map, Columns2, Flame } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { ListingCard } from '@/components/listings/ListingCard';
import { ListingFilters } from '@/components/listings/ListingFilters';
import { MapboxListingsMap } from '@/components/map/MapboxListingsMap';
import { DetectedFilterChips } from '@/components/search/DetectedFilterChips';
import { EmptyState } from '@/components/ui';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app.store';
import { listingsApi, searchApi } from '@/lib/api';
import { useNlpParse } from '@/hooks/useNlpParse';
import { omitFilter, stringifyParsed, type FilterChipKey } from '@/lib/nlp-search';
import { LISTINGS } from '@/lib/data';
import type { Listing, ViewMode } from '@/types';

const VIEW_OPTIONS: { mode: ViewMode; icon: React.ReactNode; label: string }[] = [
  { mode: 'split', icon: <Columns2 className="w-4 h-4" />, label: 'Split' },
  { mode: 'list', icon: <LayoutGrid className="w-4 h-4" />, label: 'Liste' },
  { mode: 'map', icon: <Map className="w-4 h-4" />, label: 'Carte' },
];

function ListingSkeleton() {
  return (
    <div className="rounded-[var(--radius-lg)] overflow-hidden border border-[var(--color-border-default)] animate-pulse"
      style={{ background: 'var(--color-bg-elevated)' }}>
      <div className="flex gap-3 p-3">
        <div className="w-24 h-20 rounded-lg flex-shrink-0 bg-[var(--color-border-default)]" />
        <div className="flex-1 space-y-2">
          <div className="h-4 bg-[var(--color-border-default)] rounded w-3/4" />
          <div className="h-3 bg-[var(--color-border-default)] rounded w-1/2" />
          <div className="h-4 bg-[var(--color-border-default)] rounded w-1/3" />
        </div>
      </div>
    </div>
  );
}

function CardSkeleton() {
  return (
    <div className="rounded-[var(--radius-lg)] overflow-hidden border border-[var(--color-border-default)] animate-pulse"
      style={{ background: 'var(--color-bg-elevated)' }}>
      <div className="h-48 bg-[var(--color-border-default)]" />
      <div className="p-4 space-y-3">
        <div className="h-4 bg-[var(--color-border-default)] rounded w-3/4" />
        <div className="h-3 bg-[var(--color-border-default)] rounded w-1/2" />
        <div className="h-6 bg-[var(--color-border-default)] rounded w-1/3" />
      </div>
    </div>
  );
}

const DEFAULT_FILTERS = {
  query: '',
  transactionType: 'all',
  priceMax: 5_000_000,
  surfaceMin: 0,
  roomsMin: 0,
  sort: 'relevance',
} as const;

export default function SearchPage() {
  const {
    searchFilters,
    viewMode,
    setViewMode,
    setSearchFilters,
    hydrateViewMode,
    parsedFilters,
    setParsedFilters,
  } = useAppStore();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [listings, setListings] = useState<Listing[]>([]);
  // `loading` est DÉRIVÉ : true tant que les filtres courants ne sont pas ceux du
  // dernier résultat abouti. `searchFilters` vient du store (référence stable
  // tant qu'il ne change pas) → comparaison par référence fiable. Aucun setState
  // synchrone dans l'effet (tout est dans les callbacks async).
  const [settledFilters, setSettledFilters] = useState<typeof searchFilters | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        if (searchFilters.query) {
          const result = await searchApi.query(searchFilters.query);
          if (active) setListings(result.listings);
          return;
        }

        const params: Parameters<typeof listingsApi.getAll>[0] = {};

        if (searchFilters.transactionType !== 'all') {
          params.type = searchFilters.transactionType === 'Vente' ? 'SALE' : 'RENT';
        }
        if (searchFilters.priceMax < 5_000_000) params.priceMax = searchFilters.priceMax;
        if (searchFilters.surfaceMin > 0) params.surfaceMin = searchFilters.surfaceMin;
        if (searchFilters.roomsMin > 0) params.rooms = searchFilters.roomsMin;
        if (searchFilters.sort === 'price-asc') params.sort = 'price_asc';
        else if (searchFilters.sort === 'price-desc') params.sort = 'price_desc';
        else if (searchFilters.sort === 'score') params.sort = 'score';

        const result = await listingsApi.getAll(params);
        if (active) setListings(result.data);
      } catch {
        if (active) setListings(LISTINGS);
      } finally {
        if (active) setSettledFilters(searchFilters);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [searchFilters]);

  const loading = settledFilters !== searchFilters;

  // Restore the persisted view mode on mount (localStorage). Kept out of the
  // store's initial state to avoid SSR/CSR hydration mismatches.
  useEffect(() => {
    hydrateViewMode();
  }, [hydrateViewMode]);

  // Parse the free-text query (NLP) to surface detected-filter chips (B2). The
  // backend remains the single parser; this only drives the UI feedback.
  const { parsed } = useNlpParse(searchFilters.query);
  useEffect(() => {
    setParsedFilters(searchFilters.query.trim() ? parsed : null);
  }, [parsed, searchFilters.query, setParsedFilters]);

  // Removing a chip rebuilds the query without that filter → re-parse + re-search.
  const handleRemoveFilter = useCallback(
    (key: FilterChipKey, value?: string) => {
      if (!parsedFilters) return;
      const next = omitFilter(parsedFilters, key, value);
      setParsedFilters(next);
      setSearchFilters({ query: stringifyParsed(next) });
    },
    [parsedFilters, setParsedFilters, setSearchFilters]
  );

  const skeletonCount = viewMode === 'list' ? 6 : 4;

  const hasActiveFilters =
    searchFilters.query !== '' ||
    searchFilters.transactionType !== 'all' ||
    searchFilters.priceMax < 5_000_000 ||
    searchFilters.surfaceMin > 0 ||
    searchFilters.roomsMin > 0;

  const heatmapLegend = showHeatmap ? (
    <div
      data-testid="heatmap-legend"
      className="absolute bottom-3 right-3 z-10 flex items-center gap-2 rounded-[var(--radius-md)] px-3 py-2 shadow-[var(--shadow-md)] border border-[var(--color-border-default)]"
      style={{ background: 'var(--color-bg-elevated)' }}
    >
      <span className="text-[10px] font-medium text-[var(--color-text-secondary)]">Accessible</span>
      <span
        className="h-2 w-24 rounded-full"
        style={{ background: 'linear-gradient(90deg, #16A34A, #84CC16, #EAB308, #F97316, #DC2626)' }}
      />
      <span className="text-[10px] font-medium text-[var(--color-text-secondary)]">Cher</span>
    </div>
  ) : null;

  const searchEmptyState = (
    <EmptyState
      illustration="search"
      title="Aucun bien ne correspond"
      description={
        hasActiveFilters
          ? 'Vos critères sont peut-être trop restrictifs. Élargissez la recherche pour découvrir plus de biens.'
          : 'Aucun bien disponible pour le moment. Revenez bientôt ou explorez d’autres secteurs.'
      }
      action={
        hasActiveFilters
          ? { label: 'Réinitialiser la recherche', onClick: () => setSearchFilters(DEFAULT_FILTERS) }
          : { label: 'Retour à l’accueil', href: '/' }
      }
    />
  );

  return (
    <>
      <Navbar />
      <div className="pt-16" style={{ background: 'var(--color-bg-primary)', minHeight: '100vh' }}>
        {/* Sticky top bar */}
        <div
          className="sticky top-16 z-40 px-4 py-3 border-b border-[var(--color-border-default)]"
          style={{ background: 'var(--color-bg-elevated)' }}
        >
          <div className="max-w-7xl mx-auto">
            <div className="flex items-start gap-3">
              <div className="flex-1">
                <ListingFilters />
              </div>
              {/* View toggle */}
              <div
                role="group"
                aria-label="Mode d’affichage des résultats"
                className="flex items-center gap-1 border border-[var(--color-border-default)] rounded-[var(--radius-md)] p-0.5 flex-shrink-0"
              >
                {VIEW_OPTIONS.map((v) => (
                  <button
                    key={v.mode}
                    onClick={() => setViewMode(v.mode)}
                    title={v.label}
                    aria-label={`Vue ${v.label}`}
                    aria-pressed={viewMode === v.mode}
                    className={cn(
                      'p-2 rounded-md transition-colors cursor-pointer',
                      viewMode === v.mode
                        ? 'bg-[var(--color-accent-primary)] text-white'
                        : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)]'
                    )}
                  >
                    {v.icon}
                  </button>
                ))}
              </div>

              {/* Heatmap toggle — only relevant when a map is on screen (B4) */}
              {(viewMode === 'map' || viewMode === 'split') && (
                <button
                  onClick={() => setShowHeatmap((v) => !v)}
                  aria-pressed={showHeatmap}
                  aria-label="Afficher la heatmap des prix"
                  title="Heatmap prix"
                  className={cn(
                    'flex items-center gap-1.5 px-2.5 py-2 rounded-[var(--radius-md)] border text-xs font-medium transition-colors cursor-pointer flex-shrink-0',
                    showHeatmap
                      ? 'bg-[var(--color-accent-primary)] text-white border-transparent'
                      : 'text-[var(--color-text-secondary)] border-[var(--color-border-default)] hover:bg-[var(--color-surface-subtle)]'
                  )}
                >
                  <Flame className="w-4 h-4" />
                  <span className="hidden sm:inline">Prix</span>
                </button>
              )}
            </div>

            {/* Detected NLP filter chips (B2) */}
            <DetectedFilterChips
              parsed={parsedFilters}
              onRemove={handleRemoveFilter}
              className="mt-3"
            />

            <p className="text-xs text-[var(--color-text-tertiary)] mt-2">
              {loading
                ? 'Chargement...'
                : `${listings.length} bien${listings.length > 1 ? 's' : ''} trouvé${listings.length > 1 ? 's' : ''}`}
            </p>
          </div>
        </div>

        {/* Content — keyed on viewMode so switching modes replays a light
            fade-in. `animate-fade-slide-in` is neutralised under
            `prefers-reduced-motion` by the global rule in globals.css (B11). */}
        <div
          key={viewMode}
          className="max-w-7xl mx-auto px-4 py-6 animate-fade-slide-in"
          data-testid="search-view"
          data-view-mode={viewMode}
        >
          {/* Split view */}
          {viewMode === 'split' && (
            <div className="flex gap-6">
              {/* List */}
              <div className="w-full lg:w-[54%] space-y-4">
                {loading ? (
                  Array.from({ length: skeletonCount }).map((_, i) => <ListingSkeleton key={i} />)
                ) : listings.length === 0 ? (
                  searchEmptyState
                ) : (
                  listings.map((listing) => (
                    <div
                      key={listing.id}
                      className={cn(
                        'rounded-[var(--radius-lg)] overflow-hidden border transition-all duration-200',
                        expandedId === listing.id
                          ? 'border-[var(--color-accent-primary)]'
                          : 'border-[var(--color-border-default)]'
                      )}
                      style={{ background: 'var(--color-bg-elevated)' }}
                    >
                      <div
                        className="flex gap-3 p-3 cursor-pointer"
                        onClick={() => setExpandedId(expandedId === listing.id ? null : listing.id)}
                      >
                        <div
                          className="w-24 h-20 rounded-lg flex-shrink-0 bg-cover bg-center"
                          style={{
                            backgroundImage: `url(${listing.images?.[0] ?? ''})`,
                          }}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-sm text-[var(--color-text-primary)] line-clamp-2">
                            {listing.title}
                          </p>
                          <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">{listing.city}</p>
                          <div className="flex items-center gap-2 mt-2">
                            <span className="text-sm font-bold text-[var(--color-text-primary)]">
                              {listing.price >= 1_000_000
                                ? `${(listing.price / 1_000_000).toFixed(2)} M€`
                                : listing.type === 'Location'
                                ? `${listing.price.toLocaleString('fr-FR')} €/mois`
                                : `${Math.round(listing.price / 1000)} k€`}
                            </span>
                            <span className="text-xs text-[var(--color-text-tertiary)]">
                              · {listing.surface} m² · {listing.rooms} p.
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Map */}
              <div className="hidden lg:block lg:w-[46%]">
                <div className="sticky top-36 h-[calc(100vh-10rem)] relative">
                  <MapboxListingsMap listings={listings} height="100%" showHeatmap={showHeatmap} />
                  {heatmapLegend}
                </div>
              </div>
            </div>
          )}

          {/* List view */}
          {viewMode === 'list' && (
            <div>
              {loading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {Array.from({ length: skeletonCount }).map((_, i) => <CardSkeleton key={i} />)}
                </div>
              ) : listings.length === 0 ? (
                searchEmptyState
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {listings.map((listing) => (
                    <ListingCard key={listing.id} listing={listing} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Map view */}
          {viewMode === 'map' && (
            <div className="relative" style={{ height: 'calc(100vh - 10rem)' }}>
              <MapboxListingsMap listings={listings} height="100%" showHeatmap={showHeatmap} />
              {heatmapLegend}
              {/* Floating list */}
              <div className="absolute top-4 left-4 w-72 max-h-80 overflow-y-auto rounded-[var(--radius-lg)] shadow-[var(--shadow-lg)]"
                style={{ background: 'var(--color-bg-elevated)' }}>
                <div className="p-3 border-b border-[var(--color-border-default)]">
                  <p className="text-xs font-semibold text-[var(--color-text-secondary)]">
                    {loading ? 'Chargement...' : `${listings.length} résultat${listings.length > 1 ? 's' : ''}`}
                  </p>
                </div>
                <div className="divide-y divide-[var(--color-border-default)]">
                  {listings.slice(0, 6).map((listing) => (
                    <div key={listing.id} className="p-3 hover:bg-[var(--color-surface-subtle)] cursor-pointer transition-colors">
                      <p className="text-xs font-semibold text-[var(--color-text-primary)] line-clamp-1">{listing.title}</p>
                      <p className="text-xs text-[var(--color-text-tertiary)]">{listing.city}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      <Footer />
    </>
  );
}
