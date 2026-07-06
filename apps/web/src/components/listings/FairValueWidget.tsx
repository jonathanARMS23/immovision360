'use client';

import { useEffect, useState } from 'react';
import { TrendingDown, TrendingUp, CheckCircle2, Sparkles } from 'lucide-react';
import { cn, formatPrice } from '@/lib/utils';
import { listingsApi, type EstimateVerdict, type MarketAnalysis } from '@/lib/api';

interface FairValueWidgetProps {
  listingId: string;
  /** 'SALE' | 'RENT' — drives the price formatting only. */
  transactionType?: 'SALE' | 'RENT';
}

interface VerdictMeta {
  label: string;
  icon: React.ReactNode;
  /** Badge classes (bg + text), token-based, dark-mode aware. */
  className: string;
  /** Colour of the slider pointer for this verdict. */
  pointerColor: string;
}

const VERDICT_META: Record<EstimateVerdict, VerdictMeta> = {
  under: {
    label: 'Opportunité',
    icon: <TrendingDown className="w-4 h-4" />,
    className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    pointerColor: '#10B981',
  },
  fair: {
    label: 'Juste prix',
    icon: <CheckCircle2 className="w-4 h-4" />,
    className: 'bg-[var(--color-accent-primary)]/15 text-[var(--color-accent-primary)]',
    pointerColor: 'var(--color-accent-primary)',
  },
  over: {
    label: 'Sur-évalué',
    icon: <TrendingUp className="w-4 h-4" />,
    className: 'bg-red-500/15 text-red-600 dark:text-red-400',
    pointerColor: '#EF4444',
  },
};

/**
 * Position (0–100 %) of the displayed price within the estimated [low, high]
 * range. Clamped: a price below `low` sits at 0 %, above `high` at 100 %. When
 * the range is degenerate (high === low) we centre the pointer.
 */
export function sliderPositionPct(displayedPrice: number, low: number, high: number): number {
  if (high <= low) return 50;
  const ratio = (displayedPrice - low) / (high - low);
  return Math.max(0, Math.min(1, ratio)) * 100;
}

export function FairValueWidget({ listingId, transactionType = 'SALE' }: FairValueWidgetProps) {
  const [analysis, setAnalysis] = useState<MarketAnalysis | null>(null);
  // On mémorise le listingId associé au résultat / à l'erreur, et on DÉRIVE le
  // statut : pas de setState synchrone dans l'effet (tout passe par les
  // callbacks async). Un changement de listingId repasse donc en 'loading'.
  const [analysisFor, setAnalysisFor] = useState<string | null>(null);
  const [erroredFor, setErroredFor] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listingsApi
      .getMarketAnalysis(listingId)
      .then((data) => {
        if (!active) return;
        setAnalysis(data);
        setAnalysisFor(listingId);
      })
      .catch(() => {
        // No fabricated data: on failure the widget simply hides.
        if (active) setErroredFor(listingId);
      });
    return () => {
      active = false;
    };
  }, [listingId]);

  const status: 'loading' | 'ready' | 'error' =
    erroredFor === listingId
      ? 'error'
      : analysisFor === listingId
        ? 'ready'
        : 'loading';

  if (status === 'loading') {
    return (
      <div
        data-testid="fair-value-skeleton"
        className="mb-4 h-28 rounded-[var(--radius-md)] animate-pulse border border-[var(--color-border-default)]"
        style={{ background: 'var(--color-surface-subtle)' }}
      />
    );
  }

  // Hide entirely on error rather than showing an empty/fake widget.
  if (status === 'error' || !analysis) return null;

  const { estimate, displayedPrice, estimateVerdict } = analysis;
  const meta = VERDICT_META[estimateVerdict] ?? VERDICT_META.fair;
  const position = sliderPositionPct(displayedPrice, estimate.low, estimate.high);
  const confidencePct = Math.round(estimate.confidence * 100);

  return (
    <div
      data-testid="fair-value-widget"
      className="mb-4 p-4 rounded-[var(--radius-md)] border border-[var(--color-border-default)]"
      style={{ background: 'var(--color-bg-primary)' }}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-1.5">
          <Sparkles className="w-4 h-4" style={{ color: 'var(--color-gold)' }} />
          <span className="text-sm font-semibold text-[var(--color-text-primary)]">Estimation IA</span>
        </div>
        <span
          data-testid="fair-value-badge"
          data-verdict={estimateVerdict}
          className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold', meta.className)}
        >
          {meta.icon}
          {meta.label}
        </span>
      </div>

      {/* Range slider — displayed price positioned within [low, high] */}
      <div className="pt-1">
        <div className="relative h-2 rounded-full bg-[var(--color-surface-subtle)]">
          <div
            data-testid="fair-value-pointer"
            className="absolute top-1/2 h-4 w-4 rounded-full border-2 border-white shadow-[var(--shadow-sm)] transition-all duration-500"
            style={{
              left: `${position}%`,
              transform: 'translate(-50%, -50%)',
              background: meta.pointerColor,
            }}
            aria-hidden="true"
          />
        </div>
        <div className="flex justify-between mt-2 text-xs text-[var(--color-text-tertiary)]">
          <span>{formatPrice(estimate.low, transactionType)}</span>
          <span>{formatPrice(estimate.high, transactionType)}</span>
        </div>
      </div>

      <p className="mt-3 text-xs text-[var(--color-text-secondary)]">
        Prix affiché{' '}
        <span className="font-semibold text-[var(--color-text-primary)]">
          {formatPrice(displayedPrice, transactionType)}
        </span>{' '}
        · estimation{' '}
        <span className="font-semibold text-[var(--color-text-primary)]">
          {formatPrice(estimate.mid, transactionType)}
        </span>
      </p>
      <p className="mt-1 text-[11px] text-[var(--color-text-tertiary)]">
        Confiance {confidencePct}%
      </p>
    </div>
  );
}
