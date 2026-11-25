import test from 'node:test';
import assert from 'node:assert/strict';
import { handoverFixture } from './handoverFixture.ts';
import { newState } from '../src/domain/booking.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import { applyRegistration } from '../src/domain/registrationMutations.ts';
import { registrationState } from '../src/domain/registrationState.ts';
import type { RegistrationCommand, RegistrationRequest } from '../src/domain/registrationState.ts';
import type { DemoState } from '../src/domain/types.ts';
import { reviewRegistrationEvidence } from '../src/domain/registrationEvidence.ts';
import { reviewStaffHandover } from '../src/domain/handoverCompletion.ts';
import { registrationScreen, readRegistrationList, readRegistrationScreen, readHandoverSummary, registrationMutation } from '../src/services/mockRegistrationService.ts';
import { DemoStore, readState } from '../src/persistence/demoStorage.ts';
import { withoutPrivateSales } from '../src/domain/sales.ts';

const NOW='2026-11-24T12:00:00.000Z';
const options=()=>({signal:new AbortController().signal,delay:async()=>{},now:()=>NOW});
function request(s:DemoState,bookingId:string,command:RegistrationCommand):RegistrationRequest {
  const c=registrationState(s).cases.find(c=>c.bookingId===bookingId);
  return {requestId:createRequestId(),generation:s.generation,actorId:s.workspace.context.mode==='documents'?'documentation-team':s.profileId,contextEpoch:s.workspace.context.epoch,bookingId,caseId:c?.id??null,expectedCaseRevision:c?.revision??null,command};
}
function fixture(){const f=handoverFixture();return {s:f.s,bookingId:f.scope.bookingId};}
type Fixture=ReturnType<typeof fixture>;
function act(f:Fixture,command:RegistrationCommand){const r=request(f.s,f.bookingId,command),p=applyRegistration(f.s,r,NOW);assert.ok(p.result.ok,p.result.ok?'':p.result.message);f.s=p.state;return r;}
function register(f:Fixture){return act(f,{kind:'registration',input:{expectedCaseRevision:registrationState(f.s).cases[0]?.revision??0,evidenceFingerprint:reviewRegistrationEvidence(f.s,f.bookingId,NOW).fingerprint,appointmentChoice:null,fields:{confirmed:true}}});}
function summary(f:Fixture,action:'generate'|'save'|'share'|'replace'|'discard',fields:Record<string,unknown>={}){const d=registrationState(f.s),family=d.summaries.families[0],v=d.summaries.versions.find(v=>v.id===family?.currentDraftId);return act(f,{kind:'summary',input:{action,expectedFamilyRevision:family?.revision??null,...(v&&action!=='generate'&&action!=='replace'?{versionId:v.id,expectedVersionRevision:v.revision}:{}),fields}});}
class Memory {value:string;fail=false;constructor(s:DemoState){this.value=JSON.stringify(s);}getItem(){return this.value;}setItem(_key:string,value:string){if(this.fail)throw Error('Storage blocked');this.value=value;}}

test('D09 reads have no business side effects; first registration atomically creates case and replays after refresh',async()=>{
  const f=fixture(),memory=new Memory(f.s),store=new DemoStore(memory),before=memory.value;
  const read=await readRegistrationScreen(store,f.bookingId,options());assert.ok(read.ok);assert.equal(read.value.detail,null);
  assert.equal(memory.value,before);assert.equal(registrationState(store.getSnapshot().data).cases.length,0);
  const r=request(f.s,f.bookingId,{kind:'registration',input:{expectedCaseRevision:0,evidenceFingerprint:reviewRegistrationEvidence(f.s,f.bookingId,NOW).fingerprint,appointmentChoice:null,fields:{confirmed:true}}});
  const saved=await registrationMutation(store,r,options());assert.ok(saved.ok,saved.ok?'':saved.message);
  const persisted=JSON.parse(memory.value),reloaded=new DemoStore(memory);assert.deepEqual(JSON.parse(memory.value),persisted);
  const snapshot=memory.value,again=await registrationMutation(reloaded,r,options());assert.deepEqual(again,saved);assert.equal(memory.value,snapshot);
  assert.equal(registrationState(store.getSnapshot().data).cases.length,1);assert.equal(registrationState(store.getSnapshot().data).registrations.length,1);
});
test('full durable registration, summary, handover and owning acknowledgement preserve earlier commercial evidence',()=>{
  const f=fixture(),before=structuredClone({purchases:f.s.purchases,documents:f.s.documents,finance:f.s.finance,bank:f.s.bankLoans,collections:f.s.collections,catalog:f.s.catalog});
  act(f,{kind:'begin',fields:{}});act(f,{kind:'note',fields:{text:'PRIVATE PREPARATION NOTE'}});register(f);summary(f,'generate');summary(f,'save',{publicNote:'Visible handover note'});const shared=summary(f,'share');
  let d=registrationState(f.s);const c=d.cases[0],terms=reviewStaffHandover(f.s,d.registrations,d.summaries,d.completions,{caseId:c.id,bookingId:f.bookingId,revision:c.revision},NOW).terms;
  const completed=act(f,{kind:'handover',input:{action:'record-handover',...terms,fields:{confirmed:true}}});
  f.s=setDemoMode(f.s,'customer');d=registrationState(f.s);const h=d.completions.handovers[0];
  const acknowledged=act(f,{kind:'acknowledge',input:{action:'acknowledge-handover',caseId:h.caseId,bookingId:h.bookingId,handoverId:h.id,handoverFingerprint:h.integrity,summaryId:h.summary.id,summaryFingerprint:h.summary.contentFingerprint,fields:{confirmed:true}}});
  const publicView=registrationScreen(f.s,f.bookingId,NOW),serial=JSON.stringify(publicView);
  assert.equal(publicView.detail?.completion.acknowledgementStatus,'Acknowledged by customer');assert.ok(!serial.includes('PRIVATE'));assert.ok(!serial.includes('preparation-started'));assert.equal(publicView.staff,null);
  assert.deepEqual({purchases:f.s.purchases,documents:f.s.documents,finance:f.s.finance,bank:f.s.bankLoans,collections:f.s.collections,catalog:f.s.catalog},before);
  const replay=applyRegistration(f.s,acknowledged,'2030-01-01T00:00:00.000Z');assert.ok(replay.result.ok);assert.equal(replay.state,f.s);
  f.s=setDemoMode(f.s,'documents');for(const r of [shared,completed]){const p=applyRegistration(f.s,{...r,contextEpoch:f.s.workspace.context.epoch},NOW);assert.ok(p.result.ok);assert.equal(p.state,f.s);}
  assert.deepEqual(readState(JSON.stringify(f.s)).registration,f.s.registration);
});
test('failure consumes only D09 scenario and retains first-action absence; retry saves once',()=>{
  const f=fixture();f.s.registration!.nextAction='failure';f.s.documents.nextAction='failure';f.s.nextPayment='failure';
  const r=request(f.s,f.bookingId,{kind:'appointment',input:{action:'schedule',fields:{dateTime:'2026-11-25T10:00',venue:'Fictional venue',privateNote:'PRIVATE'}}});
  const failed=applyRegistration(f.s,r,NOW);assert.equal(failed.result.ok,false);assert.equal(registrationState(failed.state).cases.length,0);assert.equal(registrationState(failed.state).appointments.length,0);assert.equal(registrationState(failed.state).operations.length,1);assert.equal(registrationState(failed.state).operations[0].status,'Failed');assert.equal(failed.state.documents.nextAction,'failure');assert.equal(failed.state.nextPayment,'failure');
  assert.deepEqual(applyRegistration(failed.state,r,NOW).result,failed.result);
  const retried={...r,requestId:createRequestId()},retry=applyRegistration(failed.state,retried,NOW);assert.ok(retry.result.ok);assert.equal(registrationState(retry.state).appointments.length,1);assert.equal(registrationState(retry.state).notes.length,1);
  assert.equal(applyRegistration(retry.state,retried,NOW).state,retry.state);
});
test('invalid, stale and changed-payload operations consume no scenario and no partial appointments',()=>{
  const f=fixture();act(f,{kind:'begin',fields:{}});
  const r=request(f.s,f.bookingId,{kind:'begin',fields:{}});act(f,{kind:'appointment',input:{action:'schedule',fields:{dateTime:'2026-11-25T10:00',venue:'Demo'}}});
  f.s.registration!.nextAction='failure';assert.equal(applyRegistration(f.s,r,NOW).state,f.s);
  f.s.registration!.nextAction='success';const saved=act(f,{kind:'note',fields:{text:'Original'}});f.s.registration!.nextAction='failure';
  const conflict=applyRegistration(f.s,{...saved,command:{kind:'note',fields:{text:'Changed'}}},NOW);assert.equal(conflict.result.ok,false);assert.equal(conflict.state,f.s);
});
test('registration and explicit appointment cancellation commit together; failure changes neither',()=>{
  const f=fixture();act(f,{kind:'appointment',input:{action:'schedule',fields:{dateTime:'2026-11-25T10:00',venue:'Demo'}}});const d=registrationState(f.s),a=d.appointments[0];
  const r=request(f.s,f.bookingId,{kind:'registration',input:{expectedCaseRevision:d.cases[0].revision,evidenceFingerprint:reviewRegistrationEvidence(f.s,f.bookingId,NOW).fingerprint,appointmentChoice:{kind:'cancel',appointmentId:a.id,expectedRevision:a.revision,reason:'Unused demo slot'},fields:{confirmed:true}}});
  f.s.registration!.nextAction='failure';const failed=applyRegistration(f.s,r,NOW);assert.equal(failed.result.ok,false);assert.equal(failed.state.registration!.appointments[0].status,'Planned');assert.equal(failed.state.registration!.registrations.length,0);
  const saved=applyRegistration(failed.state,{...r,requestId:createRequestId()},NOW);assert.ok(saved.result.ok);assert.equal(saved.state.registration!.appointments[0].status,'Cancelled');assert.equal(saved.state.registration!.registrations.length,1);
});
test('storage failure cannot publish optimistic success or consume scenario; same identity retries',async()=>{
  const f=fixture(),memory=new Memory(f.s),store=new DemoStore(memory),r=request(f.s,f.bookingId,{kind:'begin',fields:{}}),before=memory.value;
  memory.fail=true;const failed=await registrationMutation(store,r,options());assert.equal(failed.ok,false);assert.equal(memory.value,before);assert.equal(registrationState(store.getSnapshot().data).cases.length,0);
  memory.fail=false;assert.ok((await registrationMutation(store,r,options())).ok);assert.equal(registrationState(store.getSnapshot().data).cases.length,1);
});
test('read/print ownership and parent checks exclude staff-only content and other staff access',async()=>{
  const f=fixture();register(f);summary(f,'generate');const d=registrationState(f.s),q=d.summaries.versions[0],c=d.cases[0];
  f.s=setDemoMode(f.s,'customer');let store=new DemoStore(new Memory(f.s));assert.equal((await readHandoverSummary(store,f.bookingId,c.id,q.id,options())).ok,false);
  f.s=setDemoMode(f.s,'documents');summary(f,'share');f.s=setDemoMode(f.s,'customer');store=new DemoStore(new Memory(f.s));assert.ok((await readHandoverSummary(store,f.bookingId,c.id,q.id,options())).ok);assert.equal((await readHandoverSummary(store,f.bookingId,'wrong-case',q.id,options())).ok,false);
  f.s.profileId='meera';store=new DemoStore(new Memory(f.s));assert.equal((await readRegistrationScreen(store,f.bookingId,options())).ok,false);
  f.s=setDemoMode(f.s,'finance');store=new DemoStore(new Memory(f.s));assert.equal((await readRegistrationList(store,options())).ok,false);assert.equal((await readRegistrationScreen(store,f.bookingId,options())).ok,false);
  assert.equal(withoutPrivateSales(f.s).registration,undefined);
});
test('migration adds only empty collections, preserves D08 and unknown fields, and is repeatable',()=>{
  const f=fixture();delete f.s.registration;const raw={...f.s,compatibleFuture:{keep:'original'}};const once=readState(JSON.stringify(raw)),twice=readState(JSON.stringify(once));
  assert.deepEqual(twice,once);assert.equal(once.registration!.cases.length,0);const {registration,...rest}=once;assert.ok(registration);assert.deepEqual(rest,raw);
  assert.throws(()=>readState(JSON.stringify({...raw,registration:{version:99}})));assert.equal(newState().registration!.cases.length,0);
});
test('away-and-back switches and reset invalidate delayed requests and stale read responses',async()=>{
  for(const reset of [false,true]){
    const f=fixture(),store=new DemoStore(new Memory(f.s));let release!:()=>void;const delay=()=>new Promise<void>(resolve=>{release=resolve;});
    const pending=registrationMutation(store,request(f.s,f.bookingId,{kind:'begin',fields:{}}),{signal:new AbortController().signal,delay,now:()=>NOW});
    if(reset)store.reset();else store.update(s=>setDemoMode(setDemoMode(s,'customer'),'documents'));
    release();assert.equal((await pending).ok,false);assert.equal(registrationState(store.getSnapshot().data).cases.length,0);
  }
});
test('unrelated private notes do not invalidate the reviewed registration evidence or material case revision',()=>{
  const f=fixture();act(f,{kind:'begin',fields:{}});const d=registrationState(f.s);
  const r=request(f.s,f.bookingId,{kind:'registration',input:{expectedCaseRevision:d.cases[0].revision,evidenceFingerprint:reviewRegistrationEvidence(f.s,f.bookingId,NOW).fingerprint,appointmentChoice:null,fields:{confirmed:true}}});
  act(f,{kind:'note',fields:{text:'Unrelated private note'}});assert.ok(applyRegistration(f.s,r,NOW).result.ok);
});
test('orphan coordination evidence is retained and blocks implicit parent repair',()=>{
  const f=fixture();register(f);f.s.registration!.cases=[];
  const before=JSON.stringify(f.s);
  assert.throws(()=>registrationScreen(f.s,f.bookingId,NOW),/missing or inconsistent/);
  const result=applyRegistration(f.s,request(f.s,f.bookingId,{kind:'begin',fields:{}}),NOW);
  assert.equal(result.result.ok,false);assert.equal(JSON.stringify(result.state),before);
});
