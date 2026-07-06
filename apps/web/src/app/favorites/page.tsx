'use client';

import { useEffect, useMemo, useState } from 'react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { ListingCard } from '@/components/listings/ListingCard';
import { EmptyState } from '@/components/ui';
import { useAppStore } from '@/store/app.store';
import { listingsApi } from '@/lib/api';
import { LISTINGS } from '@/lib/data';
import type { Listing } from '@/types';

export default function FavoritesPage() {
  const { favoriteIds, user, hydrateFavorites } = useAppStore();
  const [saved, setSaved] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      await hydrateFavorites();
      if (typeof window !== 'undefined' && localStorage.getItem('iv_token')) {
        try {
          const listings = await listingsApi.getSaved();
          if (active) setSaved(listings);
        } catch {
          if (active) setSaved(LISTINGS);
        }
      } else if (active) {
        // Not authenticated: favorites are held locally as ids → resolve from catalog.
        setSaved(LISTINGS);
      }
      if (active) setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, [hydrateFavorites]);

  // Reflect the live favorite set so un-favoriting from a card updates the grid.
  const favorites = useMemo(
    () => saved.filter((listing) => favoriteIds.has(listing.id)),
    [saved, favoriteIds]
  );

  return (
    <>
      <Navbar />
      <div className="pt-16" style={{ background: 'var(--color-bg-primary)', minHeight: '100vh' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <header className="mb-6">
            <h1
              className="text-2xl font-bold text-[var(--color-text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Mes favoris
            </h1>
            <p className="text-sm text-[var(--color-text-tertiary)] mt-1">
              {loading
                ? 'Chargement…'
                : `${favorites.length} bien${favorites.length > 1 ? 's' : ''} sauvegardé${favorites.length > 1 ? 's' : ''}`}
            </p>
          </header>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="rounded-[var(--radius-lg)] h-80 animate-pulse border border-[var(--color-border-default)]"
                  style={{ background: 'var(--color-bg-elevated)' }}
                />
              ))}
            </div>
          ) : favorites.length === 0 ? (
            <EmptyState
              illustration="favorites"
              title="Aucun favori pour l’instant"
              description={
                user
                  ? 'Enregistrez les biens qui vous intéressent en cliquant sur le cœur — vous les retrouverez ici.'
                  : 'Cliquez sur le cœur d’une annonce pour la sauvegarder et la retrouver ici à tout moment.'
              }
              action={{ label: 'Découvrir les biens', href: '/search' }}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {favorites.map((listing) => (
                <ListingCard key={listing.id} listing={listing} />
              ))}
            </div>
          )}
        </div>
      </div>
      <Footer />
    </>
  );
}
