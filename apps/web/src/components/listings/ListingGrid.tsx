'use client';

import { useEffect, useRef } from 'react';
import { ListingCard } from './ListingCard';
import type { Listing } from '@/types';

interface ListingGridProps {
  listings: Listing[];
  columns?: 2 | 3 | 4;
}

export function ListingGrid({ listings, columns = 3 }: ListingGridProps) {
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const items = gridRef.current?.querySelectorAll<HTMLElement>('.reveal-item');
    if (!items) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -40px 0px' }
    );

    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [listings]);

  const gridClass: Record<number, string> = {
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
  };

  return (
    <div
      ref={gridRef}
      className={`grid gap-6 ${gridClass[columns]}`}
    >
      {listings.map((listing, i) => (
        <div
          key={listing.id}
          className="reveal reveal-item"
          style={{ transitionDelay: `${i * 80}ms` }}
        >
          <ListingCard listing={listing} />
        </div>
      ))}
    </div>
  );
}
