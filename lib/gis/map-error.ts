export interface MapIssue {
  kind: 'imagery' | 'labels' | 'records' | 'analysis' | 'map';
  message: string;
}

/** MapLibre also emits style, glyph, worker and GeoJSON errors on this channel. */
export function mapIssue(event: { sourceId?: unknown; error?: { message?: unknown; url?: unknown } }): MapIssue | null {
  const message = typeof event.error?.message === 'string' ? event.error.message : '';
  if (/abort/i.test(message)) return null;
  if (event.sourceId === 'basemap') return { kind: 'imagery', message: 'Basemap imagery could not load. Retry or choose another basemap.' };
  if (event.sourceId === 'points' || event.sourceId === 'boundaries') return { kind: 'records', message: 'Map locations or boundaries could not render. Retry the map; record details remain available.' };
  if (event.sourceId === 'analysis') return { kind: 'analysis', message: 'The analysis overlay could not load. The basemap and record details remain available.' };
  if (/glyph|font|\.pbf/i.test(`${message} ${event.error?.url || ''}`)) return { kind: 'labels', message: 'Map labels could not load. Retry the map; locations and imagery can still be viewed.' };
  return { kind: 'map', message: 'The map could not render. Retry the map; record details remain available.' };
}
