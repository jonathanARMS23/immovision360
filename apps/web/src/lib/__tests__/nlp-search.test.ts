import { describe, it, expect } from 'vitest';
import {
  hasDetectedFilters,
  parsedToChips,
  omitFilter,
  stringifyParsed,
} from '../nlp-search';
import type { ParsedSearchQuery } from '@/types';

/**
 * Behaviour spec — helpers NLP search (Epic B2 frontend).
 * Chips dérivés du parse, retrait individuel, reconstruction de requête.
 */

const full: ParsedSearchQuery = {
  city: 'Paris',
  postalCode: '75011',
  type: 'SALE',
  rooms: 3,
  surfaceMin: 60,
  priceMin: 300000,
  priceMax: 500000,
  features: ['terrace', 'parking'],
  freeText: 'lumineux',
  source: 'heuristic',
};

describe('hasDetectedFilters', () => {
  it('faux si null', () => {
    expect(hasDetectedFilters(null)).toBe(false);
  });

  it('faux si uniquement du texte libre', () => {
    expect(
      hasDetectedFilters({ features: [], freeText: 'penthouse', source: 'heuristic' })
    ).toBe(false);
  });

  it('vrai dès qu\'un filtre structuré est présent', () => {
    expect(
      hasDetectedFilters({ city: 'Lyon', features: [], freeText: '', source: 'heuristic' })
    ).toBe(true);
    expect(
      hasDetectedFilters({ features: ['pool'], freeText: '', source: 'heuristic' })
    ).toBe(true);
  });
});

describe('parsedToChips', () => {
  it('génère un chip par filtre structuré, texte libre exclu', () => {
    const chips = parsedToChips(full);
    // Normalise les espaces (toLocaleString utilise des espaces insécables).
    const labels = chips.map((c) => c.label.replace(/\s/g, ' '));
    expect(labels).toContain('Paris');
    expect(labels).toContain('75011');
    expect(labels).toContain('Vente');
    expect(labels).toContain('3 pièces');
    expect(labels).toContain('≥ 60 m²');
    expect(labels).toContain('≥ 300 000 €');
    expect(labels).toContain('≤ 500 000 €');
    expect(labels).toContain('Terrasse');
    expect(labels).toContain('Parking');
    // Le texte libre n'est pas un chip retirable.
    expect(labels).not.toContain('lumineux');
  });

  it('libelle le type Location', () => {
    const chips = parsedToChips({ type: 'RENT', features: [], freeText: '', source: 'heuristic' });
    expect(chips[0].label).toBe('Location');
  });

  it('porte la value pour les équipements', () => {
    const chips = parsedToChips({ features: ['terrace'], freeText: '', source: 'heuristic' });
    expect(chips[0]).toMatchObject({ key: 'feature', value: 'terrace', label: 'Terrasse' });
  });

  it('renvoie [] si null', () => {
    expect(parsedToChips(null)).toEqual([]);
  });
});

describe('omitFilter', () => {
  it('retire un champ structuré sans muter l\'original', () => {
    const next = omitFilter(full, 'city');
    expect(next.city).toBeUndefined();
    expect(full.city).toBe('Paris'); // immuable
  });

  it('retire seulement l\'équipement ciblé', () => {
    const next = omitFilter(full, 'feature', 'terrace');
    expect(next.features).toEqual(['parking']);
  });

  it('retire priceMin sans toucher priceMax', () => {
    const next = omitFilter(full, 'priceMin');
    expect(next.priceMin).toBeUndefined();
    expect(next.priceMax).toBe(500000);
  });
});

describe('stringifyParsed', () => {
  it('reconstruit une requête réinterprétable par le backend', () => {
    const q = stringifyParsed(full);
    expect(q).toContain('Paris');
    expect(q).toContain('3 pièces');
    expect(q).toContain('60 m²');
    expect(q).toContain('à partir de 300000'); // priceMin
    expect(q).toContain('500000'); // priceMax nu
    expect(q).toContain('terrasse');
    expect(q).toContain('parking');
    expect(q).toContain('lumineux'); // texte libre conservé
  });

  it('après retrait d\'un chip, la requête ne le contient plus', () => {
    const q = stringifyParsed(omitFilter(full, 'city'));
    expect(q).not.toContain('Paris');
    expect(q).toContain('3 pièces');
  });

  it('gère un parse vide', () => {
    expect(stringifyParsed({ features: [], freeText: '', source: 'heuristic' })).toBe('');
  });
});
