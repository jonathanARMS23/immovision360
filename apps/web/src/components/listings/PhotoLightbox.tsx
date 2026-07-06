'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';

export interface PhotoLightboxProps {
  /** Full list of image URLs to browse. */
  images: string[];
  /** Index of the image to show first (clamped to a valid range). */
  index: number;
  /** Whether the overlay is visible. */
  open: boolean;
  /** Called when the lightbox should close (Escape, backdrop, close button). */
  onClose: () => void;
  /**
   * Called whenever the visible image changes so the parent can keep its own
   * gallery index in sync. Optional — the lightbox tracks its index internally.
   */
  onIndexChange?: (index: number) => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 1;
const SWIPE_THRESHOLD = 50; // px

/**
 * Full-screen photo lightbox for the listing gallery (ROADMAP #6 / Epic B1).
 *
 * - Keyboard: ←/→ navigate, +/- zoom, Esc closes.
 * - Touch: horizontal swipe navigates (only at 1× zoom); drag pans when zoomed.
 * - Zoom: buttons and double-click/tap toggle between 1× and 2×.
 * - Close: Escape, backdrop click, or the close button.
 */
export function PhotoLightbox({
  images,
  index,
  open,
  onClose,
  onIndexChange,
}: PhotoLightboxProps) {
  const reducedMotion = usePrefersReducedMotion();
  const count = images.length;

  const [current, setCurrent] = useState(index);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  // État (et non ref) car il pilote le rendu (désactive la transition pendant
  // le drag). Basculé uniquement au début/fin de geste → pas de re-render par
  // mouvement (les coordonnées restent dans `dragStart`/`dragOrigin`).
  const [dragging, setDragging] = useState(false);

  // Pointer/touch bookkeeping (refs so gesture handlers don't re-render).
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const dragOrigin = useRef({ x: 0, y: 0 });
  const swipeStartX = useRef<number | null>(null);

  const resetZoom = useCallback(() => {
    setZoom(MIN_ZOOM);
    setOffset({ x: 0, y: 0 });
  }, []);

  // Sync internal state to the controlled (open, index) on open transitions.
  // Ajustement PENDANT le rendu (pattern React recommandé pour « réagir à un
  // changement de prop ») plutôt qu'un effet avec setState synchrone.
  const openKey = open ? `${index}:${count}` : null;
  const [syncedKey, setSyncedKey] = useState<string | null>(null);
  if (openKey !== syncedKey) {
    setSyncedKey(openKey);
    if (openKey !== null) {
      setCurrent(Math.min(Math.max(index, 0), Math.max(count - 1, 0)));
      setZoom(MIN_ZOOM);
      setOffset({ x: 0, y: 0 });
    }
  }

  const goTo = useCallback(
    (next: number) => {
      if (count === 0) return;
      const wrapped = (next + count) % count;
      setCurrent(wrapped);
      resetZoom();
      onIndexChange?.(wrapped);
    },
    [count, resetZoom, onIndexChange],
  );

  const goPrev = useCallback(() => goTo(current - 1), [goTo, current]);
  const goNext = useCallback(() => goTo(current + 1), [goTo, current]);

  const zoomIn = useCallback(
    () => setZoom((z) => Math.min(z + ZOOM_STEP, MAX_ZOOM)),
    [],
  );
  const zoomOut = useCallback(
    () =>
      setZoom((z) => {
        const next = Math.max(z - ZOOM_STEP, MIN_ZOOM);
        if (next === MIN_ZOOM) setOffset({ x: 0, y: 0 });
        return next;
      }),
    [],
  );
  const toggleZoom = useCallback(() => {
    setZoom((z) => {
      if (z > MIN_ZOOM) {
        setOffset({ x: 0, y: 0 });
        return MIN_ZOOM;
      }
      return 2;
    });
  }, []);

  // Keyboard handling + body scroll lock while open.
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'Escape':
          onClose();
          break;
        case 'ArrowLeft':
          if (count > 1) goPrev();
          break;
        case 'ArrowRight':
          if (count > 1) goNext();
          break;
        case '+':
        case '=':
          zoomIn();
          break;
        case '-':
        case '_':
          zoomOut();
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, count, onClose, goPrev, goNext, zoomIn, zoomOut]);

  if (!open || count === 0) return null;

  const transition = reducedMotion ? 'none' : 'transform 0.2s ease-out';

  // --- Touch handlers ------------------------------------------------------
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (zoom > MIN_ZOOM) {
      dragStart.current = { x: t.clientX, y: t.clientY };
      dragOrigin.current = offset;
      setDragging(true);
    } else {
      swipeStartX.current = t.clientX;
    }
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (zoom > MIN_ZOOM && dragStart.current) {
      const t = e.touches[0];
      setOffset({
        x: dragOrigin.current.x + (t.clientX - dragStart.current.x),
        y: dragOrigin.current.y + (t.clientY - dragStart.current.y),
      });
    }
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (zoom > MIN_ZOOM) {
      dragStart.current = null;
      setDragging(false);
      return;
    }
    if (swipeStartX.current === null || count < 2) return;
    const delta = e.changedTouches[0].clientX - swipeStartX.current;
    if (delta > SWIPE_THRESHOLD) goPrev();
    else if (delta < -SWIPE_THRESHOLD) goNext();
    swipeStartX.current = null;
  };

  const circleBtn =
    'flex items-center justify-center rounded-full bg-white/10 text-white ' +
    'backdrop-blur-sm hover:bg-white/25 disabled:opacity-30 disabled:cursor-not-allowed';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Galerie photos en plein écran"
      data-testid="photo-lightbox"
      className="fixed inset-0 z-[100] flex items-center justify-center"
      style={{ background: 'rgba(13,15,26,0.94)' }}
      onClick={onClose}
    >
      {/* Top bar: counter + controls */}
      <div
        className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between px-4 py-4"
        onClick={(e) => e.stopPropagation()}
      >
        <span
          className="px-3 py-1.5 rounded-lg bg-white/10 backdrop-blur-sm text-white text-sm font-medium"
          data-testid="lightbox-counter"
        >
          {current + 1} / {count}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={zoomOut}
            disabled={zoom <= MIN_ZOOM}
            aria-label="Dézoomer"
            className={cn(circleBtn, 'w-10 h-10')}
          >
            <ZoomOut className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={zoomIn}
            disabled={zoom >= MAX_ZOOM}
            aria-label="Zoomer"
            className={cn(circleBtn, 'w-10 h-10')}
          >
            <ZoomIn className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className={cn(circleBtn, 'w-10 h-10')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Prev / Next */}
      {count > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            aria-label="Photo précédente"
            className={cn(circleBtn, 'absolute left-4 top-1/2 -translate-y-1/2 w-11 h-11 z-10')}
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            aria-label="Photo suivante"
            className={cn(circleBtn, 'absolute right-4 top-1/2 -translate-y-1/2 w-11 h-11 z-10')}
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </>
      )}

      {/* Main image */}
      <div
        className="relative flex items-center justify-center w-full h-full px-4 select-none overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={toggleZoom}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={current}
          src={images[current]}
          alt={`Photo ${current + 1} sur ${count}`}
          data-testid="lightbox-image"
          draggable={false}
          className="max-h-[85vh] max-w-full object-contain"
          style={{
            transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
            transition: dragging ? 'none' : transition,
            cursor: zoom > MIN_ZOOM ? 'grab' : 'zoom-in',
          }}
        />
      </div>

      {/* Thumbnail strip */}
      {count > 1 && (
        <div
          className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex gap-2 max-w-[90vw] overflow-x-auto px-2"
          onClick={(e) => e.stopPropagation()}
        >
          {images.map((img, i) => (
            <button
              key={i}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Voir la photo ${i + 1}`}
              aria-current={i === current}
              className={cn(
                'w-14 h-14 flex-shrink-0 rounded-lg bg-cover bg-center border-2',
                reducedMotion ? '' : 'transition-all',
                i === current
                  ? 'border-white scale-105'
                  : 'border-white/30 opacity-60 hover:opacity-100',
              )}
              style={{ backgroundImage: `url(${img})` }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
