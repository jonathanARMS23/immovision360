import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import type { ListingsMapProps } from '../MapboxListingsMap';

/**
 * RED phase — TDD spec for `MapboxListingsMap`, the future replacement for
 * `ListingsMap`/`LeafletMap`. `MapboxListingsMap.tsx` does not exist yet;
 * this file MUST fail to resolve the module until it is implemented
 * (out of scope for this task).
 *
 * Interface contract, derived from the ACTUAL current components:
 * - Props: reuse `ListingsMapProps` as-is (see ListingsMap.tsx):
 *     listings: Array<{ id: string; lat?: number; lng?: number; title: string; price: number; city: string }>
 *     selectedId?: string
 *     onSelect?: (id: string) => void
 *     height?: string
 *     className?: string
 *   NOTE: the task prompt refers to `onMarkerClick`/`selectedListingId` as
 *   *possible* names, but the real props found in the codebase are
 *   `onSelect` and `selectedId` (ListingsMap.tsx L14-15). We keep the real
 *   names to stay consistent with the existing interface.
 *
 * `mapbox-gl` is fully mocked (manual mock via vi.mock) since jsdom has no
 * WebGL context. The mock exposes enough surface (Map, NavigationControl,
 * event emitter behavior) to drive assertions without a real GL canvas.
 */

// ---- Manual mock of mapbox-gl -------------------------------------------

interface MockMapboxMap {
  on: ReturnType<typeof vi.fn>;
  off: ReturnType<typeof vi.fn>;
  addSource: ReturnType<typeof vi.fn>;
  addLayer: ReturnType<typeof vi.fn>;
  getSource: ReturnType<typeof vi.fn>;
  getLayer: ReturnType<typeof vi.fn>;
  setStyle: ReturnType<typeof vi.fn>;
  setLayoutProperty: ReturnType<typeof vi.fn>;
  remove: ReturnType<typeof vi.fn>;
  addControl: ReturnType<typeof vi.fn>;
  isStyleLoaded: ReturnType<typeof vi.fn>;
  // test helper to simulate mapbox-gl firing an event (e.g. a marker click)
  __emit: (event: string, payload?: unknown) => void;
}

const mapInstances: MockMapboxMap[] = [];

function createMockMap(): MockMapboxMap {
  const handlers = new Map<string, Array<(payload?: unknown) => void>>();

  const map: MockMapboxMap = {
    on: vi.fn((event: string, handlerOrLayer: unknown, maybeHandler?: unknown) => {
      const handler = (typeof maybeHandler === 'function' ? maybeHandler : handlerOrLayer) as (
        payload?: unknown,
      ) => void;
      const list = handlers.get(event) ?? [];
      list.push(handler);
      handlers.set(event, list);
    }),
    off: vi.fn(),
    addSource: vi.fn(),
    addLayer: vi.fn(),
    getSource: vi.fn(),
    getLayer: vi.fn(),
    setStyle: vi.fn(),
    setLayoutProperty: vi.fn(),
    remove: vi.fn(),
    addControl: vi.fn(),
    isStyleLoaded: vi.fn(() => false),
    __emit: (event: string, payload?: unknown) => {
      (handlers.get(event) ?? []).forEach((h) => h(payload));
    },
  };

  mapInstances.push(map);
  return map;
}

vi.mock('mapbox-gl', () => {
  return {
    default: {
      Map: vi.fn(() => createMockMap()),
      NavigationControl: vi.fn(),
      accessToken: '',
    },
  };
});

// ---------------------------------------------------------------------------

const BASE_LISTINGS: ListingsMapProps['listings'] = [
  { id: 'listing-1', lat: 48.8566, lng: 2.3522, title: 'Appartement Paris', price: 450_000, city: 'Paris' },
  { id: 'listing-2', lat: 45.764, lng: 4.8357, title: 'Maison Lyon', price: 620_000, city: 'Lyon' },
];

async function importMapboxListingsMap() {
  // Dynamic import so the mock above is registered before module evaluation.
  return import('../MapboxListingsMap');
}

describe('MapboxListingsMap', () => {
  const originalToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_MAPBOX_TOKEN = 'pk.test-token';
    mapInstances.length = 0;
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_MAPBOX_TOKEN = originalToken;
    cleanup();
    vi.clearAllMocks();
  });

  it('accepts the same props as ListingsMap without crashing', async () => {
    const { MapboxListingsMap } = await importMapboxListingsMap();

    const props: ListingsMapProps = {
      listings: BASE_LISTINGS,
      selectedId: 'listing-1',
      onSelect: vi.fn(),
      height: '400px',
      className: 'custom-class',
    };

    expect(() => render(<MapboxListingsMap {...props} />)).not.toThrow();
  });

  it('renders with only the required "listings" prop (others are optional)', async () => {
    const { MapboxListingsMap } = await importMapboxListingsMap();

    expect(() => render(<MapboxListingsMap listings={BASE_LISTINGS} />)).not.toThrow();
  });

  it('initializes a Mapbox map with a clustered source and layers on mount', async () => {
    const mapboxgl = (await import('mapbox-gl')).default;
    const { MapboxListingsMap } = await importMapboxListingsMap();

    render(<MapboxListingsMap listings={BASE_LISTINGS} />);

    expect(mapboxgl.Map).toHaveBeenCalledTimes(1);
    const map = mapInstances[0];

    // Style isn't loaded yet (isStyleLoaded() === false by default in the
    // mock) — the component must defer addSource/addLayer to the 'load'
    // event rather than calling them synchronously, since Mapbox GL JS
    // throws if you touch sources/layers before the style is ready.
    expect(map.addSource).not.toHaveBeenCalled();
    map.__emit('load');

    // Expect a GeoJSON source configured for clustering, plus at least the
    // 3 conventional layers for a clustered point source: clusters,
    // cluster-count, unclustered-point.
    expect(map.addSource).toHaveBeenCalled();
    const [, sourceConfig] = map.addSource.mock.calls[0] as [string, { cluster?: boolean }];
    expect(sourceConfig).toMatchObject({ cluster: true });

    expect(map.addLayer.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it('calls onSelect with the listing id when a marker/cluster point is clicked', async () => {
    const onSelect = vi.fn();
    const { MapboxListingsMap } = await importMapboxListingsMap();

    render(<MapboxListingsMap listings={BASE_LISTINGS} onSelect={onSelect} />);

    const map = mapInstances[0];
    // The click handler is only registered once the style has loaded and
    // layers exist (inside the 'load' callback) — fire it first.
    map.__emit('load');
    // Simulate mapbox-gl firing a 'click' event on the unclustered-point
    // layer, with a feature carrying the listing id in its properties —
    // this mirrors how mapbox-gl reports layer click events.
    map.__emit('click', {
      features: [{ properties: { id: 'listing-2' } }],
    });

    expect(onSelect).toHaveBeenCalledWith('listing-2');
  });

  it('does not call onSelect when it is not provided and a marker is clicked', async () => {
    const { MapboxListingsMap } = await importMapboxListingsMap();

    expect(() => {
      render(<MapboxListingsMap listings={BASE_LISTINGS} />);
      const map = mapInstances[0];
      map.__emit('load');
      map.__emit('click', { features: [{ properties: { id: 'listing-1' } }] });
    }).not.toThrow();
  });

  it('uses a light Mapbox style when data-theme is not "dark"', async () => {
    document.documentElement.setAttribute('data-theme', 'light');
    const mapboxgl = (await import('mapbox-gl')).default;
    const { MapboxListingsMap } = await importMapboxListingsMap();

    render(<MapboxListingsMap listings={BASE_LISTINGS} />);

    const MapCtor = mapboxgl.Map as unknown as ReturnType<typeof vi.fn>;
    const [callArgs] = MapCtor.mock.calls[0] as [{ style: string }];
    expect(callArgs.style).not.toMatch(/dark/i);

    document.documentElement.removeAttribute('data-theme');
  });

  it('uses a dark Mapbox style when data-theme="dark" is set on <html>', async () => {
    document.documentElement.setAttribute('data-theme', 'dark');
    const mapboxgl = (await import('mapbox-gl')).default;
    const { MapboxListingsMap } = await importMapboxListingsMap();

    render(<MapboxListingsMap listings={BASE_LISTINGS} />);

    const MapCtor = mapboxgl.Map as unknown as ReturnType<typeof vi.fn>;
    const [callArgs] = MapCtor.mock.calls[0] as [{ style: string }];
    expect(callArgs.style).toMatch(/dark/i);

    document.documentElement.removeAttribute('data-theme');
  });

  it('applies the height and className props to the map container', async () => {
    const { MapboxListingsMap } = await importMapboxListingsMap();

    const { container } = render(
      <MapboxListingsMap listings={BASE_LISTINGS} height="640px" className="my-map" />,
    );

    const mapContainer = container.firstElementChild as HTMLElement;
    expect(mapContainer.className).toContain('my-map');
    expect(mapContainer.style.height).toBe('640px');
  });

  it('adds a price-weighted heatmap layer (hidden by default) on load (B4)', async () => {
    const { MapboxListingsMap } = await importMapboxListingsMap();

    render(<MapboxListingsMap listings={BASE_LISTINGS} />);
    const map = mapInstances[0];
    map.__emit('load');

    const heatLayer = map.addLayer.mock.calls
      .map((call) => call[0] as { id: string; type: string; layout?: { visibility?: string }; paint?: Record<string, unknown> })
      .find((layer) => layer.type === 'heatmap');

    expect(heatLayer).toBeDefined();
    expect(heatLayer?.layout?.visibility).toBe('none');
    expect(heatLayer?.paint?.['heatmap-weight']).toBeDefined();
  });

  it('starts the heatmap visible when showHeatmap is set at mount (B4)', async () => {
    const { MapboxListingsMap } = await importMapboxListingsMap();

    render(<MapboxListingsMap listings={BASE_LISTINGS} showHeatmap />);
    const map = mapInstances[0];
    map.__emit('load');

    const heatLayer = map.addLayer.mock.calls
      .map((call) => call[0] as { type: string; layout?: { visibility?: string } })
      .find((layer) => layer.type === 'heatmap');

    expect(heatLayer?.layout?.visibility).toBe('visible');
  });

  it('toggles heatmap visibility via setLayoutProperty when showHeatmap changes (B4)', async () => {
    const { MapboxListingsMap } = await importMapboxListingsMap();

    const { rerender } = render(<MapboxListingsMap listings={BASE_LISTINGS} showHeatmap={false} />);
    const map = mapInstances[0];
    map.__emit('load');

    rerender(<MapboxListingsMap listings={BASE_LISTINGS} showHeatmap />);
    expect(map.setLayoutProperty).toHaveBeenCalledWith('listings-heatmap', 'visibility', 'visible');

    rerender(<MapboxListingsMap listings={BASE_LISTINGS} showHeatmap={false} />);
    expect(map.setLayoutProperty).toHaveBeenCalledWith('listings-heatmap', 'visibility', 'none');
  });

  it('keeps the clustered source intact alongside the heatmap source (B4)', async () => {
    const { MapboxListingsMap } = await importMapboxListingsMap();

    render(<MapboxListingsMap listings={BASE_LISTINGS} showHeatmap />);
    const map = mapInstances[0];
    map.__emit('load');

    // First source must still be the clustered one (A2 clustering preserved).
    const [firstSourceId, firstSourceConfig] = map.addSource.mock.calls[0] as [string, { cluster?: boolean }];
    expect(firstSourceId).toBe('listings');
    expect(firstSourceConfig).toMatchObject({ cluster: true });

    // A dedicated non-clustered source backs the heatmap.
    const heatSource = map.addSource.mock.calls.find(([id]) => id === 'listings-heat');
    expect(heatSource).toBeDefined();
    expect((heatSource?.[1] as { cluster?: boolean }).cluster).toBeUndefined();
  });

  it('removes the map instance on unmount to avoid leaking Mapbox GL contexts', async () => {
    const { MapboxListingsMap } = await importMapboxListingsMap();

    const { unmount } = render(<MapboxListingsMap listings={BASE_LISTINGS} />);
    const map = mapInstances[0];

    unmount();

    expect(map.remove).toHaveBeenCalledTimes(1);
  });
});
