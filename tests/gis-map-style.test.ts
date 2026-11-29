import assert from 'node:assert/strict';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { bases, registryMapStyle, type Basemap } from '../lib/gis/map-style';
import { mapIssue } from '../lib/gis/map-error';

for (const base of Object.keys(bases) as Basemap[]) {
  const style = registryMapStyle(base);
  const errors = validateStyleMin(style).map(error => error.message);
  assert.deepEqual(errors, [], `${base}: MapLibre must accept the complete style before tiles can load.`);
  assert.equal(style.sources.basemap.type, 'raster');
  assert.ok(style.layers.some(layer => layer.id === 'boundary-fill'));
  assert.ok(style.layers.some(layer => layer.id === 'cluster-count'));
}

// Negative control: the validator must catch the original blank-map regression.
const broken = registryMapStyle('streets');
const locations = broken.layers.find(layer => layer.id === 'locations');
assert.ok(locations?.type === 'circle');
locations.paint!['circle-opacity'] = ['case', ['==', ['get', 'mapping'], 'boundary'], ['interpolate', ['linear'], ['zoom'], 11, 1, 14, 0], 1];
assert.ok(validateStyleMin(broken).some(error => error.message.includes('top-level')), 'A nested zoom rule must fail validation.');

assert.equal(mapIssue({ sourceId:'basemap',error:{message:'Failed to fetch tile'} })?.kind,'imagery');
assert.equal(mapIssue({ error:{message:'layers[8].paint.circle-opacity: invalid zoom expression'} })?.kind,'map');
assert.equal(mapIssue({ error:{message:'AJAXError: Not Found',url:'https://demotiles.maplibre.org/font/Missing/0-255.pbf'} })?.kind,'labels');
assert.equal(mapIssue({sourceId:'points',error:{message:'Worker failed'}})?.kind,'records');
assert.equal(mapIssue({sourceId:'boundaries'})?.kind,'records');
assert.equal(mapIssue({sourceId:'analysis'})?.kind,'analysis');
assert.equal(mapIssue({sourceId:'basemap',error:{message:'AbortError'}}),null);
console.log('All four map styles validate; style, tile, label and data errors are distinguished.');
