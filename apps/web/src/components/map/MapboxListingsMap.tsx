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
}

const DEFAULT_CENTER: [number, number] = [2.2137, 46.2276];
const DEFAULT_ZOOM = 5;

const SOURCE_ID = 'listings';
const CLUSTERS_LAYER_ID = 'clusters';
const CLUSTER_COUNT_LAYER_ID = 'cluster-count';
const UNCLUSTERED_POINT_LAYER_ID = 'unclustered-point';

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
}: ListingsMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapboxMap | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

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
    };

    if (map.isStyleLoaded()) {
      setupLayers();
    } else {
      map.on('load', setupLayers);
    }

    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasToken]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const source = map.getSource(SOURCE_ID);
    if (source && 'setData' in source) {
      (source as unknown as { setData: (data: ReturnType<typeof listingsToGeoJSON>) => void }).setData(
        listingsToGeoJSON(listings),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listings]);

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
