/**
 * Thin wrapper around the Mapbox Geocoding API (forward geocoding).
 * No reusable geocoder existed from B3/B4 (those render a clustered listings
 * map), so C3's location step calls the REST API directly.
 * Requires `NEXT_PUBLIC_MAPBOX_TOKEN`; returns [] when absent or on error
 * (the caller lets the user type city/coords manually rather than crashing).
 */

export interface GeocodeResult {
  id: string;
  placeName: string;
  city: string;
  district: string;
  lat: number;
  lng: number;
}

interface MapboxContextItem {
  id: string;
  text: string;
}

interface MapboxFeature {
  id: string;
  place_name: string;
  text: string;
  center: [number, number]; // [lng, lat]
  context?: MapboxContextItem[];
}

interface MapboxGeocodeResponse {
  features: MapboxFeature[];
}

function extractContext(feature: MapboxFeature, prefix: string): string | undefined {
  return feature.context?.find((c) => c.id.startsWith(prefix))?.text;
}

export function mapFeatureToResult(feature: MapboxFeature): GeocodeResult {
  const [lng, lat] = feature.center;
  const city = extractContext(feature, 'place') ?? extractContext(feature, 'locality') ?? feature.text;
  const district =
    extractContext(feature, 'neighborhood') ?? extractContext(feature, 'locality') ?? '';
  return {
    id: feature.id,
    placeName: feature.place_name,
    city,
    district,
    lat,
    lng,
  };
}

export async function geocodeAddress(query: string): Promise<GeocodeResult[]> {
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  const trimmed = query.trim();
  if (!token || trimmed.length < 3) return [];

  const url =
    `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(trimmed)}.json` +
    `?access_token=${token}&country=FR&language=fr&limit=5` +
    `&types=address,place,locality,neighborhood`;

  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = (await res.json()) as MapboxGeocodeResponse;
    return (data.features ?? []).map(mapFeatureToResult);
  } catch {
    return [];
  }
}
