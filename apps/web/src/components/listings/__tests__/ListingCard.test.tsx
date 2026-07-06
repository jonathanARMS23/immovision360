import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ListingCard } from '../ListingCard';
import type { Listing } from '@/types';

/**
 * Behaviour spec — ListingCard tilt 3D (Epic B12).
 * Le tilt suit la souris quand le mouvement est autorisé, et est neutralisé
 * quand l'utilisateur préfère un mouvement réduit (respect JS, pas seulement CSS).
 */

const listing: Listing = {
  id: 'l1',
  title: 'Appartement lumineux',
  price: 450000,
  priceM2: 9000,
  city: 'Paris 16e',
  surface: 50,
  rooms: 3,
  beds: 2,
  dpe: 'C',
  score: 8.2,
  type: 'Vente',
  badge: '',
  lat: 48.85,
  lng: 2.29,
};

function mockMatchMedia(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches,
      media: '(prefers-reduced-motion: reduce)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  );
}

function tiltEl() {
  const el = screen.getByTestId('listing-tilt');
  // jsdom renvoie des dimensions nulles → on fournit une géométrie réaliste.
  el.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 200, height: 200, right: 200, bottom: 200, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
  return el;
}

describe('ListingCard tilt', () => {
  beforeEach(() => cleanup());
  afterEach(() => vi.unstubAllGlobals());

  it('applique un tilt au survol quand le mouvement est autorisé', () => {
    mockMatchMedia(false);
    render(<ListingCard listing={listing} />);
    const el = tiltEl();
    // Centre → coin bas-droit : x=0.25, y=0.25 → rotateX(2deg) rotateY(-2deg).
    fireEvent.mouseMove(el, { clientX: 150, clientY: 150 });
    expect(el.style.transform).toContain('rotateX(2deg)');
    expect(el.style.transform).toContain('rotateY(-2deg)');
  });

  it('ne tilt pas quand prefers-reduced-motion est actif', () => {
    mockMatchMedia(true);
    render(<ListingCard listing={listing} />);
    const el = tiltEl();
    fireEvent.mouseMove(el, { clientX: 150, clientY: 150 });
    expect(el.style.transform).toContain('rotateX(0deg)');
    expect(el.style.transform).toContain('rotateY(0deg)');
  });

  it('affiche le titre et la ville', () => {
    mockMatchMedia(false);
    render(<ListingCard listing={listing} />);
    expect(screen.getByText('Appartement lumineux')).toBeInTheDocument();
    expect(screen.getByText('Paris 16e')).toBeInTheDocument();
  });
});
