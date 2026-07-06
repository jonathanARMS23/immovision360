import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { PhotoLightbox } from '../PhotoLightbox';

/**
 * Behaviour spec for the listing gallery lightbox (ROADMAP #6 / Epic B1).
 * Covers: open/close (Escape, backdrop, close button), keyboard navigation
 * (←/→) and the currently-displayed image / counter.
 *
 * jsdom has no layout, but the component's logic (index wrapping, key
 * handling, scroll lock) is layout-independent, so these assertions run
 * without mocking anything beyond `matchMedia` (see vitest.setup below —
 * we polyfill it here since jsdom does not implement it).
 */

const IMAGES = [
  'https://img.test/0.jpg',
  'https://img.test/1.jpg',
  'https://img.test/2.jpg',
];

function polyfillMatchMedia(matches = false) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

describe('PhotoLightbox', () => {
  beforeEach(() => {
    polyfillMatchMedia(false);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    document.body.style.overflow = '';
  });

  it('renders nothing when closed', () => {
    render(
      <PhotoLightbox images={IMAGES} index={0} open={false} onClose={vi.fn()} />,
    );
    expect(screen.queryByTestId('photo-lightbox')).toBeNull();
  });

  it('renders nothing when there are no images even if open', () => {
    render(<PhotoLightbox images={[]} index={0} open onClose={vi.fn()} />);
    expect(screen.queryByTestId('photo-lightbox')).toBeNull();
  });

  it('displays the image at the given index and the counter when open', () => {
    render(<PhotoLightbox images={IMAGES} index={1} open onClose={vi.fn()} />);

    const img = screen.getByTestId('lightbox-image') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe(IMAGES[1]);
    expect(screen.getByTestId('lightbox-counter').textContent).toContain('2 / 3');
  });

  it('locks body scroll while open and restores it on close', () => {
    const { rerender } = render(
      <PhotoLightbox images={IMAGES} index={0} open onClose={vi.fn()} />,
    );
    expect(document.body.style.overflow).toBe('hidden');

    rerender(
      <PhotoLightbox images={IMAGES} index={0} open={false} onClose={vi.fn()} />,
    );
    expect(document.body.style.overflow).not.toBe('hidden');
  });

  it('navigates to the next image with ArrowRight', () => {
    const onIndexChange = vi.fn();
    render(
      <PhotoLightbox
        images={IMAGES}
        index={0}
        open
        onClose={vi.fn()}
        onIndexChange={onIndexChange}
      />,
    );

    fireEvent.keyDown(window, { key: 'ArrowRight' });

    expect((screen.getByTestId('lightbox-image') as HTMLImageElement).getAttribute('src')).toBe(
      IMAGES[1],
    );
    expect(screen.getByTestId('lightbox-counter').textContent).toContain('2 / 3');
    expect(onIndexChange).toHaveBeenCalledWith(1);
  });

  it('navigates to the previous image with ArrowLeft and wraps around', () => {
    render(<PhotoLightbox images={IMAGES} index={0} open onClose={vi.fn()} />);

    // From index 0, ArrowLeft wraps to the last image.
    fireEvent.keyDown(window, { key: 'ArrowLeft' });

    expect((screen.getByTestId('lightbox-image') as HTMLImageElement).getAttribute('src')).toBe(
      IMAGES[2],
    );
    expect(screen.getByTestId('lightbox-counter').textContent).toContain('3 / 3');
  });

  it('navigates with the on-screen next/prev buttons', () => {
    render(<PhotoLightbox images={IMAGES} index={0} open onClose={vi.fn()} />);

    fireEvent.click(screen.getByLabelText('Photo suivante'));
    expect(screen.getByTestId('lightbox-counter').textContent).toContain('2 / 3');

    fireEvent.click(screen.getByLabelText('Photo précédente'));
    expect(screen.getByTestId('lightbox-counter').textContent).toContain('1 / 3');
  });

  it('closes on Escape', () => {
    const onClose = vi.fn();
    render(<PhotoLightbox images={IMAGES} index={0} open onClose={onClose} />);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes when the close button is clicked', () => {
    const onClose = vi.fn();
    render(<PhotoLightbox images={IMAGES} index={0} open onClose={onClose} />);

    fireEvent.click(screen.getByLabelText('Fermer'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes when the backdrop is clicked', () => {
    const onClose = vi.fn();
    render(<PhotoLightbox images={IMAGES} index={0} open onClose={onClose} />);

    fireEvent.click(screen.getByTestId('photo-lightbox'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('zooms in with the zoom button and applies a scale transform', () => {
    render(<PhotoLightbox images={IMAGES} index={0} open onClose={vi.fn()} />);

    const img = screen.getByTestId('lightbox-image') as HTMLImageElement;
    expect(img.style.transform).toContain('scale(1)');

    fireEvent.click(screen.getByLabelText('Zoomer'));
    expect(img.style.transform).toContain('scale(2)');
  });

  it('does not render navigation arrows for a single image', () => {
    render(
      <PhotoLightbox images={[IMAGES[0]]} index={0} open onClose={vi.fn()} />,
    );
    expect(screen.queryByLabelText('Photo suivante')).toBeNull();
    expect(screen.queryByLabelText('Photo précédente')).toBeNull();
  });

  // --- prefers-reduced-motion (DesignSpecs §2.10 / Epic B11) ---------------
  describe('prefers-reduced-motion', () => {
    it('animates the image transform when motion is allowed', () => {
      polyfillMatchMedia(false);
      render(<PhotoLightbox images={IMAGES} index={0} open onClose={vi.fn()} />);

      const img = screen.getByTestId('lightbox-image') as HTMLImageElement;
      expect(img.style.transition).toBe('transform 0.2s ease-out');
    });

    it('disables the image transform transition when reduced motion is requested', () => {
      polyfillMatchMedia(true);
      render(<PhotoLightbox images={IMAGES} index={0} open onClose={vi.fn()} />);

      const img = screen.getByTestId('lightbox-image') as HTMLImageElement;
      expect(img.style.transition).toBe('none');
    });
  });
});
