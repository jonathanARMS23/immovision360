import type { CreateListingInput } from '@/lib/api';

export type DpeRating = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';

export interface WizardData {
  // Step 1 — transaction
  type: 'SALE' | 'RENT';
  // Step 2 — location
  address: string;
  city: string;
  district: string;
  lat?: number;
  lng?: number;
  // Step 3 — characteristics
  surface: number;
  rooms: number;
  bedrooms: number;
  bathrooms: number;
  dpe: DpeRating;
  parking: boolean;
  cellar: boolean;
  balcony: boolean;
  terrace: boolean;
  pool: boolean;
  elevator: boolean;
  // Step 4 — photos (uploaded public URLs, ordered)
  photos: string[];
  // Step 5 — price
  price: number;
  // Step 6 — meta
  title: string;
  description: string;
}

export const WIZARD_STEPS = [
  'Type',
  'Localisation',
  'Caractéristiques',
  'Photos',
  'Prix',
  'Récapitulatif',
] as const;

export type WizardStepIndex = 0 | 1 | 2 | 3 | 4 | 5;

export const INITIAL_WIZARD_DATA: WizardData = {
  type: 'SALE',
  address: '',
  city: '',
  district: '',
  surface: 0,
  rooms: 0,
  bedrooms: 0,
  bathrooms: 1,
  dpe: 'D',
  parking: false,
  cellar: false,
  balcony: false,
  terrace: false,
  pool: false,
  elevator: false,
  photos: [],
  price: 0,
  title: '',
  description: '',
};

/**
 * Per-step validation. Returns an error message (FR) or null when the step is
 * complete enough to advance. Kept pure so it can be unit-tested and reused by
 * the orchestrator to gate the "Suivant" button.
 */
export function validateStep(step: WizardStepIndex, data: WizardData): string | null {
  switch (step) {
    case 0:
      return data.type === 'SALE' || data.type === 'RENT' ? null : 'Choisissez un type de transaction.';
    case 1:
      if (!data.city.trim()) return 'Renseignez au moins une ville.';
      return null;
    case 2:
      if (data.surface <= 0) return 'La surface doit être supérieure à 0.';
      if (data.rooms <= 0) return 'Indiquez le nombre de pièces.';
      return null;
    case 3:
      // Photos are optional for a DRAFT but we nudge at least one.
      return null;
    case 4:
      if (data.price <= 0) return 'Indiquez un prix.';
      return null;
    case 5:
      if (!data.title.trim()) return 'Donnez un titre à l’annonce.';
      return null;
    default:
      return null;
  }
}

/** Maps the collected wizard data to the API create payload. */
export function toCreateListingInput(data: WizardData, status: 'DRAFT' | 'ACTIVE'): CreateListingInput {
  return {
    title: data.title.trim(),
    description: data.description.trim() || undefined,
    price: data.price,
    city: data.city.trim(),
    district: data.district.trim() || undefined,
    surface: data.surface,
    rooms: data.rooms,
    bedrooms: data.bedrooms,
    bathrooms: data.bathrooms,
    dpe: data.dpe,
    type: data.type,
    status,
    lat: data.lat,
    lng: data.lng,
    images: data.photos,
    parking: data.parking ? 1 : 0,
    cellar: data.cellar,
    balcony: data.balcony,
    terrace: data.terrace,
    pool: data.pool,
    elevator: data.elevator,
  };
}

export interface IndicativeEstimate {
  low: number;
  mid: number;
  high: number;
  sampleSize: number;
  avgPricePerM2: number;
}

/**
 * Client-side indicative estimate used at the price step. The B5 engine
 * (`MarketAnalysisService.analyze`) only runs on an EXISTING listing, so before
 * creation we approximate from city/type comparables: median price/m² × surface,
 * ±10 %. Explicitly indicative — see the feature doc's "écart" section.
 */
export function computeIndicativeEstimate(
  comparablePricesPerM2: number[],
  surface: number,
): IndicativeEstimate | null {
  const valid = comparablePricesPerM2.filter((v) => Number.isFinite(v) && v > 0);
  if (valid.length === 0 || surface <= 0) return null;

  const sorted = [...valid].sort((a, b) => a - b);
  const midIndex = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 0 ? (sorted[midIndex - 1] + sorted[midIndex]) / 2 : sorted[midIndex];

  const mid = Math.round(median * surface);
  return {
    low: Math.round(mid * 0.9),
    mid,
    high: Math.round(mid * 1.1),
    sampleSize: valid.length,
    avgPricePerM2: Math.round(median),
  };
}
