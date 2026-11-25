import { reviewedPlan } from './planFixture.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { riverOaksPlots } from '../src/data/riverOaksPlan.ts';
import { newState, confirmBooking } from '../src/domain/booking.ts';
import { readState, DemoStore } from '../src/persistence/demoStorage.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { plotNumber } from '../src/domain/catalog.ts';
import { statusFor, countsFor } from '../src/domain/inventory.ts';
import { BRAND } from '../src/config/brand.ts';
import type { Plot } from '../src/domain/types.ts';

test('plan has one selectable geometry for each numbered parcel, in photograph coordinates',()=>{
  const plots=riverOaksPlots();
  assert.deepEqual(plots.map(p=>p.sitePlan!.number),Array.from({length:143},(_,i)=>i+1));
  assert.equal(new Set(plots.map(p=>p.id)).size,143);
  for(const plot of plots){
    const {points,label}=plot.sitePlan!;
    assert.ok(points.length>=3);
    assert.ok(points.every(([x,y])=>x>=0&&x<=899&&y>=220&&y<=990));
    const area=Math.abs(points.reduce((sum,[x,y],i)=>{const next=points[(i+1)%points.length];return sum+x*next[1]-next[0]*y;},0))/2;
    assert.ok(area>200,plot.id);
    assert.ok(label[0]>=Math.min(...points.map(p=>p[0]))&&label[0]<=Math.max(...points.map(p=>p[0])));
    assert.equal(plotNumber(plot),String(plot.sitePlan!.number));
  }
});

test('known photo landmarks, colours and frontage remain distinct from sample measurements',()=>{
  const p=riverOaksPlots();
  assert.equal(p[0].initialStatus,'Sold');
  assert.equal(p[11].initialStatus,'Available');
  assert.equal(p[73].restrictionReason,'Mortgage');
  assert.equal(p[124].restrictionReason,'Mortgage');
  assert.equal(p[11].facing,'South');
  assert.ok(p[0].sitePlan!.label[1]<p[11].sitePlan!.label[1]);
  assert.ok(p[19].sitePlan!.label[0]<p[41].sitePlan!.label[0]);
  assert.match(p[141].sitePlan!.note!,/verify/);
});

test('R01 upgrade preserves old illustrative purchases without allocating them to real plan numbers',async()=>{
  const raw=await readFile(new URL('./legacy-v1.json',import.meta.url),'utf8');
  const old=readState(raw);
  const accepted=structuredClone(old.purchases);
  delete old.catalog.layoutRevision;
  delete old.catalog.marketing; // Construct an actual pre-D03 catalogue.
  const originalPlot=old.purchases[0].plot;
  old.catalog.plots=[...Array.from({length:20},(_,i):Plot=>({...originalPlot,id:`A-${String(i+1).padStart(2,'0')}`})),...old.catalog.plots.filter(p=>p.ventureId==='meadows')];
  let saved=JSON.stringify(old),writes=0;
  const adapter={getItem:(key:string)=>key===BRAND.storageKey?saved:null,setItem:(_key:string,value:string)=>{saved=value;writes++;}};
  const store=new DemoStore(adapter);
  const upgraded=store.getSnapshot().data;
  assert.equal(store.getSnapshot().error,'');
  assert.deepEqual(upgraded.purchases,accepted);
  assert.equal(upgraded.catalog.plots.filter(p=>p.ventureId==='grove').length,143);
  assert.equal(upgraded.purchases[0].plot.id,'A-12');
  assert.equal(statusFor(upgraded.catalog.plots.find(p=>p.id==='RO-012')!,upgraded),'Available');
  assert.equal(writes,1);
  new DemoStore(adapter);
  assert.equal(writes,1,'normalized plan upgrade is persisted once');
});

test('mapped booking, geometry and status survive reopening and block another profile',()=>{
  const state=newState();const customer=state.profiles[0];
  const request={paymentPlan:reviewedPlan(state,'RO-012'),requestId:createRequestId(),generation:state.generation,quote:quoteFor(state.catalog.plots.find(p=>p.id==='RO-012')!,state),ventureId:'grove' as const,plotId:'RO-012',profileId:customer.id,customer,funding:'self' as const,bank:'Demo Bank A' as const};
  const result=confirmBooking(state,request);
  assert.ok(result.purchase);
  const restored=readState(JSON.stringify(result.state));
  assert.deepEqual(restored.purchases[0].plot.sitePlan,result.purchase.plot.sitePlan);
  assert.equal(countsFor('grove',restored).Booked,6);
  const other=restored.profiles[1]; restored.profileId=other.id;
  assert.match(confirmBooking(restored,{...request,requestId:createRequestId(),profileId:other.id,customer:other}).error??'',/no longer available/);
  assert.equal(restored.purchases.length,1);
});

test('malformed plan coordinates and mismatched parcel identity are rejected',()=>{
  for(const change of [
    (plot:Plot)=>{plot.sitePlan!.number=99;},
    (plot:Plot)=>{plot.sitePlan!.points[0][0]=Infinity;},
    (plot:Plot)=>{plot.sitePlan!.points=[];},
    (plot:Plot)=>{delete plot.sitePlan;},
  ]){const state=newState();change(state.catalog.plots[0]);assert.throws(()=>readState(JSON.stringify(state)),/could not be read/);}
});
