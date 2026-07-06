import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import type { MarketAnalysis } from '@/lib/api';
import { AIMarketAnalysis, buildSparklinePath } from '../AIMarketAnalysis';

/**
 * B5 frontend — market analysis section. `@/lib/api` mocked; asserts metrics,
 * comparables, sparkline rendering and the synthetic-history disclosure.
 */

vi.mock('@/lib/api', () => ({
  listingsApi: { getMarketAnalysis: vi.fn() },
}));

import { listingsApi } from '@/lib/api';

const getMarketAnalysis = vi.mocked(listingsApi.getMarketAnalysis);

function buildAnalysis(overrides: Partial<MarketAnalysis> = {}): MarketAnalysis {
  return {
    listingId: 'l1',
    displayedPrice: 1_000_000,
    pricePerM2: 10_000,
    estimate: { low: 950_000, mid: 1_000_000, high: 1_050_000, confidence: 0.7, model: 'heuristic' },
    estimateVsDisplayedPct: 0,
    estimateVerdict: 'fair',
    rentalYield: { monthlyRentEstimate: 3000, annualRentEstimate: 36000, grossYieldPct: 3.6, source: 'comparables' },
    sellingTime: { averageDays: 75, source: 'default', sampleSize: 0 },
    comparables: [
      {
        id: 'c1',
        title: 'Appartement comparable',
        price: 980_000,
        surfaceM2: 98,
        pricePerM2: 10_000,
        city: 'Paris',
        district: '8e',
        pricePerM2DeltaPct: -2.5,
      },
    ],
    neighborhood: { avgPricePerM2: 9800, pricePerM2DeltaPct: 2, sampleSize: 3 },
    priceHistory: Array.from({ length: 12 }, (_, i) => ({
      month: `2025-${String(i + 1).padStart(2, '0')}`,
      price: 950_000 + i * 5000,
    })),
    syntheticPriceHistory: true,
    generatedAt: '2026-07-06T00:00:00.000Z',
    ...overrides,
  };
}

beforeEach(() => {
  getMarketAnalysis.mockResolvedValue(buildAnalysis());
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('buildSparklinePath', () => {
  it('returns null for fewer than 2 points', () => {
    expect(buildSparklinePath([])).toBeNull();
    expect(buildSparklinePath([{ month: '2025-01', price: 100 }])).toBeNull();
  });

  it('builds a line and a closed area path from the series', () => {
    const path = buildSparklinePath([
      { month: '2025-01', price: 100 },
      { month: '2025-02', price: 200 },
      { month: '2025-03', price: 150 },
    ]);
    expect(path).not.toBeNull();
    expect(path?.line.startsWith('M')).toBe(true);
    expect(path?.area.endsWith('Z')).toBe(true);
  });
});

describe('AIMarketAnalysis', () => {
  it('fetches the market analysis for the listing id', async () => {
    render(<AIMarketAnalysis listingId="xyz" />);
    await waitFor(() => expect(getMarketAnalysis).toHaveBeenCalledWith('xyz'));
  });

  it('renders the three metrics (yield, selling time, price/m² vs neighborhood)', async () => {
    render(<AIMarketAnalysis listingId="l1" />);

    expect(await screen.findByText('Rendement locatif brut')).toBeInTheDocument();
    expect(screen.getByText('3,6 %')).toBeInTheDocument();
    expect(screen.getByText('Délai de vente moyen')).toBeInTheDocument();
    expect(screen.getByText('75 j')).toBeInTheDocument();
    expect(screen.getByText('Prix/m² vs quartier')).toBeInTheDocument();
    expect(screen.getByText('+2 %')).toBeInTheDocument();
  });

  it('renders the sparkline and the synthetic-data disclosure when flagged', async () => {
    render(<AIMarketAnalysis listingId="l1" />);

    expect(await screen.findByTestId('market-analysis-sparkline')).toBeInTheDocument();
    const note = screen.getByTestId('synthetic-history-note');
    expect(note).toBeInTheDocument();
    // A synthetic series must never be presented as real data.
    expect(note).toHaveTextContent(/illustrative/i);
  });

  it('hides the synthetic disclosure when the history is real', async () => {
    getMarketAnalysis.mockResolvedValue(buildAnalysis({ syntheticPriceHistory: false }));

    render(<AIMarketAnalysis listingId="l1" />);

    await screen.findByTestId('market-analysis');
    expect(screen.queryByTestId('synthetic-history-note')).not.toBeInTheDocument();
  });

  it('renders the comparables', async () => {
    render(<AIMarketAnalysis listingId="l1" />);

    expect(await screen.findByTestId('market-analysis-comparables')).toBeInTheDocument();
    expect(screen.getByText('Appartement comparable')).toBeInTheDocument();
  });

  it('omits the sparkline block when there is no price history', async () => {
    getMarketAnalysis.mockResolvedValue(buildAnalysis({ priceHistory: [] }));

    render(<AIMarketAnalysis listingId="l1" />);

    await screen.findByTestId('market-analysis');
    expect(screen.queryByTestId('market-analysis-sparkline')).not.toBeInTheDocument();
  });

  it('hides the whole section when the request fails (no fabricated data)', async () => {
    getMarketAnalysis.mockRejectedValue(new Error('boom'));

    const { container } = render(<AIMarketAnalysis listingId="l1" />);

    await waitFor(() =>
      expect(screen.queryByTestId('market-analysis-skeleton')).not.toBeInTheDocument()
    );
    expect(screen.queryByTestId('market-analysis')).not.toBeInTheDocument();
    expect(container).toBeEmptyDOMElement();
  });
});
