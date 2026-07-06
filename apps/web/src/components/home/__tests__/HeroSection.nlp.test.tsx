import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';

/**
 * Behaviour spec — HeroSection NLP search (Epic B2 frontend).
 * Placeholder cyclique et injection de la requête dans le store au submit.
 */

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock('@/lib/api', () => ({
  searchApi: { parse: vi.fn().mockResolvedValue({ features: [], freeText: '', source: 'heuristic' }) },
}));

import { HeroSection } from '../HeroSection';
import { useAppStore } from '@/store/app.store';

function mockMatchMedia(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches,
      media: '',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  );
}

describe('HeroSection — recherche NLP', () => {
  beforeEach(() => {
    mockMatchMedia(false);
    pushMock.mockReset();
    act(() => useAppStore.getState().setSearchFilters({ query: '', transactionType: 'all' }));
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('fait défiler le placeholder de la barre de recherche', () => {
    vi.useFakeTimers();
    let unmount: () => void = () => {};
    try {
      ({ unmount } = render(<HeroSection />));
      const input = screen.getByRole('textbox') as HTMLInputElement;
      expect(input.placeholder).toBe('Appartement 3 pièces lumineux Paris 75016...');
      act(() => {
        vi.advanceTimersByTime(3500);
      });
      expect(input.placeholder).toBe('Villa avec piscine vue mer Côte d\'Azur...');
    } finally {
      // Unmount clears intervals via effect cleanup → no post-test setState.
      act(() => unmount());
      vi.useRealTimers();
    }
  });

  it('injecte la requête dans le store et navigue vers /search au submit', () => {
    render(<HeroSection />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: '3 pièces Lyon' } });
    fireEvent.click(screen.getByRole('button', { name: 'Rechercher' }));

    expect(useAppStore.getState().searchFilters.query).toBe('3 pièces Lyon');
    expect(pushMock).toHaveBeenCalledWith('/search');
  });

  it('mappe l\'onglet Louer sur transactionType Location', () => {
    render(<HeroSection />);
    fireEvent.click(screen.getByRole('button', { name: 'Louer' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'studio' } });
    fireEvent.click(screen.getByRole('button', { name: 'Rechercher' }));

    expect(useAppStore.getState().searchFilters.transactionType).toBe('Location');
  });
});
