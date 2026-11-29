import assert from 'node:assert/strict';

async function main() {
  const origin = process.env.GIS_TEST_ORIGIN || 'http://127.0.0.1:3010';
  for (const [path, method] of [
    ['/api/gis/records?mode=farms', 'GET'], ['/api/gis/records?mode=farmers', 'GET'],
    ['/api/farms/geojson', 'GET'], ['/api/farmers/geojson', 'GET'],
    ['/api/gis/analyze', 'POST'], ['/api/weather/analyze', 'POST'],
  ]) {
    const response = await fetch(`${origin}${path}`, { method, redirect:'manual', signal:AbortSignal.timeout(90000), ...(method==='POST' ? {headers:{'Content-Type':'application/json'},body:'{}'} : {}) });
    assert.equal(response.status,401, `${path} must reject anonymous reads before querying providers.`);
    assert.equal((await response.json()).error,'Unauthorized');
    console.log(`${method} ${path}: anonymous access rejected`);
  }
}
main().catch(error => {console.error(error instanceof Error ? error.message : error);process.exitCode=1;});
