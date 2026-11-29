import { loadEnvConfig } from '@next/env';
import assert from 'node:assert/strict';
import prisma from '../lib/prisma';
import { getGISRecords } from '../lib/gis/service';
import { gisQuery } from '../lib/gis/query';
import { coverage } from '../lib/gis/geometry';
loadEnvConfig(process.cwd());

async function main() {
  for (const mode of ['farms','farmers'] as const) {
    const query = gisQuery(new URLSearchParams({mode,limit:'25'}));
    const first = await getGISRecords(query);
    const count = mode === 'farms' ? await prisma.farm.count() : await prisma.farmer.count();
    assert.equal(first.pagination.total,count);
    assert.deepEqual(first.coverage,coverage(first.records));
    assert.equal(first.records.length,Math.min(25,count));
    const second = await getGISRecords({...query,page:2});
    assert.ok(second.records.every(record => !first.records.some(previous => previous.id===record.id)), 'Page ordering must not duplicate records.');
    const filtered = await getGISRecords({...query,state:'JIGAWA',lga:'garki'});
    assert.ok(filtered.records.every(record => record.state.toLowerCase()==='jigawa' && record.lga.toLowerCase().includes('garki')));
    const missing = await getGISRecords({...query,search:'gis-read-only-nonexistent-fixture-71e24'});
    assert.equal(missing.pagination.total,0);
    assert.equal(missing.coverage.loaded,0);
    for (const record of first.records) {
      assert.ok(!('nin' in record) && !('phone' in record) && !('bankAccount' in record));
      if (record.kind==='farmer') assert.ok(record.geometry?.type==='Point' || !record.geometry);
      if (record.mapping==='boundary') assert.ok(record.geometry?.type==='Polygon' || record.geometry?.type==='MultiPolygon');
    }
    console.log(JSON.stringify({mode,total:count,loaded:first.coverage.loaded,boundaries:first.coverage.boundaries,locations:first.coverage.locations,unmapped:first.coverage.unmapped,filteredMatches:filtered.pagination.total,pagination:true}));
    if (mode==='farmers') {
      const farmer = first.records.find(record => (record.farmCount || 0)>0);
      if (farmer) {
        const linked = await getGISRecords({...query,mode:'farms',farmerId:farmer.id});
        assert.equal(linked.pagination.total,farmer.farmCount);
        assert.ok(linked.records.every(record => record.farmerId===farmer.id));
        console.log('Linked farm ownership and count reconciled.');
      }
    }
  }
}
main().finally(() => prisma.$disconnect()).catch(error => {console.error(error instanceof Error ? error.message : 'GIS database check failed');process.exitCode=1;});
