import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { gisQuery, canReadGIS, InvalidGISQuery } from '@/lib/gis/query';
import { getGISRecords } from '@/lib/gis/service';

export const dynamic = 'force-dynamic';
export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const query = gisQuery(request.nextUrl.searchParams);
    if (!canReadGIS(session.user.permissions || [], query.mode)) return NextResponse.json({ error: 'You do not have access to these GIS records.' }, { status: 403 });
    const result = await getGISRecords(query);
    return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof InvalidGISQuery) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error('GIS records unavailable:', error);
    return NextResponse.json({ error: 'GIS records could not be loaded. Please try again.' }, { status: 503 });
  }
}
