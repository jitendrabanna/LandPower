import { saveCustomer } from '../domain/customerDirectory.ts';
import type { CustomerSaveRequest, CustomerSaveResult } from '../domain/customerDirectory.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { runMockRequest } from './mockRuntime.ts';
import type { MockOptions } from './mockRuntime.ts';

export async function saveBookingCustomer(store:DemoStore,request:CustomerSaveRequest,options:MockOptions):Promise<CustomerSaveResult>{
  const r=structuredClone(request);
  return runMockRequest(store,options,signal=>{
    let result:CustomerSaveResult={ok:false,code:'uncertain',message:'Customer save result is not confirmed. Retry the same save to recover it.'};
    try{store.update(s=>{if(signal.aborted)throw new DOMException('Cancelled','AbortError');const out=saveCustomer(s,r,options.now?.()??new Date().toISOString());result=out.result;return out.state;},{requireExisting:true});}
    catch{return {ok:false,code:'uncertain',message:'Customer save result is not confirmed. Check storage and recover the same save before starting another.'};}
    return result;
  },{generation:r.generation,profileId:r.actorId,contextEpoch:r.contextEpoch});
}
