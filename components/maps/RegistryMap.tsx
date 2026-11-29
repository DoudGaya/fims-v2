'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Map as LibreMap, GeoJSONSource, MapLayerMouseEvent, FilterSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Maximize2, MapPin, RotateCcw } from 'lucide-react';
import { mapCollections } from '@/lib/gis/geometry';
import { bases, registryMapStyle, type Basemap } from '@/lib/gis/map-style';
import { mapIssue, type MapIssue } from '@/lib/gis/map-error';
import { recordKey, type Bounds, type GISRecord } from '@/lib/gis/types';

interface Props {
  records: GISRecord[];
  selected?: GISRecord | null;
  onSelect?: (key: string | null) => void;
  onViewport?: (bounds: Bounds) => void;
  fitToken?: string | number;
  focusToken?: number;
  loading?: boolean;
  analysisTileUrl?: string | null;
  compact?: boolean;
}

function fit(map: LibreMap, records: GISRecord[], selected = false) {
  const valid = records.flatMap(record => record.bounds ? [record.bounds] : []);
  if (!valid.length) return;
  const bounds = valid.reduce<Bounds>((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], [180, 90, -180, -90]);
  if (bounds[0] === bounds[2] && bounds[1] === bounds[3]) map.easeTo({ center: [bounds[0], bounds[1]], zoom: selected ? 15 : 12, duration: 500 });
  else map.fitBounds([[bounds[0], bounds[1]], [bounds[2], bounds[3]]], { padding: selected ? 65 : 45, maxZoom: selected ? 18 : 13, duration: 500 });
}

export default function RegistryMap({ records, selected, onSelect, onViewport, fitToken = 'initial', focusToken = 0, loading = false, analysisTileUrl, compact = false }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LibreMap | null>(null);
  const selectRef = useRef(onSelect), viewportRef = useRef(onViewport);
  const lastFit = useRef<string | number | null>(null);
  selectRef.current = onSelect; viewportRef.current = onViewport;
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<MapIssue | null>(null);
  const [generation, setGeneration] = useState(0);
  const [base, setBase] = useState<Basemap>(compact ? 'satellite' : 'streets');
  const baseRef = useRef(base); baseRef.current = base;
  const collections = useMemo(() => mapCollections(records), [records]);

  useEffect(() => {
    let disposed = false;
    let owned: LibreMap | null = null;
    let observer: ResizeObserver | null = null;
    setReady(false); setError(null); lastFit.current = null;
    void import('maplibre-gl').then(lib => {
      if (disposed || !container.current) return;
      try {
        const map = new lib.Map({
          container: container.current, center: [8.6753, 9.082], zoom: 5.2, maxZoom: 20, renderWorldCopies: false,
          attributionControl: { compact: true },
          style: registryMapStyle(baseRef.current),
        });
        owned = map; mapRef.current = map;
        map.addControl(new lib.NavigationControl({ showCompass: false }), 'top-right');
        map.addControl(new lib.ScaleControl({ unit: 'metric' }), 'bottom-right');
        map.addControl(new lib.FullscreenControl(), 'top-right');
        const updateView = () => {
          const bounds = map.getBounds();
          viewportRef.current?.([bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()]);
        };
        map.on('moveend', updateView);
        // A provider or glyph outage must not block record data and basemap controls.
        map.on('style.load', () => { if (!disposed) { setReady(true); updateView(); } });
        map.on('error', event => { if (!disposed) { const issue = mapIssue(event); if (issue) setError(issue); } });
        map.on('click', 'clusters', (event: MapLayerMouseEvent) => {
          const feature = event.features?.[0];
          if (!feature || feature.geometry.type !== 'Point') return;
          const source = map.getSource('points') as GeoJSONSource;
          const center = feature.geometry.coordinates as [number, number];
          void source.getClusterExpansionZoom(Number(feature.properties?.cluster_id)).then(zoom => { if (!disposed) map.easeTo({ center, zoom, duration: 400 }); }).catch(() => {});
        });
        map.on('click', (event: MapLayerMouseEvent) => {
          if (map.queryRenderedFeatures(event.point, { layers: ['clusters'] }).length) return;
          const feature = map.queryRenderedFeatures(event.point, { layers: ['locations', 'boundary-fill', 'boundary-outline'] })[0];
          if (feature?.properties?.key) selectRef.current?.(String(feature.properties.key));
        });
        for (const layer of ['locations', 'boundary-fill', 'boundary-outline']) {
          map.on('mouseenter', layer, () => { map.getCanvas().style.cursor = 'pointer'; });
          map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; });
        }
        map.on('mouseenter', 'clusters', () => { map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', 'clusters', () => { map.getCanvas().style.cursor = ''; });
        observer = new ResizeObserver(() => map.resize()); observer.observe(container.current);
      } catch { setError({ kind: 'map', message: 'This browser could not start the map. Record details remain available.' }); }
    }).catch(() => { if (!disposed) setError({ kind: 'map', message: 'The map could not start. Please retry.' }); });
    return () => { disposed = true; observer?.disconnect(); owned?.remove(); if (mapRef.current === owned) mapRef.current = null; };
  }, [generation, compact]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    (map.getSource('points') as GeoJSONSource).setData(collections.points);
    (map.getSource('boundaries') as GeoJSONSource).setData(collections.boundaries);
    if (records.length && lastFit.current !== fitToken) { fit(map, records); lastFit.current = fitToken; }
  }, [collections, ready, records, fitToken]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const key = selected ? recordKey(selected) : 'none';
    const filter: FilterSpecification = ['==', ['get', 'key'], key];
    map.setFilter('boundary-selected-halo', filter); map.setFilter('boundary-selected', filter);
    map.setFilter('location-selected', ['all', ['!', ['has', 'point_count']], filter]);
    if (selected?.geometry) fit(map, [selected], true);
  }, [selected, ready, focusToken]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    if (map.getLayer('analysis-overlay')) map.removeLayer('analysis-overlay');
    if (map.getSource('analysis')) map.removeSource('analysis');
    if (analysisTileUrl) {
      map.addSource('analysis', { type: 'raster', tiles: [analysisTileUrl], tileSize: 256 });
      map.addLayer({ id: 'analysis-overlay', type: 'raster', source: 'analysis', paint: { 'raster-opacity': .65 } }, 'boundary-fill');
    }
  }, [analysisTileUrl, ready]);

  const changeBase = (value: Basemap) => {
    const map = mapRef.current;
    if (!ready || !map) return;
    // Recreate only the raster source so its attribution and zoom limits stay accurate.
    map.removeLayer('base'); map.removeSource('basemap');
    const { tiles, attribution, maxzoom } = bases[value];
    map.addSource('basemap', { type: 'raster', tiles, attribution, maxzoom, tileSize: 256 });
    map.addLayer({ id: 'base', type: 'raster', source: 'basemap' }, map.getStyle().layers[0]?.id);
    setBase(value); setError(null);
  };
  return <div className={`gis-map ${compact ? 'gis-map-compact' : ''}`} role="region" aria-label="Interactive map of loaded records">
    <div ref={container} className="gis-map-canvas" />
    <div className="gis-map-toolbar"><label><span className="sr-only">Basemap</span><select aria-label="Basemap" value={base} disabled={!ready} onChange={event => changeBase(event.target.value as Basemap)}>{Object.entries(bases).map(([id, item]) => <option key={id} value={id}>{item.label}</option>)}</select></label><button type="button" disabled={!ready || !records.some(record => record.geometry)} onClick={() => mapRef.current && fit(mapRef.current, records)} title="Fit loaded records" aria-label="Fit loaded records"><Maximize2 size={16} /></button></div>
    {loading && <div className="gis-map-loading" role="status">Loading matching records…</div>}
    {error && <div className="gis-map-notice" role="status"><span>{error.message}</span><div className="gis-inline-actions"><button type="button" onClick={() => setGeneration(value => value + 1)}><RotateCcw size={13} />Retry map</button>{error.kind === 'imagery' && ready && base !== 'streets' && <button type="button" onClick={() => changeBase('streets')}>Use streets</button>}</div></div>}
    {!loading && !error && !records.some(record => record.geometry) && <div className="gis-map-empty"><MapPin size={20} /><strong>No usable locations in this result</strong><span>{compact ? records.find(record => record.issue)?.issue || 'A location or boundary has not been recorded.' : 'Records without coordinates remain available in the list.'}</span></div>}
    <span className="sr-only">Use the adjacent record list to select locations without interacting with the map canvas.</span>
  </div>;
}
