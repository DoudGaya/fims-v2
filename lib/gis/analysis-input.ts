import { farmGeometry } from './geometry';

export class InvalidAnalysisInput extends Error {}
export function analysisInput(payload: unknown, now = new Date()) {
  const body = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {};
  const { geometry } = farmGeometry({ farmPolygon: body.polygon });
  if (!geometry || geometry.type !== 'Polygon') throw new InvalidAnalysisInput('A valid single farm boundary is required.');
  const points = geometry.coordinates[0].slice(0, -1);
  const center = points.reduce((sum, [lng, lat]) => ({ lat: sum.lat + lat / points.length, lon: sum.lon + lng / points.length }), { lat: 0, lon: 0 });
  const range = body.dateRange && typeof body.dateRange === 'object' ? body.dateRange as Record<string, unknown> : {};
  const day = (value: unknown, fallback: string) => {
    if (value == null) return fallback;
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) throw new InvalidAnalysisInput('Choose valid analysis dates.');
    return value;
  };
  const start = day(range.start, new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10));
  const end = day(range.end, now.toISOString().slice(0, 10));
  if (start > end || end > now.toISOString().slice(0, 10) || Date.parse(end) - Date.parse(start) > 366 * 86400000 || start < '1940-01-01') throw new InvalidAnalysisInput('Choose a past date range of up to one year.');
  return { ...center, type: typeof body.type === 'string' ? body.type : '', start, end };
}

export function archiveRange(start: string, end: string, now = new Date()) {
  const cap = new Date(now.getTime() - 2 * 86400000).toISOString().slice(0, 10);
  const safeEnd = end < cap ? end : cap;
  if (start > safeEnd) throw new InvalidAnalysisInput('Historical data is available through two days ago. Choose an earlier start date.');
  return { start, end: safeEnd };
}
