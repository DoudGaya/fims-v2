import type { Prisma } from '@prisma/client';
import type { GISMode } from './types';
export class InvalidGISQuery extends Error {}
export function gisQuery(params: URLSearchParams) {
  const mode = params.get('mode') || 'farms';
  if (mode !== 'farms' && mode !== 'farmers') throw new InvalidGISQuery('Choose farms or farmers.');
  const numeric = (name: string, fallback: number, max: number) => {
    const raw = params.get(name);
    const value = raw == null ? fallback : Number(raw);
    if (!Number.isSafeInteger(value) || value < 1 || value > max) throw new InvalidGISQuery(`Invalid ${name}.`);
    return value;
  };
  const text = (name: string) => { const value = params.get(name)?.trim() || ''; if (value.length > 160) throw new InvalidGISQuery(`${name} is too long.`); return value === 'all' ? '' : value; };
  return { mode: mode as GISMode, page: numeric('page', 1, 100000), limit: numeric('limit', 250, 500), search: text('search'), state: text('state'), lga: text('lga'), crop: text('crop'), status: text('status'), cluster: text('cluster'), farmerId: text('farmerId') };
}
export type GISQuery = ReturnType<typeof gisQuery>;
export function farmGISWhere(q: GISQuery): Prisma.FarmWhereInput {
  const AND: Prisma.FarmWhereInput[] = [];
  if (q.farmerId) AND.push({ farmerId: q.farmerId });
  if (q.state) AND.push({ OR: [{ farmState: { equals: q.state, mode: 'insensitive' } }, { farmState: null, farmer: { state: { equals: q.state, mode: 'insensitive' } } }, { farmState: '', farmer: { state: { equals: q.state, mode: 'insensitive' } } }] });
  if (q.lga) AND.push({ OR: [{ farmLocalGovernment: { contains: q.lga, mode: 'insensitive' } }, { farmLocalGovernment: null, farmer: { lga: { contains: q.lga, mode: 'insensitive' } } }, { farmLocalGovernment: '', farmer: { lga: { contains: q.lga, mode: 'insensitive' } } }] });
  if (q.crop) AND.push({ primaryCrop: { contains: q.crop, mode: 'insensitive' } });
  if (q.status) AND.push({OR:[{farmer:{status:{equals:q.status,mode:'insensitive'}}},{household:{interventionStatus:{equals:q.status,mode:'insensitive'}}}]});
  if (q.cluster) AND.push({ farmer: { cluster: { title: { contains: q.cluster, mode: 'insensitive' } } } });
  for (const token of q.search.split(/\s+/).filter(Boolean).slice(0, 6)) AND.push({ OR: [
    {household:{OR:[{headFirstName:{contains:token,mode:'insensitive'}},{headLastName:{contains:token,mode:'insensitive'}},{houseNumber:{contains:token,mode:'insensitive'}}]}},
    { id: { contains: token, mode: 'insensitive' } }, { primaryCrop: { contains: token, mode: 'insensitive' } },
    { farmer: { firstName: { contains: token, mode: 'insensitive' } } }, { farmer: { middleName: { contains: token, mode: 'insensitive' } } }, { farmer: { lastName: { contains: token, mode: 'insensitive' } } },
  ] });
  return AND.length ? { AND } : {};
}
export function farmerGISWhere(q: GISQuery): Prisma.FarmerWhereInput {
  const AND: Prisma.FarmerWhereInput[] = [];
  if (q.state) AND.push({ state: { equals: q.state, mode: 'insensitive' } });
  if (q.lga) AND.push({ lga: { contains: q.lga, mode: 'insensitive' } });
  if (q.status) AND.push({ status: { equals: q.status, mode: 'insensitive' } });
  if (q.cluster) AND.push({ cluster: { title: { contains: q.cluster, mode: 'insensitive' } } });
  if (q.crop) AND.push({ farms: { some: { primaryCrop: { contains: q.crop, mode: 'insensitive' } } } });
  for (const token of q.search.split(/\s+/).filter(Boolean).slice(0, 6)) AND.push({ OR: [{ id: { contains: token, mode: 'insensitive' } }, { firstName: { contains: token, mode: 'insensitive' } }, { middleName: { contains: token, mode: 'insensitive' } }, { lastName: { contains: token, mode: 'insensitive' } }] });
  return AND.length ? { AND } : {};
}
export function canReadGIS(permissions: readonly string[], mode: GISMode) { return permissions.includes('gis.view') && permissions.includes(mode === 'farms' ? 'farms.read' : 'farmers.read'); }
