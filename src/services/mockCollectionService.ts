import { hasStaffMode } from '../domain/staffAccess.ts';
import { BRAND } from '../config/brand.ts';
import type { DemoState } from '../domain/types.ts';
import type { CollectionResult, InstalmentIntent, InstalmentRequest } from '../domain/collectionTypes.ts';
import { applyInstalment, clearRecovery, CollectionError, collectionAccess, collectionError, collectionProjection, collections, lookupOutcome, paymentPreview, receiptProjection, rememberPayment } from '../domain/collections.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { runMockRequest } from './mockRuntime.ts';
import type { MockOptions } from './mockRuntime.ts';

const uncertain=():CollectionResult<never>=>({ok:false,code:'uncertain',message:'Result not confirmed — check this attempt. Browser storage could not establish a durable outcome. Do not start a new payment for this purchase.'});
async function read<T>(store:DemoStore,o:MockOptions,select:(s:DemoState)=>T):Promise<CollectionResult<T>> {
  const start=store.getSnapshot().data;
  try{return await runMockRequest(store,o,()=>{const fresh=store.refresh();if(fresh.error)return uncertain();if(fresh.data.generation!==start.generation||fresh.data.workspace.context.epoch!==start.workspace.context.epoch)return {ok:false,code:'cancelled',message:'The active profile or demo changed.'};try{return {ok:true,value:structuredClone(select(fresh.data))};}catch(e){return collectionError(e);}},{generation:start.generation,profileId:start.profileId,contextEpoch:start.workspace.context.epoch});}catch{return {ok:false,code:'cancelled',message:'Loading was cancelled because the active profile changed.'};}
}
export const readCollectionsList=(store:DemoStore,o:MockOptions)=>read(store,o,s=>{if(!hasStaffMode(s,'finance'))throw new CollectionError('permission','Finance Team mode is required.');return s.purchases.map(p=>collectionProjection(s,p.id,o.now?.()));});
export const readCollection=(store:DemoStore,id:string,o:MockOptions)=>read(store,o,s=>{collectionAccess(s,id);return collectionProjection(s,id,o.now?.());});
export const previewInstalment=(store:DemoStore,id:string,o:MockOptions)=>read(store,o,s=>paymentPreview(s,id,o.now?.()));
export const readInstalmentReceipt=(store:DemoStore,bookingId:string,receiptId:string,o:MockOptions)=>read(store,o,s=>receiptProjection(s,bookingId,receiptId));
/** Explicit owner-only recovery endpoint; ordinary financial projections contain no recovery payload. */
export const readRecovery=(store:DemoStore,id:string,o:MockOptions)=>read(store,o,s=>{collectionAccess(s,id,true);const handles=collections(s).recovery.filter(i=>i.bookingId===id);if(handles.length>1)throw Error('Conflicting recovery handles need review.');const intent=handles[0];return intent?{intent,outcome:lookupOutcome(s,intent)}:null;});
export const readInstalmentOutcome=(store:DemoStore,i:InstalmentIntent,o:MockOptions)=>read(store,o,s=>lookupOutcome(s,i));
export function dismissRecovery(store:DemoStore,r:InstalmentRequest):CollectionResult<null>{try{let rejected:CollectionResult<null>|null=null;store.update(s=>{try{return clearRecovery(s,r);}catch(e){rejected=collectionError(e);return s;}});return rejected??{ok:true,value:null};}catch{return uncertain();}}
/** Invoke with the current epoch, while preserving the original business payload on recovery. */
export async function confirmInstalment(store:DemoStore,request:InstalmentRequest,o:MockOptions){
  const r=structuredClone(request);
  try {let rejected:CollectionResult<never>|null=null;store.update(s=>{try{return rememberPayment(s,r,o.now?.());}catch(e){rejected=collectionError(e);return s;}});if(rejected)return rejected;}
  catch{return uncertain();}
  try{return await runMockRequest(store,o,async signal=>{
    const commit=()=>{if(signal.aborted)return {ok:false as const,code:'cancelled' as const,message:'Payment invocation cancelled. Check the saved attempt.'};let outcome:ReturnType<typeof applyInstalment>['result']=uncertain();store.update(s=>{const next=applyInstalment(s,r,o.now?.());outcome=next.result;return next.state;});return outcome;};
    return typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request(BRAND.storageKey,{signal},commit):commit();
  },{generation:r.intent.generation,profileId:r.intent.customerId,contextEpoch:r.contextEpoch});}
  catch(e){return e instanceof DOMException&&e.name==='AbortError'?{ok:false as const,code:'cancelled' as const,message:'Payment invocation cancelled by profile/reset change. Check this attempt when returning.'}:uncertain();}
}
/** Direct relationship-checked child reads, including same-owner cross-purchase rejection. */
export const readCollectionRecord=(store:DemoStore,bookingId:string,kind:'attempt'|'payment'|'allocation',id:string,scheduleId:string,rowId:string,o:MockOptions)=>read(store,o,s=>{
  collectionAccess(s,bookingId);const v=collectionProjection(s,bookingId,o.now?.());if(v.issue)throw Error(v.issue);const d=collections(s);
  if(kind==='attempt'){const a=d.attempts.find(a=>a.intent.requestId===id&&a.intent.bookingId===bookingId&&a.intent.scheduleId===scheduleId&&a.intent.rowId===rowId);if(!a)throw Error('Attempt relationship does not match.');return v.attempts.find(x=>x.requestId===id)!;}
  if(kind==='payment'){const p=d.payments.find(p=>p.id===id&&p.bookingId===bookingId&&p.scheduleId===scheduleId&&p.rowId===rowId);if(!p)throw Error('Payment relationship does not match.');return {id:p.id,bookingId:p.bookingId,scheduleId:p.scheduleId,rowId:p.rowId,amount:p.amount,currency:p.currency,at:p.at,type:p.type};}
  const a=d.allocations.find(a=>a.id===id&&a.bookingId===bookingId&&a.scheduleId===scheduleId&&a.rowId===rowId);if(!a)throw Error('Allocation relationship does not match.');return {id:a.id,paymentId:a.paymentId,bookingId:a.bookingId,scheduleId:a.scheduleId,rowId:a.rowId,amount:a.amount};
});
