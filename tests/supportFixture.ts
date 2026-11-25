import assert from 'node:assert/strict';
import { newState, confirmBooking } from '../src/domain/booking.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { reviewedPlan } from './planFixture.ts';
import { supportActor, supportState } from '../src/domain/supportState.ts';
import { applySupport } from '../src/domain/supportMutations.ts';
import type { DemoState, DemoMode } from '../src/domain/types.ts';
import type { SupportAction, SupportTarget, SupportExpected, SupportInvocation } from '../src/domain/supportTypes.ts';
export const NOW='2030-01-10T06:00:00.000Z';
export function book(s:DemoState=newState(),plotId='RO-012'){
  s=setDemoMode(s,'customer');const p=s.catalog.plots.find(p=>p.id===plotId)!;
  const out=confirmBooking(s,{requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,profileId:s.profileId,customer:s.profiles.find(p=>p.id===s.profileId)!,ventureId:p.ventureId,plotId,funding:'self',bank:'Demo Bank A',quote:quoteFor(p,s),paymentPlan:reviewedPlan(s,plotId,NOW)},NOW);
  assert.ok(out.purchase,out.error);return out.state;
}
export function intent(s:DemoState,action:SupportAction,target:SupportTarget,expected:SupportExpected={},fields:Record<string,unknown>={}):SupportInvocation{const a=supportActor(s);return {operationId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:a.id,role:a.role,action,target,expected,fields};}
export function harness(initial=book()){
  let state=initial;
  const h={get s(){return state;},set s(v:DemoState){state=v;},mode(m:DemoMode){state=setDemoMode(state,m);},run(r:SupportInvocation,at=NOW){const out=applySupport(state,r,at);state=out.state;return out.result;},ok(r:SupportInvocation,at=NOW){const result=h.run(r,at);assert.ok(result.ok,JSON.stringify(result));return result.value;},
    create(bookingId=state.purchases[0].id,fields:Record<string,unknown>={}){h.mode('customer');const c=supportState(state).categories[0];const r=intent(state,'request-create',{bookingId,categoryId:c.id},{categoryRevision:c.revision},{subject:'Fictional question',description:'Please explain the demo process.',...fields});return {r,out:h.ok(r)};},
    act(action:SupportAction,requestId:string,body='Public demo response'){const q=supportState(state).requests.find(q=>q.id===requestId)!;return intent(state,action,{bookingId:q.bookingId,requestId},action==='note'?{}:{publicRevision:q.publicRevision,...(['close','reopen'].includes(action)?{resolutionId:q.currentResolutionId}:{})},['start','close'].includes(action)?{}:{body});},
    update(ventureId='grove'){h.mode('support');return h.ok(intent(state,'update-create',{ventureId},{},{title:'Fictional venture information',body:'Demo update only.',targetDate:'2020-02-29',correctionReason:''}));},
    version(action:SupportAction,familyId:string,fields:Record<string,unknown>={}){const f=supportState(state).families.find(f=>f.id===familyId)!,v=supportState(state).versions.find(v=>v.id===f.draftId);return intent(state,action,{familyId,ventureId:f.ventureId,...(action==='update-correct'?{}:{versionId:v!.id})},{familyRevision:f.revision,...(action==='update-correct'?{}:{versionRevision:v!.revision})},fields);}
  };return h;
}
export function earlier(s:DemoState){return structuredClone({catalog:s.catalog,purchases:s.purchases,attempts:s.attempts,sales:s.sales,finance:s.finance,documents:s.documents,collections:s.collections,bankLoans:s.bankLoans,registration:s.registration,workspace:{...s.workspace,context:undefined},profiles:s.profiles,nextPayment:s.nextPayment});}
export function business(s:DemoState){const d=supportState(s);return {...d,nextAction:undefined,operations:undefined,recovery:undefined};}
export class Memory{raw:string;fail=false;constructor(s:DemoState){this.raw=JSON.stringify(s);}getItem(){return this.raw;}setItem(_k:string,v:string){if(this.fail)throw Error('Controlled storage unavailable');this.raw=v;}}
