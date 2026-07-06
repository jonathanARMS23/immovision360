import { describe, it, expect, afterEach } from 'vitest';
import { act } from '@testing-library/react';
import { useAppStore } from '../app.store';
import type { ParsedSearchQuery } from '@/types';

/**
 * Behaviour spec — injection des filtres NLP dans le store (Epic B2).
 */

const parsed: ParsedSearchQuery = {
  city: 'Nantes',
  rooms: 2,
  features: ['balcony'],
  freeText: '',
  source: 'heuristic',
};

describe('app.store — parsedFilters', () => {
  afterEach(() => {
    act(() => {
      useAppStore.getState().setParsedFilters(null);
      useAppStore.getState().setSearchFilters({ query: '' });
    });
  });

  it('parsedFilters vaut null par défaut', () => {
    expect(useAppStore.getState().parsedFilters).toBeNull();
  });

  it('setParsedFilters injecte les filtres détectés', () => {
    act(() => useAppStore.getState().setParsedFilters(parsed));
    expect(useAppStore.getState().parsedFilters).toEqual(parsed);
  });

  it('setParsedFilters(null) réinitialise', () => {
    act(() => useAppStore.getState().setParsedFilters(parsed));
    act(() => useAppStore.getState().setParsedFilters(null));
    expect(useAppStore.getState().parsedFilters).toBeNull();
  });

  it('setSearchFilters met à jour la query sans écraser le reste', () => {
    act(() => useAppStore.getState().setSearchFilters({ query: '3 pièces Lyon' }));
    const { searchFilters } = useAppStore.getState();
    expect(searchFilters.query).toBe('3 pièces Lyon');
    expect(searchFilters.sort).toBe('relevance');
  });
});
