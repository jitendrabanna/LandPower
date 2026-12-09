import test from 'node:test';
import assert from 'node:assert/strict';
import { managementCharts, managementTrend } from '../src/domain/managementCharts.ts';
import { buildManagementSnapshot } from '../src/domain/managementSnapshot.ts';
import { defaultManagementQuery } from '../src/domain/managementDefinitions.ts';
import { deriveManagementReport } from '../src/domain/managementReports.ts';
import { exportSnapshotCsv } from '../src/domain/managementCsv.ts';
import { salesOverview } from '../src/domain/salesOverview.ts';
import { newState } from '../src/domain/booking.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import { applySales } from '../src/domain/sales.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { CAPTURE, numericFixture, joinedFixture } from './managementFixture.ts';
import type { DemoState } from '../src/domain/types.ts';
import type { SalesAction } from '../src/domain/salesTypes.ts';

const q={...defaultManagementQuery('2026-11-24'),venture:'meadows'};
function visitFixture(){
  let s=newState();const apply=(action:SalesAction,fields:Record<string,unknown>,child?:{id:string;revision:number})=>{
    const e=s.sales.enquiries[0];const r=applySales(s,{requestId:createRequestId(),generation:s.generation,actorId:s.workspace.context.mode==='customer'?s.profileId:'sales-team',contextEpoch:s.workspace.context.epoch,action,fields,...(e?{enquiryId:e.id,expectedRevision:e.revision}:{}),...(child?{childId:child.id,expectedChildRevision:child.revision}:{})},'2026-11-20T06:00:00Z');assert.ok(r.result.ok,JSON.stringify(r.result));s=r.state;
  };
  const p=s.profiles.find(p=>p.id===s.profileId)!;
  apply('create',{customerId:p.id,ventureId:'meadows',plotId:'B-01',contact:{name:p.name,email:p.email,mobile:p.mobile},message:'Fictional appointment enquiry'});
  s=setDemoMode(s,'sales');apply('follow-up',{note:'Private discussion',nextAction:'Call back',followUpDate:'2026-11-24'});
  apply('visit-plan',{scheduledAt:'2026-11-25T06:00:00.000Z',location:'Private meeting location',instructions:'Private meeting instructions'});
  apply('visit-reschedule',{scheduledAt:'2026-11-26T06:00:00.000Z',location:'Private meeting location',instructions:'Private meeting instructions'},s.sales.visits[0]);
  return s;
}
const capture=(s:DemoState)=>buildManagementSnapshot(s,CAPTURE,'05c-controlled');
test('05C chart financial series, detail and export share the complete cohort; child joins do not multiply totals',()=>{
  const s=joinedFixture(),before=JSON.stringify(s),snap=capture(s),chart=managementCharts(snap,'meadows');
  assert.equal(chart.bookable,1);assert.equal(chart.conflicts,1);assert.equal(chart.statuses.reduce((n,r)=>n+r.count,0),7);
  const f=chart.financial[0];assert.deepEqual([f.collected,f.outstanding,f.sale,f.covered,f.eligible,f.state],[29000000,91000000,120000000,2,3,'Partial']);
  const query={...q,report:'purchases' as const,predicate:'financial-covered'},r=deriveManagementReport(snap,query);
  assert.equal(r.count,f.covered);assert.equal(r.metrics.collected.sum,f.collected);assert.equal(r.metrics.outstanding.sum,f.outstanding);
  assert.equal(exportSnapshotCsv(snap,query,CAPTURE,'Captured snapshot').rowCount,2);assert.equal(JSON.stringify(s),before);
});
test('05C trends count original dated events and valid collection amounts, never current balances',()=>{
  const snap=capture(numericFixture()),bookings=managementTrend(snap,{...q,report:'bookings'}),collections=managementTrend(snap,{...q,report:'collections'});
  assert.equal(bookings.points.reduce((n,p)=>n+p.count,0),2);assert.equal(bookings.points.reduce((n,p)=>n+p.amount.sum!,0),130000000);
  assert.deepEqual(collections.points.map(p=>[p.date,p.amount.sum]),[['2026-11-01',5000000],['2026-11-10',19000000]]);
  assert.equal(collections.incomplete,true);assert.equal(collections.report.excludedPurchases,1);
  assert.equal(managementCharts(snap,'meadows').financial[0].collected,29000000);
});
test('05C query filters and pagination do not alter the trend/export population; venture A-B-A stays scoped',()=>{
  const snap=capture(numericFixture());const query={...q,report:'bookings' as const,search:'B-01',page:2};
  const t=managementTrend(snap,query);assert.equal(t.points.reduce((n,p)=>n+p.count,0),t.report.rows.length);assert.equal(t.report.pageRows.length,0);assert.equal(exportSnapshotCsv(snap,query,CAPTURE,'Snapshot').rowCount,t.report.count);
  assert.equal(managementCharts(snap,'grove').financial[0].eligible,0);assert.equal(managementCharts(snap,'meadows').financial[0].eligible,3);assert.throws(()=>managementCharts(snap,'foreign'));
});
test('05C missing and future dates are disclosed without fake zero trends or mutation',()=>{
  const s=numericFixture();s.purchases[0].createdAt='';s.purchases[2].createdAt='2026-12-01T00:00:00Z';const snap=capture(s),t=managementTrend(snap,{...q,report:'bookings'});
  assert.equal(t.points.length,0);assert.equal(t.incomplete,true);assert.equal(t.report.undated,1);assert.equal(t.report.future,1);
  const empty=managementTrend(capture(newState()),{...q,report:'collections'});assert.equal(empty.points.length,0);assert.equal(empty.incomplete,false);
  assert.throws(()=>managementTrend(snap,{...q,report:'bookings',start:'2026-02-30'}));
});
test('05C unavailable financial cohort is not an empty zero; accepted independent value remains outside comparison',()=>{
  const s=numericFixture();s.collections!.allocations=[];const snap=capture(s); // B is still a valid unscheduled original payment.
  const b=snap.reports.purchases.find(r=>r.cells.sale===20000000)!;
  const isolated=structuredClone(snap);isolated.reports.purchases=isolated.reports.purchases.filter(r=>r.key!==b.key);
  const f=managementCharts(isolated,'meadows').financial[0];assert.equal(f.collected,null);assert.equal(f.outstanding,null);assert.equal(f.sale,null);assert.equal(f.eligible,2);assert.equal(f.covered,0);
});
test('05C captured chart inputs remain immutable after source changes; later capture alone changes population',()=>{
  const s=numericFixture(),snap=capture(s),old=managementCharts(snap,'meadows');s.catalog.plots[4].initialStatus='Held';s.catalog.ventures[1].name='Current renamed venture';
  assert.deepEqual(managementCharts(snap,'meadows'),old);assert.equal(managementCharts(capture(s),'meadows').bookable,0);assert.ok(Object.isFrozen(snap));
});
test('05C a chart suppresses the whole financial comparison when a cohort sum overflows',()=>{
  const snap=structuredClone(capture(numericFixture()));
  const valid=snap.reports.purchases.filter(r=>r.predicates.includes('financial-covered'));
  valid.forEach(r=>{r.cells.sale=Number.MAX_SAFE_INTEGER;r.cells.collected=Number.MAX_SAFE_INTEGER-1;r.cells.outstanding=1;});
  const f=managementCharts(snap,'meadows').financial[0];
  assert.equal(f.state,'Unavailable');assert.equal(f.sale,null);assert.equal(f.collected,null);assert.equal(f.outstanding,null);
});
test('05C IST trend bucketing is independent of browser/server timezone and respects inclusive start/exclusive end',()=>{
  const snap=structuredClone(capture(numericFixture())),base=snap.reports.bookings[0];snap.reports.bookings=['2026-11-22T18:29:59Z','2026-11-22T18:30:00Z','2026-11-23T18:29:59Z','2026-11-23T18:30:00Z'].map((at,i)=>({...base,key:'b'+i,eventAt:at,cells:{...base.cells,at}}));
  const old=process.env.TZ;try{for(const tz of ['UTC','Asia/Dubai','Asia/Kolkata']){process.env.TZ=tz;const t=managementTrend(snap,{...q,report:'bookings',start:'2026-11-23',end:'2026-11-23'});assert.deepEqual(t.points.map(p=>[p.date,p.count]),[['2026-11-23',2]]);}}finally{process.env.TZ=old;}
});
test('05C visit reporting validates exact parent, preserves one record after reschedule and excludes private payload',()=>{
  const s=visitFixture(),before=JSON.stringify(s),snap=capture(s);assert.equal(snap.reports.visits.length,1);assert.equal(snap.reports.visits[0].cells.status,'Planned');
  assert.equal(managementCharts(snap,'meadows').operations[0].visits,1);assert.equal(JSON.stringify(s),before);
  assert.doesNotMatch(JSON.stringify(snap.reports.visits),/Private meeting|Private discussion|instructions|customerId|history/);
  s.sales.visits[0].customerId=s.profiles.find(p=>p.id!==s.sales.visits[0].customerId)!.id;const broken=capture(s);assert.equal(broken.reports.visits[0].ventureId,null);assert.equal(broken.reports.visits[0].cells.status,'Needs review');assert.equal(managementCharts(broken,'meadows').operations[0].visits,0);
});
test('05C visit duplicate identity and unsupported future evidence remain quality issues, not extra appointments',()=>{
  const s=visitFixture();s.sales.visits.push(structuredClone(s.sales.visits[0]));let snap=capture(s);assert.equal(snap.reports.visits.length,1);assert.equal(snap.reports.visits[0].cells.status,'Needs review');
  s.sales.visits.pop();s.sales.visits[0].history[0].at='2026-12-01T00:00:00Z';snap=capture(s);assert.equal(snap.reports.visits[0].cells.status,'Needs review');
});
test('05C Sales queues use distinct real enquiries and appointments, IST follow-up dates and current stages',()=>{
  const s=visitFixture(),e=s.sales.enquiries[0],summary=salesOverview([e,e],s.sales.visits,s.sales.quotations,'2026-11-24');
  assert.equal(summary.total,1);assert.equal(summary.due,1);assert.equal(summary.scheduled,1);assert.equal(summary.matches(e,'follow-ups'),true);assert.equal(summary.matches(e,'visits'),true);assert.equal(summary.matches(e,'quotations'),false);
  e.progress='Closed';assert.equal(salesOverview([e],s.sales.visits,[],'2026-11-24').due,0);e.progress='New';e.followUpDate='2026-02-30';assert.equal(salesOverview([e],[],[],'2026-11-24').due,0);
});
