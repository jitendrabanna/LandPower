import { hasStaffMode } from '../domain/staffAccess.ts';
import { collectionProjection } from '../domain/collections.ts';
import { BRAND } from '../config/brand.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { runMockRequest } from './mockRuntime.ts';
import type { MockOptions } from './mockRuntime.ts';
import type { FinanceOutcome, FinanceRequest, FinanceResult, FinanceState, PlanVersion, PurchaseScheduleView } from '../domain/financeTypes.ts';
import type { ChangeEntry, DemoState, VentureId } from '../domain/types.ts';
import { applyFinance } from '../domain/finance.ts';
import { activePlans, defaultPlan } from '../domain/paymentPlans.ts';

export async function financeMutation(store:DemoStore,request:FinanceRequest,options:MockOptions):Promise<FinanceResult<FinanceOutcome>> {
  if(store.remote)return store.remote.call('finance',request,options.signal);
  const start=store.getSnapshot().data,submitted=structuredClone(request);
  try{return await runMockRequest(store,options,async signal=>{
    const commit=():FinanceResult<FinanceOutcome>=>{
      if(signal.aborted)return {ok:false,code:'cancelled',message:'The demo context changed.'};
      let outcome:FinanceResult<FinanceOutcome>={ok:false,code:'storage',message:'Nothing was saved.'};
      store.update(current=>{const result=applyFinance(current,submitted,options.now?.());outcome=result.result;return result.state;});return outcome;
    };
    return typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request(BRAND.storageKey,{signal},commit):commit();
  },{generation:submitted.generation,profileId:start.profileId,contextEpoch:start.workspace.context.epoch});}
  catch(error){return error instanceof DOMException&&error.name==='AbortError'?{ok:false,code:'cancelled',message:'Profile or reset context changed. Nothing was saved.'}:{ok:false,code:'storage',message:'Browser storage could not save this action. Your draft is retained; restore storage access and retry.'};}
}
async function read<T>(store:DemoStore,options:MockOptions,select:(s:DemoState)=>FinanceResult<T>):Promise<FinanceResult<T>> {
  const start=store.getSnapshot().data;
  try{return await runMockRequest(store,options,()=>{const latest=store.refresh();if(latest.error)return {ok:false,code:'storage',message:'Saved data could not be read. Original records are retained.'};if(start.generation!==latest.data.generation||start.workspace.context.epoch!==latest.data.workspace.context.epoch||start.profileId!==latest.data.profileId)return {ok:false,code:'cancelled',message:'The demo context changed.'};return select(latest.data);},{generation:start.generation,profileId:start.profileId,contextEpoch:start.workspace.context.epoch});}
  catch{return {ok:false,code:'cancelled',message:'Loading was cancelled because the demo context changed.'};}
}
export interface FinanceData {finance:FinanceState;ventures:{id:VentureId;name:string}[];history:ChangeEntry[]}
export function readFinanceData(store:DemoStore,options:MockOptions):Promise<FinanceResult<FinanceData>> {
  return read(store,options,s=>!hasStaffMode(s,'finance')?{ok:false,code:'permission',message:'Finance Team mode is required.'}:{ok:true,value:structuredClone({finance:s.finance,ventures:s.catalog.ventures.map(v=>({id:v.id,name:v.name})),history:s.workspace.history.filter(h=>h.entity==='plan')})});
}
export function readPlanChoices(store:DemoStore,ventureId:VentureId,options:MockOptions):Promise<FinanceResult<{plans:PlanVersion[];defaultVersionId:string|null}>> {
  return read(store,options,s=>s.workspace.context.mode!=='customer'&&!hasStaffMode(s,'sales')?{ok:false,code:'permission',message:'Customer or Sales access is required.'}:!s.catalog.ventures.some(v=>v.id===ventureId)?{ok:false,code:'validation',message:'Choose an existing venture.'}:{ok:true,value:{plans:structuredClone(activePlans(s,ventureId)),defaultVersionId:defaultPlan(s,ventureId)?.id??null}});
}
export function readPurchaseSchedule(store:DemoStore,bookingId:string,options:MockOptions,scheduleBookingId=bookingId):Promise<FinanceResult<PurchaseScheduleView>> {
  return read(store,options,s=>{
    const p=s.purchases.find(p=>p.id===bookingId&&p.profileId===s.profileId);
    if(s.workspace.context.mode!=='customer'||!p||scheduleBookingId!==bookingId||(p.schedule&&p.schedule.bookingId!==p.id))return {ok:false,code:'permission',message:'This schedule is not available to the selected customer and purchase.'};
    if(!s.attempts.some(a=>a.outcome==='success'&&a.purchaseId===p.id)||!p.events.some(e=>e.kind==='payment-recorded'))return {ok:false,code:'validation',message:'Successful booking payment evidence is unavailable.'};
    try {const projected=collectionProjection(s,p.id,options.now?.());if(projected.issue||!projected.financial)return {ok:false,code:'validation',message:projected.issue};return {ok:true,value:structuredClone(projected.financial)};}catch{return {ok:false,code:'validation',message:'Recorded payment allocations are inconsistent. Saved amounts are retained; due balances cannot be displayed.'};}
  });
}
