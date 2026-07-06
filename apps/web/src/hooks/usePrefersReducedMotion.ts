'use client';

import { useSyncExternalStore } from 'react';

/**
 * Detects `prefers-reduced-motion: reduce` and keeps it in sync with the media
 * query. Returns `true` when the user asked for reduced motion, so callers can
 * drop JS-driven motion (parallax, tilt, page transitions) rather than rely on
 * the global CSS override alone.
 *
 * Implemented with `useSyncExternalStore` (SSR-safe, no setState-in-effect):
 * the media query IS an external store, so we subscribe to it directly.
 *
 * Shared across B12 micro-interactions (hero parallax, ListingCard tilt, page
 * transitions). Mirrors the local implementation in `PhotoLightbox` (B1).
 */
const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(callback: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mq = window.matchMedia(QUERY);
  mq.addEventListener('change', callback);
  return () => mq.removeEventListener('change', callback);
}

function getSnapshot(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia(QUERY).matches;
}

/** Côté serveur : pas de préférence connue → pas de réduction (défaut animé). */
function getServerSnapshot(): boolean {
  return false;
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
