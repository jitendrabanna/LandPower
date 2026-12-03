import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areaText, areaDescription, areaUnits } from '../src/domain/measurements.ts';
import { priceFor } from '../src/domain/pricing.ts';
import { seedCatalog } from '../src/data/seedCatalog.ts';
import { bookingReturn } from '../src/domain/gallery.ts';
import { publicSourceModule } from '../scripts/public-source.ts';
import { readFileSync } from 'node:fs';
test('whole square yards are presentation only, with Indian grouping and no fabricated zeros',()=>{
  for(const [raw,expected] of [[200.005408,'200'],[146.664254,'147'],[200,'200'],[1000.49,'1,000'],[123456.6,'1,23,457']] as const)assert.equal(areaText(raw),expected);
  for(const raw of [undefined,null,NaN,Infinity,-1,0,'200'])assert.equal(areaText(raw),'Unavailable');
  assert.equal(areaDescription('146.664254 sq yd'),'147 sq yd');assert.equal(areaDescription('35 ft'),'35 ft');
  const p=seedCatalog().plots.find(p=>p.sourceRecord&&p.area!==Math.round(p.area))!,raw=JSON.stringify(p),before=priceFor(p,{id:'test',discountBasisPoints:200,appliesTo:'base'}),units=areaUnits(p.area);
  areaText(p.area);assert.equal(JSON.stringify(p),raw);assert.equal(areaUnits(p.area),units);assert.deepEqual(priceFor(p,{id:'test',discountBasisPoints:200,appliesTo:'base'}),before);
});
test('booking return context accepts only bounded local plot IDs',()=>{
  assert.equal(bookingReturn('RO-012'),'RO-012');for(const value of ['https://evil.test','//evil.test','RO-000','RO-144','RO-012#workspace',null])assert.equal(bookingReturn(value),null);
});
test('browser modules redact source buyers while preserving exact geometry and stored source files',()=>{
  const source=readFileSync(new URL('../src/data/riverSourceRecords.ts',import.meta.url),'utf8');
  const safe=publicSourceModule(source);assert.ok(source.includes('Karri Ravi Prasad'));assert.ok(!safe.includes('Karri Ravi Prasad'));assert.ok(!safe.includes('1362/2023'));
  assert.equal((safe.match(/"number"/g)||[]).length,141);assert.ok(safe.includes('146.664254'));
  assert.equal(readFileSync(new URL('../src/data/riverSourceRecords.ts',import.meta.url),'utf8'),source);
});
