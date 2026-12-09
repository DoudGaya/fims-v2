import prisma from '../prisma';
import { formatFullName, formatCropName } from '../textUtils';
import { farmGeometry, coverage } from './geometry';
import { farmGISWhere, farmerGISWhere, type GISQuery } from './query';
import type { GISRecord, GISResult } from './types';

export async function getGISRecords(q: GISQuery): Promise<GISResult> {
  let records: GISRecord[];
  let total: number;
  const skip = (q.page - 1) * q.limit;
  if (q.mode === 'farms') {
    const where = farmGISWhere(q);
    const [rows, count] = await Promise.all([
      prisma.farm.findMany({ where, skip, take: q.limit, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], select: {
        id: true, farmerId: true, householdId:true,household:{select:{headFirstName:true,headLastName:true,interventionStatus:true,state:true,lga:true,ward:true}}, primaryCrop: true, farmSize: true, farmArea: true, farmState: true, farmLocalGovernment: true, farmWard: true, createdAt: true,
        farmLatitude: true, farmLongitude: true, farmCoordinates: true, farmPolygon: true,
        farmer: { select: { firstName: true, middleName: true, lastName: true, status: true, state: true, lga: true, ward: true, cluster: { select: { title: true } } } },
      } }), prisma.farm.count({ where }),
    ]);
    total = count;
    records = rows.map(farm => ({
      id: farm.id, kind: 'farm', title: farm.primaryCrop ? `${formatCropName(farm.primaryCrop)} farm` : 'Farm record', farmerId: farm.farmerId,householdId:farm.householdId,
      farmerName: farm.farmer?formatFullName(farm.farmer.firstName,farm.farmer.middleName,farm.farmer.lastName):`${farm.household?.headFirstName||""} ${farm.household?.headLastName||""}`, status: farm.farmer?.status||farm.household?.interventionStatus||"Captured",
      state: farm.farmState || farm.farmer?.state || farm.household?.state || '', lga: farm.farmLocalGovernment || farm.farmer?.lga || farm.household?.lga || '', ward: farm.farmWard || farm.farmer?.ward || farm.household?.ward || '', cluster: farm.farmer?.cluster?.title || '',
      crop: farm.primaryCrop, area: (farm.farmSize ?? farm.farmArea ?? 0) > 0 ? farm.farmSize ?? farm.farmArea : null, farmCount: null, registeredAt: farm.createdAt.toISOString(), ...farmGeometry(farm),
    }));
  } else {
    const where = farmerGISWhere(q);
    const [rows, count] = await Promise.all([
      prisma.farmer.findMany({ where, skip, take: q.limit, orderBy: [{ registrationDate: 'desc' }, { id: 'asc' }], select: {
        id: true, firstName: true, middleName: true, lastName: true, status: true, state: true, lga: true, ward: true, latitude: true, longitude: true, registrationDate: true,
        cluster: { select: { title: true } }, _count: { select: { farms: true } },
      } }), prisma.farmer.count({ where }),
    ]);
    total = count;
    records = rows.map(farmer => ({
      id: farmer.id, kind: 'farmer', title: formatFullName(farmer.firstName, farmer.middleName, farmer.lastName), farmerId: farmer.id,
      farmerName: formatFullName(farmer.firstName, farmer.middleName, farmer.lastName), status: farmer.status, state: farmer.state || '', lga: farmer.lga || '', ward: farmer.ward || '', cluster: farmer.cluster?.title || '',
      crop: null, area: null, farmCount: farmer._count.farms, registeredAt: farmer.registrationDate.toISOString(), ...farmGeometry({ farmLatitude: farmer.latitude, farmLongitude: farmer.longitude }),
    }));
  }
  return { mode: q.mode, records, coverage: coverage(records), pagination: { page: q.page, limit: q.limit, total, pages: Math.max(1, Math.ceil(total / q.limit)) } };
}
