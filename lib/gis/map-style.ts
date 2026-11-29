import type { StyleSpecification } from 'maplibre-gl';

export const bases = {
  streets: { label: 'Streets', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>', maxzoom: 18 },
  satellite: { label: 'Satellite', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], attribution: 'Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community', maxzoom: 17 },
  terrain: { label: 'Terrain', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}'], attribution: 'Tiles &copy; Esri — Source: Esri, HERE, Garmin, Intermap, GEBCO, USGS, FAO, NPS, NRCAN, GeoBase, IGN, Kadaster NL, Ordnance Survey, Esri Japan, METI, Esri China (Hong Kong), OpenStreetMap contributors, and the GIS User Community', maxzoom: 17 },
  dark: { label: 'Dark', tiles: ['https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'], attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>', maxzoom: 18 },
};
export type Basemap = keyof typeof bases;
const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

export function registryMapStyle(base: Basemap): StyleSpecification {
  const initialBase = bases[base];
  return { version: 8, glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
  sources: {
    basemap: { type: 'raster', tiles: initialBase.tiles, attribution: initialBase.attribution, tileSize: 256, maxzoom: initialBase.maxzoom },
    points: { type: 'geojson', data: empty, cluster: true, clusterMaxZoom: 12, clusterRadius: 44 },
    boundaries: { type: 'geojson', data: empty },
  },
  layers: [
    { id: 'base', type: 'raster', source: 'basemap' },
    { id: 'boundary-fill', type: 'fill', source: 'boundaries', paint: { 'fill-color': '#0f766e', 'fill-opacity': .14 } },
    { id: 'boundary-outline', type: 'line', source: 'boundaries', paint: { 'line-color': '#0f766e', 'line-width': 2 } },
    { id: 'boundary-selected-halo', type: 'line', source: 'boundaries', filter: ['==', ['get', 'key'], 'none'], paint: { 'line-color': '#fff', 'line-width': 7 } },
    { id: 'boundary-selected', type: 'line', source: 'boundaries', filter: ['==', ['get', 'key'], 'none'], paint: { 'line-color': '#0f766e', 'line-width': 4 } },
    { id: 'clusters', type: 'circle', source: 'points', filter: ['has', 'point_count'], paint: { 'circle-color': '#36718a', 'circle-radius': ['step', ['get', 'point_count'], 18, 25, 24, 100, 30], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } },
    { id: 'cluster-count', type: 'symbol', source: 'points', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-size': 12, 'text-font': ['Noto Sans Regular'] }, paint: { 'text-color': '#fff' } },
    { id: 'locations', type: 'circle', source: 'points', filter: ['!', ['has', 'point_count']], paint: {
      'circle-color': ['case', ['==', ['get', 'kind'], 'farmer'], '#36718a', '#0f766e'],
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 4, 13, 7], 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5,
      'circle-opacity': ['interpolate', ['linear'], ['zoom'], 11, 1, 14, ['case', ['==', ['get', 'mapping'], 'boundary'], 0, 1]],
      'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 11, 1, 14, ['case', ['==', ['get', 'mapping'], 'boundary'], 0, 1]],
    } },
    { id: 'location-selected', type: 'circle', source: 'points', filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'key'], 'none']], paint: { 'circle-color': '#fff', 'circle-opacity': .2, 'circle-radius': 13, 'circle-stroke-color': '#0e7490', 'circle-stroke-width': 3 } },
  ],
};
}
