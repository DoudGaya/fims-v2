export const analysisOptions = [
  { id: 'WEATHER', label: 'Current weather', api: 'weather' },
  { id: 'TEMPERATURE', label: 'Current temperature', api: 'weather' },
  { id: 'PRECIPITATION', label: '5-day rainfall forecast', api: 'weather' },
  { id: 'AIR_QUALITY', label: 'Air quality', api: 'weather' },
  { id: 'NDVI', label: 'Vegetation climate proxy', api: 'gis' },
  { id: 'SOIL_MOISTURE', label: 'Soil moisture', api: 'gis' },
  { id: 'EVAPOTRANSPIRATION', label: 'Evapotranspiration', api: 'gis' },
  { id: 'LAND_SURFACE_TEMP', label: 'Air temperature at 2 m', api: 'gis' },
  { id: 'ELEVATION', label: 'Elevation', api: 'gis' },
] as const;
export type AnalysisId = typeof analysisOptions[number]['id'];
const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const finite = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : null;
export function analysisResult(id: AnalysisId, payload: unknown) {
  const body = object(payload), data = object(body.data), current = object(data.current);
  const stats = object(body.stats || data.stats || data);
  const metrics: { label: string; value: string }[] = [];
  const add = (label: string, value: unknown, unit = '') => { const number = finite(value); if (number != null) metrics.push({ label, value: `${number.toLocaleString('en-GB', { maximumFractionDigits: 3 })}${unit ? ` ${unit}` : ''}` }); };
  if ((id === 'WEATHER' || id === 'TEMPERATURE') && Object.keys(current).length) {
    add('Temperature', current.temperature, '°C');
    if (id === 'WEATHER') { add('Humidity', current.humidity, '%'); add('Wind speed', current.wind_speed, 'm/s'); add('Rain, last hour', current.rain_1h, 'mm'); }
  } else if (id === 'PRECIPITATION') {
    const rain = Array.isArray(data.forecast) ? data.forecast.map(item => finite(object(item).rain)).filter((item): item is number => item != null) : [];
    if (rain.length) add('Rainfall over returned forecast', rain.reduce((sum, amount) => sum + amount, 0), 'mm');
    add('Rain, last hour', current.rain_1h, 'mm');
    add('Humidity', current.humidity, '%');
  } else {
    const unit = typeof stats.unit === 'string' ? stats.unit : '';
    add(id === 'AIR_QUALITY' ? 'Air quality index (1–5)' : id === 'SOIL_MOISTURE' ? 'Soil moisture, 0–1 cm' : id === 'EVAPOTRANSPIRATION' ? 'Daily average ET₀' : id === 'ELEVATION' ? 'Elevation' : id === 'NDVI' ? 'Climate proxy index' : 'Average temperature', stats.mean ?? data.aqi, unit);
    if (id !== 'NDVI') { add('Minimum', stats.min, unit); add('Maximum', stats.max, unit); }
    add('Soil moisture, 1–3 cm', stats.rootZone, '%'); add('Soil moisture, 3–9 cm', stats.deep, '%'); add('Period total', stats.total, id === 'EVAPOTRANSPIRATION' ? 'mm' : unit);
    if (typeof stats.health === 'string') metrics.push({ label: 'Indicator', value: stats.health });
  }
  const option = analysisOptions.find(option => option.id === id)!;
  return {
    metrics,
    source: typeof stats.source === 'string' ? stats.source : option.api === 'weather' ? 'OpenWeather' : 'Source not supplied',
    note: id === 'NDVI' ? 'Climate-based vegetation estimate. This is not a measured satellite NDVI observation.' : id === 'LAND_SURFACE_TEMP' ? 'Modelled air temperature at 2 metres, not a satellite land-surface temperature observation.' : typeof stats.description === 'string' ? stats.description : typeof current.description === 'string' ? current.description : null,
    period: typeof stats.period === 'string' ? stats.period : option.api === 'weather' ? id === 'PRECIPITATION' ? Array.isArray(data.forecast) && data.forecast.length ? `Forecast: ${String(object(data.forecast[0]).time)} to ${String(object(data.forecast[data.forecast.length - 1]).time)} UTC` : 'Forecast unavailable' : 'Current conditions' : id === 'ELEVATION' ? 'Terrain elevation' : null,
    tileUrl: typeof body.tileUrl === 'string' ? body.tileUrl : typeof data.tileUrl === 'string' ? data.tileUrl : null,
  };
}
