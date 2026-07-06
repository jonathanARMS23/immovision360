import { describe, it, expect, afterEach, vi } from 'vitest';
import { renderHook, cleanup } from '@testing-library/react';
import { usePrefersReducedMotion } from '../usePrefersReducedMotion';

/**
 * Behaviour spec — usePrefersReducedMotion (Epic B12).
 * Le hook reflète l'état de `matchMedia('(prefers-reduced-motion: reduce)')`
 * et se désabonne au démontage.
 */

type Listener = (e: MediaQueryListEvent) => void;

function mockMatchMedia(matches: boolean) {
  const listeners = new Set<Listener>();
  const mql = {
    matches,
    media: '(prefers-reduced-motion: reduce)',
    addEventListener: (_: string, cb: Listener) => listeners.add(cb),
    removeEventListener: (_: string, cb: Listener) => listeners.delete(cb),
  };
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => mql)
  );
  return { mql, listeners };
}

describe('usePrefersReducedMotion', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('retourne false quand la préférence est absente', () => {
    mockMatchMedia(false);
    const { result } = renderHook(() => usePrefersReducedMotion());
    expect(result.current).toBe(false);
  });

  it('retourne true quand reduce est actif', () => {
    mockMatchMedia(true);
    const { result } = renderHook(() => usePrefersReducedMotion());
    expect(result.current).toBe(true);
  });

  it('se désabonne au démontage', () => {
    const { listeners } = mockMatchMedia(false);
    const { unmount } = renderHook(() => usePrefersReducedMotion());
    expect(listeners.size).toBe(1);
    unmount();
    expect(listeners.size).toBe(0);
  });
});
