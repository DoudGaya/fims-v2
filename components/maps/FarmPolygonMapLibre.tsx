'use client';
import { useMemo } from 'react';
import dynamic from 'next/dynamic';
import { farmGeometry } from '@/lib/gis/geometry';
import { mappingLabels, type GISRecord } from '@/lib/gis/types';

const RegistryMap = dynamic(() => import('./RegistryMap'), { ssr: false });
interface Props { polygonData?: unknown; coordinatesData?: unknown; latitude?: number | null; longitude?: number | null; height?: number; }
export default function FarmPolygonMapLibre({ polygonData, coordinatesData, latitude, longitude, height = 320 }: Props) {
  const record = useMemo<GISRecord>(() => ({
    id: 'parcel-preview', kind: 'farm', title: 'Farm location', farmerId: '', farmerName: '', status: '', state: '', lga: '', ward: '', cluster: '', crop: null, area: null, farmCount: null, registeredAt: '',
    ...farmGeometry({ farmPolygon: polygonData, farmCoordinates: coordinatesData, farmLatitude: latitude, farmLongitude: longitude }),
  }), [polygonData, coordinatesData, latitude, longitude]);
  const records = useMemo(() => [record], [record]);
  return <div className="relative w-full" style={{height}}>
    <RegistryMap compact records={records} selected={record.geometry ? record : null} fitToken="parcel" />
    {record.geometry && <span className="gis-mini-caption">{mappingLabels[record.mapping]}</span>}
    {record.issue && <span className="sr-only">{record.issue}</span>}
  </div>;
}