import { withMutationAudit } from '@/lib/request-audit';
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { canReadGIS } from '@/lib/gis/query';
import { analysisInput, archiveRange, InvalidAnalysisInput } from '@/lib/gis/analysis-input';

// ─── Open-Meteo endpoints (free, no API key) ─────────────────────────────────
const OPEN_METEO_FORECAST  = 'https://api.open-meteo.com/v1/forecast';
const OPEN_METEO_ARCHIVE   = 'https://archive-api.open-meteo.com/v1/archive';
const OPEN_METEO_ELEVATION = 'https://api.open-meteo.com/v1/elevation';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function numAvg(arr: number[]): number {
  const v = arr.filter((x) => x != null && !isNaN(x));
  if (!v.length) throw new Error('No readings were returned for this location and period.');
  return v.reduce((a, b) => a + b, 0) / v.length;
}

async function fetchArchive(
  lat: number, lon: number, dailyVars: string[], start: string, end: string
) {
  const range = archiveRange(start, end);
  const url = new URL(OPEN_METEO_ARCHIVE);
  url.searchParams.set('latitude',   lat.toString());
  url.searchParams.set('longitude',  lon.toString());
  url.searchParams.set('daily',      dailyVars.join(','));
  url.searchParams.set('start_date', range.start);
  url.searchParams.set('end_date',   range.end);
  url.searchParams.set('timezone',   'auto');
  const res = await fetch(url.toString(), { next: { revalidate: 3600 } });
  if (!res.ok) throw new Error(`Open-Meteo archive (${res.status}): ${res.statusText}`);
  return { ...await res.json(), period: `${range.start} to ${range.end}` };
}

async function fetchForecastHourly(lat: number, lon: number, hourlyVars: string[]) {
  const url = new URL(OPEN_METEO_FORECAST);
  url.searchParams.set('latitude',      lat.toString());
  url.searchParams.set('longitude',     lon.toString());
  url.searchParams.set('hourly',        hourlyVars.join(','));
  url.searchParams.set('timezone',      'UTC');
  url.searchParams.set('forecast_days', '1');
  url.searchParams.set('past_days',     '3');
  const res = await fetch(url.toString(), { next: { revalidate: 1800 } });
  if (!res.ok) throw new Error(`Open-Meteo forecast (${res.status}): ${res.statusText}`);
  return res.json();
}

// ─── Route handler ────────────────────────────────────────────────────────────

async function POSTHandler(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!canReadGIS(session.user.permissions || [], 'farms')) return NextResponse.json({ error: 'Insufficient GIS permissions' }, { status: 403 });
    const { lat, lon, type, start: startDate, end: endDate } = analysisInput(await req.json());

    let stats: Record<string, unknown> = {};

    switch (type) {

      // ── NDVI: estimated from climate proxy (GEE needed for satellite NDVI) ──
      case 'NDVI': {
        const data = await fetchArchive(lat, lon,
          ['precipitation_sum', 'temperature_2m_max'],
          startDate, endDate
        );
        const precip: number[] = (data.daily?.precipitation_sum ?? []).filter((v: unknown) => typeof v === 'number' && Number.isFinite(v));
        const temps:  number[] = (data.daily?.temperature_2m_max ?? []).filter((v: unknown) => typeof v === 'number' && Number.isFinite(v));
        if (!precip.length || !temps.length) throw new Error('No climate readings were returned for this period.');
        const totalP = precip.reduce((a, b) => a + b, 0);
        const avgT   = numAvg(temps);
        const base   = Math.min(0.85, Math.max(0.1, (totalP / (precip.length * 8 + 0.1)) * 0.45 + 0.30));
        const penalty = avgT > 38 ? 0.12 : avgT < 15 ? 0.08 : 0;
        const ndvi   = parseFloat(Math.max(0.05, base - penalty).toFixed(2));
        stats = {
          mean:   ndvi,
          min:    parseFloat(Math.max(0.05, ndvi - 0.12).toFixed(2)),
          max:    parseFloat(Math.min(0.95, ndvi + 0.12).toFixed(2)),
          unit:   'index (0–1)',
          health: ndvi > 0.65 ? 'Vigorous' : ndvi > 0.45 ? 'Moderate' : 'Sparse',
          source: 'Climate proxy via Open-Meteo',
          period: data.period,
        };
        break;
      }

      // Latest available model hour at or before retrieval, not a field sensor.
      case 'SOIL_MOISTURE': {
        const data = await fetchForecastHourly(lat, lon, [
          'soil_moisture_0_to_1cm',
          'soil_moisture_1_to_3cm',
          'soil_moisture_3_to_9cm',
        ]);
        const times: string[] = data.hourly?.time ?? [];
        const index = times.findLastIndex((time, i) => Date.parse(`${time}Z`) <= Date.now() && typeof data.hourly?.soil_moisture_0_to_1cm?.[i] === 'number');
        if (index < 0) throw new Error('No recent soil moisture readings are available.');
        const surface = data.hourly.soil_moisture_0_to_1cm[index];
        const rootZone = data.hourly.soil_moisture_1_to_3cm?.[index];
        const deep = data.hourly.soil_moisture_3_to_9cm?.[index];
        stats = {
          mean:     parseFloat((surface  * 100).toFixed(1)),
          surface:  parseFloat((surface  * 100).toFixed(1)),
          rootZone: typeof rootZone === 'number' ? parseFloat((rootZone * 100).toFixed(1)) : null,
          deep:     typeof deep === 'number' ? parseFloat((deep * 100).toFixed(1)) : null,
          unit:     '%',
          status:   surface > 0.30 ? 'Adequate' : surface > 0.15 ? 'Moderate' : 'Dry',
          source:   'Open-Meteo forecast models',
          period: `${times[index]} UTC`,
          description: 'Modelled volumetric water content; the depth intervals describe soil layers, not a measured crop root zone.',
        };
        break;
      }

      // ── Elevation (Copernicus DEM via Open-Meteo) ─────────────────────────
      case 'ELEVATION': {
        const url = new URL(OPEN_METEO_ELEVATION);
        url.searchParams.set('latitude',  lat.toString());
        url.searchParams.set('longitude', lon.toString());
        const res  = await fetch(url.toString());
        if (!res.ok) throw new Error('Elevation API error');
        const data = await res.json();
        if (typeof data.elevation?.[0] !== 'number') throw new Error('No elevation was returned for this location.');
        stats = {
          mean:   data.elevation[0],
          unit:   'm asl',
          source: 'Open-Meteo / Copernicus DEM',
          period: 'Terrain elevation',
        };
        break;
      }

      // ── Precipitation (CHIRPS proxy via Open-Meteo ERA5) ──────────────────
      case 'PRECIPITATION': {
        const data = await fetchArchive(lat, lon,
          ['precipitation_sum', 'rain_sum'],
          startDate, endDate
        );
        const precip: number[] = (data.daily?.precipitation_sum ?? []).filter((v: unknown) => typeof v === 'number' && Number.isFinite(v));
        const total  = precip.reduce((a, b) => a + b, 0);
        stats = {
          mean:      parseFloat(numAvg(precip).toFixed(1)),
          total:     parseFloat(total.toFixed(1)),
          max:       parseFloat((Math.max(...precip, 0)).toFixed(1)),
          unit:      'mm',
          rainyDays: precip.filter(v => v > 1).length,
          days:      precip.length,
          source:    'Open-Meteo ERA5',
          period: data.period,
        };
        break;
      }

      // ── Evapotranspiration (FAO-56 ET₀ via Open-Meteo) ───────────────────
      case 'EVAPOTRANSPIRATION': {
        const data = await fetchArchive(lat, lon,
          ['et0_fao_evapotranspiration'],
          startDate, endDate
        );
        const et: number[] = (data.daily?.et0_fao_evapotranspiration ?? []).filter((v: unknown) => typeof v === 'number' && Number.isFinite(v));
        stats = {
          mean:   parseFloat(numAvg(et).toFixed(2)),
          total:  parseFloat(et.reduce((a, b) => a + b, 0).toFixed(1)),
          unit:   'mm/day',
          source: 'Open-Meteo FAO-56 ET₀',
          period: data.period,
        };
        break;
      }

      // This legacy type returns 2-metre air temperature, not satellite LST.
      case 'LAND_SURFACE_TEMP': {
        const data = await fetchArchive(lat, lon,
          ['temperature_2m_max', 'temperature_2m_min', 'temperature_2m_mean'],
          startDate, endDate
        );
        const tMax:  number[] = (data.daily?.temperature_2m_max  ?? []).filter((v: unknown) => typeof v === 'number' && Number.isFinite(v));
        const tMin:  number[] = (data.daily?.temperature_2m_min  ?? []).filter((v: unknown) => typeof v === 'number' && Number.isFinite(v));
        const tMean: number[] = (data.daily?.temperature_2m_mean ?? []).filter((v: unknown) => typeof v === 'number' && Number.isFinite(v));
        stats = {
          mean:   parseFloat(numAvg(tMean).toFixed(1)),
          max:    tMax.length ? parseFloat(Math.max(...tMax).toFixed(1)) : null,
          min:    tMin.length ? parseFloat(Math.min(...tMin).toFixed(1)) : null,
          unit:   '°C',
          source: 'Open-Meteo ERA5',
          period: data.period,
        };
        break;
      }

      default:
        return NextResponse.json({ error: 'Invalid analysis type.' }, { status: 400 });
    }

    return NextResponse.json({ success: true, stats, data: { stats } }, { headers: { 'Cache-Control': 'private, no-store' } });

  } catch (error: unknown) {
    if (error instanceof InvalidAnalysisInput || error instanceof SyntaxError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error('GIS analysis error:', error);
    return NextResponse.json(
      { error: 'Analysis failed. The data source may be unavailable for this location or period.' },
      { status: 500 }
    );
  }
}


export const POST=withMutationAudit(POSTHandler,'/api/gis/analyze');
