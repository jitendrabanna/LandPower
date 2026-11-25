import test from 'node:test';
import assert from 'node:assert/strict';
import { harness,intent,Memory,NOW,business,earlier } from './supportFixture.ts';
import { DemoStore } from '../src/persistence/demoStorage.ts';
import { supportMutation,readSupport,readSupportOutcome,supportRecovery,SupportViewGeneration,dismissSupportRecovery } from '../src/services/mockSupportService.ts';
import { getSupportRequest,getSupportPurchaseContext,listProjectUpdates,getProjectUpdateHistory } from '../src/domain/supportReads.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import { loadDemoDataset } from '../src/services/mockDatasetService.ts';
import { withoutPrivateSales } from '../src/domain/sales.ts';
const options=()=>({signal:new AbortController().signal,delay:async()=>{},now:()=>NOW});
function pending(){let release!:()=>void;return {delay:()=>new Promise<void>(r=>{release=r;}),release:()=>release()};}

test('D10 async service walkthrough saves once and read-only projections consume no scenarios',async()=>{
  const h=harness(),{out}=h.create();h.mode('support');const memory=new Memory(h.s),store=new DemoStore(memory),r=h.act('ask',out.requestId!,'Public question');const source=earlier(store.getSnapshot().data);
  const result=await supportMutation(store,r,options());assert.ok(result.ok,JSON.stringify(result));assert.equal(store.getSnapshot().data.support!.requests[0].status,'Awaiting customer');assert.ok(dismissSupportRecovery(store,r).ok);
  const same=await supportMutation(store,r,options());assert.deepEqual(same,result);assert.equal(store.getSnapshot().data.support!.messages.length,2);assert.deepEqual(earlier(store.getSnapshot().data),source);
  store.update(s=>({...s,support:{...s.support!,nextAction:'failure'}}));const raw=memory.raw;
  const read=await readSupport(store,options(),(s,at)=>({request:getSupportRequest(s,r.target.bookingId!,r.target.requestId!),context:getSupportPurchaseContext(s,r.target.bookingId!,r.target.requestId!,at)}));assert.ok(read.ok);await readSupportOutcome(store,r,options());assert.equal(memory.raw,raw);
});
test('D10 profile away/back invalidates pending mutation despite returning to original actor',async()=>{
  const h=harness(),{out}=h.create();h.mode('support');const store=new DemoStore(new Memory(h.s)),wait=pending(),r=h.act('reply',out.requestId!);const p=supportMutation(store,r,{...options(),delay:wait.delay});store.update(s=>setDemoMode(setDemoMode(s,'customer'),'support'));wait.release();const result=await p;assert.equal(result.ok,false);assert.equal(store.getSnapshot().data.support!.messages.length,1);assert.equal(store.getSnapshot().data.support!.operations.length,1);
});
test('D10 view A→B→A, editor exit/reopen and stale reads abort old invocations',async()=>{
  const h=harness(),{out}=h.create();h.mode('support');const store=new DemoStore(new Memory(h.s)),view=new SupportViewGeneration(),inv=view.capture(),wait=pending();
  const p=supportMutation(store,h.act('reply',out.requestId!),{...options(),signal:inv.signal,delay:wait.delay});view.invalidate();view.capture();view.invalidate();wait.release();assert.equal((await p).ok,false);assert.equal(store.getSnapshot().data.support!.messages.length,1);
  const readWait=pending(),readInv=view.capture();const read=readSupport(store,{...options(),signal:readInv.signal,delay:readWait.delay},s=>getSupportRequest(s,h.s.purchases[0].id,out.requestId!));view.invalidate();readWait.release();assert.equal((await read).ok,false);
});
test('D10 Reset invalidates delayed work, recovery and old terminal identities',async()=>{
  const h=harness(),{out}=h.create();h.mode('support');const store=new DemoStore(new Memory(h.s)),wait=pending(),r=h.act('reply',out.requestId!),p=supportMutation(store,r,{...options(),delay:wait.delay});store.reset();wait.release();assert.equal((await p).ok,false);const s=store.getSnapshot().data;assert.equal(s.support!.requests.length,0);assert.equal(s.support!.operations.length,0);assert.equal(s.support!.recovery.length,0);assert.equal((await supportMutation(store,{...r,contextEpoch:s.workspace.context.epoch},options())).ok,false);
});
test('D10 lost response recovery across store refresh uses original operation and current invocation without duplicates',async()=>{
  const h=harness(),c=h.s.support!.categories[0],r=intent(h.s,'request-create',{bookingId:h.s.purchases[0].id,categoryId:c.id},{categoryRevision:c.revision},{subject:'Lost response',description:'Preserve original identity'}),memory=new Memory(h.s),store=new DemoStore(memory);
  const first=await supportMutation(store,r,options());assert.ok(first.ok);const restarted=new DemoStore(memory);restarted.update(s=>setDemoMode(setDemoMode(s,'support'),'customer'));
  const handles=supportRecovery(restarted.getSnapshot().data,'purchase:'+h.s.purchases[0].id);assert.equal(handles.length,1);assert.deepEqual(handles[0].result,first);
  const resumed={...r,contextEpoch:restarted.getSnapshot().data.workspace.context.epoch};assert.deepEqual(await supportMutation(restarted,resumed,options()),first);assert.equal(restarted.getSnapshot().data.support!.requests.length,1);assert.ok(dismissSupportRecovery(restarted,resumed).ok);assert.equal(restarted.getSnapshot().data.support!.recovery.length,0);
});
test('D10 actual write failure is uncertain and atomic; original recovery precedes a fresh operation',async()=>{
  const h=harness(),{out}=h.create();h.mode('support');const memory=new Memory(h.s),store=new DemoStore(memory),wait=pending(),r=h.act('reply',out.requestId!),before=business(h.s),p=supportMutation(store,r,{...options(),delay:wait.delay});memory.fail=true;wait.release();const result=await p;assert.equal(result.ok,false);if(!result.ok)assert.equal(result.code,'uncertain');assert.deepEqual(business(store.getSnapshot().data),before);assert.equal(JSON.parse(memory.raw).support.messages.length,1);
  memory.fail=false;const restarted=new DemoStore(memory),scope='request:'+out.requestId;assert.equal(supportRecovery(restarted.getSnapshot().data,scope)[0].result,null);
  const fresh={...r,operationId:crypto.randomUUID()};assert.equal((await supportMutation(restarted,fresh,options())).ok,false);const resumed=await supportMutation(restarted,r,options());assert.ok(resumed.ok,JSON.stringify(resumed));assert.equal(restarted.getSnapshot().data.support!.messages.length,2);
});
test('D10 stale category after async delay rejects without consuming failure or creating a terminal result',async()=>{
  const h=harness(),c=h.s.support!.categories[0],r=intent(h.s,'request-create',{bookingId:h.s.purchases[0].id,categoryId:c.id},{categoryRevision:c.revision},{subject:'Retained',description:'Review newer category'}),store=new DemoStore(new Memory(h.s)),wait=pending(),p=supportMutation(store,r,{...options(),delay:wait.delay});
  store.update(s=>({...s,support:{...s.support!,nextAction:'failure',categories:s.support!.categories.map(v=>v.id===c.id?{...v,revision:v.revision+1}:v)}}));wait.release();const result=await p;assert.equal(result.ok,false);assert.equal(store.getSnapshot().data.support!.nextAction,'failure');assert.equal(store.getSnapshot().data.support!.requests.length,0);assert.equal(store.getSnapshot().data.support!.operations.length,0);
});
test('D10 refresh recovery and outcome reads do not expose another actor or source department',async()=>{
  const h=harness(),{out}=h.create();h.mode('support');const r=h.act('note',out.requestId!,'PRIVATE'),store=new DemoStore(new Memory(h.s));assert.ok((await supportMutation(store,r,options())).ok);store.update(s=>setDemoMode(s,'customer'));
  assert.equal(supportRecovery(store.getSnapshot().data,'request:'+out.requestId).length,0);const lookup=await readSupportOutcome(store,r,options());assert.equal(lookup.ok,false);
  const dataset=await loadDemoDataset(store,options());assert.equal(dataset.support,undefined);assert.equal(withoutPrivateSales(store.getSnapshot().data).support,undefined);
});
test('D10 update preview/feed old venture responses are cancelled and side-effect free',async()=>{
  const h=harness(),a=h.update();h.ok(h.version('update-publish',a.familyId!));h.mode('customer');const memory=new Memory(h.s),store=new DemoStore(memory),raw=memory.raw,view=new SupportViewGeneration(),i=view.capture(),wait=pending();
  const p=readSupport(store,{...options(),signal:i.signal,delay:wait.delay},s=>listProjectUpdates(s,'grove',s.purchases[0].id));view.invalidate();wait.release();assert.equal((await p).ok,false);assert.equal(memory.raw,raw);const read=await readSupport(store,options(),s=>getProjectUpdateHistory(s,a.familyId!,s.purchases[0].id));assert.ok(read.ok);assert.equal(memory.raw,raw);
});
