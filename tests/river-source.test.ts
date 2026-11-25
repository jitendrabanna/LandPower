import { reviewedPlan } from './planFixture.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { RIVER_SOURCE_RECORDS } from '../src/data/riverSourceRecords.ts';
import { riverOaksPlots } from '../src/data/riverOaksPlan.ts';
import { upgradeMarketing } from '../src/data/marketingMigration.ts';
import { newState, confirmBooking } from '../src/domain/booking.ts';
import { currentPrice, allocated } from '../src/domain/offers.ts';
import { priceFor } from '../src/domain/pricing.ts';
import { areaText, areaUnits, sourceDimensions } from '../src/domain/measurements.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { statusFor, countsFor } from '../src/domain/inventory.ts';
import { applyStaffSave, entityRevision, setDemoMode, STAFF } from '../src/domain/workspace.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { DemoStore, readState } from '../src/persistence/demoStorage.ts';
import type { BookingRequest, DemoState, PlotPatch, StaffSaveRequest } from '../src/domain/types.ts';

const plot=(s:DemoState,id='RO-012')=>s.catalog.plots.find(p=>p.id===id)!;
const request=(s:DemoState,id='RO-012'):BookingRequest=>({paymentPlan:reviewedPlan(s,id),requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,profileId:s.profileId,customer:s.profiles[0],ventureId:'grove',plotId:id,quote:quoteFor(plot(s,id),s),funding:'self',bank:'Demo Bank A'});
const edit=(s:DemoState,id:string,changes:PlotPatch):StaffSaveRequest=>({requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:STAFF.id,entity:'plot',entityId:id,expectedRevision:entityRevision(plot(s,id)),changes,reason:'Review source inventory'});
class Memory{raw:string|null=null;writes=0;getItem(){return this.raw;}setItem(_key:string,v:string){this.raw=v;this.writes++;}}
function legacy(){const s=newState();delete s.catalog.sourceRevision;s.catalog.plots=[...riverOaksPlots(650000),...s.catalog.plots.filter(p=>p.ventureId!=='grove')];delete s.catalog.marketing;s.catalog=upgradeMarketing(s.catalog);return s;}

test('Phase II source has 141 unique plots and exact 100 Available, 5 Booked, 36 Registered counts',()=>{
  assert.equal(RIVER_SOURCE_RECORDS.length,141);assert.deepEqual(RIVER_SOURCE_RECORDS.map(p=>p.number),Array.from({length:141},(_,i)=>i+1));
  assert.deepEqual(RIVER_SOURCE_RECORDS.reduce((a,p)=>({...a,[p.status]:a[p.status]+1}),{Available:0,Booked:0,Registered:0}),{Available:100,Booked:5,Registered:36});
  const s=newState();assert.deepEqual(countsFor('grove',s),{Available:100,Held:0,Booked:5,Sold:0,Registered:36,Restricted:2});
  for(const r of RIVER_SOURCE_RECORDS){const p=plot(s,`RO-${String(r.number).padStart(3,'0')}`);assert.deepEqual(p.sourceRecord,r);assert.equal(p.area,r.sudaArea);assert.equal(p.dimensions,sourceDimensions(r));assert.equal(p.rate,650000);}
});
test('source customer, document, date and four side measurements survive storage without invented transactions',()=>{
  const s=readState(JSON.stringify(newState())),r=plot(s,'RO-001').sourceRecord!;
  assert.equal(r.customer,'Karri Ravi Prasad');assert.equal(r.documentNo,'1362/2023');assert.equal(r.registrationDate,'16-Feb-2023');
  assert.equal(r.sudaArea,190);assert.equal(r.groundArea,194.439114);assert.equal(r.squareArea,190);
  assert.deepEqual([r.north,r.east,r.south,r.west],["40'","44'","40'","44'"]);
  assert.equal(s.purchases.length,0);assert.equal(s.attempts.length,0);assert.equal(s.sequence,0);
});
test('SUDA precision drives base, discount, premium and balance with exact paise half-up rounding',()=>{
  const s=newState(),p=plot(s);assert.equal(p.area,146.664254);assert.equal(areaText(p.area),'146.664254');
  assert.deepEqual(currentPrice(p,s),{base:95331765,premium:10000000,discount:1906635,total:103425130,booking:5000000,balance:98425130});
  assert.equal(areaUnits(146.664254),146664254n);
  assert.equal(priceFor({...p,area:0.5,rate:1,premium:0},{id:'none',discountBasisPoints:0,appliesTo:'base'}).base,1);
  for(const area of [NaN,Infinity,0,-1,1.0000001])assert.throws(()=>areaUnits(area));
});
test('missing source records remain visible but cannot be booked or manually released',()=>{
  for(const id of ['RO-142','RO-143']){const s=newState();assert.equal(plot(s,id).sourceMissing,true);plot(s,id).initialStatus='Available';assert.equal(statusFor(plot(s,id),s),'Restricted');assert.ok(confirmBooking(s,request(s,id)).error);
    const staff=setDemoMode(s,'staff'),result=applyStaffSave(staff,edit(staff,id,{initialStatus:'Available'}));assert.equal(result.result.ok,false);}
});
test('Registered and source Booked allocation cannot be bypassed by a false Available flag',()=>{
  for(const id of ['RO-001','RO-008']){const s=newState();plot(s,id).initialStatus='Available';assert.equal(allocated(plot(s,id),s.purchases),true);assert.ok(confirmBooking(s,request(s,id)).error);
    const staff=setDemoMode(s,'staff'),result=applyStaffSave(staff,edit(staff,id,{rate:1}));assert.equal(result.result.ok,false);if(!result.result.ok)assert.equal(result.result.code,'protected');}
});
test('source SUDA and four-sided geometry cannot be overwritten by conflicting rectangular edits',()=>{
  const s=setDemoMode(newState(),'staff');const result=applyStaffSave(s,edit(s,'RO-012',{dimensions:'40 × 45'}));assert.equal(result.result.ok,false);assert.equal(result.state,s);
  const saved=applyStaffSave(s,edit(s,'RO-012',{rate:700000,premium:12345}));assert.equal(saved.result.ok,true);assert.deepEqual(plot(saved.state).sourceRecord,plot(s).sourceRecord);assert.equal(plot(saved.state).area,146.664254);assert.deepEqual(readState(JSON.stringify(saved.state)).catalog,saved.state.catalog);
});
test('source refresh preserves old accepted purchases, corrected profiles, marketing and inventory history',()=>{
  let s=legacy();s=confirmBooking(s,request(s)).state;assert.equal(s.purchases[0].plot.area,200);assert.equal(s.purchases[0].price.total,137400000);
  s=setDemoMode(s,'staff');s=applyStaffSave(s,edit(s,'RO-011',{rate:700001,premium:12345,number:'11A'})).state;
  const before=structuredClone(s),memory=new Memory();memory.raw=JSON.stringify(s);const store=new DemoStore(memory),after=store.getSnapshot().data;
  assert.equal(store.getSnapshot().error,'');assert.deepEqual(after.purchases,before.purchases);assert.deepEqual(after.attempts,before.attempts);assert.deepEqual(after.profiles,before.profiles);assert.deepEqual(after.workspace,before.workspace);assert.deepEqual(after.catalog.marketing!.campaigns,before.catalog.marketing!.campaigns);
  assert.equal(plot(after,'RO-011').number,'11A');assert.equal(plot(after,'RO-011').rate,700001);assert.equal(plot(after,'RO-011').premium,12345);assert.equal(plot(after).area,146.664254);assert.equal(statusFor(plot(after),after),'Booked');assert.deepEqual(currentPrice(plot(after),after),before.purchases[0].price);
  const once=memory.raw,writes=memory.writes;assert.deepEqual(new DemoStore(memory).getSnapshot().data,after);assert.equal(memory.raw,once);assert.equal(memory.writes,writes);
});
test('import invalidates an old open quote without consuming payment failure or creating records',()=>{
  const before=legacy(),old=request(before);before.nextPayment='failure';const after=readState(JSON.stringify(before)),result=confirmBooking(after,old);
  assert.equal(result.quoteChanged,true);assert.equal(result.state.nextPayment,'failure');assert.equal(result.state.purchases.length,0);assert.equal(result.state.attempts.length,0);
});
test('four missing source shapes retain supplied side lengths and renderable null rather than invented polygons',()=>{
  assert.deepEqual(RIVER_SOURCE_RECORDS.filter(p=>p.shape===null).map(p=>p.number),[73,74,75,76]);
  const s=readState(JSON.stringify(newState()));for(const n of [73,74,75,76]){const r=plot(s,`RO-${String(n).padStart(3,'0')}`).sourceRecord!;assert.equal(r.shape,null);assert.ok(r.north&&r.south&&r.east&&r.west);}
});
test('invalid imported measurements and unknown source revisions retain original bytes without reseeding',()=>{
  for(const change of [(s:DemoState)=>{plot(s).sourceRecord!.sudaArea=NaN;},(s:DemoState)=>{plot(s).area=200;},(s:DemoState)=>{s.catalog.sourceRevision='unknown' as never;}]){
    const s=newState();change(s);const m=new Memory();m.raw=JSON.stringify(s);const raw=m.raw;assert.ok(new DemoStore(m).getSnapshot().error);assert.equal(m.raw,raw);assert.equal(m.writes,0);
  }
});
