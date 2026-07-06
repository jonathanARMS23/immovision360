'use client';

import { useEffect, useRef } from 'react';
import mapboxgl, { type Map as MapboxMap, type MapLayerMouseEvent } from 'mapbox-gl';
import { listingsToGeoJSON } from './mapbox-utils';

export interface ListingsMapProps {
  listings: Array<{
    id: string;
    lat?: number;
    lng?: number;
    title: string;
    price: number;
    city: string;
  }>;
  selectedId?: string;
  onSelect?: (id: string) => void;
  height?: string;
  className?: string;
  /**
   * Overlay a price-weighted heatmap layer (B4). The layer is always created
   * but starts hidden; toggling this prop flips its Mapbox `visibility`.
   */
  showHeatmap?: boolean;
}

const DEFAULT_CENTER: [number, number] = [2.2137, 46.2276];
const DEFAULT_ZOOM = 5;

const SOURCE_ID = 'listings';
const CLUSTERS_LAYER_ID = 'clusters';
const CLUSTER_COUNT_LAYER_ID = 'cluster-count';
const UNCLUSTERED_POINT_LAYER_ID = 'unclustered-point';

// Dedicated, NON-clustered source for the heatmap: clustering aggregates points
// into `point_count` features that carry no `price`, which would defeat the
// price weighting. A second geojson source keeps individual listings intact.
const HEAT_SOURCE_ID = 'listings-heat';
const HEATMAP_LAYER_ID = 'listings-heatmap';

// Price domain (euros) mapped to heatmap weight 0→1. Clamped by Mapbox outside
// the stops. Wide enough to span rentals (€/mois) and sales without a config
// per transaction type — see the "limitations" note in the feature doc.
const HEAT_PRICE_MIN = 50_000;
const HEAT_PRICE_MAX = 2_000_000;

const LIGHT_STYLE = 'mapbox://styles/mapbox/light-v11';
const DARK_STYLE = 'mapbox://styles/mapbox/dark-v11';

function getIsDarkTheme(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.getAttribute('data-theme') === 'dark';
}

export function MapboxListingsMap({
  listings,
  selectedId,
  onSelect,
  height = '100%',
  className = '',
  showHeatmap = false,
}: ListingsMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapboxMap | null>(null);
  // Refs « dernière valeur connue » mises à jour dans un effet (pas pendant le
  // render) : les callbacks asynchrones de Mapbox (event 'load') lisent ainsi la
  // valeur la plus récente sans dépendre d'une closure figée.
  const onSelectRef = useRef(onSelect);
  const showHeatmapRef = useRef(showHeatmap);
  useEffect(() => {
    onSelectRef.current = onSelect;
    showHeatmapRef.current = showHeatmap;
  }, [onSelect, showHeatmap]);
  // Flipped to true once layers exist, so the visibility effect never touches a
  // layer before Mapbox has created it (which would throw).
  const layersReadyRef = useRef(false);

  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  const hasToken = typeof token === 'string' && token.length > 0;

  useEffect(() => {
    if (!hasToken) return;
    if (!containerRef.current || mapRef.current) return;

    mapboxgl.accessToken = token as string;

    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: getIsDarkTheme() ? DARK_STYLE : LIGHT_STYLE,
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
    });
    mapRef.current = map;

    map.addControl(new mapboxgl.NavigationControl());

    // Mapbox GL throws if addSource/addLayer are called before the style has
    // finished loading. isStyleLoaded() covers the (rare in practice, common
    // in tests) case where 'load' already fired synchronously; otherwise we
    // wait for the 'load' event, as recommended by the Mapbox GL JS docs.
    const setupLayers = () => {
      map.addSource(SOURCE_ID, {
        type: 'geojson',
        data: listingsToGeoJSON(listings),
        cluster: true,
        clusterMaxZoom: 14,
        clusterRadius: 50,
      });

      // Heatmap on its own non-clustered source, added BEFORE the cluster/point
      // layers so it renders underneath the markers. Starts hidden unless the
      // caller opted in (showHeatmapRef captures the latest prop value).
      map.addSource(HEAT_SOURCE_ID, {
        type: 'geojson',
        data: listingsToGeoJSON(listings),
      });

      map.addLayer({
        id: HEATMAP_LAYER_ID,
        type: 'heatmap',
        source: HEAT_SOURCE_ID,
        layout: { visibility: showHeatmapRef.current ? 'visible' : 'none' },
        paint: {
          // Weight each point by its price → dense expensive areas glow red.
          'heatmap-weight': [
            'interpolate',
            ['linear'],
            ['get', 'price'],
            HEAT_PRICE_MIN,
            0,
            HEAT_PRICE_MAX,
            1,
          ],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 5, 1, 15, 3],
          // Green (accessible) → yellow → red (expensive), transparent at 0.
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0,
            'rgba(0,0,0,0)',
            0.2,
            '#16A34A',
            0.4,
            '#84CC16',
            0.6,
            '#EAB308',
            0.8,
            '#F97316',
            1,
            '#DC2626',
          ],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 5, 18, 15, 40],
          // Fade the heatmap out as we zoom in so individual markers take over.
          'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0.9, 16, 0.35],
        },
      });

      map.addLayer({
        id: CLUSTERS_LAYER_ID,
        type: 'circle',
        source: SOURCE_ID,
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': '#7B79D4',
          'circle-radius': ['step', ['get', 'point_count'], 16, 10, 22, 25, 28],
        },
      });

      map.addLayer({
        id: CLUSTER_COUNT_LAYER_ID,
        type: 'symbol',
        source: SOURCE_ID,
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-size': 12,
        },
        paint: {
          'text-color': '#FFFFFF',
        },
      });

      map.addLayer({
        id: UNCLUSTERED_POINT_LAYER_ID,
        type: 'circle',
        source: SOURCE_ID,
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': '#2C2B5E',
          'circle-radius': 8,
          'circle-stroke-width': 2,
          'circle-stroke-color': '#FFFFFF',
        },
      });

      map.on('click', UNCLUSTERED_POINT_LAYER_ID, (event: MapLayerMouseEvent) => {
        const feature = event.features?.[0];
        const id = feature?.properties?.id as string | undefined;
        if (id && onSelectRef.current) onSelectRef.current(id);
      });

      layersReadyRef.current = true;
    };

    if (map.isStyleLoaded()) {
      setupLayers();
    } else {
      map.on('load', setupLayers);
    }

    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
      layersReadyRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasToken]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const data = listingsToGeoJSON(listings);
    for (const sourceId of [SOURCE_ID, HEAT_SOURCE_ID]) {
      const source = map.getSource(sourceId);
      if (source && 'setData' in source) {
        (source as unknown as { setData: (data: ReturnType<typeof listingsToGeoJSON>) => void }).setData(
          data,
        );
      }
    }
  }, [listings]);

  // Toggle heatmap visibility without rebuilding the map. Guarded on
  // layersReadyRef so we never touch the layer before Mapbox created it; the
  // initial state is applied at setup time via showHeatmapRef.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !layersReadyRef.current) return;
    map.setLayoutProperty(HEATMAP_LAYER_ID, 'visibility', showHeatmap ? 'visible' : 'none');
  }, [showHeatmap]);

  if (!hasToken) {
    return (
      <div
        data-testid="map-fallback"
        className={`flex items-center justify-center rounded-[var(--radius-lg)] border border-[var(--color-border-default)] ${className}`}
        style={{ height, background: '#E8E4D8' }}
      >
        <p className="text-sm" style={{ color: 'var(--color-text-tertiary)' }}>
          Carte indisponible — configuration manquante.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`rounded-[var(--radius-lg)] overflow-hidden border border-[var(--color-border-default)] ${className}`}
      style={{ height }}
      data-selected-id={selectedId}
    />
  );
}
