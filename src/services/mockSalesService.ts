import { hasStaffMode } from '../domain/staffAccess.ts';
import { BRAND } from '../config/brand.ts';
import { applySales, customerEnquiry, publicQuotation } from '../domain/sales.ts';
import type { CustomerEnquiry, Enquiry, Quotation, SalesOutcome, SalesRequest, SalesResult } from '../domain/salesTypes.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { runMockRequest } from './mockRuntime.ts';
import type { MockOptions } from './mockRuntime.ts';

export async function salesMutation(store:DemoStore,request:SalesRequest,options:MockOptions):Promise<SalesResult<SalesOutcome>> {
  if(store.remote)return store.remote.call('sales',request,options.signal);
  const submitted=structuredClone(request),start=store.getSnapshot().data;
  try{return await runMockRequest(store,options,async signal=>{
    const commit=():SalesResult<SalesOutcome>=>{
      if(signal.aborted)return {ok:false,code:'cancelled',message:'The demo context changed.'};
      let outcome:SalesResult<SalesOutcome>={ok:false,code:'storage',message:'Your changes could not be saved.'};
      store.update(current=>{const result=applySales(current,submitted,options.now?.());outcome=result.result;return result.state;});return outcome;
    };
    return typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request(BRAND.storageKey,{signal},commit):commit();
  },{generation:submitted.generation,profileId:start.profileId,contextEpoch:start.workspace.context.epoch});}
  catch(error){return error instanceof DOMException&&error.name==='AbortError'?{ok:false,code:'cancelled',message:'Profile or reset context changed. Nothing was saved.'}:{ok:false,code:'storage',message:'Browser storage could not save this action. Your draft is retained; restore storage access and retry.'};}
}
export async function readSalesData(store:DemoStore,options:MockOptions):Promise<SalesResult<Enquiry[]>> {
  return read(store,options,s=>hasStaffMode(s.getSnapshot().data,'sales')?{ok:true,value:structuredClone(s.getSnapshot().data.sales.enquiries)}:{ok:false,code:'permission',message:'Sales Team mode is required.'});
}
async function read<T>(store:DemoStore,options:MockOptions,select:(store:DemoStore)=>SalesResult<T>):Promise<SalesResult<T>> {
  const s=store.getSnapshot().data;
  try{return await runMockRequest(store,options,()=>{
    const latest=store.refresh();
    if(latest.error)return {ok:false,code:'storage',message:'Saved data could not be read. Original records are retained.'};
    if(latest.data.generation!==s.generation||latest.data.workspace.context.epoch!==s.workspace.context.epoch||latest.data.profileId!==s.profileId)return {ok:false,code:'cancelled',message:'The profile or demo context changed.'};
    return select(store);
  },{generation:s.generation,profileId:s.profileId,contextEpoch:s.workspace.context.epoch});}catch{return {ok:false,code:'cancelled',message:'Loading was cancelled because the demo context changed.'};}
}
export async function readCustomerEnquiries(store:DemoStore,options:MockOptions):Promise<SalesResult<CustomerEnquiry[]>> {
  return read(store,options,store=>{
    const s=store.getSnapshot().data;
    if(s.workspace.context.mode!=='customer')return {ok:false,code:'permission',message:'Customer mode is required.'};
    return {ok:true,value:s.sales.enquiries.filter(e=>e.customerId===s.profileId).map(e=>customerEnquiry(s,e.id)).flatMap(r=>r.ok?[r.value]:[])};
  });
}
export async function readCustomerEnquiry(store:DemoStore,enquiryId:string,options:MockOptions):Promise<SalesResult<CustomerEnquiry>> {
  return read(store,options,s=>customerEnquiry(s.getSnapshot().data,enquiryId));
}
export async function readCustomerVisit(store:DemoStore,enquiryId:string,visitId:string,options:MockOptions):Promise<SalesResult<CustomerEnquiry['visits'][number]>> {
  return read(store,options,store=>{const r=customerEnquiry(store.getSnapshot().data,enquiryId);if(!r.ok)return r;const v=r.value.visits.find(v=>v.id===visitId);return v?{ok:true,value:v}:{ok:false,code:'permission',message:'This visit does not belong to this enquiry.'};});
}
/** The print action uses exactly the same ownership/publication checks as viewing. */
export async function readQuotation(store:DemoStore,enquiryId:string,quotationId:string,options:MockOptions):Promise<SalesResult<Quotation>> {
  return read(store,options,store=>{
    const s=store.getSnapshot().data;
    if(hasStaffMode(s,'sales')){
      const q=s.sales.quotations.find(q=>q.id===quotationId&&q.enquiryId===enquiryId&&s.sales.enquiries.some(e=>e.id===enquiryId&&e.customerId===q.customerId));
      return q?{ok:true,value:publicQuotation(q)}:{ok:false,code:'permission',message:'Quotation/enquiry relationship does not match.'};
    }
    const result=customerEnquiry(s,enquiryId);if(!result.ok)return result;
    const q=result.value.quotations.find(q=>q.id===quotationId);
    return q?{ok:true,value:q}:{ok:false,code:'permission',message:'Only your previously shared quotations are available here.'};
  });
}
