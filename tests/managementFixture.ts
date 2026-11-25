
import assert from 'node:assert/strict';
import { newState, confirmBooking } from '../src/domain/booking.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { bookingPlan, planSelection } from '../src/domain/paymentPlans.ts';
import { currentPrice } from '../src/domain/offers.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { applyInstalment, clearRecovery, paymentPreview, rememberPayment } from '../src/domain/collections.ts';
import { applySupport } from '../src/domain/supportMutations.ts';
import { supportState } from '../src/domain/supportState.ts';
import { intent } from './supportFixture.ts';
import { applyBank } from '../src/domain/bank.ts';
import type { DemoState } from '../src/domain/types.ts';
export const CAPTURE='2026-11-24T10:00:00.000Z';
export function bookManagement(s:DemoState,plotId:string,total:number,at:string){
  s=setDemoMode(s,'customer');s.catalog.marketing!.campaigns.forEach(c=>{c.status='Paused';});
  const plot=s.catalog.plots.find(p=>p.id===plotId)!;Object.assign(plot,{initialStatus:'Available',area:1,dimensions:'3 × 3',rate:total,premium:0});
  const r={requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,profileId:s.profileId,customer:s.profiles.find(p=>p.id===s.profileId)!,ventureId:plot.ventureId,plotId,funding:'self' as const,bank:'Demo Bank A' as const,quote:quoteFor(plot,s),paymentPlan:bookingPlan(planSelection(s,plot.ventureId,currentPrice(plot,s)),at)};
  const out=confirmBooking(s,r,at);assert.ok(out.purchase,out.error);return out.state;
}
export function payManagement(s:DemoState,id:string,at:string){
  s=setDemoMode(s,'customer');const request={intent:{...paymentPreview(s,id,at).intent,requestId:createRequestId()},contextEpoch:s.workspace.context.epoch};
  const out=applyInstalment(rememberPayment(s,request,at),request,at);assert.ok(out.result.ok,JSON.stringify(out.result));return clearRecovery(out.state,request);
}
export function numericFixture(){
  let s=newState();s.finance.versions[0].rows=[{id:'one',name:'First',basisPoints:2000,days:0},{id:'two',name:'Second',basisPoints:2000,days:10},{id:'three',name:'Third',basisPoints:3000,days:23},{id:'four',name:'Fourth',basisPoints:3000,days:30}];
  s=bookManagement(s,'B-01',100000000,'2026-11-01T06:00:00.000Z');
  s=bookManagement(s,'B-02',20000000,'2026-10-20T06:00:00.000Z');delete s.purchases[1].schedule;
  s=bookManagement(s,'B-03',30000000,'2026-11-02T06:00:00.000Z');
  s=payManagement(s,s.purchases[0].id,'2026-11-10T06:00:00.000Z');
  s=payManagement(s,s.purchases[2].id,'2026-11-12T06:00:00.000Z');
  s.collections!.allocations=s.collections!.allocations.filter(a=>a.bookingId!==s.purchases[2].id);
  // Deliberate isolated evidence fixtures only; never used by runtime seed/migration.
  s.catalog.plots=s.catalog.plots.filter(p=>['B-01','B-02','B-03','B-04','B-05','B-06','B-07'].includes(p.id));
  for(const [i,status] of ['Available','Booked','Booked','Booked','Available','Held','Restricted'].entries())s.catalog.plots.find(p=>p.id===`B-0${i+1}`)!.initialStatus=status as typeof s.catalog.plots[number]['initialStatus'];
  return s;
}
export function joinedFixture(){let s=numericFixture();const id=s.purchases[0].id;
  for(const c of supportState(s).categories){c.createdAt='2026-10-01T00:00:00.000Z';c.changedAt=c.createdAt;}
  for(const bankId of ['hdfc-demo','idbi-demo']){s=setDemoMode(s,'customer');const out=applyBank(s,{contextEpoch:s.workspace.context.epoch,intent:{requestId:createRequestId(),generation:s.generation,actorId:s.profileId,action:'create',origin:{kind:'booking',id},fields:{bankId,requestedAmount:10000000,note:'Fictional context'}}},CAPTURE);assert.ok(out.result.ok,JSON.stringify(out.result));s=out.state;}
  function action(action:Parameters<typeof intent>[1],requestId:string,body='Fictional response'){
    const r=supportState(s).requests.find(r=>r.id===requestId)!;
    const out=applySupport(s,intent(s,action,{bookingId:id,requestId},{publicRevision:r.publicRevision,...(['close','reopen'].includes(action)?{resolutionId:r.currentResolutionId}:{})},['start','close'].includes(action)?{}:{body}),CAPTURE);assert.ok(out.result.ok,JSON.stringify(out.result));s=out.state;
  }
  for(let i=0;i<3;i++){s=setDemoMode(s,'customer');const c=supportState(s).categories[0];const out=applySupport(s,intent(s,'request-create',{bookingId:id,categoryId:c.id},{categoryRevision:c.revision},{subject:'Fictional question '+i,description:'Sample public question'}),CAPTURE);assert.ok(out.result.ok,JSON.stringify(out.result));s=out.state;const requestId=supportState(s).requests.at(-1)!.id;s=setDemoMode(s,'support');
    if(i===0){action('resolve',requestId);s=setDemoMode(s,'customer');action('reopen',requestId);s=setDemoMode(s,'support');action('resolve',requestId);s=setDemoMode(s,'customer');action('reopen',requestId);}
    if(i>0){action('resolve',requestId);if(i===2){s=setDemoMode(s,'customer');action('close',requestId);}}
  }return s;
}
