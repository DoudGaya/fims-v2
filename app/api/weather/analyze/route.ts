import { withMutationAudit } from '@/lib/request-audit';
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { canReadGIS } from '@/lib/gis/query';
import { analysisInput, InvalidAnalysisInput } from '@/lib/gis/analysis-input';

const OPENWEATHER_API_KEY = process.env.OPENWEATHER_API_KEY;
const OPENWEATHER_BASE_URL = 'https://api.openweathermap.org/data/2.5';
interface ForecastReading { dt_txt: string; main: {temp: number}; weather: {description: string}[]; pop: number; rain?: {'3h'?: number}; }

async function POSTHandler(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!canReadGIS(session.user.permissions || [], 'farms')) return NextResponse.json({ error: 'Insufficient GIS permissions' }, { status: 403 });

    const { lat: centerLat, lon: centerLon, type } = analysisInput(await req.json());

    if (!OPENWEATHER_API_KEY) {
      return NextResponse.json({ 
        error: 'OpenWeather API key not configured',
        message: 'Please set OPENWEATHER_API_KEY in environment variables'
      }, { status: 503 });
    }

    let result: Record<string, unknown> = {};

    switch (type) {
      case 'WEATHER':
      case 'TEMPERATURE':
      case 'PRECIPITATION': {
        // Current weather data
        const currentWeatherUrl = `${OPENWEATHER_BASE_URL}/weather?lat=${centerLat}&lon=${centerLon}&appid=${OPENWEATHER_API_KEY}&units=metric`;
        const currentResponse = await fetch(currentWeatherUrl);
        
        if (!currentResponse.ok) {
          throw new Error(`OpenWeather API error: ${currentResponse.statusText}`);
        }
        
        const currentData = await currentResponse.json();
        
        // 5 day forecast
        const forecastUrl = `${OPENWEATHER_BASE_URL}/forecast?lat=${centerLat}&lon=${centerLon}&appid=${OPENWEATHER_API_KEY}&units=metric`;
        const forecastResponse = await fetch(forecastUrl);
        const forecastData = forecastResponse.ok ? await forecastResponse.json() : null;

        result = {
          success: true,
          data: {
            current: {
              temperature: currentData.main.temp,
              feels_like: currentData.main.feels_like,
              humidity: currentData.main.humidity,
              pressure: currentData.main.pressure,
              wind_speed: currentData.wind.speed,
              wind_direction: currentData.wind.deg,
              clouds: currentData.clouds.all,
              description: currentData.weather[0].description,
              icon: currentData.weather[0].icon,
              rain_1h: currentData.rain?.['1h'] || 0,
              rain_3h: currentData.rain?.['3h'] || 0,
              visibility: currentData.visibility
            },
            forecast: forecastData?.list?.slice(0, 40).map((item: ForecastReading) => ({
              time: item.dt_txt,
              temp: item.main.temp,
              description: item.weather[0].description,
              precipitation: item.pop * 100, // Probability of precipitation
              rain: item.rain?.['3h'] || 0
            })),
            location: {
              name: currentData.name,
              country: currentData.sys.country,
              lat: centerLat,
              lon: centerLon
            }
          },
          stats: {
            mean: currentData.main.temp,
            min: currentData.main.temp_min,
            max: currentData.main.temp_max,
            unit: type === 'PRECIPITATION' ? 'mm' : '°C',
            humidity: currentData.main.humidity
          }
        };
        break;
      }

      case 'AIR_QUALITY': {
        const airQualityUrl = `${OPENWEATHER_BASE_URL}/air_pollution?lat=${centerLat}&lon=${centerLon}&appid=${OPENWEATHER_API_KEY}`;
        const airResponse = await fetch(airQualityUrl);
        
        if (!airResponse.ok) {
          throw new Error(`Air Quality API error: ${airResponse.statusText}`);
        }
        
        const airData = await airResponse.json();
        const aqi = airData.list[0];
        
        result = {
          success: true,
          data: {
            aqi: aqi.main.aqi,
            components: aqi.components,
            timestamp: new Date(aqi.dt * 1000).toISOString()
          },
          stats: {
            mean: aqi.main.aqi,
            unit: 'AQI',
            co: aqi.components.co,
            no2: aqi.components.no2,
            o3: aqi.components.o3,
            pm2_5: aqi.components.pm2_5,
            pm10: aqi.components.pm10
          }
        };
        break;
      }

      default:
        return NextResponse.json({ 
          error: 'Invalid analysis type. Supported: WEATHER, TEMPERATURE, PRECIPITATION, AIR_QUALITY' 
        }, { status: 400 });
    }

    return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store' } });

  } catch (error: unknown) {
    if (error instanceof InvalidAnalysisInput || error instanceof SyntaxError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error('Error in OpenWeather analysis:', error);
    return NextResponse.json({ 
      error: 'An error occurred during weather analysis',
    }, { status: 500 });
  }
}

export const POST=withMutationAudit(POSTHandler,'/api/weather/analyze');
