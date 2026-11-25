import test from 'node:test';
import assert from 'node:assert/strict';
import { handoverFixture } from './handoverFixture.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { newState } from '../src/domain/booking.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import type { DemoMode, DemoState } from '../src/domain/types.ts';
import type { RegistrationCommand, RegistrationRequest } from '../src/domain/registrationState.ts';
import { applyRegistration } from '../src/domain/registrationMutations.ts';
import { registrationState } from '../src/domain/registrationState.ts';
import { reviewRegistrationEvidence } from '../src/domain/registrationEvidence.ts';
import { reviewStaffHandover } from '../src/domain/handoverCompletion.ts';
import { registrationIntent } from '../src/domain/registrationRequests.ts';
import { RegistrationViewGeneration } from '../src/services/registrationView.ts';
import { registrationMutation, registrationScreen, readRegistrationScreen, readHandoverSummary, readRegistrationRecovery, readRegistrationOutcome, dismissRegistrationRecovery } from '../src/services/mockRegistrationService.ts';
import { DemoStore } from '../src/persistence/demoStorage.ts';

const NOW='2026-11-24T12:00:00.000Z', AFTER_SLOT='2026-11-26T12:00:00.000Z';
const options=(at=NOW)=>({signal:new AbortController().signal,delay:async()=>{},now:()=>at});
function request(s:DemoState,id:string,command:RegistrationCommand):RegistrationRequest {
  const c=registrationState(s).cases.find(c=>c.bookingId===id);
  return {requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:s.workspace.context.mode==='documents'?'documentation-team':s.profileId,bookingId:id,caseId:c?.id??null,expectedCaseRevision:c?.revision??null,command};
}
function fixture(){const f=handoverFixture();return {s:f.s,id:f.scope.bookingId};}
type Fixture=ReturnType<typeof fixture>;
function act(f:Fixture,command:RegistrationCommand){const p=applyRegistration(f.s,request(f.s,f.id,command),NOW);assert.ok(p.result.ok,p.result.ok?'':p.result.message);f.s=p.state;}
function register(f:Fixture):RegistrationCommand {
  return {kind:'registration',input:{expectedCaseRevision:registrationState(f.s).cases.find(c=>c.bookingId===f.id)?.revision??0,evidenceFingerprint:reviewRegistrationEvidence(f.s,f.id,NOW).fingerprint,appointmentChoice:null,fields:{confirmed:true}}};
}
function summary(f:Fixture,action:'generate'|'replace'|'save'|'share'|'discard',fields:Record<string,unknown>={}):RegistrationCommand {
  const d=registrationState(f.s),family=d.summaries.families.find(family=>family.bookingId===f.id),v=d.summaries.versions.find(v=>v.id===family?.currentDraftId);
  return {kind:'summary',input:{action,expectedFamilyRevision:family?.revision??null,...(v&&action!=='generate'&&action!=='replace'?{versionId:v.id,expectedVersionRevision:v.revision}:{}),fields}};
}
function handover(f:Fixture):RegistrationCommand {
  const d=registrationState(f.s),c=d.cases.find(c=>c.bookingId===f.id)!;
  return {kind:'handover',input:{action:'record-handover',...reviewStaffHandover(f.s,d.registrations,d.summaries,d.completions,{caseId:c.id,bookingId:f.id,revision:c.revision},NOW).terms,fields:{confirmed:true}}};
}
function acknowledge(f:Fixture):RegistrationCommand {
  const h=registrationState(f.s).completions.handovers.find(h=>h.bookingId===f.id)!;
  return {kind:'acknowledge',input:{action:'acknowledge-handover',caseId:h.caseId,bookingId:f.id,handoverId:h.id,handoverFingerprint:h.integrity,summaryId:h.summary.id,summaryFingerprint:h.summary.contentFingerprint,fields:{confirmed:true}}};
}
const schedule:RegistrationCommand={kind:'appointment',input:{action:'schedule',fields:{dateTime:'2026-11-25T10:00',venue:'Fictional venue',instructions:'Public demo directions',privateNote:'PRIVATE APPOINTMENT NOTE'}}};
function readySummary(f:Fixture){act(f,register(f));act(f,summary(f,'generate'));act(f,summary(f,'share'));}
function failureControls(s:DemoState){
  s.registration!.nextAction='failure';s.nextPayment='failure';s.workspace.nextSave='failure';s.workspace.nextMarketing='failure';s.sales.nextAction='failure';s.finance.nextAction='failure';s.documents.nextAction='failure';s.collections!.nextPayment='failure';s.bankLoans!.nextRequest='failure';s.bankLoans!.nextUpdate={...s.bankLoans!.nextUpdate,kind:'Unavailable'};
}
function otherControls(s:DemoState){return [s.nextPayment,s.workspace.nextSave,s.workspace.nextMarketing,s.sales.nextAction,s.finance.nextAction,s.documents.nextAction,s.collections!.nextPayment,s.bankLoans!.nextRequest,s.bankLoans!.nextUpdate];}
/** Strip only technical D09 metadata; compare every business field and every earlier module. */
function business(s:DemoState){const result=structuredClone(s);result.revision=0;result.registration!.nextAction='success';result.registration!.operations=[];result.registration!.recovery=[];return result;}
class Memory {value:string;writes=0;constructor(s:DemoState){this.value=JSON.stringify(s);}getItem(){return this.value;}setItem(_key:string,value:string){this.value=value;this.writes++;}}
const scenarios:{name:string;prepare:(f:Fixture)=>RegistrationCommand;at?:string}[]=[
  {name:'first preparation',prepare:()=>({kind:'begin',fields:{}})},
  {name:'first private note',prepare:()=>({kind:'note',fields:{text:'PRIVATE new note'}})},
  {name:'first appointment',prepare:()=>schedule},
  ...(['reschedule','cancel','complete'] as const).map(action=>({name:'appointment '+action,at:action==='complete'?AFTER_SLOT:NOW,prepare:(f:Fixture):RegistrationCommand=>{act(f,schedule);const a=f.s.registration!.appointments[0];return {kind:'appointment',input:{action,appointmentId:a.id,expectedRevision:a.revision,fields:action==='reschedule'?{dateTime:'2026-11-27T10:00',venue:'Changed fictional venue',reason:'Customer-visible change'}:action==='cancel'?{reason:'Unused demo slot'}:{occurred:true}}};}})),
  {name:'first registration',prepare:f=>register(f)},
  {name:'registration with appointment resolution',prepare:f=>{act(f,schedule);const a=f.s.registration!.appointments[0],command=register(f);assert.equal(command.kind,'registration');if(command.kind==='registration')command.input.appointmentChoice={kind:'cancel',appointmentId:a.id,expectedRevision:a.revision,reason:'Unused slot'};return command;}},
  {name:'generate summary',prepare:f=>{act(f,register(f));return summary(f,'generate');}},
  {name:'save draft',prepare:f=>{act(f,register(f));act(f,summary(f,'generate'));return summary(f,'save',{publicNote:'Public sample text',location:'Fictional handover office'});}},
  {name:'replacement draft',prepare:f=>{readySummary(f);return summary(f,'replace');}},
  {name:'share replacement and supersede',prepare:f=>{readySummary(f);act(f,summary(f,'replace'));return summary(f,'share');}},
  {name:'discard replacement',prepare:f=>{readySummary(f);act(f,summary(f,'replace'));return summary(f,'discard',{confirmed:true});}},
  {name:'staff handover',prepare:f=>{readySummary(f);return handover(f);}},
  {name:'owner acknowledgement',prepare:f=>{readySummary(f);act(f,handover(f));f.s=setDemoMode(f.s,'customer');return acknowledge(f);}},
];

for(const scenario of scenarios)test('D09 isolated failure/replay/fresh retry: '+scenario.name,async()=>{
  const f=fixture(),command=scenario.prepare(f),at=scenario.at??NOW;failureControls(f.s);
  const memory=new Memory(f.s),store=new DemoStore(memory),before=store.getSnapshot().data,r=request(before,f.id,command),projection=registrationScreen(before,f.id,at),oldOutcomes=before.registration!.operations.length;
  const failed=await registrationMutation(store,r,options(at));assert.ok(!failed.ok&&failed.code==='simulated',JSON.stringify(failed));
  const after=store.getSnapshot().data;assert.equal(after.registration!.nextAction,'success');assert.deepEqual(business(after),business(before));assert.deepEqual(registrationScreen(after,f.id,at),projection);
  assert.deepEqual(otherControls(after),otherControls(before));assert.equal(after.registration!.operations.length,oldOutcomes+1);assert.equal(after.registration!.operations.at(-1)?.status,'Failed');assert.equal(after.registration!.operations.at(-1)?.outcome,undefined);
  const terminal=structuredClone(after),failureWrites=memory.writes;assert.deepEqual(await registrationMutation(store,r,options(at)),failed);assert.deepEqual(store.getSnapshot().data,terminal);assert.equal(memory.writes,failureWrites);
  assert.ok(dismissRegistrationRecovery(store,r).ok);
  const retry=request(store.getSnapshot().data,f.id,command),success=await registrationMutation(store,retry,options(at));assert.ok(success.ok,JSON.stringify(success));
  const committed=store.getSnapshot().data;assert.equal(committed.registration!.operations.length,oldOutcomes+2);assert.equal(committed.workspace.history.length,before.workspace.history.length+1);assert.deepEqual(otherControls(committed),otherControls(before));
  const saved=structuredClone(committed),successWrites=memory.writes;assert.deepEqual(await registrationMutation(store,retry,options(at)),success);assert.deepEqual(store.getSnapshot().data,saved);assert.equal(memory.writes,successWrites);
});

test('reads, summary preview/print and existing-draft return do not consume any scenario',async()=>{
  const f=fixture();readySummary(f);act(f,summary(f,'replace'));failureControls(f.s);
  const store=new DemoStore(new Memory(f.s)),before=store.getSnapshot().data,c=before.registration!.cases[0],q=before.registration!.summaries.versions[0],raw=JSON.stringify(before);
  assert.ok((await readRegistrationScreen(store,f.id,options())).ok);assert.ok((await readHandoverSummary(store,f.id,c.id,q.id,options())).ok);assert.equal(JSON.stringify(store.getSnapshot().data),raw);
  const existing=await registrationMutation(store,request(before,f.id,summary(f,'replace')),options());assert.ok(existing.ok&&existing.value.unchanged);assert.deepEqual(business(store.getSnapshot().data),business(before));assert.equal(store.getSnapshot().data.registration!.nextAction,'failure');
});

test('validation, stale editor and wrong child reject before any failure consumption',async()=>{
  const f=fixture();act(f,schedule);failureControls(f.s);const store=new DemoStore(new Memory(f.s)),before=store.getSnapshot().data;
  const invalid=request(before,f.id,{kind:'appointment',input:{action:'schedule',fields:{dateTime:'invalid',venue:''}}});
  const stale={...request(before,f.id,{kind:'begin',fields:{}}),expectedCaseRevision:99};
  const wrong=request(before,f.id,{kind:'appointment',input:{action:'cancel',appointmentId:'wrong-child',expectedRevision:1,fields:{reason:'No'}}});
  for(const r of [invalid,stale,wrong]){const result=await registrationMutation(store,r,options());assert.equal(result.ok,false);assert.deepEqual(store.getSnapshot().data,before);}
});

test('direct services deny other staff, another customer and staff acknowledgement without consuming controls',async()=>{
  const f=fixture();readySummary(f);act(f,handover(f));
  for(const mode of ['staff','marketing','sales','finance','customer'] as DemoMode[]){
    const s=setDemoMode(structuredClone(f.s),mode);if(mode==='customer')s.profileId='meera';failureControls(s);const store=new DemoStore(new Memory(s)),before=store.getSnapshot().data;
    assert.equal((await registrationMutation(store,request(before,f.id,{kind:'note',fields:{text:'Forbidden'}}),options())).ok,false);
    assert.equal((await readRegistrationScreen(store,f.id,options())).ok,false);assert.deepEqual(store.getSnapshot().data,before);
  }
  failureControls(f.s);const store=new DemoStore(new Memory(f.s)),before=store.getSnapshot().data;
  assert.equal((await registrationMutation(store,request(before,f.id,acknowledge(f)),options())).ok,false);assert.deepEqual(store.getSnapshot().data,before);
});

test('case view A to B to A cancels old reads/writes and old results cannot render after reopening',async()=>{
  const f=fixture(),other=handoverFixture('B-02',f.s),store=new DemoStore(new Memory(other.s));let finishWrite!:()=>void,finishRead!:()=>void;
  const aView=new RegistrationViewGeneration(),a=aView.capture(),oldRead=aView.capture(),r=request(store.getSnapshot().data,f.id,{kind:'begin',fields:{}});
  const pending=registrationMutation(store,r,{...options(),signal:a.signal,delay:()=>new Promise<void>(resolve=>{finishWrite=resolve;})});
  const reading=readRegistrationScreen(store,f.id,{...options(),signal:oldRead.signal,delay:()=>new Promise<void>(resolve=>{finishRead=resolve;})});
  aView.invalidate();const bView=new RegistrationViewGeneration(),b=bView.capture();assert.ok((await readRegistrationScreen(store,other.scope.bookingId,{...options(),signal:b.signal})).ok);
  bView.invalidate();const reopened=aView.capture();assert.equal(a.current(),false);assert.equal(oldRead.current(),false);assert.equal(b.current(),false);assert.equal(reopened.current(),true);
  finishWrite();finishRead();assert.equal((await pending).ok,false);assert.equal((await reading).ok,false);assert.equal(store.getSnapshot().data.registration!.cases.length,0);assert.equal(store.getSnapshot().data.registration!.operations.length,0);
  const recovered=await readRegistrationRecovery(store,f.id,{...options(),signal:reopened.signal});assert.ok(recovered.ok&&recovered.value&&recovered.value.result===null);
  assert.ok((await registrationMutation(store,{...recovered.value.intent,contextEpoch:store.getSnapshot().data.workspace.context.epoch},{...options(),signal:reopened.signal})).ok);
  assert.equal(store.getSnapshot().data.registration!.cases.length,1);assert.equal(store.getSnapshot().data.registration!.cases[0].bookingId,f.id);
});

test('late response after durable commit is suppressed but the original result recovers in the fresh view',async()=>{
  const f=fixture(),store=new DemoStore(new Memory(f.s)),view=new RegistrationViewGeneration(),invocation=view.capture(),r=request(f.s,f.id,{kind:'begin',fields:{}});
  const saved=await registrationMutation(store,r,{...options(),signal:invocation.signal});assert.ok(saved.ok);
  invocation.finish();view.invalidate();assert.equal(invocation.current(),false);
  const fresh=view.capture(),outcome=await readRegistrationOutcome(store,registrationIntent(r),{...options(),signal:fresh.signal});assert.ok(outcome.ok);assert.deepEqual(outcome.value,saved);assert.equal(store.getSnapshot().data.registration!.cases.length,1);
});

test('every away-and-back role or customer switch invalidates pending service responses and writes',async()=>{
  for(const customerSwitch of [false,true]){
    const f=fixture(),store=new DemoStore(new Memory(f.s));let release!:()=>void,readRelease!:()=>void;
    const before=store.getSnapshot().data,r=request(before,f.id,{kind:'begin',fields:{}});
    const p=registrationMutation(store,r,{...options(),delay:()=>new Promise<void>(resolve=>{release=resolve;})});
    const read=readRegistrationScreen(store,f.id,{...options(),delay:()=>new Promise<void>(resolve=>{readRelease=resolve;})});
    if(customerSwitch)store.update(s=>({...s,profileId:'meera',workspace:{...s.workspace,context:{...s.workspace.context,epoch:s.workspace.context.epoch+1}}}));
    else store.update(s=>setDemoMode(s,'finance'));
    if(customerSwitch)store.update(s=>({...s,profileId:'aarav',workspace:{...s.workspace,context:{...s.workspace.context,epoch:s.workspace.context.epoch+1}}}));
    else store.update(s=>setDemoMode(s,'documents'));
    assert.equal(store.getSnapshot().data.workspace.context.epoch,before.workspace.context.epoch+2);release();readRelease();assert.equal((await p).ok,false);assert.equal((await read).ok,false);assert.equal(store.getSnapshot().data.registration!.cases.length,0);
  }
});

test('reset clears coherent D01-D09 mutable records and every D09 pointer, control, outcome and recovery handle',async()=>{
  const f=fixture();readySummary(f);act(f,handover(f));f.s=setDemoMode(f.s,'customer');act(f,acknowledge(f));f.s=setDemoMode(f.s,'documents');failureControls(f.s);
  const store=new DemoStore(new Memory(f.s)),old=store.getSnapshot().data,originalOutcome=registrationIntent(request(old,f.id,{kind:'note',fields:{text:'Late callback must not restore this'}}));let release!:()=>void;
  const pending=registrationMutation(store,{...originalOutcome,contextEpoch:old.workspace.context.epoch},{...options(),delay:()=>new Promise<void>(resolve=>{release=resolve;})});
  assert.equal(store.getSnapshot().data.registration!.recovery.length,1);store.reset();const reset=store.getSnapshot().data;assert.notEqual(reset.generation,old.generation);assert.deepEqual(reset,newState(reset.generation));
  release();assert.equal((await pending).ok,false);assert.deepEqual(store.getSnapshot().data,reset);
  assert.equal((await readRegistrationOutcome(store,originalOutcome,options())).ok,false);assert.equal((await registrationMutation(store,{...originalOutcome,contextEpoch:reset.workspace.context.epoch},options())).ok,false);assert.deepEqual(store.getSnapshot().data,reset);
});
