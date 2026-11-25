import { offerForPlot } from '../src/domain/offers.ts';
import { reviewedPlan } from './planFixture.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BRAND } from '../src/config/brand.ts';
import { DemoStore, readState } from '../src/persistence/demoStorage.ts';
import { newState, confirmBooking } from '../src/domain/booking.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { applyStaffSave, entityRevision, moneyInput, protectedPlot, setDemoMode, STAFF } from '../src/domain/workspace.ts';
import { countsFor, statusFor } from '../src/domain/inventory.ts';
import { plotNumber } from '../src/domain/catalog.ts';
import { priceFor } from '../src/domain/pricing.ts';
import { readWorkspaceData, readWorkspaceEntity, readRecentChanges, saveWorkspaceEntity } from '../src/services/mockWorkspaceService.ts';
import { simulateBooking } from '../src/services/mockBookingService.ts';
import type { BookingRequest, DemoState, StaffSaveRequest, VenturePatch, PlotPatch } from '../src/domain/types.ts';

class MemoryStorage {
  raw:string|null=null; writes=0; fail=false; loseAck=false;
  getItem(){return this.raw;}
  setItem(_key:string,value:string){if(this.fail)throw new Error('Disk unavailable');this.raw=value;this.writes++;if(this.loseAck){this.loseAck=false;throw new Error('Lost acknowledgement');}}
}
const options=()=>({signal:new AbortController().signal,delay:async()=>{},now:()=> '2026-11-23T05:30:00.000Z'});
const plot=(s:DemoState,id='RO-012')=>s.catalog.plots.find(p=>p.id===id)!;
const customerRequest=(s:DemoState,id='RO-012'):BookingRequest=>({paymentPlan:reviewedPlan(s,id),requestId:createRequestId(),generation:s.generation,profileId:s.profileId,customer:{...s.profiles.find(p=>p.id===s.profileId)!},ventureId:plot(s,id).ventureId,plotId:id,funding:'bank',bank:'Demo Bank B',quote:quoteFor(plot(s,id),s),contextEpoch:s.workspace.context.epoch});
const edit=(s:DemoState,changes:PlotPatch|VenturePatch={premium:12345},id='RO-012',entity:'plot'|'venture'='plot'):StaffSaveRequest=>({requestId:createRequestId(),generation:s.generation,actorId:STAFF.id,contextEpoch:s.workspace.context.epoch,entity,entityId:id,expectedRevision:entityRevision(entity==='plot'?plot(s,id):s.catalog.ventures.find(v=>v.id===id)!),changes});
function setup(){const storage=new MemoryStorage(),store=new DemoStore(storage);store.update(s=>setDemoMode(s,'staff'));return{storage,store};}
function gate(){let release!:()=>void;const waiting=new Promise<void>(r=>{release=r;});return {release,delay:()=>waiting};}

test('D01 completed purchase migrates twice without losing accepted data, ownership or references',async()=>{
  const legacy=await readFile(new URL('./legacy-v1.json',import.meta.url),'utf8');
  const representative=readState(legacy);
  const d01=JSON.parse(JSON.stringify(representative));delete d01.workspace;
  const storage=new MemoryStorage();storage.raw=JSON.stringify(d01);
  const first=new DemoStore(storage).getSnapshot();assert.equal(first.error,'');
  assert.deepEqual(first.data.purchases,representative.purchases);assert.deepEqual(first.data.attempts,representative.attempts);
  assert.deepEqual(first.data.catalog,representative.catalog);assert.deepEqual(first.data.profiles,representative.profiles);
  const once=storage.raw,writes=storage.writes;
  const second=new DemoStore(storage).getSnapshot().data;
  assert.deepEqual(second,first.data);assert.equal(storage.raw,once);assert.equal(storage.writes,writes);
  assert.equal(second.workspace.staff.name,'Inventory Team (Demo)');assert.equal(BRAND.storageKey,'radiant-terra-demo:v1');
});
test('unreadable D02 state retains the original storage rather than resetting',()=>{
  const storage=new MemoryStorage();storage.raw=JSON.stringify({...newState(),workspace:{unexpected:true}});
  const before=storage.raw;const store=new DemoStore(storage);
  assert.ok(store.getSnapshot().error);assert.equal(storage.raw,before);assert.equal(storage.writes,0);
});
test('a present but empty storage value is retained as unreadable, never treated as a new demo',()=>{
  const storage=new MemoryStorage();storage.raw='';const store=new DemoStore(storage);
  assert.ok(store.getSnapshot().error);assert.equal(storage.raw,'');assert.equal(storage.writes,0);
  assert.throws(()=>store.update(s=>({...s,profileId:'meera'})));assert.equal(storage.raw,'');assert.equal(storage.writes,0);
});
test('malformed editor envelopes return typed validation outcomes without consuming scenarios',()=>{
  const s=setDemoMode(newState(),'staff');s.workspace.nextSave='failure';
  for(const bad of [{changes:null},{changes:[]},{expectedRevision:-1},{expectedRevision:NaN},{reason:4}]){
    const result=applyStaffSave(s,{...edit(s),...bad} as StaffSaveRequest);
    assert.equal(result.result.ok,false);if(!result.result.ok)assert.equal(result.result.code,'validation');assert.equal(result.state,s);
  }
});
test('role guarded reads and saves reject customer context and forged actors',async()=>{
  const storage=new MemoryStorage(),store=new DemoStore(storage),s=store.getSnapshot().data;
  assert.equal((await readWorkspaceData(store,options())).ok,false);
  const result=await saveWorkspaceEntity(store,edit(s),options());assert.equal(result.ok,false);if(!result.ok)assert.equal(result.code,'permission');
  const staff=setDemoMode(s,'staff');assert.equal(applyStaffSave(staff,{...edit(staff),actorId:'aarav'}).result.ok,false);
  assert.equal(staff.profileId,s.profileId);assert.deepEqual(staff.profiles,s.profiles);
});
test('venture patch updates text only and accepted purchase snapshots stay unchanged',()=>{
  let s=newState();s=confirmBooking(s,customerRequest(s)).state;
  const accepted=structuredClone(s.purchases),plots=structuredClone(s.catalog.plots);
  s=setDemoMode(s,'staff');const result=applyStaffSave(s,edit(s,{name:'  River Oaks Updated  ',location:'  Vizag  ',description:'New visitor description'},'grove','venture'));
  assert.equal(result.result.ok,true);assert.equal(result.state.catalog.ventures[0].name,'River Oaks Updated');
  assert.deepEqual(result.state.catalog.plots,plots);assert.deepEqual(result.state.purchases,accepted);
  assert.deepEqual(readState(JSON.stringify(result.state)).purchases,accepted);
});
test('individual plot edits preserve stable IDs and geometry while deriving area and exact prices',async()=>{
  const {store}=setup(),before=store.getSnapshot().data;
  const result=await saveWorkspaceEntity(store,edit(before,{number:'  Corner-12  ',dimensions:'45 × 60',rate:1800001,premium:10000001,facing:'East',road:30},'B-12'),options());
  assert.equal(result.ok,true);const after=store.getSnapshot().data,p=plot(after,'B-12');
  assert.equal(p.id,'B-12');assert.equal(p.ventureId,'meadows');assert.equal(plotNumber(p),'Corner-12');assert.equal(p.area,300);
  assert.deepEqual(p.sitePlan,plot(before,'B-12').sitePlan);assert.deepEqual(after.catalog.plots.filter(p=>p.id!=='B-12'),before.catalog.plots.filter(p=>p.id!=='B-12'));
  const price=priceFor(p,offerForPlot(p,after.catalog,after.purchases));assert.equal(price.base,540000300);assert.equal(price.discount,10800006);assert.equal(price.total,539200295);
  assert.equal(after.workspace.history.length,1);assert.equal(after.workspace.history[0].staff.id,STAFF.id);
  assert.equal((await readWorkspaceEntity(store,'plot',p.id,options())).ok,true);assert.equal((await readRecentChanges(store,p.id,options())).ok,true);
});
test('validation rejects unknown fields, duplicate numbers, invalid dimensions and monetary values atomically',()=>{
  const s=setDemoMode(newState(),'staff');s.workspace.nextSave='failure';
  const bad:Record<string,unknown>[]=[{id:'new'},{ventureId:'meadows'},{area:201},{number:''},{number:'  11  '},{rate:0},{rate:-1},{rate:1.1},{rate:Infinity},{rate:Number.MAX_SAFE_INTEGER},{premium:-1},{road:0},{road:Infinity},{facing:'Northeast'},{dimensions:'40 × 44'},{dimensions:'-40 × 45'},{dimensions:'0 × 45'},{initialStatus:'Booked'},{initialStatus:'Sold'}];
  for(const changes of bad){const result=applyStaffSave(s,edit(s,changes as PlotPatch));assert.equal(result.result.ok,false,JSON.stringify(changes));assert.equal(result.state,s);assert.equal(s.workspace.nextSave,'failure');}
  const renamed=applyStaffSave(s,{...edit(s,{number:'Lot X'}),requestId:createRequestId()});assert.equal(renamed.result.ok,false); // scenario, not validation
  s.workspace.nextSave='success';const first=applyStaffSave(s,edit(s,{number:'Lot X'})).state;
  assert.equal(applyStaffSave(first,edit(first,{number:' lot x '},'RO-011')).result.ok,false);
  assert.equal(moneyInput('18000.01'),1800001);for(const v of ['-1','1.001','Infinity','NaN','1e6','900719925474099.99'])assert.equal(moneyInput(v),null);
});
test('all permitted status transitions require a reason and update the same customer counts',()=>{
  for(const from of ['Available','Held','Restricted'] as const)for(const to of ['Available','Held','Restricted'] as const){
    if(from===to)continue;
    const s=setDemoMode(newState(),'staff');plot(s).initialStatus=from;
    const req=edit(s,{initialStatus:to});assert.equal(applyStaffSave(s,req).result.ok,false);
    const saved=applyStaffSave(s,{...req,reason:'Inventory review'});assert.equal(saved.result.ok,true);assert.equal(statusFor(plot(saved.state),saved.state),to);
    assert.equal(saved.state.workspace.history[0].reason,'Inventory review');assert.equal(countsFor('grove',saved.state)[to],countsFor('grove',s)[to]+1);
  }
});
test('seeded Booked and Sold records plus linked transactions remain protected despite Available flags',()=>{
  let s=setDemoMode(newState(),'staff');
  for(const id of ['B-10','RO-001']){assert.equal(protectedPlot(plot(s,id),s),true);const result=applyStaffSave(s,edit(s,{rate:1},id));assert.equal(result.result.ok,false);if(!result.result.ok)assert.equal(result.result.code,'protected');}
  s=setDemoMode(s,'customer');s=confirmBooking(s,customerRequest(s)).state;
  assert.equal(plot(s).initialStatus,'Available');assert.equal(entityRevision(plot(s)),2);assert.equal(statusFor(plot(s),s),'Booked');
  const revision=entityRevision(plot(s));s=setDemoMode(s,'staff');const result=applyStaffSave(s,{...edit(s,{number:'Other',rate:1,initialStatus:'Available'}),expectedRevision:revision});assert.equal(result.result.ok,false);assert.equal(result.state,s);
});
test('stale edits cannot overwrite newer fields and do not consume the Failure scenario',()=>{
  const s=setDemoMode(newState(),'staff'),old=edit(s,{premium:70000});const updated=applyStaffSave(s,edit(s,{rate:1900000})).state;
  updated.workspace.nextSave='failure';const result=applyStaffSave(updated,old);
  assert.equal(result.result.ok,false);if(!result.result.ok)assert.equal(result.result.code,'stale');assert.equal(result.state,updated);assert.equal(updated.workspace.nextSave,'failure');
});
test('a completed booking protects a previously opened staff editor even with its earlier expected revision',()=>{
  const staff=setDemoMode(newState(),'staff'),old=edit(staff);
  const customer=structuredClone(staff);customer.workspace.context.mode='customer';
  const allocated=confirmBooking(customer,customerRequest(customer)).state;allocated.workspace.context.mode='staff';
  const result=applyStaffSave(allocated,old);assert.equal(result.result.ok,false);if(!result.result.ok)assert.equal(result.result.code,'protected');
});
test('changed quote refresh creates no transaction and consumes no payment scenario; a fresh confirmation succeeds',()=>{
  const initial=newState(),old=customerRequest(initial);initial.nextPayment='failure';
  const changed=structuredClone(initial);plot(changed).rate=1900001;
  const result=confirmBooking(changed,old);assert.equal(result.quoteChanged,true);assert.equal(result.state,changed);assert.equal(result.state.nextPayment,'failure');assert.equal(result.state.attempts.length,0);
  const failed=confirmBooking(changed,customerRequest(changed));assert.equal(failed.paymentFailed,true);assert.equal(failed.state.purchases.length,0);
  const fresh=confirmBooking(failed.state,customerRequest(failed.state));assert.ok(fresh.purchase);assert.equal(fresh.purchase.plot.rate,1900001);assert.equal(fresh.state.purchases.length,1);
  assert.equal(confirmBooking(fresh.state,{...customerRequest(fresh.state),requestId:old.requestId}).purchase,undefined);
});
test('all material quote fields and venture text require re-review; unrelated plots do not',()=>{
  const s=newState(),request=customerRequest(s);
  for(const field of ['number','dimensions','area','facing','road','rate','premium'] as const){const next=structuredClone(s);Object.assign(plot(next),{[field]:({number:'New',dimensions:'45 × 60',area:300,facing:'North',road:30,rate:1900000,premium:1})[field]});assert.equal(confirmBooking(next,request).quoteChanged,true,field);}
  const venture=structuredClone(s);venture.catalog.ventures[0].description='New description';assert.equal(confirmBooking(venture,request).quoteChanged,true);
  const other=structuredClone(s);plot(other,'RO-011').rate=100;assert.ok(confirmBooking(other,request).purchase);
  for(const status of ['Held','Restricted','Booked'] as const){const next=structuredClone(s);plot(next).initialStatus=status;assert.ok(confirmBooking(next,request).error);assert.equal(next.purchases.length,0);}
});
test('duplicate saves and uncertain acknowledgements produce one update and grouped history entry',async()=>{
  const {storage,store}=setup(),req=edit(store.getSnapshot().data),before=storage.writes;
  const results=await Promise.all([saveWorkspaceEntity(store,req,options()),saveWorkspaceEntity(store,req,options())]);assert.ok(results.every(r=>r.ok));assert.equal(storage.writes,before+1);assert.equal(store.getSnapshot().data.workspace.history.length,1);
  const reopened=new DemoStore(storage);assert.equal((await saveWorkspaceEntity(reopened,req,options())).ok,true);assert.equal(reopened.getSnapshot().data.workspace.history.length,1);
  const next=edit(reopened.getSnapshot().data,{premium:55555});storage.loseAck=true;
  assert.equal((await saveWorkspaceEntity(reopened,next,options())).ok,false);
  assert.equal((await saveWorkspaceEntity(reopened,next,options())).ok,true);assert.equal(reopened.getSnapshot().data.workspace.history.length,2);
});
test('unchanged and invalid saves do not consume a failure; failed save keeps business records unchanged and retries safely',async()=>{
  const {store}=setup();store.update(s=>({...s,workspace:{...s.workspace,nextSave:'failure'},nextPayment:'failure'}));
  const before=store.getSnapshot().data;
  assert.equal((await saveWorkspaceEntity(store,edit(before,{rate:plot(before).rate}),options())).ok,true);assert.equal(store.getSnapshot().data.workspace.nextSave,'failure');
  const req=edit(before,{premium:45678});const failed=await saveWorkspaceEntity(store,req,options());assert.equal(failed.ok,false);
  const after=store.getSnapshot().data;assert.deepEqual(after.catalog,before.catalog);assert.deepEqual(after.purchases,before.purchases);assert.deepEqual(after.workspace.history,[]);assert.equal(after.workspace.nextSave,'success');assert.equal(after.nextPayment,'failure');
  assert.equal((await saveWorkspaceEntity(store,req,options())).ok,false);assert.equal((await saveWorkspaceEntity(store,{...req,requestId:createRequestId()},options())).ok,true);
});
test('real storage failure produces no optimistic success and a same-ID retry can persist',async()=>{
  const {store,storage}=setup(),before=store.getSnapshot().data,req=edit(before);storage.fail=true;
  const result=await saveWorkspaceEntity(store,req,options());assert.equal(result.ok,false);if(!result.ok)assert.equal(result.code,'storage');assert.deepEqual(store.getSnapshot().data,before);
  storage.fail=false;assert.equal((await saveWorkspaceEntity(store,req,options())).ok,true);assert.equal(store.getSnapshot().data.workspace.history.length,1);
});
test('role switch away-and-back and customer profile change cancel a pending staff save',async()=>{
  for(const profile of [false,true]){const {store}=setup(),g=gate(),before=store.getSnapshot().data;
    const pending=saveWorkspaceEntity(store,edit(before),{...options(),delay:g.delay});
    if(profile)store.update(s=>({...s,profileId:'meera'}));else{store.update(s=>setDemoMode(s,'customer'));store.update(s=>setDemoMode(s,'staff'));}
    g.release();const result=await pending;assert.equal(result.ok,false);assert.deepEqual(store.getSnapshot().data.catalog,before.catalog);assert.equal(store.getSnapshot().data.workspace.history.length,0);
  }
});
test('role change cancels a pending customer booking without changing ownership',async()=>{
  const store=new DemoStore(new MemoryStorage()),s=store.getSnapshot().data,g=gate();
  const pending=simulateBooking(store,customerRequest(s),{...options(),delay:g.delay});store.update(s=>setDemoMode(s,'staff'));g.release();await assert.rejects(pending,{name:'AbortError'});assert.equal(store.getSnapshot().data.purchases.length,0);assert.equal(store.getSnapshot().data.profileId,'aarav');
});
test('staff save rechecks an unseen persisted customer change immediately before commit',async()=>{
  const {store,storage}=setup(),g=gate(),before=store.getSnapshot().data;
  const pending=saveWorkspaceEntity(store,edit(before),{...options(),delay:g.delay});
  new DemoStore(storage).update(s=>({...s,profileId:'meera'}));
  g.release();const result=await pending;assert.equal(result.ok,false);
  const latest=new DemoStore(storage).getSnapshot().data;
  assert.deepEqual(latest.catalog,before.catalog);assert.equal(latest.workspace.history.length,0);assert.equal(latest.profileId,'meera');
});
test('reset invalidates pending staff reads and saves, including unseen changes from another local store',async()=>{
  for(const read of [false,true]){const {store,storage}=setup(),g=gate();const pending=read?readWorkspaceData(store,{...options(),delay:g.delay}):saveWorkspaceEntity(store,edit(store.getSnapshot().data),{...options(),delay:g.delay});new DemoStore(storage).reset();g.release();assert.equal((await pending).ok,false);const restored=new DemoStore(storage).getSnapshot().data;assert.equal(restored.workspace.history.length,0);assert.equal(restored.workspace.context.mode,'customer');assert.equal(plot(restored).premium,10000000);}
});
test('history is bounded to fifty grouped entries while old request replay remains idempotent',()=>{
  let s=setDemoMode(newState(),'staff');const first=edit(s,{premium:100});s=applyStaffSave(s,first).state;
  for(let i=1;i<=55;i++)s=applyStaffSave(s,edit(s,{premium:100+i})).state;
  assert.equal(s.workspace.history.length,50);assert.equal(s.workspace.saves.length,56);
  const replay=applyStaffSave(s,first);assert.equal(replay.result.ok,true);assert.equal(replay.state,s);assert.equal(plot(s).premium,155);
  const restored=readState(JSON.stringify(s));assert.deepEqual(restored.workspace,s.workspace);
});
