import type { ListingsMapProps } from './MapboxListingsMap';

export type ListingInput = ListingsMapProps['listings'][number];

export interface GeoJSONPointGeometry {
  type: 'Point';
  coordinates: [number, number];
}

export interface ListingFeatureProperties {
  id: string;
  title: string;
  price: number;
  city: string;
}

export interface ListingFeature {
  type: 'Feature';
  geometry: GeoJSONPointGeometry;
  properties: ListingFeatureProperties;
}

export interface ListingFeatureCollection {
  type: 'FeatureCollection';
  features: ListingFeature[];
}

/**
 * Transforms a list of listings into a GeoJSON FeatureCollection of Point
 * features, suitable for a Mapbox GL clustered source.
 *
 * IMPORTANT: GeoJSON coordinates are ordered [lng, lat] (RFC7946), which is
 * the OPPOSITE order of the [lat, lng] tuple used by Leaflet
 * (`L.marker([listing.lat, listing.lng])` in LeafletMap.tsx).
 *
 * Listings with a missing or non-finite `lat`/`lng` are silently filtered
 * out — no throw, no crash.
 */
export function listingsToGeoJSON(listings: ListingInput[]): ListingFeatureCollection {
  const valid = listings.filter(
    (listing): listing is ListingInput & { lat: number; lng: number } =>
      typeof listing.lat === 'number' &&
      typeof listing.lng === 'number' &&
      Number.isFinite(listing.lat) &&
      Number.isFinite(listing.lng),
  );

  const features: ListingFeature[] = valid.map((listing) => ({
    type: 'Feature',
    geometry: {
      type: 'Point',
      coordinates: [listing.lng, listing.lat],
    },
    properties: {
      id: listing.id,
      title: listing.title,
      price: listing.price,
      city: listing.city,
    },
  }));

  return {
    type: 'FeatureCollection',
    features,
  };
}
