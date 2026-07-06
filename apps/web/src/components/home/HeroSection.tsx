'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Search, ChevronLeft, ChevronRight, Mic } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Btn } from '@/components/ui';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { useNlpParse } from '@/hooks/useNlpParse';
import { DetectedFilterChips } from '@/components/search/DetectedFilterChips';
import { omitFilter, stringifyParsed, type FilterChipKey } from '@/lib/nlp-search';
import { useAppStore } from '@/store/app.store';

// How far the hero background drifts relative to scroll (0 = fixed, 1 = normal).
const PARALLAX_FACTOR = 0.3;

const SLIDES = [
  {
    url: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=1920&q=90',
    title: 'Paris, 16e',
  },
  {
    url: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=1920&q=90',
    title: 'Côte d\'Azur',
  },
  {
    url: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=1920&q=90',
    title: 'Lyon',
  },
];

const PLACEHOLDERS = [
  'Appartement 3 pièces lumineux Paris 75016...',
  'Villa avec piscine vue mer Côte d\'Azur...',
  'Maison familiale jardin Bordeaux...',
  'Loft industriel rénové Lyon 6e...',
  'Investissement locatif rentable Montpellier...',
];

const CHIPS = ['Paris', 'Lyon', 'Bordeaux', 'Marseille', 'Côte d\'Azur', 'Aix-en-Provence'];

export function HeroSection() {
  const [slide, setSlide] = useState(0);
  const [activeTab, setActiveTab] = useState<'acheter' | 'louer' | 'pe'>('acheter');
  const [query, setQuery] = useState('');
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const [visible, setVisible] = useState(false);
  const [parallaxY, setParallaxY] = useState(0);
  const reducedMotion = usePrefersReducedMotion();
  const router = useRouter();
  const setSearchFilters = useAppStore((s) => s.setSearchFilters);
  const { parsed } = useNlpParse(query);

  useEffect(() => {
    const t = setTimeout(() => setVisible(true), 100);
    return () => clearTimeout(t);
  }, []);

  // Auto-advance slides
  useEffect(() => {
    const id = setInterval(() => setSlide((s) => (s + 1) % SLIDES.length), 6000);
    return () => clearInterval(id);
  }, []);

  // Cycle placeholder text
  useEffect(() => {
    const id = setInterval(
      () => setPlaceholderIdx((i) => (i + 1) % PLACEHOLDERS.length),
      3500
    );
    return () => clearInterval(id);
  }, []);

  // Scroll parallax on the background layer (rAF-throttled). Skipped entirely
  // when the user prefers reduced motion.
  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined') return;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        setParallaxY(window.scrollY * PARALLAX_FACTOR);
        frame = 0;
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [reducedMotion]);

  const handleSearch = useCallback(() => {
    if (activeTab === 'pe') {
      router.push('/pe');
      return;
    }
    // Inject the query into the store so `/search` picks it up (the search page
    // reads `searchFilters` from the store, not the URL).
    setSearchFilters({
      query,
      transactionType: activeTab === 'louer' ? 'Location' : 'all',
    });
    router.push('/search');
  }, [query, activeTab, router, setSearchFilters]);

  const handleRemoveFilter = useCallback(
    (key: FilterChipKey, value?: string) => {
      if (!parsed) return;
      setQuery(stringifyParsed(omitFilter(parsed, key, value)));
    },
    [parsed]
  );

  return (
    <section className="relative h-screen min-h-[600px] overflow-hidden">
      {/* Background slides (wrapped in a parallax layer that drifts on scroll) */}
      <div
        data-testid="hero-parallax"
        className="absolute inset-0 will-change-transform"
        style={{
          // Extra scale gives the layer room to drift without exposing edges.
          // parallaxY stays 0 under prefers-reduced-motion, so it renders static.
          transform: `translate3d(0, ${parallaxY}px, 0) scale(1.08)`,
        }}
      >
        {SLIDES.map((s, i) => (
          <div
            key={i}
            className="absolute inset-0 transition-opacity duration-1000"
            style={{
              opacity: i === slide ? 1 : 0,
              backgroundImage: `url(${s.url})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              transform: i === slide ? 'scale(1.04)' : 'scale(1)',
              transition: i === slide
                ? 'opacity 1s ease, transform 7s ease-out'
                : 'opacity 1s ease',
            }}
          />
        ))}
      </div>

      {/* Gradient overlay */}
      <div className="hero-gradient absolute inset-0" />

      {/* Slide controls */}
      <button
        onClick={() => setSlide((s) => (s - 1 + SLIDES.length) % SLIDES.length)}
        className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center text-white hover:bg-white/30 transition-colors z-10"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>
      <button
        onClick={() => setSlide((s) => (s + 1) % SLIDES.length)}
        className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center text-white hover:bg-white/30 transition-colors z-10"
      >
        <ChevronRight className="w-5 h-5" />
      </button>

      {/* Slide dots */}
      <div className="absolute bottom-24 left-1/2 -translate-x-1/2 flex gap-2 z-10">
        {SLIDES.map((_, i) => (
          <button
            key={i}
            onClick={() => setSlide(i)}
            className={cn(
              'h-1 rounded-full transition-all duration-300',
              i === slide ? 'bg-white w-6' : 'bg-white/40 w-2'
            )}
          />
        ))}
      </div>

      {/* Content */}
      <div className="relative z-10 h-full flex flex-col items-center justify-center px-4 text-center">
        {/* Eyebrow */}
        <div
          className="mb-4 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-sm border border-white/20"
          style={{
            opacity: visible ? 1 : 0,
            transform: visible ? 'translateY(0)' : 'translateY(16px)',
            transition: 'opacity 0.7s ease, transform 0.7s ease',
          }}
        >
          <span className="w-2 h-2 rounded-full bg-[var(--color-gold)] animate-pulse" />
          <span className="text-white/90 text-sm font-medium">Powered by AI</span>
        </div>

        {/* Title */}
        <h1
          className="text-white mb-4 leading-tight max-w-3xl"
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'clamp(2.5rem, 5vw, 4rem)',
            fontWeight: 700,
            opacity: visible ? 1 : 0,
            transform: visible ? 'translateY(0)' : 'translateY(24px)',
            transition: 'opacity 0.7s 0.1s ease, transform 0.7s 0.1s ease',
          }}
        >
          Trouvez votre prochain{' '}
          <span className="animate-shimmer">chez-vous</span>
        </h1>

        {/* Subtitle */}
        <p
          className="text-white/70 text-lg mb-8 max-w-xl"
          style={{
            opacity: visible ? 1 : 0,
            transform: visible ? 'translateY(0)' : 'translateY(24px)',
            transition: 'opacity 0.7s 0.2s ease, transform 0.7s 0.2s ease',
          }}
        >
          L’IA analyse 48 000 annonces pour trouver le bien parfait selon vos critères de vie
        </p>

        {/* Tabs */}
        <div
          className="flex gap-1 bg-white/10 backdrop-blur-sm rounded-xl p-1 mb-4"
          style={{
            opacity: visible ? 1 : 0,
            transition: 'opacity 0.7s 0.3s ease',
          }}
        >
          {(['acheter', 'louer', 'pe'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                'px-5 py-2 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer',
                activeTab === tab
                  ? 'bg-white text-[var(--color-accent-primary)]'
                  : 'text-white/80 hover:text-white'
              )}
            >
              {tab === 'acheter' ? 'Acheter' : tab === 'louer' ? 'Louer' : 'Investir PE'}
            </button>
          ))}
        </div>

        {/* NLP Search Bar */}
        <div
          className="w-full max-w-2xl"
          style={{
            opacity: visible ? 1 : 0,
            transform: visible ? 'translateY(0)' : 'translateY(16px)',
            transition: 'opacity 0.7s 0.35s ease, transform 0.7s 0.35s ease',
          }}
        >
          <div className="relative flex items-center">
            <Search className="absolute left-4 w-5 h-5 text-[var(--color-text-tertiary)] z-10" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder={PLACEHOLDERS[placeholderIdx]}
              className="w-full pl-12 pr-32 py-4 text-base rounded-xl bg-white shadow-[var(--shadow-xl)] text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-primary)]/40"
            />
            <div className="absolute right-2 flex items-center gap-1">
              <button className="p-2 rounded-lg hover:bg-[var(--color-surface-subtle)] text-[var(--color-text-tertiary)] transition-colors">
                <Mic className="w-5 h-5" />
              </button>
              <Btn variant="primary" size="md" onClick={handleSearch}>
                Rechercher
              </Btn>
            </div>
          </div>

          {/* Detected NLP filter chips (B2) — appear as the user types */}
          <DetectedFilterChips
            parsed={parsed}
            onRemove={handleRemoveFilter}
            onDark
            className="justify-center mt-3"
          />

          {/* Quick chips */}
          <div className="flex flex-wrap gap-2 justify-center mt-3">
            {CHIPS.map((chip) => (
              <button
                key={chip}
                onClick={() => {
                  setQuery(chip);
                  handleSearch();
                }}
                className="px-3 py-1 rounded-full bg-white/15 backdrop-blur-sm text-white/90 text-sm hover:bg-white/25 transition-colors border border-white/20 cursor-pointer"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Scroll indicator */}
      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 z-10">
        <div className="w-px h-8 bg-white/40 rounded-full overflow-hidden">
          <div className="w-full h-full bg-white animate-bounce origin-top" />
        </div>
      </div>
    </section>
  );
}
