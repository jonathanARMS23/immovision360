import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import type { MarketAnalysis, EstimateVerdict } from '@/lib/api';
import { FairValueWidget, sliderPositionPct } from '../FairValueWidget';

/**
 * B6 — Fair value widget. `@/lib/api` is mocked so we drive the three verdict
 * states and slider positioning without hitting the network.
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
    comparables: [],
    neighborhood: { avgPricePerM2: 10_000, pricePerM2DeltaPct: 0, sampleSize: 3 },
    priceHistory: [],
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

describe('sliderPositionPct', () => {
  it('places the price proportionally within the range', () => {
    expect(sliderPositionPct(1_000_000, 950_000, 1_050_000)).toBe(50);
    expect(sliderPositionPct(950_000, 950_000, 1_050_000)).toBe(0);
    expect(sliderPositionPct(1_050_000, 950_000, 1_050_000)).toBe(100);
  });

  it('clamps prices outside the range to [0, 100]', () => {
    expect(sliderPositionPct(800_000, 950_000, 1_050_000)).toBe(0);
    expect(sliderPositionPct(1_200_000, 950_000, 1_050_000)).toBe(100);
  });

  it('centres the pointer for a degenerate range', () => {
    expect(sliderPositionPct(1_000_000, 1_000_000, 1_000_000)).toBe(50);
  });
});

describe('FairValueWidget — verdict badge', () => {
  const cases: { verdict: EstimateVerdict; label: string }[] = [
    { verdict: 'under', label: 'Opportunité' },
    { verdict: 'fair', label: 'Juste prix' },
    { verdict: 'over', label: 'Sur-évalué' },
  ];

  for (const { verdict, label } of cases) {
    it(`renders the "${label}" badge for verdict "${verdict}"`, async () => {
      getMarketAnalysis.mockResolvedValue(buildAnalysis({ estimateVerdict: verdict }));

      render(<FairValueWidget listingId="l1" />);

      const badge = await screen.findByTestId('fair-value-badge');
      expect(badge).toHaveAttribute('data-verdict', verdict);
      expect(badge).toHaveTextContent(label);
    });
  }
});

describe('FairValueWidget — slider position', () => {
  it('positions the pointer according to the displayed price (over-priced → 100%)', async () => {
    getMarketAnalysis.mockResolvedValue(
      buildAnalysis({
        displayedPrice: 1_100_000,
        estimate: { low: 950_000, mid: 1_000_000, high: 1_050_000, confidence: 0.7, model: 'heuristic' },
        estimateVerdict: 'over',
      })
    );

    render(<FairValueWidget listingId="l1" />);

    const pointer = await screen.findByTestId('fair-value-pointer');
    expect(pointer.style.left).toBe('100%');
  });

  it('positions the pointer at 0% for an under-priced listing', async () => {
    getMarketAnalysis.mockResolvedValue(
      buildAnalysis({
        displayedPrice: 900_000,
        estimate: { low: 950_000, mid: 1_000_000, high: 1_050_000, confidence: 0.7, model: 'heuristic' },
        estimateVerdict: 'under',
      })
    );

    render(<FairValueWidget listingId="l1" />);

    const pointer = await screen.findByTestId('fair-value-pointer');
    expect(pointer.style.left).toBe('0%');
  });
});

describe('FairValueWidget — states', () => {
  it('fetches the analysis for the given listing id', async () => {
    render(<FairValueWidget listingId="abc" />);
    await waitFor(() => expect(getMarketAnalysis).toHaveBeenCalledWith('abc'));
  });

  it('renders confidence as a percentage', async () => {
    render(<FairValueWidget listingId="l1" />);
    expect(await screen.findByText('Confiance 70%')).toBeInTheDocument();
  });

  it('hides itself when the analysis request fails (no fabricated data)', async () => {
    getMarketAnalysis.mockRejectedValue(new Error('boom'));

    const { container } = render(<FairValueWidget listingId="l1" />);

    await waitFor(() => expect(screen.queryByTestId('fair-value-skeleton')).not.toBeInTheDocument());
    expect(screen.queryByTestId('fair-value-widget')).not.toBeInTheDocument();
    expect(container).toBeEmptyDOMElement();
  });

  it('does not render the synthetic sparkline (out of B6 scope)', async () => {
    render(<FairValueWidget listingId="l1" />);
    await screen.findByTestId('fair-value-widget');
    // No SVG/chart in this widget — the sparkline belongs to the B5 block.
    expect(document.querySelector('svg.sparkline')).toBeNull();
  });
});
