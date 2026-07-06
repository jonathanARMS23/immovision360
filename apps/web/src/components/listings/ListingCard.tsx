'use client';

import { useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import { Heart, BedDouble, Square, Zap } from 'lucide-react';
import { cn, formatPrice, DPE_COLORS, scoreColor } from '@/lib/utils';
import { Badge } from '@/components/ui';
import { useAppStore } from '@/store/app.store';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import type { Listing } from '@/types';

interface ListingCardProps {
  listing: Listing;
  className?: string;
}

export function ListingCard({ listing, className }: ListingCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [hovered, setHovered] = useState(false);
  const reducedMotion = usePrefersReducedMotion();
  const { toggleFavorite, isFavorite } = useAppStore();
  const fav = isFavorite(listing.id);

  const onMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      // Respect prefers-reduced-motion: skip the 3D tilt entirely (the global
      // CSS override only neutralises transition duration, not the JS transform).
      if (reducedMotion) return;
      const el = cardRef.current;
      if (!el) return;
      const { left, top, width, height } = el.getBoundingClientRect();
      const x = (e.clientX - left) / width - 0.5;
      const y = (e.clientY - top) / height - 0.5;
      setTilt({ x: y * 8, y: -x * 8 });
    },
    [reducedMotion]
  );

  const onMouseLeave = useCallback(() => {
    setTilt({ x: 0, y: 0 });
    setHovered(false);
  }, []);

  const imageUrl =
    listing.images?.[0] ??
    'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=600&q=80';

  return (
    <Link href={`/listings/${listing.id}`} className={cn('block', className)}>
      <div
        ref={cardRef}
        data-testid="listing-tilt"
        onMouseMove={onMouseMove}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={onMouseLeave}
        style={{
          transform: `perspective(800px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
          transition: hovered ? 'transform 0.1s ease-out' : 'transform 0.5s var(--ease-out)',
          background: 'var(--color-bg-elevated)',
          boxShadow: hovered
            ? 'var(--shadow-lg)'
            : 'var(--shadow-sm)',
        }}
        className="rounded-[var(--radius-lg)] overflow-hidden border border-[var(--color-border-default)] transition-shadow duration-300"
      >
        {/* Image */}
        <div className="relative overflow-hidden" style={{ height: '220px' }}>
          <div
            style={{
              backgroundImage: `url(${imageUrl})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              height: '100%',
              transform: hovered ? 'scale(1.06)' : 'scale(1)',
              transition: 'transform 0.5s var(--ease-out)',
            }}
          />

          {/* AI Score badge */}
          {listing.score >= 7.5 && (
            <div className="absolute top-3 left-3">
              <span
                className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full text-white"
                style={{ background: scoreColor(listing.score), backdropFilter: 'blur(8px)' }}
              >
                <Zap className="w-3 h-3" />
                {listing.score}
              </span>
            </div>
          )}

          {/* Status badge */}
          {listing.badge && (
            <div className="absolute top-3 right-10">
              <Badge
                variant={listing.badge === 'Sous offre' ? 'warning' : 'accent'}
                size="sm"
              >
                {listing.badge}
              </Badge>
            </div>
          )}

          {/* Favorite button */}
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleFavorite(listing.id);
            }}
            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center transition-transform hover:scale-110 active:scale-95 cursor-pointer"
            aria-label={fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          >
            <Heart
              className="w-4 h-4 transition-colors"
              fill={fav ? '#8B1F1F' : 'none'}
              stroke={fav ? '#8B1F1F' : 'currentColor'}
              style={{ color: fav ? '#8B1F1F' : 'var(--color-text-secondary)' }}
            />
          </button>

          {/* Price overlay on hover */}
          <div
            className={cn(
              'absolute bottom-0 left-0 right-0 px-4 py-3 transition-all duration-300',
              'bg-gradient-to-t from-black/70 to-transparent'
            )}
            style={{
              opacity: hovered ? 1 : 0,
              transform: hovered ? 'translateY(0)' : 'translateY(8px)',
              transition: 'opacity 0.3s ease, transform 0.3s ease',
            }}
          >
            <p className="text-white font-bold text-lg">
              {formatPrice(listing.price, listing.type === 'Location' ? 'RENT' : 'SALE')}
            </p>
            <p className="text-white/70 text-xs">{listing.priceM2.toLocaleString('fr-FR')} €/m²</p>
          </div>
        </div>

        {/* Content */}
        <div className="p-4">
          <p className="font-semibold text-[var(--color-text-primary)] text-sm leading-snug mb-1 line-clamp-2">
            {listing.title}
          </p>
          <p className="text-xs text-[var(--color-text-tertiary)] mb-3">{listing.city}</p>

          {/* Chips */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 text-xs text-[var(--color-text-secondary)] bg-[var(--color-surface-subtle)] px-2 py-1 rounded-md">
              <Square className="w-3 h-3" />
              {listing.surface} m²
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-[var(--color-text-secondary)] bg-[var(--color-surface-subtle)] px-2 py-1 rounded-md">
              <BedDouble className="w-3 h-3" />
              {listing.beds} ch.
            </span>
            <span
              className="inline-flex items-center text-xs font-semibold px-2 py-1 rounded-md text-white"
              style={{ background: DPE_COLORS[listing.dpe] ?? '#999' }}
            >
              DPE {listing.dpe}
            </span>
            <Badge variant={listing.type === 'Vente' ? 'accent' : 'teal'} size="sm">
              {listing.type}
            </Badge>
          </div>

          {/* Price (non-hover) */}
          <div className="mt-3 pt-3 border-t border-[var(--color-border-default)]">
            <p className="font-bold text-[var(--color-text-primary)]">
              {formatPrice(listing.price, listing.type === 'Location' ? 'RENT' : 'SALE')}
            </p>
          </div>
        </div>
      </div>
    </Link>
  );
}
