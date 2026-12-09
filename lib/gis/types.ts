export type GISMode = 'farms' | 'farmers';
export type MapGeometry = GeoJSON.Point | GeoJSON.Polygon | GeoJSON.MultiPolygon;
export type Bounds = [number, number, number, number];
export type MappingKind = 'boundary' | 'location' | 'unmapped';
export interface GISRecord {
  id: string;
  kind: 'farm' | 'farmer';
  title: string;
  farmerId: string | null;
  householdId?:string|null;
  farmerName: string;
  status: string;
  state: string;
  lga: string;
  ward: string;
  cluster: string;
  crop: string | null;
  area: number | null;
  farmCount: number | null;
  registeredAt: string;
  geometry: MapGeometry | null;
  bounds: Bounds | null;
  mapping: MappingKind;
  issue: string | null;
}
export interface GISResult {
  mode: GISMode;
  records: GISRecord[];
  pagination: { page: number; limit: number; total: number; pages: number };
  coverage: { loaded: number; mapped: number; boundaries: number; locations: number; unmapped: number; needsReview: number };
}
export const mappingLabels: Record<MappingKind, string> = { boundary: 'Recorded boundary', location: 'Location only', unmapped: 'No usable location' };
export const recordKey = (record: Pick<GISRecord, 'id' | 'kind'>) => `${record.kind}:${record.id}`;
