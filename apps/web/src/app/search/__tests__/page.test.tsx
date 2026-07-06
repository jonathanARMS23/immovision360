import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LISTINGS } from '@/lib/data';
import { useAppStore } from '@/store/app.store';

/**
 * B3 — Vue Liste / Split / Carte sur /search.
 *
 * `MapboxListingsMap` is mocked (jsdom has no WebGL context) with a lightweight
 * stand-in that exposes the listing count, so we can assert which mode renders
 * the map without loading mapbox-gl. `@/lib/api` is mocked so the page (and the
 * zustand store that imports it) never hits the network.
 */

vi.mock('@/components/map/MapboxListingsMap', () => ({
  MapboxListingsMap: ({ listings, showHeatmap }: { listings: unknown[]; showHeatmap?: boolean }) => (
    <div data-testid="mock-map" data-count={listings.length} data-heatmap={String(Boolean(showHeatmap))} />
  ),
}));

vi.mock('@/lib/api', () => ({
  listingsApi: {
    getAll: vi.fn(),
    save: vi.fn(),
    unsave: vi.fn(),
    getSaved: vi.fn().mockResolvedValue([]),
  },
  searchApi: {
    query: vi.fn(),
  },
}));

import { listingsApi } from '@/lib/api';
import SearchPage from '../page';

const getAllMock = vi.mocked(listingsApi.getAll);

async function renderPage() {
  const result = render(<SearchPage />);
  // Wait for the initial fetch to resolve so listings (not skeletons) render.
  await waitFor(() =>
    expect(screen.getByText(/bien.? trouvé/)).toBeInTheDocument()
  );
  return result;
}

beforeEach(() => {
  localStorage.clear();
  // Reset the singleton store to its default view between tests.
  useAppStore.setState({ viewMode: 'split' });
  getAllMock.mockResolvedValue({
    data: LISTINGS,
    meta: { total: LISTINGS.length, page: 1, limit: LISTINGS.length, totalPages: 1 },
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('SearchPage — view mode toggle (B3)', () => {
  it('renders the 3-mode toggle (Liste / Split / Carte)', async () => {
    await renderPage();

    expect(screen.getByRole('group', { name: /mode d’affichage/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vue Liste' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vue Split' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vue Carte' })).toBeInTheDocument();
  });

  it('defaults to split mode: shows both the list and the map', async () => {
    await renderPage();

    const view = screen.getByTestId('search-view');
    expect(view).toHaveAttribute('data-view-mode', 'split');
    expect(screen.getByTestId('mock-map')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vue Split' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('switches to list mode: renders the grid and hides the map', async () => {
    await renderPage();

    await userEvent.click(screen.getByRole('button', { name: 'Vue Liste' }));

    const view = screen.getByTestId('search-view');
    expect(view).toHaveAttribute('data-view-mode', 'list');
    expect(screen.queryByTestId('mock-map')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vue Liste' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('switches to map mode: renders the fullscreen map with the floating list', async () => {
    await renderPage();

    await userEvent.click(screen.getByRole('button', { name: 'Vue Carte' }));

    const view = screen.getByTestId('search-view');
    expect(view).toHaveAttribute('data-view-mode', 'map');
    expect(screen.getByTestId('mock-map')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vue Carte' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('persists the chosen mode to localStorage', async () => {
    await renderPage();

    await userEvent.click(screen.getByRole('button', { name: 'Vue Carte' }));

    expect(localStorage.getItem('iv_view_mode')).toBe('map');
  });

  it('restores the persisted mode on mount', async () => {
    localStorage.setItem('iv_view_mode', 'list');

    await renderPage();

    expect(screen.getByTestId('search-view')).toHaveAttribute('data-view-mode', 'list');
    expect(screen.queryByTestId('mock-map')).not.toBeInTheDocument();
  });
});

describe('SearchPage — price heatmap toggle (B4)', () => {
  it('shows the heatmap toggle in split and map modes only', async () => {
    await renderPage();

    // Default split → toggle present.
    expect(screen.getByRole('button', { name: /heatmap des prix/i })).toBeInTheDocument();

    // List mode → toggle hidden (no map on screen).
    await userEvent.click(screen.getByRole('button', { name: 'Vue Liste' }));
    expect(screen.queryByRole('button', { name: /heatmap des prix/i })).not.toBeInTheDocument();

    // Map mode → toggle present again.
    await userEvent.click(screen.getByRole('button', { name: 'Vue Carte' }));
    expect(screen.getByRole('button', { name: /heatmap des prix/i })).toBeInTheDocument();
  });

  it('defaults to heatmap off and toggles it on, passing showHeatmap to the map', async () => {
    await renderPage();

    expect(screen.getByTestId('mock-map')).toHaveAttribute('data-heatmap', 'false');
    expect(screen.queryByTestId('heatmap-legend')).not.toBeInTheDocument();

    const toggle = screen.getByRole('button', { name: /heatmap des prix/i });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(toggle);

    expect(screen.getByRole('button', { name: /heatmap des prix/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByTestId('mock-map')).toHaveAttribute('data-heatmap', 'true');
    expect(screen.getByTestId('heatmap-legend')).toBeInTheDocument();
  });
});
