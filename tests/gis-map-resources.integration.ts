import assert from 'node:assert/strict';
import { bases, registryMapStyle, type Basemap } from '../lib/gis/map-style';

async function main() {
  const origin = 'http://127.0.0.1:3010';
  const checks: {label: string; url: string; kind: 'tile' | 'glyph'}[] = [];
  for (const base of Object.keys(bases) as Basemap[]) {
    checks.push({label:base,kind:'tile',url:bases[base].tiles[0].replace('{z}','5').replace('{x}','16').replace('{y}','14')});
  }
  const style = registryMapStyle('streets');
  for (const layer of style.layers) {
    if (layer.type !== 'symbol') continue;
    const fonts = layer.layout?.['text-font'];
    if (!Array.isArray(fonts) || !fonts.every(font => typeof font === 'string')) continue;
    checks.push({label:'cluster labels',kind:'glyph',url:style.glyphs!.replace('{fontstack}',encodeURIComponent(fonts.join(','))).replace('{range}','0-255')});
  }
  for (const {label,url,kind} of checks) {
    const response = await fetch(url,{headers:{Origin:origin},signal:AbortSignal.timeout(20000)});
    assert.equal(response.status,200,`${label}: configured map resource is unavailable`);
    const cors = response.headers.get('access-control-allow-origin');
    assert.ok(cors === '*' || cors === origin,`${label}: browser access must be allowed by the provider`);
    const type = response.headers.get('content-type') || '';
    assert.ok(kind === 'tile' ? type.startsWith('image/') : !type.includes('text/html'),`${label}: response must be the map asset, not an HTML error page`);
    assert.ok((await response.arrayBuffer()).byteLength>0);
    console.log(`${label}: HTTP 200, nonempty ${kind}, browser CORS allowed`);
  }
}
main().catch(error => {console.error(error instanceof Error ? error.message : 'Map resource check failed');process.exitCode=1;});
