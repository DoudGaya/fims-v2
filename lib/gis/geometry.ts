import type { Bounds, GISRecord, MapGeometry } from './types';

type Pair = [number, number];
const number = (value: unknown): number | null => {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};
function object(value: unknown): Record<string, unknown> | null { return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null; }
export function coordinatePair(value: unknown): Pair | null {
  const item = object(value);
  const lng = number(Array.isArray(value) ? value[0] : item?.longitude ?? item?.lng ?? item?.x);
  const lat = number(Array.isArray(value) ? value[1] : item?.latitude ?? item?.lat ?? item?.y);
  return lng != null && lat != null && Math.abs(lng) <= 180 && Math.abs(lat) <= 90 ? [lng, lat] : null;
}

function ring(value: unknown): Pair[] | null {
  if (!Array.isArray(value) || value.length < 3 || value.length > 10000) return null;
  const points = value.map(coordinatePair);
  if (points.some(point => point == null)) return null;
  const result = points as Pair[];
  if (new Set(result.map(point => point.join(','))).size < 3) return null;
  const first = result[0], last = result[result.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) result.push([...first]);
  const area = result.slice(1).reduce((sum, next, i) => sum + result[i][0] * next[1] - next[0] * result[i][1], 0);
  return Math.abs(area) > 1e-12 ? result : null;
}
function polygon(value: unknown): GeoJSON.Polygon | null {
  if (!Array.isArray(value) || !value.length) return null;
  const rings = value.map(ring);
  return rings.every(item => item != null) ? { type: 'Polygon', coordinates: rings as Pair[][] } : null;
}

/** Accept existing mobile coordinates and GeoJSON without inventing a parcel boundary. */
export function readGeometry(raw: unknown): MapGeometry | null {
  let value = raw;
  if (typeof value === 'string') { try { value = JSON.parse(value); } catch { return null; } }
  const item = object(value);
  if (item) {
    if (item.type === 'Feature') return readGeometry(item.geometry);
    if (item.type === 'Point') {
      const point = coordinatePair(item.coordinates);
      return point ? { type: 'Point', coordinates: point } : null;
    }
    if (item.type === 'Polygon') return polygon(item.coordinates);
    if (item.type === 'MultiPolygon' && Array.isArray(item.coordinates)) {
      const parts = item.coordinates.map(polygon);
      return parts.length && parts.every(part => part != null) ? { type: 'MultiPolygon', coordinates: parts.map(part => part!.coordinates) } : null;
    }
    const point = coordinatePair(item);
    if (point) return { type: 'Point', coordinates: point };
    return item.coordinates ? readGeometry(item.coordinates) : null;
  }
  if (!Array.isArray(value) || !value.length) return null;
  const point = coordinatePair(value);
  if (point) return { type: 'Point', coordinates: point };
  if (value.length === 1 && coordinatePair(value[0])) return { type: 'Point', coordinates: coordinatePair(value[0])! };
  const boundary = ring(value);
  if (boundary) return { type: 'Polygon', coordinates: [boundary] };
  return polygon(value);
}

export function geometryBounds(geometry: MapGeometry): Bounds {
  const pairs: number[][] = geometry.type === 'Point' ? [geometry.coordinates]
    : geometry.type === 'Polygon' ? geometry.coordinates.flat() : geometry.coordinates.flat(2);
  return pairs.reduce<Bounds>((bounds, [lng, lat]) => [Math.min(bounds[0], lng), Math.min(bounds[1], lat), Math.max(bounds[2], lng), Math.max(bounds[3], lat)], [180, 90, -180, -90]);
}
export function intersects(bounds: Bounds | null, view: Bounds): boolean {
  return bounds != null && bounds[0] <= view[2] && bounds[2] >= view[0] && bounds[1] <= view[3] && bounds[3] >= view[1];
}
function expectedExtent(geometry: MapGeometry) {
  const [west, south, east, north] = geometryBounds(geometry);
  return west >= 2 && east <= 15.5 && south >= 3 && north <= 15;
}

export function farmGeometry(data: { farmPolygon?: unknown; farmCoordinates?: unknown; farmLatitude?: number | null; farmLongitude?: number | null }) {
  let issue: string | null = null;
  let storedPoint: GeoJSON.Point | null = null;
  for (const raw of [data.farmPolygon, data.farmCoordinates]) {
    if (raw == null || raw === '' || (Array.isArray(raw) && raw.length === 0)) continue;
    const geometry = readGeometry(raw);
    if (geometry && expectedExtent(geometry)) {
      if (geometry.type !== 'Point') return { geometry, mapping: 'boundary' as const, bounds: geometryBounds(geometry), issue };
      storedPoint = geometry;
    } else issue = geometry ? 'Coordinates are outside the expected map extent.' : 'Stored boundary data needs review.';
  }
  const pair = coordinatePair({ lat: data.farmLatitude, lng: data.farmLongitude });
  const point: GeoJSON.Point | null = pair ? { type: 'Point', coordinates: pair } : storedPoint;
  const usable = point && expectedExtent(point) ? point : storedPoint;
  if (usable) return { geometry: usable, mapping: 'location' as const, bounds: geometryBounds(usable), issue };
  if (pair) issue = 'Coordinates are outside the expected map extent.';
  else if (data.farmLatitude != null || data.farmLongitude != null) issue = 'Recorded coordinates are incomplete or invalid.';
  return { geometry: null, mapping: 'unmapped' as const, bounds: null, issue };
}

export function coverage(records: GISRecord[]) {
  const boundaries = records.filter(record => record.mapping === 'boundary').length;
  const locations = records.filter(record => record.mapping === 'location').length;
  return { loaded: records.length, boundaries, locations, mapped: boundaries + locations, unmapped: records.length - boundaries - locations, needsReview: records.filter(record => record.issue).length };
}

export function mapCollections(records: GISRecord[]) {
  const points: GeoJSON.FeatureCollection<GeoJSON.Point> = { type: 'FeatureCollection', features: [] };
  const boundaries: GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon> = { type: 'FeatureCollection', features: [] };
  for (const record of records) {
    if (!record.geometry || !record.bounds) continue;
    const properties = { id: record.id, key: `${record.kind}:${record.id}`, kind: record.kind, mapping: record.mapping };
    const center: GeoJSON.Point = record.geometry.type === 'Point' ? record.geometry : { type: 'Point', coordinates: [(record.bounds[0] + record.bounds[2]) / 2, (record.bounds[1] + record.bounds[3]) / 2] };
    points.features.push({ type: 'Feature', properties, geometry: center });
    if (record.geometry.type !== 'Point') boundaries.features.push({ type: 'Feature', properties, geometry: record.geometry });
  }
  return { points, boundaries };
}
