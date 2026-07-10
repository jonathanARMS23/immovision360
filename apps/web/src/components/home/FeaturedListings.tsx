import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ListingGrid } from '@/components/listings/ListingGrid';
import { LISTINGS } from '@/lib/data';
import type { Listing } from '@/types';

async function fetchFeaturedListings(): Promise<Listing[]> {
  try {
    const res = await fetch(
      `${process.env.INTERNAL_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'}/listings?limit=6&sort=score`,
      { cache: 'no-store' }
    );
    if (!res.ok) throw new Error('fetch failed');
    const json = await res.json();
    return (json.data as Record<string, unknown>[]).map((raw) => ({
      ...raw,
      type: raw.type === 'SALE' ? 'Vente' : 'Location',
      score: (raw.aiScore as number) ?? 0,
      beds: (raw.bedrooms as number) ?? 0,
      images: (raw.images as string[]) ?? [],
      priceM2: (raw.priceM2 as number) ?? 0,
    })) as Listing[];
  } catch {
    return LISTINGS;
  }
}

export async function FeaturedListings() {
  const listings = await fetchFeaturedListings();

  return (
    <section className="py-16 px-4" style={{ background: 'var(--color-bg-primary)' }}>
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex items-end justify-between mb-10">
          <div>
            <p className="text-xs font-semibold tracking-widest uppercase text-[var(--color-gold)] mb-2">
              Sélection IA
            </p>
            <h2
              className="text-3xl font-bold text-[var(--color-text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Biens recommandés
            </h2>
            <p className="text-[var(--color-text-secondary)] mt-1">
              Notre IA a analysé des milliers d’annonces pour vous
            </p>
          </div>
          <Link
            href="/search"
            className="hidden sm:flex items-center gap-2 text-sm font-medium text-[var(--color-accent-primary)] hover:text-[var(--color-accent-hover)] transition-colors"
          >
            Voir toutes les annonces
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <ListingGrid listings={listings} columns={3} />

        <div className="mt-8 text-center sm:hidden">
          <Link
            href="/search"
            className="inline-flex items-center gap-2 text-sm font-medium text-[var(--color-accent-primary)]"
          >
            Voir toutes les annonces
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
