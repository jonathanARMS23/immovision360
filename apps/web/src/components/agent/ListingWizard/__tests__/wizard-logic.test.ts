import { describe, it, expect } from 'vitest';
import {
  INITIAL_WIZARD_DATA,
  computeIndicativeEstimate,
  toCreateListingInput,
  validateStep,
  type WizardData,
} from '../types';
import { mapFeatureToResult } from '@/lib/geocode';

function make(overrides: Partial<WizardData> = {}): WizardData {
  return { ...INITIAL_WIZARD_DATA, ...overrides };
}

describe('validateStep', () => {
  it('step 1 (location) requires a city', () => {
    expect(validateStep(1, make({ city: '' }))).toMatch(/ville/i);
    expect(validateStep(1, make({ city: 'Paris' }))).toBeNull();
  });

  it('step 2 (characteristics) requires surface and rooms', () => {
    expect(validateStep(2, make({ surface: 0, rooms: 3 }))).toMatch(/surface/i);
    expect(validateStep(2, make({ surface: 50, rooms: 0 }))).toMatch(/pièces/i);
    expect(validateStep(2, make({ surface: 50, rooms: 3 }))).toBeNull();
  });

  it('step 4 (price) requires a positive price', () => {
    expect(validateStep(4, make({ price: 0 }))).toMatch(/prix/i);
    expect(validateStep(4, make({ price: 100 }))).toBeNull();
  });

  it('step 5 (review) requires a title', () => {
    expect(validateStep(5, make({ title: '' }))).toMatch(/titre/i);
    expect(validateStep(5, make({ title: 'Bel appart' }))).toBeNull();
  });

  it('step 3 (photos) is optional', () => {
    expect(validateStep(3, make({ photos: [] }))).toBeNull();
  });
});

describe('computeIndicativeEstimate', () => {
  it('returns null without comparables or surface', () => {
    expect(computeIndicativeEstimate([], 100)).toBeNull();
    expect(computeIndicativeEstimate([10000], 0)).toBeNull();
  });

  it('computes a ±10% range around median price/m² × surface', () => {
    const est = computeIndicativeEstimate([9000, 10000, 11000], 100);
    expect(est).not.toBeNull();
    expect(est?.avgPricePerM2).toBe(10000);
    expect(est?.mid).toBe(1_000_000);
    expect(est?.low).toBe(900_000);
    expect(est?.high).toBe(1_100_000);
    expect(est?.sampleSize).toBe(3);
  });

  it('ignores non-finite / non-positive comparables', () => {
    const est = computeIndicativeEstimate([NaN, -5, 10000], 50);
    expect(est?.sampleSize).toBe(1);
    expect(est?.mid).toBe(500_000);
  });
});

describe('toCreateListingInput', () => {
  it('maps wizard data to the API payload with the given status', () => {
    const data = make({
      title: '  Bel appart  ',
      price: 500_000,
      city: 'Lyon',
      surface: 80,
      rooms: 3,
      bedrooms: 2,
      type: 'SALE',
      parking: true,
      balcony: true,
      photos: ['a.jpg', 'b.jpg'],
    });
    const payload = toCreateListingInput(data, 'ACTIVE');
    expect(payload.title).toBe('Bel appart');
    expect(payload.status).toBe('ACTIVE');
    expect(payload.parking).toBe(1);
    expect(payload.balcony).toBe(true);
    expect(payload.cellar).toBe(false);
    expect(payload.images).toEqual(['a.jpg', 'b.jpg']);
  });

  it('omits empty optional strings', () => {
    const payload = toCreateListingInput(make({ description: '', district: '' }), 'DRAFT');
    expect(payload.description).toBeUndefined();
    expect(payload.district).toBeUndefined();
    expect(payload.status).toBe('DRAFT');
  });
});

describe('mapFeatureToResult', () => {
  it('extracts city/district and swaps [lng,lat] into lat/lng', () => {
    const result = mapFeatureToResult({
      id: 'address.1',
      place_name: '12 rue de Rivoli, 75001 Paris',
      text: '12 rue de Rivoli',
      center: [2.3522, 48.8566],
      context: [
        { id: 'neighborhood.9', text: 'Louvre' },
        { id: 'place.5', text: 'Paris' },
      ],
    });
    expect(result.lat).toBe(48.8566);
    expect(result.lng).toBe(2.3522);
    expect(result.city).toBe('Paris');
    expect(result.district).toBe('Louvre');
  });
});
