import test from 'node:test';
import assert from 'node:assert/strict';
import { csvText, exportSnapshotCsv, reportCell } from '../src/domain/managementCsv.ts';
import { buildManagementSnapshot } from '../src/domain/managementSnapshot.ts';
import { defaultManagementQuery } from '../src/domain/managementDefinitions.ts';
import { newState } from '../src/domain/booking.ts';
import { CAPTURE, numericFixture } from './managementFixture.ts';
/** Independent CSV parser fixture, including quoted CR/LF and escaped quotes. */
function parse(input:string){const rows:string[][]=[];let row:string[]=[],cell='',quoted=false;for(let i=0;i<input.length;i++){const c=input[i];if(c==='"'){if(quoted&&input[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(c===','&&!quoted){row.push(cell);cell='';}else if(c==='\r'&&input[i+1]==='\n'&&!quoted){row.push(cell);rows.push(row);row=[];cell='';i++;}else cell+=c;}assert.equal(quoted,false);return rows;}
test('CSV includes all filtered sorted rows beyond the page with fixed-width context/header and no internal columns',()=>{
  const snap=buildManagementSnapshot(newState(),CAPTURE,'csv');const q={...defaultManagementQuery('2026-11-24'),sort:'plot',pageSize:10,page:2};const out=exportSnapshotCsv(snap,q,'2026-11-24T11:00:00.000Z','Captured');const rows=parse(out.text),sep=rows.findIndex(r=>r[0]==='Report data'),data=rows.slice(sep+2);assert.ok(data.length>10);assert.equal(data.length,out.rowCount);assert.ok(rows.every(r=>r.length===rows[sep+1].length));assert.equal(rows[sep+1].includes('key'),false);assert.equal(rows.find(r=>r[0]==='Snapshot captured at')![1],'2026-11-24 15:30:00.000 +05:30 IST');assert.equal(rows.find(r=>r[0]==='Exported at')![1],'2026-11-24 16:30:00.000 +05:30 IST');assert.match(out.filename,/^management-inventory-all-\d+\.csv$/);
});
test('CSV exact paise, unknown values and incomplete coverage survive serialization',()=>{
  const snap=buildManagementSnapshot(numericFixture(),CAPTURE,'csv'),out=exportSnapshotCsv(snap,{...defaultManagementQuery('2026-11-24'),report:'purchases'},CAPTURE,'Retained');const rows=parse(out.text),head=rows.findIndex(r=>r[0]==='Booking reference'),data=rows.slice(head+1);assert.equal(data[0][4],'1000000.00');assert.equal(data[2][5],'Unavailable');assert.equal(data[1][7],'Unavailable');assert.match(out.text,/collected: Partial, 2\/3/);assert.equal(reportCell({key:'x',label:'x',kind:'money'},Number.MAX_SAFE_INTEGER,true),'90071992547409.91');
});
test('Unicode, quotes, comma and embedded newline round trip without CSV cell breakout',()=>{
  const values=['హలో हिन्दी','A, B','said "hello"','first\nsecond','safe",=1+1','safe;@demo'];const parsed=parse(values.map(csvText).join(',')+'\r\n');assert.deepEqual(parsed,[values]);
});
test('export-only visible markers protect operator, full-width and control beginnings without changing source text',()=>{
  for(const value of ['=1+1','+2','-3','@sample','＝1','＋2','－3','＠text','  =1','\tHello','\r=1','\n@x','\u200B=1','\uFEFF +2','\u2060safe']){const original=value;const cell=parse(csvText(value)+'\r\n')[0][0];assert.ok(cell.startsWith('[text] '),JSON.stringify(value));assert.equal(value,original);}
  assert.equal(parse(csvText('123')+'\r\n')[0][0],'123');assert.ok(parse(csvText('-123')+'\r\n')[0][0].startsWith('[text] '));
});
test('metadata uses the same protection; dangerous text cannot create extra rows or fields',()=>{
  const s=newState();s.catalog.ventures[0].name='＝1, "demo"\nnext';const snap=buildManagementSnapshot(s,CAPTURE,'csv');const out=exportSnapshotCsv(snap,{...defaultManagementQuery('2026-11-24'),venture:'grove'},CAPTURE,'@retained');const rows=parse(out.text);assert.ok(rows.find(r=>r[0]==='Venture scope')![1].startsWith('[text] '));assert.ok(rows.every(r=>r.length===6));assert.ok(!out.filename.includes('demo'));
});
test('empty valid export contains metadata/header and zero fabricated business records',()=>{
  const snap=buildManagementSnapshot(newState(),CAPTURE,'csv'),out=exportSnapshotCsv(snap,{...defaultManagementQuery('2026-11-24'),report:'purchases'},CAPTURE,'Captured');const rows=parse(out.text),sep=rows.findIndex(r=>r[0]==='Report data');assert.equal(rows.length,sep+2);assert.equal(out.rowCount,0);
});
