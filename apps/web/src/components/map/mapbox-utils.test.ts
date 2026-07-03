import { describe, it, expect } from 'vitest';
import { listingsToGeoJSON } from './mapbox-utils';
import type { ListingsMapProps } from './MapboxListingsMap';

/**
 * RED phase — TDD spec for the future Mapbox migration.
 *
 * `listingsToGeoJSON` does not exist yet. This file MUST fail to resolve
 * the module until `apps/web/src/components/map/mapbox-utils.ts` is
 * implemented (out of scope for this task).
 *
 * Source of truth for the input shape: `ListingsMapProps['listings']`
 * (see ListingsMap.tsx), i.e. `{ id: string; lat?: number; lng?: number;
 * title: string; price: number; city: string }`.
 *
 * Output contract (decision taken for this spec, since no GeoJSON
 * transform exists yet in the codebase):
 * - A RFC7946-shaped `FeatureCollection` of `Point` features.
 * - `geometry.coordinates` is `[lng, lat]` (GeoJSON order — note this is
 *   the OPPOSITE order of the `[lat, lng]` tuple used by Leaflet in
 *   LeafletMap.tsx, e.g. `L.marker([listing.lat, listing.lng])`).
 * - `properties` carries at least `id`, `title`, `price`, `city` — the
 *   exact fields LeafletMap.tsx currently renders in its marker label
 *   (formatPrice(listing.price)) and popup (title, city, price).
 * - Listings with a missing/invalid `lat` or `lng` are silently filtered
 *   out (aligned with LeafletMap.tsx's own `valid` filter, which only
 *   keeps listings where `typeof lat === 'number' && typeof lng ===
 *   'number'`). No throw, no crash.
 */

type ListingInput = ListingsMapProps['listings'][number];

interface GeoJSONPointGeometry {
  type: 'Point';
  coordinates: [number, number];
}

interface ListingFeatureProperties {
  id: string;
  title: string;
  price: number;
  city: string;
}

interface ListingFeature {
  type: 'Feature';
  geometry: GeoJSONPointGeometry;
  properties: ListingFeatureProperties;
}

interface ListingFeatureCollection {
  type: 'FeatureCollection';
  features: ListingFeature[];
}

function buildListing(overrides: Partial<ListingInput> = {}): ListingInput {
  return {
    id: 'listing-1',
    lat: 48.8566,
    lng: 2.3522,
    title: 'Appartement lumineux',
    price: 450_000,
    city: 'Paris',
    ...overrides,
  };
}

describe('listingsToGeoJSON', () => {
  it('transforms an array of listings into a valid GeoJSON FeatureCollection', () => {
    const listings: ListingInput[] = [buildListing()];

    const result = listingsToGeoJSON(listings) as ListingFeatureCollection;

    expect(result.type).toBe('FeatureCollection');
    expect(result.features).toHaveLength(1);
    expect(result.features[0].type).toBe('Feature');
    expect(result.features[0].geometry.type).toBe('Point');
  });

  it('orders coordinates as [lng, lat] per the GeoJSON spec', () => {
    const listings: ListingInput[] = [buildListing({ lat: 48.8566, lng: 2.3522 })];

    const result = listingsToGeoJSON(listings) as ListingFeatureCollection;

    expect(result.features[0].geometry.coordinates).toEqual([2.3522, 48.8566]);
  });

  it('carries the fields needed to render a marker/popup in properties', () => {
    const listings: ListingInput[] = [
      buildListing({
        id: 'listing-42',
        title: 'Loft avec vue',
        price: 890_000,
        city: 'Lyon',
      }),
    ];

    const result = listingsToGeoJSON(listings) as ListingFeatureCollection;

    expect(result.features[0].properties).toMatchObject({
      id: 'listing-42',
      title: 'Loft avec vue',
      price: 890_000,
      city: 'Lyon',
    });
  });

  it('returns an empty FeatureCollection for an empty array', () => {
    const result = listingsToGeoJSON([]) as ListingFeatureCollection;

    expect(result).toEqual({ type: 'FeatureCollection', features: [] });
  });

  it('filters out listings with a missing lat or lng without throwing', () => {
    const listings: ListingInput[] = [
      buildListing({ id: 'valid-1', lat: 45.75, lng: 4.85 }),
      buildListing({ id: 'missing-lat', lat: undefined, lng: 4.85 }),
      buildListing({ id: 'missing-lng', lat: 45.75, lng: undefined }),
      buildListing({ id: 'missing-both', lat: undefined, lng: undefined }),
    ];

    expect(() => listingsToGeoJSON(listings)).not.toThrow();

    const result = listingsToGeoJSON(listings) as ListingFeatureCollection;
    expect(result.features).toHaveLength(1);
    expect(result.features[0].properties.id).toBe('valid-1');
  });

  it('filters out listings with non-finite coordinates (NaN) without crashing', () => {
    const listings: ListingInput[] = [
      buildListing({ id: 'valid-1', lat: 45.75, lng: 4.85 }),
      buildListing({ id: 'nan-lat', lat: Number.NaN, lng: 4.85 }),
    ];

    const result = listingsToGeoJSON(listings) as ListingFeatureCollection;

    expect(result.features).toHaveLength(1);
    expect(result.features[0].properties.id).toBe('valid-1');
  });

  it('produces a fully-formed GeoJSON structure for multiple valid listings (strict snapshot)', () => {
    const listings: ListingInput[] = [
      buildListing({ id: 'a', lat: 48.8566, lng: 2.3522, title: 'A', price: 100_000, city: 'Paris' }),
      buildListing({ id: 'b', lat: 45.7640, lng: 4.8357, title: 'B', price: 200_000, city: 'Lyon' }),
    ];

    const result = listingsToGeoJSON(listings) as ListingFeatureCollection;

    expect(result).toEqual({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [2.3522, 48.8566] },
          properties: { id: 'a', title: 'A', price: 100_000, city: 'Paris' },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [4.8357, 45.7640] },
          properties: { id: 'b', title: 'B', price: 200_000, city: 'Lyon' },
        },
      ],
    });
  });
});
