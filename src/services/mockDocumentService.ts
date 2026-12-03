import { hasStaffMode } from '../domain/staffAccess.ts';
import { BRAND } from '../config/brand.ts';
import { DOCUMENT_SAMPLES } from '../data/documentSamples.ts';
import { applyDocument, caseView, documentAccess, publicSummary } from '../domain/documents.ts';
import type { DocumentCaseView, DocumentOutcome, DocumentRequest, DocumentResult, DocumentState, PublicSummary } from '../domain/documentTypes.ts';
import type { ChangeEntry, DemoState } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { runMockRequest } from './mockRuntime.ts';
import type { MockOptions } from './mockRuntime.ts';

export async function documentMutation(store:DemoStore,request:DocumentRequest,options:MockOptions):Promise<DocumentResult<DocumentOutcome>> {
  if(store.remote)return store.remote.call('documents',request,options.signal);
  const start=store.getSnapshot().data,r=structuredClone(request);
  try {return await runMockRequest(store,options,async signal=>{
    const commit=():DocumentResult<DocumentOutcome>=>{if(signal.aborted)return {ok:false,code:'cancelled',message:'The demo context changed.'};let result:DocumentResult<DocumentOutcome>={ok:false,code:'storage',message:'Nothing was saved.'};store.update(current=>{const out=applyDocument(current,r,options.now?.());result=out.result;return out.state;});return result;};
    return typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request(BRAND.storageKey,{signal},commit):commit();
  },{generation:r.generation,profileId:start.profileId,contextEpoch:start.workspace.context.epoch});}
  catch(e){return {ok:false,code:e instanceof DOMException&&e.name==='AbortError'?'cancelled':'storage',message:e instanceof DOMException&&e.name==='AbortError'?'Profile or reset context changed. Nothing was saved.':'Browser storage could not save this action. Input is retained; restore storage access and retry.'};}
}
async function read<T>(store:DemoStore,options:MockOptions,select:(s:DemoState)=>T):Promise<DocumentResult<T>> {
  const start=store.getSnapshot().data;
  try{return await runMockRequest(store,options,()=>{const latest=store.refresh();if(latest.error)return {ok:false,code:'storage',message:latest.error};if(start.generation!==latest.data.generation||start.workspace.context.epoch!==latest.data.workspace.context.epoch||start.profileId!==latest.data.profileId)return {ok:false,code:'cancelled',message:'The active profile changed.'};try{return {ok:true,value:structuredClone(select(latest.data))};}catch(e){return {ok:false,code:'permission',message:e instanceof Error?e.message:'This record is unavailable.'};}},{generation:start.generation,profileId:start.profileId,contextEpoch:start.workspace.context.epoch});}
  catch{return {ok:false,code:'cancelled',message:'Loading was cancelled because the demo context changed.'};}
}
export function readDocumentCase(store:DemoStore,caseId:string,options:MockOptions){return read(store,options,s=>caseView(s,caseId));}
export function readPurchaseDocuments(store:DemoStore,bookingId:string,options:MockOptions){return read(store,options,s=>{if(s.workspace.context.mode!=='customer'||!s.purchases.some(p=>p.id===bookingId&&p.profileId===s.profileId))throw Error('This purchase is not available to the selected customer.');const c=s.documents.cases.find(c=>c.bookingId===bookingId);if(!c)throw Error('No document case is available for this purchase.');return caseView(s,c.id);});}
export interface DocumentationData {cases:DocumentCaseView[];families:DocumentState['families'];checklists:DocumentState['checklists'];history:ChangeEntry[];reviews:DocumentState['reviews']}
export function readDocumentation(store:DemoStore,options:MockOptions){return read(store,options,s=>{if(!hasStaffMode(s,'documents'))throw Error('Documentation Team mode is required.');return {cases:s.documents.cases.map(c=>caseView(s,c.id)),families:s.documents.families,checklists:s.documents.checklists,history:s.workspace.history.filter(h=>h.entity==='document'),reviews:s.documents.reviews} satisfies DocumentationData;});}
export function readDocumentSummary(store:DemoStore,caseId:string,summaryId:string,options:MockOptions):Promise<DocumentResult<PublicSummary>> {return read(store,options,s=>{const c=documentAccess(s,caseId),q=s.documents.summaries.find(q=>q.id===summaryId);if(!q)throw Error('This summary is unavailable.');return publicSummary(s,c,q);});}
export function readDocumentSubmission(store:DemoStore,caseId:string,itemId:string,submissionId:string,options:MockOptions){return read(store,options,s=>{documentAccess(s,caseId);const view=caseView(s,caseId),sub=view.submissions.find(x=>x.id===submissionId&&x.itemId===itemId);if(!sub)throw Error('This submission does not belong to the selected case/item.');const sample=DOCUMENT_SAMPLES.find(a=>a.id===sub.sampleAssetId)!;return {submission:sub,sample};});}
