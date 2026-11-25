import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { handoverFixture } from './handoverFixture.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import { applyDocument } from '../src/domain/documents.ts';
import { applyRegistration } from '../src/domain/registrationMutations.ts';
import { registrationState } from '../src/domain/registrationState.ts';
import type { RegistrationCommand, RegistrationRequest, RegistrationOutcome } from '../src/domain/registrationState.ts';
import { registrationIntent, registrationTerminal } from '../src/domain/registrationRequests.ts';
import { reviewRegistrationEvidence } from '../src/domain/registrationEvidence.ts';
import { reviewStaffHandover } from '../src/domain/handoverCompletion.ts';
import { registrationMutation, readRegistrationRecovery, readRegistrationOutcome, dismissRegistrationRecovery, readRegistrationTimeline, readRegistrationScreen } from '../src/services/mockRegistrationService.ts';
import { DemoStore, readState } from '../src/persistence/demoStorage.ts';
import { BRAND } from '../src/config/brand.ts';
import type { DemoState } from '../src/domain/types.ts';

const NOW='2026-11-24T12:00:00.000Z', LATER='2026-11-24T13:00:00.000Z';
const options=()=>({signal:new AbortController().signal,delay:async()=>{},now:()=>NOW});
function request(s:DemoState,bookingId:string,command:RegistrationCommand):RegistrationRequest {
  const c=registrationState(s).cases.find(c=>c.bookingId===bookingId);
  return {requestId:createRequestId(),generation:s.generation,actorId:s.workspace.context.mode==='documents'?'documentation-team':s.profileId,contextEpoch:s.workspace.context.epoch,bookingId,caseId:c?.id??null,expectedCaseRevision:c?.revision??null,command};
}
function fixture(){const f=handoverFixture();return {s:f.s,id:f.scope.bookingId};}
type Fixture=ReturnType<typeof fixture>;
function act(f:Fixture,command:RegistrationCommand,at=NOW){const r=request(f.s,f.id,command),p=applyRegistration(f.s,r,at);assert.ok(p.result.ok,p.result.ok?'':p.result.message);f.s=p.state;return {r,result:p.result};}
function registration(f:Fixture):RegistrationCommand {return {kind:'registration',input:{expectedCaseRevision:registrationState(f.s).cases[0]?.revision??0,evidenceFingerprint:reviewRegistrationEvidence(f.s,f.id,NOW).fingerprint,appointmentChoice:null,fields:{confirmed:true}}};}
function summary(f:Fixture,action:'generate'|'save'|'share'|'replace'|'discard',fields:Record<string,unknown>={}):RegistrationCommand {
  const d=registrationState(f.s),family=d.summaries.families.find(family=>family.bookingId===f.id),v=d.summaries.versions.find(v=>v.id===family?.currentDraftId);
  return {kind:'summary',input:{action,expectedFamilyRevision:family?.revision??null,...(v&&action!=='generate'&&action!=='replace'?{versionId:v.id,expectedVersionRevision:v.revision}:{}),fields}};
}
function handover(f:Fixture):RegistrationCommand {
  const d=registrationState(f.s),c=d.cases.find(c=>c.bookingId===f.id)!;
  return {kind:'handover',input:{action:'record-handover',...reviewStaffHandover(f.s,d.registrations,d.summaries,d.completions,{caseId:c.id,bookingId:f.id,revision:c.revision},NOW).terms,fields:{confirmed:true}}};
}
function acknowledgement(f:Fixture):RegistrationCommand {
  const h=registrationState(f.s).completions.handovers.find(h=>h.bookingId===f.id)!;
  return {kind:'acknowledge',input:{action:'acknowledge-handover',caseId:h.caseId,bookingId:f.id,handoverId:h.id,handoverFingerprint:h.integrity,summaryId:h.summary.id,summaryFingerprint:h.summary.contentFingerprint,fields:{confirmed:true}}};
}
function replaceRequired(f:Fixture){
  f.s=setDemoMode(f.s,'customer');const c=f.s.documents.cases.find(c=>c.bookingId===f.id)!;
  const p=applyDocument(f.s,{requestId:createRequestId(),generation:f.s.generation,contextEpoch:f.s.workspace.context.epoch,actorId:f.s.profileId,action:'submit',caseId:c.id,expectedRevision:c.revision,fields:{itemId:'meadows-customer',sampleAssetId:'sample-customer-b'}},LATER);
  assert.ok(p.result.ok);f.s=p.state;
}
class Memory {
  value:string;failure:'none'|'before-business'|'after-business'|'read'='none';writes=0;
  constructor(s:DemoState){this.value=JSON.stringify(s);}
  getItem(){if(this.failure==='read')throw Error('Storage unavailable');return this.value;}
  setItem(_key:string,value:string){
    const business=(JSON.parse(value).registration?.operations.length??0)>0;
    if(business&&this.failure==='before-business')throw Error('Write refused');
    this.value=value;this.writes++;
    if(business&&this.failure==='after-business')throw Error('Lost write acknowledgement');
  }
}

test('failed first action is durable technical metadata, replays without a case, and needs a fresh retry identity',async()=>{
  const f=fixture();f.s.registration!.nextAction='failure';f.s.documents.nextAction='failure';f.s.nextPayment='failure';
  const memory=new Memory(f.s),store=new DemoStore(memory),r=request(f.s,f.id,{kind:'begin',fields:{}}),history=structuredClone(f.s.workspace.history);
  const failed=await registrationMutation(store,r,options());assert.ok(!failed.ok&&failed.code==='simulated');
  let s=store.getSnapshot().data;assert.equal(s.registration!.cases.length,0);assert.deepEqual(s.workspace.history,history);assert.equal(s.registration!.operations[0].status,'Failed');assert.equal(s.registration!.recovery.length,1);
  assert.equal(s.documents.nextAction,'failure');assert.equal(s.nextPayment,'failure');
  store.update(s=>({...s,registration:{...s.registration!,nextAction:'failure'}}));
  const before=memory.value,writes=memory.writes;
  assert.deepEqual(await registrationMutation(store,r,options()),failed);assert.equal(memory.writes,writes);assert.equal(memory.value,before);
  const recovered=await readRegistrationRecovery(new DemoStore(memory),f.id,options());assert.ok(recovered.ok);assert.deepEqual(recovered.value?.result,failed);
  assert.ok(dismissRegistrationRecovery(store,r).ok);
  store.update(s=>({...s,registration:{...s.registration!,nextAction:'success'}}));
  s=store.getSnapshot().data;const retry=request(s,f.id,r.command);assert.notEqual(retry.requestId,r.requestId);assert.ok((await registrationMutation(store,retry,options())).ok);
  assert.equal(store.getSnapshot().data.registration!.cases.length,1);
  assert.deepEqual(await registrationMutation(store,r,options()),failed);assert.equal(store.getSnapshot().data.registration!.operations.length,2);
});

test('all saved milestones replay original references and times after supersession, completion and Required replacement',()=>{
  const f=fixture(),saved:{r:RegistrationRequest;result:{ok:true;value:RegistrationOutcome}}[]=[];
  saved.push(act(f,registration(f)));saved.push(act(f,summary(f,'generate')));saved.push(act(f,summary(f,'share')));
  saved.push(act(f,summary(f,'replace')));saved.push(act(f,summary(f,'discard',{confirmed:true})));
  act(f,summary(f,'replace'));act(f,summary(f,'share'));saved.push(act(f,handover(f)));
  f.s=setDemoMode(f.s,'customer');const ack=act(f,acknowledgement(f));replaceRequired(f);
  assert.deepEqual(applyRegistration(f.s,{...ack.r,contextEpoch:f.s.workspace.context.epoch},LATER).result,ack.result);
  f.s=setDemoMode(f.s,'documents');const before=JSON.stringify(f.s);
  for(const original of saved){const p=applyRegistration(f.s,{...original.r,contextEpoch:f.s.workspace.context.epoch},LATER);assert.deepEqual(p.result,original.result);assert.equal(p.state,f.s);assert.equal(p.result.ok&&p.result.value.at,NOW);}
  assert.equal(JSON.stringify(f.s),before);assert.equal(saved[0].result.value.recordedAt,NOW);assert.equal(saved[2].result.value.sharedAt,NOW);
  assert.equal(saved[2].result.value.versionNumber,1);assert.equal(f.s.registration!.summaries.versions[0].status,'Superseded');
});

test('lost response is recovered after reconstruction and old callbacks cannot become valid by switching away and back',async()=>{
  const f=fixture(),memory=new Memory(f.s),store=new DemoStore(memory),r=request(f.s,f.id,{kind:'begin',fields:{}});
  const original=await registrationMutation(store,r,options());assert.ok(original.ok);
  const reloaded=new DemoStore(memory);reloaded.update(s=>setDemoMode(setDemoMode(s,'customer'),'documents'));
  const found=await readRegistrationRecovery(reloaded,f.id,options());assert.ok(found.ok&&found.value);assert.deepEqual(found.value.result,original);
  assert.ok(!('contextEpoch' in found.value.intent));
  const old=await registrationMutation(reloaded,r,options());assert.ok(!old.ok&&old.code==='cancelled');
  const resumed={...found.value.intent,contextEpoch:reloaded.getSnapshot().data.workspace.context.epoch};
  const writes=memory.writes;assert.deepEqual(await registrationMutation(reloaded,resumed,options()),original);assert.equal(memory.writes,writes);
  assert.ok(dismissRegistrationRecovery(reloaded,resumed).ok);assert.equal(reloaded.getSnapshot().data.registration!.recovery.length,0);
});

test('storage failure before business commit keeps recovery and publishes no case, history or consumed scenario',async()=>{
  const f=fixture(),memory=new Memory(f.s),store=new DemoStore(memory),r=request(f.s,f.id,{kind:'begin',fields:{}});memory.failure='before-business';
  const result=await registrationMutation(store,r,options());assert.ok(!result.ok&&result.code==='uncertain');
  const saved=JSON.parse(memory.value);assert.equal(saved.registration.cases.length,0);assert.equal(saved.registration.operations.length,0);assert.equal(saved.registration.recovery.length,1);assert.equal(saved.registration.nextAction,'success');assert.deepEqual(saved.workspace.history,f.s.workspace.history);
  assert.equal(store.getSnapshot().data.registration!.cases.length,0);
  memory.failure='none';const reloaded=new DemoStore(memory),pending=await readRegistrationRecovery(reloaded,f.id,options());assert.ok(pending.ok&&pending.value);assert.equal(pending.value.result,null);
  assert.ok((await registrationMutation(reloaded,{...pending.value.intent,contextEpoch:reloaded.getSnapshot().data.workspace.context.epoch},options())).ok);
  assert.equal(reloaded.getSnapshot().data.registration!.cases.length,1);
});

test('a storage exception after a durable write is unknown until the exact terminal result is read',async()=>{
  const f=fixture(),memory=new Memory(f.s),store=new DemoStore(memory),r=request(f.s,f.id,{kind:'begin',fields:{}});memory.failure='after-business';
  const result=await registrationMutation(store,r,options());assert.ok(!result.ok&&result.code==='uncertain');assert.equal(store.getSnapshot().data.registration!.cases.length,0);
  assert.equal(JSON.parse(memory.value).registration.cases.length,1);
  memory.failure='none';const found=await readRegistrationOutcome(store,registrationIntent(r),options());assert.ok(found.ok&&found.value?.ok);
  const writes=memory.writes;assert.deepEqual(await registrationMutation(store,r,options()),found.value);assert.equal(memory.writes,writes);assert.equal(store.getSnapshot().data.registration!.cases.length,1);
});

test('unavailable outcome lookup does not assert failure or permit another request',async()=>{
  const f=fixture(),memory=new Memory(f.s),store=new DemoStore(memory);let release!:()=>void;
  const r=request(f.s,f.id,{kind:'begin',fields:{}}),controller=new AbortController();
  const p=registrationMutation(store,r,{...options(),signal:controller.signal,delay:()=>new Promise<void>(r=>{release=r;})});controller.abort();release();assert.equal((await p).ok,false);
  memory.failure='read';const unknown=await readRegistrationOutcome(store,registrationIntent(r),options());assert.ok(!unknown.ok&&unknown.code==='storage');
  assert.equal((await registrationMutation(store,{...r,requestId:createRequestId()},options())).ok,false);
  memory.failure='none';assert.equal((await registrationMutation(store,{...r,requestId:createRequestId()},options())).ok,false);
  const resolved=await readRegistrationOutcome(store,registrationIntent(r),options());assert.ok(resolved.ok&&resolved.value===null);
  assert.ok((await registrationMutation(store,r,options())).ok);
});

test('view cancellation retains the original target; explicit cancellation prevents an already waiting handler committing',async()=>{
  const f=fixture(),memory=new Memory(f.s),store=new DemoStore(memory),r=request(f.s,f.id,{kind:'begin',fields:{}});let release!:()=>void;
  const controller=new AbortController(),pending=registrationMutation(store,r,{...options(),signal:controller.signal,delay:()=>new Promise<void>(resolve=>{release=resolve;})});
  controller.abort();release();assert.equal((await pending).ok,false);assert.equal(store.getSnapshot().data.registration!.cases.length,0);
  const refresh=new DemoStore(memory),saved=await readRegistrationRecovery(refresh,f.id,options());assert.ok(saved.ok&&saved.value);assert.equal(saved.value.intent.bookingId,f.id);
  let releaseAgain!:()=>void;const again=registrationMutation(refresh,r,{...options(),delay:()=>new Promise<void>(resolve=>{releaseAgain=resolve;})});
  assert.ok(dismissRegistrationRecovery(refresh,r,true).ok);releaseAgain();assert.equal((await again).ok,false);assert.equal(refresh.getSnapshot().data.registration!.cases.length,0);
  assert.ok((await registrationMutation(refresh,request(refresh.getSnapshot().data,f.id,r.command),options())).ok);
});

test('reset clears recovery and rejects an explicitly resumed pre-reset identity',async()=>{
  const f=fixture(),store=new DemoStore(new Memory(f.s)),r=request(f.s,f.id,{kind:'begin',fields:{}});let release!:()=>void;
  const pending=registrationMutation(store,r,{...options(),delay:()=>new Promise<void>(resolve=>{release=resolve;})});assert.equal(store.getSnapshot().data.registration!.recovery.length,1);store.reset();release();assert.equal((await pending).ok,false);
  assert.equal(store.getSnapshot().data.registration!.recovery.length,0);assert.equal((await registrationMutation(store,{...r,contextEpoch:store.getSnapshot().data.workspace.context.epoch},options())).ok,false);assert.equal(store.getSnapshot().data.registration!.cases.length,0);
});

test('same-identity concurrent handlers share one terminal result; different requests cannot create another Planned appointment',async()=>{
  const f=fixture(),memory=new Memory(f.s),store=new DemoStore(memory),r=request(f.s,f.id,{kind:'appointment',input:{action:'schedule',fields:{dateTime:'2026-11-25T10:00',venue:'Fictional sample venue'}}});
  const releases:(()=>void)[]=[],o={...options(),delay:()=>new Promise<void>(resolve=>releases.push(resolve))};
  const a=registrationMutation(store,r,o),b=registrationMutation(store,r,o);assert.equal(releases.length,2);
  const loser=await registrationMutation(store,{...r,requestId:createRequestId()},options());assert.equal(loser.ok,false);
  releases[0]();const first=await a;releases[1]();assert.deepEqual(await b,first);assert.ok(first.ok);
  assert.equal(store.getSnapshot().data.registration!.operations.length,1);assert.equal(store.getSnapshot().data.registration!.appointments.length,1);
  dismissRegistrationRecovery(store,r);store.update(s=>({...s,registration:{...s.registration!,nextAction:'failure'}}));
  assert.equal((await registrationMutation(store,request(store.getSnapshot().data,f.id,r.command),options())).ok,false);assert.equal(store.getSnapshot().data.registration!.nextAction,'failure');
});

test('registration service uses the shared cross-module lock and rechecks cancellation while waiting',async()=>{
  const prior=Object.getOwnPropertyDescriptor(navigator,'locks');let finish!:()=>void,used='';
  Object.defineProperty(navigator,'locks',{configurable:true,value:{request:(key:string,_options:unknown,commit:()=>unknown)=>{used=key;return new Promise(resolve=>{finish=()=>resolve(commit());});}}});
  try {
    const f=fixture(),store=new DemoStore(new Memory(f.s)),controller=new AbortController(),r=request(f.s,f.id,{kind:'begin',fields:{}});
    const p=registrationMutation(store,r,{...options(),signal:controller.signal});await setImmediate();assert.equal(used,BRAND.storageKey);assert.ok(finish);controller.abort();finish();assert.equal((await p).ok,false);assert.equal(store.getSnapshot().data.registration!.cases.length,0);
  } finally {if(prior)Object.defineProperty(navigator,'locks',prior);else Reflect.deleteProperty(navigator,'locks');}
});

test('replacement versus staff handover races preserve one reviewed outcome in either commit ordering', async () => {
  for (const first of ['replacement', 'handover'] as const) {
    const f=fixture();act(f,registration(f));act(f,summary(f,'generate'));act(f,summary(f,'share'));
    const replacement=request(f.s,f.id,summary(f,'replace')),completion=request(f.s,f.id,handover(f));
    const winner=first==='replacement'?replacement:completion,loser=first==='replacement'?completion:replacement;
    const store=new DemoStore(new Memory(f.s));let release!:()=>void;
    const pending=registrationMutation(store,winner,{...options(),delay:()=>new Promise<void>(resolve=>{release=resolve;})});
    assert.equal((await registrationMutation(store,loser,options())).ok,false);
    release();assert.ok((await pending).ok);assert.ok(dismissRegistrationRecovery(store,winner).ok);
    store.update(s=>({...s,registration:{...s.registration!,nextAction:'failure'}}));
    const before=JSON.stringify(store.getSnapshot().data.registration);
    const rejected=await registrationMutation(store,loser,options());
    assert.ok(!rejected.ok&&rejected.code!=='simulated');
    const after=store.getSnapshot().data.registration!;
    // An unresolved attempt may retain a recovery handle, but no business/outcome changes.
    const prior=JSON.parse(before);assert.deepEqual({...after,recovery:[]},{...prior,recovery:[]});
    assert.equal(after.nextAction,'failure');
    assert.equal(after.completions.handovers.length,first==='handover'?1:0);
    assert.equal(after.summaries.versions.filter(v=>v.status==='Draft').length,first==='replacement'?1:0);
    assert.equal(after.summaries.versions.filter(v=>v.status==='Shared').length,1);
  }
});

test('appointment and note changes do not stale summary versions; summary edits still conflict on their own revision',()=>{
  const f=fixture();act(f,{kind:'begin',fields:{}});const slot=request(f.s,f.id,{kind:'appointment',input:{action:'schedule',fields:{dateTime:'2026-11-25T10:00',venue:'Demo'}}});
  act(f,{kind:'note',fields:{text:'Private note has an independent immutable identity'}});const planned=applyRegistration(f.s,slot,NOW);assert.ok(planned.result.ok);f.s=planned.state;
  const a=f.s.registration!.appointments[0];act(f,{kind:'appointment',input:{action:'cancel',appointmentId:a.id,expectedRevision:a.revision,fields:{reason:'Explicitly unused'}}});act(f,registration(f));act(f,summary(f,'generate'));
  const edit=request(f.s,f.id,summary(f,'save',{publicNote:'Reviewed saved note'}));act(f,{kind:'note',fields:{text:'Another private note'}});assert.ok(applyRegistration(f.s,edit,NOW).result.ok);
  const stale=request(f.s,f.id,summary(f,'share'));act(f,summary(f,'save',{publicNote:'Changed version'}));f.s.registration!.nextAction='failure';const rejected=applyRegistration(f.s,stale,NOW);assert.equal(rejected.result.ok,false);assert.equal(rejected.state,f.s);
});

test('no-change outcomes retain replay identity without consuming failure or multiplying history',()=>{
  const f=fixture();act(f,{kind:'begin',fields:{}});f.s.registration!.nextAction='failure';const before=f.s.workspace.history.length;
  const repeated=act(f,{kind:'begin',fields:{}});assert.equal(repeated.result.value.unchanged,true);assert.equal(f.s.registration!.nextAction,'failure');assert.equal(f.s.workspace.history.length,before);assert.equal(f.s.registration!.operations.at(-1)?.status,'Succeeded');
  assert.equal(applyRegistration(f.s,repeated.r,LATER).state,f.s);
});

test('terminal lookup and recovery enforce actor, same-owner parent chains and canonical business identity',async()=>{
  const f=fixture();const first=act(f,registration(f));act(f,summary(f,'generate'));const shared=act(f,summary(f,'share'));
  const other=handoverFixture('B-02',f.s);f.s=other.s;const secondId=other.scope.bookingId;
  assert.throws(()=>registrationTerminal(f.s,{...registrationIntent(shared.r),bookingId:secondId}),/case|purchase/i);
  assert.throws(()=>registrationTerminal(f.s,{...registrationIntent(first.r),command:{kind:'begin',fields:{}}}),/different/);
  assert.throws(()=>registrationTerminal(f.s,{...registrationIntent(first.r),unexpected:true} as never),/Unsupported/);
  let s=setDemoMode(f.s,'customer'),store=new DemoStore(new Memory(s));assert.equal((await readRegistrationOutcome(store,registrationIntent(first.r),options())).ok,false);
  s.profileId='meera';store=new DemoStore(new Memory(s));assert.equal((await readRegistrationRecovery(store,f.id,options())).ok,false);
  s=setDemoMode(f.s,'finance');store=new DemoStore(new Memory(s));assert.equal((await readRegistrationOutcome(store,registrationIntent(first.r),options())).ok,false);
});

test('old success outcomes migrate without invented metadata; new terminal results survive reload byte-for-content',()=>{
  const f=fixture(),original=act(f,{kind:'begin',fields:{}}),current=structuredClone(f.s.registration!.operations[0]);
  const legacy={requestId:current.requestId,actorId:current.actorId,generation:current.generation,fingerprint:current.fingerprint,at:current.at,outcome:{caseId:original.result.value.caseId,bookingId:f.id}};
  f.s.registration!.operations=[legacy];Reflect.deleteProperty(f.s.registration!,'recovery');
  const once=readState(JSON.stringify(f.s)),twice=readState(JSON.stringify(once));assert.deepEqual(once,twice);assert.deepEqual(once.registration!.operations[0],legacy);assert.deepEqual(once.registration!.recovery,[]);
  assert.deepEqual(registrationTerminal(once,registrationIntent(original.r)),{ok:true,value:legacy.outcome});
  once.registration!.operations=[current];assert.deepEqual(readState(JSON.stringify(once)).registration!.operations,[current]);
});

test('technical outcomes and recovery stay outside customer case/history responses; reads create no writes',async()=>{
  const f=fixture();act(f,{kind:'note',fields:{text:'SECRET INTERNAL CONTEXT'}});act(f,registration(f));act(f,summary(f,'generate'));act(f,summary(f,'share'));act(f,handover(f));f.s=setDemoMode(f.s,'customer');
  const memory=new Memory(f.s),store=new DemoStore(memory),r=request(f.s,f.id,acknowledgement(f));await registrationMutation(store,r,options());
  const before=memory.value,writes=memory.writes,screen=await readRegistrationScreen(store,f.id,options()),timeline=await readRegistrationTimeline(store,f.id,r.caseId!,options());assert.ok(screen.ok&&timeline.ok);
  const content=JSON.stringify([screen.value,timeline.value]);for(const forbidden of ['SECRET INTERNAL CONTEXT','requestId','contextEpoch','recovery','operations'])assert.ok(!content.includes(forbidden),forbidden);
  assert.equal(memory.value,before);assert.equal(memory.writes,writes);
});
