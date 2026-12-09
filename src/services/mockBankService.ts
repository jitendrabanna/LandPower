import { BRAND } from '../config/brand.ts';
import type { DemoState } from '../domain/types.ts';
import type { BankIntent, BankRequest, BankResult, ReferralOrigin } from '../domain/bankTypes.ts';
import { applyBank, bankOutcome, clearBankRecovery, rememberBankRequest } from '../domain/bank.ts';
import { bankActor, bankFailure, bankState } from '../domain/bankShared.ts';
import { referralAccess, sourceAccess, sourceAliases } from '../domain/bankAccess.ts';
import { bankDetail, bankList, bankSampleChoices, bankSamplePreview, bankSources } from '../domain/bankViews.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { runMockRequest } from './mockRuntime.ts';
import type { MockOptions } from './mockRuntime.ts';

const uncertain=():BankResult<never>=>({ok:false,code:'uncertain',message:'Result not confirmed. Check this attempt before another send. No external bank transmission occurs independently of this local save.'});
async function read<T>(store:DemoStore,o:MockOptions,select:(s:DemoState)=>T,remote?:{action:string;args:unknown}):Promise<BankResult<T>>{if(store.remote&&remote){try{return {ok:true,value:await store.remote.read<T>(remote.action,remote.args,o.signal)};}catch(e){return bankFailure(e);}}const start=store.getSnapshot().data;try{return await runMockRequest(store,o,()=>{const fresh=store.refresh();if(fresh.error)return uncertain();if(fresh.data.generation!==start.generation||fresh.data.workspace.context.epoch!==start.workspace.context.epoch)return {ok:false,code:'cancelled',message:'The profile or demo changed.'};try{return {ok:true,value:structuredClone(select(fresh.data))};}catch(e){return bankFailure(e);}},{generation:start.generation,profileId:start.profileId,contextEpoch:start.workspace.context.epoch});}catch{return {ok:false,code:'cancelled',message:'Loading cancelled by profile/reset change.'};}}
export const readBankList=(store:DemoStore,o:MockOptions)=>read(store,o,s=>bankList(s),{action:'bank-list',args:{}});
export const readBankSourceReferrals=(store:DemoStore,origin:ReferralOrigin,o:MockOptions)=>read(store,o,s=>{sourceAccess(s,origin);const aliases=sourceAliases(s,origin);return bankList(s).filter(r=>aliases.has(r.origin.kind+':'+r.origin.id));},{action:'bank-source-referrals',args:{origin}});
export const readBankSources=(store:DemoStore,o:MockOptions)=>read(store,o,s=>bankSources(s),{action:'bank-sources',args:{}});
export const readBankReferral=(store:DemoStore,id:string,o:MockOptions)=>read(store,o,s=>bankDetail(s,id),{action:'bank-detail',args:{id}});
export const readBankSamples=(store:DemoStore,id:string,response:boolean,o:MockOptions)=>read(store,o,s=>bankSampleChoices(s,id,response),{action:'bank-samples',args:{id,response}});
export const previewBankSample=(store:DemoStore,id:string,versionId:string,key:string,o:MockOptions)=>read(store,o,s=>bankSamplePreview(s,id,versionId,key),{action:'bank-preview',args:{id,versionId,key}});
export const readBankOutcome=(store:DemoStore,i:BankIntent,o:MockOptions)=>read(store,o,s=>bankOutcome(s,i),{action:'bank-outcome',args:{intent:i}});
/** Owner/actor-scoped recovery is separate from normal case projections. */
export const readBankRecovery=(store:DemoStore,id:string,o:MockOptions)=>read(store,o,s=>{referralAccess(s,id);return bankState(s).recovery.filter(i=>i.referralId===id&&i.actorId===bankActor(s)).map(intent=>({intent,outcome:bankOutcome(s,intent)}));},{action:'bank-recovery',args:{id}});
export function dismissBankRecovery(store:DemoStore,q:BankRequest):BankResult<null>{try{if(store.remote)return bankOutcome(store.getSnapshot().data,q.intent)||store.remote.confirmed(q)?{ok:true,value:null}:uncertain();let error:BankResult<never>|null=null;store.update(s=>{try{return clearBankRecovery(s,q);}catch(e){error=bankFailure(e);return s;}});return error??{ok:true,value:null};}catch{return uncertain();}}
export async function mutateBank(store:DemoStore,request:BankRequest,o:MockOptions){
  if(store.remote)return store.remote.call<ReturnType<typeof applyBank>['result']>('bank',request,o.signal);const q=structuredClone(request),start=store.getSnapshot().data;
  try{let rejected:BankResult<never>|null=null;store.update(s=>{try{return rememberBankRequest(s,q,o.now?.());}catch(e){rejected=bankFailure(e);return s;}});if(rejected)return rejected;}catch{return uncertain();}
  try{return await runMockRequest(store,o,async signal=>{const commit=()=>{if(signal.aborted)return {ok:false as const,code:'cancelled' as const,message:'Invocation cancelled. Resolve any saved request when returning.'};let result:ReturnType<typeof applyBank>['result']=uncertain();store.update(s=>{const out=applyBank(s,q,o.now?.());result=out.result;return out.state;});return result;};return typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request(BRAND.storageKey,{signal},commit):commit();},{generation:q.intent.generation,profileId:start.profileId,contextEpoch:q.contextEpoch});}
  catch(e){return e instanceof DOMException&&e.name==='AbortError'?{ok:false as const,code:'cancelled' as const,message:'Invocation cancelled by profile/reset change. Its original target is unchanged.'}:uncertain();}
}
