import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { ListingsMapProps } from '../MapboxListingsMap';

/**
 * RED phase — fallback behavior spec for `MapboxListingsMap` when
 * `NEXT_PUBLIC_MAPBOX_TOKEN` is missing/empty.
 *
 * IMPORTANT — this is a DECISION, not an observed fact: nothing in the
 * current codebase (LeafletMap.tsx / ListingsMap.tsx) handles a "missing
 * token" case, since Leaflet/OSM tiles require no token at all. The
 * contract below is being specified up front for the Mapbox migration:
 *
 *   - If `process.env.NEXT_PUBLIC_MAPBOX_TOKEN` is undefined or an empty
 *     string, `MapboxListingsMap` MUST NOT throw and MUST NOT attempt to
 *     construct a `mapbox-gl` Map instance.
 *   - It MUST render a visible fallback element with
 *     `data-testid="map-fallback"` containing a user-facing message
 *     (French, consistent with the rest of the app's copy, e.g.
 *     ListingsMap's own loading state "Chargement de la carte…").
 *     This spec asserts the testid and non-empty text content; the exact
 *     wording ("Carte indisponible" or equivalent) is left to the
 *     implementation but must be human-readable, not blank.
 *   - `onSelect`, `selectedId`, and other props are simply ignored while
 *     in fallback mode (no crash if they are passed).
 *
 * `MapboxListingsMap.tsx` does not exist yet, so this file MUST fail to
 * resolve the module until implemented (out of scope for this task).
 */

vi.mock('mapbox-gl', () => {
  return {
    default: {
      Map: vi.fn(() => {
        throw new Error('mapbox-gl Map should NOT be constructed without a token');
      }),
      NavigationControl: vi.fn(),
      accessToken: '',
    },
  };
});

const BASE_LISTINGS: ListingsMapProps['listings'] = [
  { id: 'listing-1', lat: 48.8566, lng: 2.3522, title: 'Appartement Paris', price: 450_000, city: 'Paris' },
];

async function importMapboxListingsMap() {
  return import('../MapboxListingsMap');
}

describe('MapboxListingsMap — missing NEXT_PUBLIC_MAPBOX_TOKEN fallback', () => {
  const originalToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

  afterEach(() => {
    process.env.NEXT_PUBLIC_MAPBOX_TOKEN = originalToken;
    cleanup();
    vi.clearAllMocks();
  });

  it('does not throw when NEXT_PUBLIC_MAPBOX_TOKEN is undefined', async () => {
    delete process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
    const { MapboxListingsMap } = await importMapboxListingsMap();

    expect(() => render(<MapboxListingsMap listings={BASE_LISTINGS} />)).not.toThrow();
  });

  it('does not throw when NEXT_PUBLIC_MAPBOX_TOKEN is an empty string', async () => {
    process.env.NEXT_PUBLIC_MAPBOX_TOKEN = '';
    const { MapboxListingsMap } = await importMapboxListingsMap();

    expect(() => render(<MapboxListingsMap listings={BASE_LISTINGS} />)).not.toThrow();
  });

  it('renders a visible data-testid="map-fallback" element instead of the map', async () => {
    delete process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
    const { MapboxListingsMap } = await importMapboxListingsMap();

    render(<MapboxListingsMap listings={BASE_LISTINGS} />);

    const fallback = screen.getByTestId('map-fallback');
    expect(fallback).toBeInTheDocument();
    expect(fallback.textContent?.trim().length).toBeGreaterThan(0);
  });

  it('does not attempt to construct a mapbox-gl Map instance without a token', async () => {
    delete process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
    const mapboxgl = (await import('mapbox-gl')).default;
    const { MapboxListingsMap } = await importMapboxListingsMap();

    render(<MapboxListingsMap listings={BASE_LISTINGS} />);

    expect(mapboxgl.Map).not.toHaveBeenCalled();
  });

  it('ignores optional props like onSelect/selectedId gracefully in fallback mode', async () => {
    delete process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
    const onSelect = vi.fn();
    const { MapboxListingsMap } = await importMapboxListingsMap();

    expect(() =>
      render(
        <MapboxListingsMap
          listings={BASE_LISTINGS}
          onSelect={onSelect}
          selectedId="listing-1"
          height="300px"
          className="foo"
        />,
      ),
    ).not.toThrow();
    expect(onSelect).not.toHaveBeenCalled();
  });
});
