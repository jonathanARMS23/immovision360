import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';

/**
 * Behaviour spec — HeroSection parallax (Epic B12).
 * Le calque de fond dérive au scroll (facteur 0.3) quand le mouvement est
 * autorisé, et reste statique quand prefers-reduced-motion est actif.
 */

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

import { HeroSection } from '../HeroSection';

function mockMatchMedia(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches,
      media: '(prefers-reduced-motion: reduce)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  );
}

function setScrollY(value: number) {
  Object.defineProperty(window, 'scrollY', { value, writable: true, configurable: true });
}

describe('HeroSection parallax', () => {
  beforeEach(() => setScrollY(0));
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    setScrollY(0);
  });

  it('déplace le calque de fond au scroll (mouvement autorisé)', async () => {
    mockMatchMedia(false);
    render(<HeroSection />);
    const layer = screen.getByTestId('hero-parallax');
    setScrollY(300);
    fireEvent.scroll(window);
    // 300 * 0.3 = 90px de dérive.
    await waitFor(() => expect(layer.style.transform).toContain('translate3d(0, 90px, 0)'));
  });

  it('reste statique quand prefers-reduced-motion est actif', async () => {
    mockMatchMedia(true);
    render(<HeroSection />);
    const layer = screen.getByTestId('hero-parallax');
    setScrollY(300);
    fireEvent.scroll(window);
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    expect(layer.style.transform).toContain('translate3d(0, 0px, 0)');
  });
});
