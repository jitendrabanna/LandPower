import { hasStaffMode } from '../domain/staffAccess.ts';
import { BRAND } from '../config/brand.ts';
import { withoutPrivateSales } from '../domain/sales.ts';
import { applyMarketing } from '../domain/marketing.ts';
import type { Campaign, DemoState, MarketingRequest, MarketingResult } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { runMockRequest } from './mockRuntime.ts';
import type { MockOptions } from './mockRuntime.ts';

export async function readMarketingData(store:DemoStore,options:MockOptions):Promise<MarketingResult<DemoState>> {
  const start=store.getSnapshot().data;
  if(!hasStaffMode(start,'marketing'))return {ok:false,code:'permission',message:'Marketing Team mode is required.'};
  try {return await runMockRequest(store,options,()=>{
    const latest=store.refresh();
    if(latest.error)return {ok:false as const,code:'storage' as const,message:'Saved data could not be read. Existing data is retained.'};
    if(latest.data.generation!==start.generation||latest.data.workspace.context.epoch!==start.workspace.context.epoch||!hasStaffMode(latest.data,'marketing')||latest.data.profileId!==start.profileId)return {ok:false as const,code:'cancelled' as const,message:'The demo context changed. Reopen Campaigns.'};
    return {ok:true as const,value:withoutPrivateSales(latest.data)};
  },{generation:start.generation,profileId:start.profileId,contextEpoch:start.workspace.context.epoch});}catch{return {ok:false,code:'cancelled',message:'Loading was cancelled. Reopen Campaigns.'};}
}
export async function saveMarketing(store:DemoStore,request:MarketingRequest,options:MockOptions):Promise<MarketingResult<Campaign>> {
  if(store.remote)return store.remote.call('marketing',request,options.signal);
  const submitted=structuredClone(request),start=store.getSnapshot().data;
  if(!hasStaffMode(start,'marketing'))return {ok:false,code:'permission',message:'Marketing Team mode is required. Nothing was saved.'};
  try {return await runMockRequest(store,options,async signal=>{
    const commit=():MarketingResult<Campaign>=>{
      if(signal.aborted)return {ok:false,code:'cancelled',message:'The action was cancelled.'};
      let outcome:MarketingResult<Campaign>={ok:false,code:'storage',message:'Changes could not be saved. Your draft is retained.'};
      store.update(current=>{
        if(current.profileId!==start.profileId){outcome={ok:false,code:'cancelled',message:'The customer context changed. Nothing was saved.'};return current;}
        const result=applyMarketing(current,submitted,options.now?.());outcome=result.result;return result.state;
      });return outcome;
    };
    return typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request(BRAND.storageKey,{signal},commit):commit();
  },{generation:submitted.generation,profileId:start.profileId,contextEpoch:submitted.contextEpoch});}
  catch(error){return error instanceof DOMException&&error.name==='AbortError'?{ok:false,code:'cancelled',message:'Role or demo context changed. Nothing was saved.'}:{ok:false,code:'storage',message:'Your browser could not save this action. Your draft is retained; restore storage access and retry.'};}
}
