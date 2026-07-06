'use client';

import { useEffect, useState } from 'react';
import { TrendingUp, Clock, Percent, Building2, Info } from 'lucide-react';
import { formatPrice, formatPriceM2 } from '@/lib/utils';
import {
  listingsApi,
  type MarketAnalysis,
  type MarketAnalysisPricePoint,
} from '@/lib/api';

interface AIMarketAnalysisProps {
  listingId: string;
  transactionType?: 'SALE' | 'RENT';
}

/** Signed percentage, French formatting (e.g. +2,5 % / -1,3 %). */
function formatSignedPct(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;
}

function formatPct(value: number): string {
  return `${value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;
}

/**
 * Builds an SVG polyline (and matching area path) from the 12-month series,
 * scaled into a 100×30 viewBox. Returns null when there are too few points.
 */
export function buildSparklinePath(
  history: MarketAnalysisPricePoint[],
): { line: string; area: string } | null {
  if (history.length < 2) return null;
  const prices = history.map((p) => p.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = max - min || 1;
  const stepX = 100 / (history.length - 1);

  const points = history.map((p, i) => {
    const x = i * stepX;
    // 1px top/bottom padding inside the 30-unit tall viewBox.
    const y = 29 - ((p.price - min) / span) * 28;
    return [x, y] as const;
  });

  const line = points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  const area = `${line} L100,30 L0,30 Z`;
  return { line, area };
}

function MetricTile({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div
      className="rounded-[var(--radius-md)] border border-[var(--color-border-default)] p-3"
      style={{ background: 'var(--color-bg-elevated)' }}
    >
      <div className="flex items-center gap-1.5 text-[var(--color-text-tertiary)]">
        {icon}
        <span className="text-xs font-medium">{label}</span>
      </div>
      <p className="mt-1.5 text-lg font-bold text-[var(--color-text-primary)]">{value}</p>
      {hint && <p className="text-[11px] text-[var(--color-text-tertiary)]">{hint}</p>}
    </div>
  );
}

export function AIMarketAnalysis({ listingId, transactionType = 'SALE' }: AIMarketAnalysisProps) {
  const [analysis, setAnalysis] = useState<MarketAnalysis | null>(null);
  // Statut DÉRIVÉ du listingId associé au résultat/erreur → aucun setState
  // synchrone dans l'effet ; un changement de listingId repasse en 'loading'.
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
        data-testid="market-analysis-skeleton"
        className="mb-8 h-64 rounded-[var(--radius-lg)] animate-pulse border border-[var(--color-border-default)]"
        style={{ background: 'var(--color-surface-subtle)' }}
      />
    );
  }

  // No fabricated data: hide the whole section on failure.
  if (status === 'error' || !analysis) return null;

  const { rentalYield, sellingTime, neighborhood, comparables, priceHistory, syntheticPriceHistory } =
    analysis;
  const sparkline = buildSparklinePath(priceHistory);

  return (
    <section className="mb-8" data-testid="market-analysis" aria-label="Analyse de marché IA">
      <h2 className="text-lg font-semibold text-[var(--color-text-primary)] mb-4 flex items-center gap-2">
        <TrendingUp className="w-5 h-5" style={{ color: 'var(--color-gold)' }} />
        Analyse de marché IA
      </h2>

      {/* Sparkline — 12 months */}
      {sparkline && (
        <div
          className="mb-5 rounded-[var(--radius-md)] border border-[var(--color-border-default)] p-4"
          style={{ background: 'var(--color-bg-elevated)' }}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-[var(--color-text-secondary)]">
              Évolution des prix (12 mois)
            </span>
            {syntheticPriceHistory && (
              <span
                className="inline-flex items-center gap-1 text-[11px] text-[var(--color-text-tertiary)]"
                title="Historique reconstitué à partir de l'estimation actuelle — pas un relevé de transactions réelles."
                data-testid="synthetic-history-note"
              >
                <Info className="w-3 h-3" />
                Estimation illustrative
              </span>
            )}
          </div>
          <svg
            viewBox="0 0 100 30"
            preserveAspectRatio="none"
            className="w-full h-16"
            role="img"
            aria-label="Courbe d'évolution des prix sur 12 mois"
            data-testid="market-analysis-sparkline"
          >
            <path d={sparkline.area} fill="var(--color-accent-primary)" fillOpacity={0.12} />
            <path
              d={sparkline.line}
              fill="none"
              stroke="var(--color-accent-primary)"
              strokeWidth={1.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
        <MetricTile
          icon={<Percent className="w-4 h-4" />}
          label="Rendement locatif brut"
          value={formatPct(rentalYield.grossYieldPct)}
          hint={`≈ ${formatPrice(rentalYield.monthlyRentEstimate, 'RENT')}`}
        />
        <MetricTile
          icon={<Clock className="w-4 h-4" />}
          label="Délai de vente moyen"
          value={`${sellingTime.averageDays} j`}
          hint="dans ce secteur"
        />
        <MetricTile
          icon={<Building2 className="w-4 h-4" />}
          label="Prix/m² vs quartier"
          value={formatSignedPct(neighborhood.pricePerM2DeltaPct)}
          hint={`moy. ${formatPriceM2(neighborhood.avgPricePerM2)}`}
        />
      </div>

      {/* Comparables */}
      {comparables.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-[var(--color-text-primary)] mb-2">
            Biens comparables
          </h3>
          <div className="space-y-2" data-testid="market-analysis-comparables">
            {comparables.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between p-3 rounded-[var(--radius-md)] border border-[var(--color-border-default)]"
                style={{ background: 'var(--color-bg-elevated)' }}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--color-text-primary)] line-clamp-1">
                    {c.title}
                  </p>
                  <p className="text-xs text-[var(--color-text-tertiary)]">
                    {c.district ? `${c.district}, ` : ''}
                    {c.city} · {formatPriceM2(c.pricePerM2)}
                  </p>
                </div>
                <div className="text-right flex-shrink-0 ml-3">
                  <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                    {formatPrice(c.price, transactionType)}
                  </p>
                  <p className="text-[11px] text-[var(--color-text-tertiary)]">
                    {formatSignedPct(c.pricePerM2DeltaPct)} /m²
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
