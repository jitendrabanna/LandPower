import test from 'node:test';
import { reviewedPlan } from './planFixture.ts';
import assert from 'node:assert/strict';
import { riverOaksPlots } from '../src/data/riverOaksPlan.ts';
import { upgradeMarketing } from '../src/data/marketingMigration.ts';
import { newState, confirmBooking } from '../src/domain/booking.ts';
import { readState, DemoStore } from '../src/persistence/demoStorage.ts';
import { RIVER_OAKS_RATE_PAISE, RIVER_OAKS_RATE_REVISION } from '../src/data/riverOaksRate.ts';
import { applyStaffSave, entityRevision, setDemoMode, STAFF } from '../src/domain/workspace.ts';
import { statusFor, countsFor } from '../src/domain/inventory.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import type { BookingRequest, DemoState, PlotPatch, StaffSaveRequest } from '../src/domain/types.ts';

const plot=(s:DemoState,id='RO-125')=>s.catalog.plots.find(p=>p.id===id)!;
const book=(s:DemoState,id='RO-012'):BookingRequest=>({requestId:createRequestId(),generation:s.generation,paymentPlan:reviewedPlan(s,id),contextEpoch:s.workspace.context.epoch,profileId:s.profileId,customer:s.profiles.find(p=>p.id===s.profileId)!,plotId:id,ventureId:plot(s,id).ventureId,quote:quoteFor(plot(s,id),s),funding:'bank',bank:'Demo Bank B'});
const save=(s:DemoState,changes:PlotPatch,id='RO-125',reason?:string):StaffSaveRequest=>({requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:STAFF.id,entity:'plot',entityId:id,expectedRevision:entityRevision(plot(s,id)),changes,reason});
// Isolated pre-import photo inventory exercises retained mortgage workflows.
function photoState(){const s=newState();s.catalog.plots=[...riverOaksPlots(650000),...s.catalog.plots.filter(p=>p.ventureId!=='grove')];delete s.catalog.marketing;s.catalog=upgradeMarketing(s.catalog);return s;}
function oldCatalogue(){const s=photoState();delete s.catalog.sourceRevision;delete s.catalog.rateRevision;s.catalog.ventures[0].rate=1800000;for(const p of s.catalog.plots)if(p.ventureId==='grove'){p.rate=1800000;delete p.bankAvailability;}return s;}
class MemoryStorage {raw:string|null=null;writes=0;getItem(){return this.raw;}setItem(_key:string,value:string){this.raw=value;this.writes++;}}

test('fresh/reset catalogues use INR 6500 for every River Oaks plot, including unavailable inventory',()=>{
  const storage=new MemoryStorage(),store=new DemoStore(storage);
  for(const s of [store.getSnapshot().data,(store.reset(),store.getSnapshot().data)]){
    assert.equal(s.catalog.rateRevision,RIVER_OAKS_RATE_REVISION);
    assert.equal(s.catalog.ventures[0].rate,RIVER_OAKS_RATE_PAISE);
    const river=s.catalog.plots.filter(p=>p.ventureId==='grove');assert.equal(river.length,143);assert.ok(river.every(p=>p.rate===650000));
    assert.ok(s.catalog.plots.filter(p=>p.ventureId==='meadows').every(p=>p.rate===1650000));
    assert.deepEqual(countsFor('grove',s),{Available:100,Held:0,Booked:5,Sold:0,Registered:36,Restricted:2});
  }
});
test('one-time repricing preserves accepted INR 18000 bookings, other inventory fields and ownership',()=>{
  let old=oldCatalogue();old=confirmBooking(old,book(old)).state;
  old=setDemoMode(old,'staff');old=applyStaffSave(old,save(old,{premium:1234500,number:'11A'},'RO-011')).state;
  const accepted=structuredClone(old.purchases),history=structuredClone(old.workspace),attempts=structuredClone(old.attempts);
  const storage=new MemoryStorage();storage.raw=JSON.stringify(old);const store=new DemoStore(storage),next=store.getSnapshot().data;
  assert.equal(store.getSnapshot().error,'');assert.equal(accepted[0].plot.rate,1800000);assert.equal(accepted[0].price.total,362800000);
  assert.deepEqual(next.purchases,accepted);assert.deepEqual(next.attempts,attempts);assert.deepEqual(next.workspace,history);
  assert.deepEqual(next.profiles,old.profiles);assert.equal(next.profileId,old.profileId);
  assert.ok(next.catalog.plots.filter(p=>p.ventureId==='grove').every(p=>p.rate===650000));
  assert.equal(plot(next,'RO-011').premium,1234500);assert.equal(plot(next,'RO-011').number,'11A');assert.equal(statusFor(plot(next,'RO-012'),next),'Booked');
  assert.deepEqual(next.catalog.plots.filter(p=>p.ventureId==='meadows'),old.catalog.plots.filter(p=>p.ventureId==='meadows'));
  for(const p of old.catalog.plots.filter(p=>p.ventureId==='grove')){const q=plot(next,p.id);assert.deepEqual(q.sitePlan,p.sitePlan);assert.equal(q.area,q.sourceRecord?.sudaArea??p.area);assert.equal(q.revision,entityRevision(p)+2);}
  const writes=storage.writes,raw=storage.raw;assert.deepEqual(new DemoStore(storage).getSnapshot().data,next);assert.equal(storage.writes,writes);assert.equal(storage.raw,raw);
  store.update(s=>applyStaffSave(s,save(s,{rate:700000},'RO-011')).state);
  assert.equal(new DemoStore(storage).getSnapshot().data.catalog.plots.find(p=>p.id==='RO-011')!.rate,700000,'later individual edits must not be repeatedly overwritten');
});
test('repricing invalidates an open staff edit and customer quote without consuming a payment scenario',()=>{
  const old=oldCatalogue(),request=book(old);old.nextPayment='failure';
  const next=readState(JSON.stringify(old)),result=confirmBooking(next,request);
  assert.equal(result.quoteChanged,true);assert.equal(result.state.purchases.length,0);assert.equal(result.state.nextPayment,'failure');assert.equal(result.state.attempts.length,0);
  const staff=setDemoMode(old,'staff'),edit=save(staff,{premium:1},'RO-012');
  const conflict=applyStaffSave(readState(JSON.stringify(staff)),edit);assert.equal(conflict.result.ok,false);if(!conflict.result.ok)assert.equal(conflict.result.code,'stale');
});
test('mortgage bank names save and persist independently while unreleased plots remain restricted',()=>{
  const s=setDemoMode(photoState(),'staff');const result=applyStaffSave(s,save(s,{mortgageBank:'  Review Bank  '}));
  assert.equal(result.result.ok,true);assert.equal(plot(result.state).mortgageBank,'Review Bank');assert.equal(statusFor(plot(result.state),result.state),'Restricted');
  assert.equal(result.state.workspace.history.length,1);assert.equal(result.state.workspace.history[0].fields[0].field,'Mortgage bank');
  assert.deepEqual(readState(JSON.stringify(result.state)),result.state);
  assert.equal(applyStaffSave(result.state,save(result.state,{mortgageBank:'Review Bank'})).state,result.state);
});
test('mortgage release requires a bank and reason, keeps failure atomic, then updates availability in one save',()=>{
  const s=setDemoMode(photoState(),'staff');s.workspace.nextSave='failure';
  for(const req of [save(s,{bankAvailability:'Released'},'RO-125','Bank release recorded'),save(s,{bankAvailability:'Released',mortgageBank:'Review Bank'})]){
    const invalid=applyStaffSave(s,req);assert.equal(invalid.result.ok,false);assert.equal(invalid.state,s);assert.equal(s.workspace.nextSave,'failure');
  }
  const request=save(s,{mortgageBank:'Review Bank',bankAvailability:'Released'},'RO-125','Bank release recorded');
  const failed=applyStaffSave(s,request);assert.equal(failed.result.ok,false);assert.deepEqual(failed.state.catalog,s.catalog);assert.equal(failed.state.workspace.history.length,0);
  const result=applyStaffSave(failed.state,{...request,requestId:createRequestId()});assert.equal(result.result.ok,true);
  assert.equal(plot(result.state).bankAvailability,'Released');assert.equal(plot(result.state).initialStatus,'Available');assert.equal(plot(result.state).restrictionReason,undefined);
  assert.equal(countsFor('grove',result.state).Available,84);assert.equal(countsFor('grove',result.state).Restricted,18);
  assert.equal(result.state.workspace.history.length,1);assert.equal(result.state.workspace.history[0].reason,'Bank release recorded');assert.equal(result.state.workspace.history[0].fields.length,3);
  const customer=setDemoMode(readState(JSON.stringify(result.state)),'customer');assert.ok(confirmBooking(customer,book(customer,'RO-125')).purchase);
});
test('revoking a bank release blocks stale quotes, and an allocated mortgage plot remains immutable',()=>{
  const staff=setDemoMode(photoState(),'staff');const released=applyStaffSave(staff,save(staff,{mortgageBank:'Review Bank',bankAvailability:'Released'},'RO-125','Release noted')).state;
  const customer=setDemoMode(released,'customer'),request=book(customer,'RO-125');
  const held=applyStaffSave(released,save(released,{bankAvailability:'Not released'},'RO-125','Release withdrawn')).state;
  const current=setDemoMode(held,'customer');assert.equal(statusFor(plot(current),current),'Restricted');assert.equal(plot(current).restrictionReason,'Mortgage');assert.ok(confirmBooking(current,request).error);assert.equal(current.purchases.length,0);
  const booked=setDemoMode(confirmBooking(customer,request).state,'staff');
  const protectedResult=applyStaffSave(booked,save(booked,{bankAvailability:'Not released',mortgageBank:'Changed'},'RO-125','Cannot release a booking'));
  assert.equal(protectedResult.result.ok,false);if(!protectedResult.result.ok)assert.equal(protectedResult.result.code,'protected');
});
test('unreleased mortgage allocation cannot be bypassed and invalid bank fields are rejected',()=>{
  const s=setDemoMode(photoState(),'staff');
  for(const changes of [{initialStatus:'Available'},{bankAvailability:'Approved'},{mortgageBank:'x'.repeat(101)}])assert.equal(applyStaffSave(s,save(s,changes as PlotPatch,'RO-125','Invalid change')).result.ok,false);
  assert.equal(applyStaffSave(s,save(s,{mortgageBank:'Bank'},'RO-012')).result.ok,false);
  const customer=setDemoMode(s,'customer');plot(customer).initialStatus='Available';delete plot(customer).restrictionReason;
  assert.equal(statusFor(plot(customer),customer),'Restricted');assert.ok(confirmBooking(customer,book(customer,'RO-125')).error);
  const invalid=newState();plot(invalid).bankAvailability='Released';assert.throws(()=>readState(JSON.stringify(invalid)),/could not be read/);
});
