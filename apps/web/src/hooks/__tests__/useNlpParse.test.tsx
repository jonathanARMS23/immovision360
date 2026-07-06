import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { ParsedSearchQuery } from '@/types';

/**
 * Behaviour spec — useNlpParse (Epic B2 frontend).
 * Debounce, seuil de longueur, parse via searchApi, tolérance aux erreurs.
 */

vi.mock('@/lib/api', () => ({
  searchApi: { parse: vi.fn() },
}));

import { searchApi } from '@/lib/api';
import { useNlpParse } from '../useNlpParse';

const parseMock = vi.mocked(searchApi.parse);

const result: ParsedSearchQuery = {
  city: 'Lyon',
  features: [],
  freeText: '',
  source: 'heuristic',
};

describe('useNlpParse', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    parseMock.mockReset();
    parseMock.mockResolvedValue(result);
  });
  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('ne parse pas une requête trop courte', () => {
    renderHook(() => useNlpParse('L', { debounceMs: 100 }));
    act(() => vi.advanceTimersByTime(200));
    expect(parseMock).not.toHaveBeenCalled();
  });

  it('parse après le debounce et expose le résultat', async () => {
    const { result: hook } = renderHook(() => useNlpParse('Lyon studio', { debounceMs: 100 }));
    expect(parseMock).not.toHaveBeenCalled(); // pas encore (debounce)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(parseMock).toHaveBeenCalledWith('Lyon studio');
    expect(hook.current.parsed).toEqual(result);
  });

  it('remet parsed à null si la requête repasse sous le seuil', async () => {
    const { result: hook, rerender } = renderHook(({ q }) => useNlpParse(q, { debounceMs: 100 }), {
      initialProps: { q: 'Lyon' },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(hook.current.parsed).toEqual(result);
    rerender({ q: '' });
    expect(hook.current.parsed).toBeNull();
  });

  it('retombe sur null en cas d\'erreur réseau', async () => {
    parseMock.mockRejectedValueOnce(new Error('network'));
    const { result: hook } = renderHook(() => useNlpParse('Marseille', { debounceMs: 50 }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(hook.current.parsed).toBeNull();
  });
});
