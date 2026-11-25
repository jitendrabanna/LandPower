import test from 'node:test';
import assert from 'node:assert/strict';
import { newState } from '../src/domain/booking.ts';
import { buildManagementSnapshot } from '../src/domain/managementSnapshot.ts';
import { managementOverview, deriveManagementReport, managementDetail } from '../src/domain/managementReports.ts';
import { defaultManagementQuery } from '../src/domain/managementDefinitions.ts';
import { coverage, exactINR, periodBounds } from '../src/domain/managementMath.ts';
import { collectionProjection } from '../src/domain/collections.ts';
import { CAPTURE, numericFixture, joinedFixture, bookManagement, payManagement } from './managementFixture.ts';
import type { ReportRow } from '../src/domain/managementTypes.ts';
const capture=(s=numericFixture(),at=CAPTURE)=>buildManagementSnapshot(s,at,'test-snapshot');
const query=()=>({...defaultManagementQuery('2026-11-24'),venture:'meadows'});

test('D11 main fixture: independent purchase/value, identical financial cohort and narrower due coverage reconcile exactly',()=>{
  const snap=capture(),o=managementOverview(snap,'meadows');assert.equal(o.purchases,3);
  for(const [key,sum,covered] of [['sale',150000000,3],['collected',29000000,2],['outstanding',91000000,2],['due',47500000,1],['overdue',19000000,1],['today',28500000,1]] as const){assert.equal(o.metrics[key].sum,sum,key);assert.equal(o.metrics[key].covered,covered,key);assert.equal(o.metrics[key].eligible,3);}
  assert.equal(o.reconciliation.sale.sum,120000000);assert.equal(o.reconciliation.collected.sum!+o.reconciliation.outstanding.sum!,o.reconciliation.sale.sum);
  assert.equal(snap.reports.purchases[2].cells.sale,30000000);assert.equal(snap.reports.purchases[2].cells.collected,null);
  assert.equal(snap.reports.purchases[1].cells.due,null);
});
test('inventory counts recorded flags, protects allocated Available and never invents a seeded purchase',()=>{
  const snap=capture(),o=managementOverview(snap,'meadows');assert.equal(snap.reports.inventory.length,7);assert.equal(o.bookable,1);assert.deepEqual(Object.fromEntries(o.inventory.map(g=>[g.label,g.count])),{Available:2,Booked:3,Held:1,Restricted:1});
  assert.equal(snap.reports.inventory.filter(r=>r.predicates.includes('conflict')).length,1);assert.equal(snap.reports.inventory.find(r=>r.key==='B-01')!.cells.bookable,'No');
  const detail=deriveManagementReport(snap,{...query(),predicate:'bookable'});assert.equal(detail.count,o.bookable);assert.equal(detail.rows[0].key,'B-05');
  const fractional=numericFixture();fractional.catalog.plots[4].area=207.56;assert.equal(capture(fractional).reports.inventory.find(r=>r.key==='B-05')!.cells.area,207.56);
});
test('November period differs from current collected and excludes every payment of inconsistent C',()=>{
  const snap=capture();const bookings=deriveManagementReport(snap,{...query(),report:'bookings'}),payments=deriveManagementReport(snap,{...query(),report:'collections'});
  assert.equal(bookings.count,2);assert.equal(bookings.metrics.sale.sum,130000000);assert.equal(bookings.metrics.sale.covered,2);
  assert.equal(payments.count,2);assert.equal(payments.metrics.amount.sum,24000000);assert.equal(payments.excludedPurchases,1);
  const october=deriveManagementReport(snap,{...query(),report:'collections',start:'2026-10-01',end:'2026-10-31'});assert.equal(october.count,1);assert.equal(october.metrics.amount.sum,5000000);
});
test('two bank referrals and three support requests never multiply the confirmed purchase population',()=>{
  const snap=capture(joinedFixture()),o=managementOverview(snap,'meadows');assert.equal(o.purchases,3);assert.equal(snap.reports.banks.length,2);assert.equal(snap.reports.support.length,3);assert.deepEqual(o.support.map(x=>x.count),[1,1,1]);assert.equal(o.metrics.sale.sum,150000000);
});
test('empty, fully unavailable and partial known zero remain distinct',()=>{
  assert.equal(managementOverview(capture(newState()),'').metrics.collected.state,'Empty');
  const row=(value:number|null):ReportRow=>({key:String(value),ventureId:null,cells:{collected:value},issue:'',predicates:[]});
  assert.equal(coverage([row(null)],'collected').sum,null);assert.equal(coverage([row(null)],'collected').state,'Unavailable');
  assert.deepEqual(coverage([row(0),row(null)],'collected'),{eligible:2,covered:1,unavailable:1,sum:0,state:'Partial',reasons:{'Financial evidence unavailable':1}});
});
test('small fully paid sale, one paise and zero rows have evidence-based settlement and timing',()=>{
  const small=bookManagement(newState(),'B-01',4000000,'2026-11-01T06:00:00.000Z');const a=capture(small).reports.purchases[0];assert.equal(a.cells.outstanding,0);assert.equal(a.cells.due,0);assert.equal(a.cells.schedule,'No instalments required');assert.ok(a.predicates.includes('settled'));
  let tiny=bookManagement(newState(),'B-01',5000001,'2026-11-01T06:00:00.000Z');assert.equal(capture(tiny).reports.purchases[0].cells.outstanding,1);assert.ok(!capture(tiny).reports.purchases[0].predicates.includes('settled'));
  tiny=payManagement(tiny,tiny.purchases[0].id,CAPTURE);assert.equal(capture(tiny).reports.purchases[0].cells.outstanding,0);const view=collectionProjection(tiny,tiny.purchases[0].id,CAPTURE);assert.equal(view.financial!.rows[1].paymentStatus,'No amount due');assert.equal(view.overdue,0);
});
test('captured immutable terms and snapshot survive source catalogue and accepted offer changes',()=>{
  const s=numericFixture(),original=structuredClone(s),snap=capture(s);s.catalog.plots[0].rate=900000000;s.catalog.ventures[1].name='Renamed';s.finance.versions[0].name='Revised';
  assert.equal(managementOverview(capture(s),'meadows').metrics.sale.sum,150000000);assert.equal(snap.reports.purchases[0].cells.sale,100000000);assert.ok(Object.isFrozen(snap.reports.purchases[0].cells));assert.deepEqual(original.purchases,s.purchases);
});
test('invalid identity and duplicate plot allocations are quality issues, not extra purchases',()=>{
  const s=numericFixture();s.purchases[2].profileId='arjun';const snap=capture(s);assert.equal(snap.reports.purchases.length,2);assert.ok(snap.issues.some(i=>i.report==='purchases'&&i.ventureId===null));assert.equal(managementOverview(snap,'meadows').issues.some(i=>i.ventureId===null),false);
  const duplicate=numericFixture();duplicate.purchases.push(structuredClone(duplicate.purchases[0]));assert.equal(capture(duplicate).reports.purchases.length,2);
});
test('unsupported inventory labels remain Needs review and unbookable',()=>{const s=numericFixture();Object.assign(s.catalog.plots[4],{initialStatus:'Mystery'});const row=capture(s).reports.inventory.find(r=>r.key==='B-05')!;assert.equal(row.cells.status,'Needs review');assert.equal(row.cells.bookable,'Unavailable');});
test('undated activity is disclosed without fabricating dates or invalidating independently established current totals',()=>{
  const s=numericFixture();s.purchases[1].createdAt='';const snap=capture(s);assert.equal(snap.reports.purchases.length,3);assert.equal(managementOverview(snap,'meadows').metrics.collected.sum,29000000);
  assert.equal(deriveManagementReport(snap,{...query(),report:'collections'}).undated,1);assert.equal(deriveManagementReport(snap,{...query(),report:'bookings'}).undated,1);
  const p=s.collections!.payments[0];p.at='';s.collections!.attempts.find(a=>a.paymentId===p.id)!.at='';s.collections!.receipts.find(r=>r.paymentId===p.id)!.at='';s.collections!.events.find(e=>e.paymentId===p.id)!.at='';
  assert.equal(managementOverview(capture(s),'meadows').metrics.collected.sum,29000000);assert.equal(deriveManagementReport(capture(s),{...query(),report:'collections'}).undated,2);
});
test('strict IST boundaries and invalid ranges do not depend on the process timezone',()=>{
  const old=process.env.TZ;try{for(const tz of ['Asia/Kolkata','Asia/Dubai','UTC']){process.env.TZ=tz;const [start,end]=periodBounds('2026-11-23','2026-11-23');assert.equal(start,Date.parse('2026-11-22T18:30:00Z'));assert.equal(end,Date.parse('2026-11-23T18:30:00Z'));for(const [t,inside] of [[start-1,false],[start,true],[start+1,true],[end-1,true],[end,false],[end+1,false]] as const)assert.equal(t>=start&&t<end,inside);}}finally{process.env.TZ=old;}
  for(const [a,b] of [['2026-02-29','2026-03-01'],['2026-11-24','2026-11-23'],['2026-1-01','2026-11-24']])assert.throws(()=>periodBounds(a,b));
});
test('future events are excluded with coverage; capture midnight changes timing only',()=>{
  const s=numericFixture(),before=JSON.stringify(s);s.purchases[1].createdAt='2026-12-01T00:00:00.000Z';assert.equal(deriveManagementReport(capture(s),{...query(),report:'bookings',end:'2026-12-31'}).future,1);
  const original=JSON.parse(before);const a=capture(original,'2026-11-23T18:29:59.000Z'),b=capture(original,'2026-11-23T18:30:00.000Z');assert.equal(managementOverview(a,'meadows').metrics.today.sum,0);assert.equal(managementOverview(b,'meadows').metrics.today.sum,28500000);assert.equal(managementOverview(a,'meadows').metrics.collected.sum,managementOverview(b,'meadows').metrics.collected.sum);assert.equal(JSON.stringify(original),before);
});
test('safe aggregate arithmetic never overflows or formats away a paise',()=>{
  const rows=[1,2].map(n=>({key:String(n),ventureId:null,cells:{sale:Number.MAX_SAFE_INTEGER},predicates:[],issue:''}));assert.equal(coverage(rows,'sale').state,'Unavailable');assert.equal(exactINR(Number.MAX_SAFE_INTEGER),'90071992547409.91');assert.throws(()=>exactINR(Infinity));
});
test('filters, stable sort, page and exact-parent detail share one population',()=>{
  const snap=capture(),q={...query(),report:'purchases' as const,search:'RT-D01',sort:'sale',direction:'desc' as const,pageSize:10};const r=deriveManagementReport(snap,q);assert.equal(r.rows[0].cells.sale,100000000);assert.equal(managementDetail(snap,q,r.rows[0].key),r.rows[0]);assert.throws(()=>managementDetail(snap,{...q,venture:'grove'},r.rows[0].key));assert.throws(()=>deriveManagementReport(snap,{...q,predicate:'invented'}));
});
