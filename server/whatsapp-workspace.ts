import type {DemoState} from '../src/domain/types.ts';
import type {WaBusinessInput,WaBusinessType,WaBusinessEntity} from '../src/domain/whatsappBusiness.ts';
import {canonical} from './security.ts';
const record=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const str=(v:unknown)=>typeof v==='string'?v:'';
/** Explicit command mapping. Never listens to generic audit rows or actor departments. */
export function workspaceBusiness(before:DemoState,after:DemoState,action:string,request:Record<string,unknown>,result:unknown,actorId:string,operationId:string):WaBusinessInput|null{
 const r=record(result),v=record(r.value),intent=action==='bank'?record(request.intent):request,command=str(intent.action);
 if(r.ok!==true||r.replayed||r.unchanged||v.unchanged||v.duplicate)return null;
 const make=(type:WaBusinessType,entity:WaBusinessEntity,entityId:string):WaBusinessInput=>({operationId,type,entity,entityId,actorId});
 const enquiry=(id:string,type:WaBusinessType)=>{const e=after.sales.enquiries.find(e=>e.id===id);return e?{...make(type,'enquiry',e.id),reference:e.reference,revision:e.revision,ventureId:e.ventureId,plotId:e.plotId}:null;};
 const purchase=(id:string,type:WaBusinessType)=>{const p=after.purchases.find(p=>p.id===id);if(!p)return null;const e=after.sales.enquiries.find(e=>e.id===p.enquiryId||e.linkedPurchaseId===p.id);return e?enquiry(e.id,type):{...make(type,'purchase',p.id),ventureId:p.ventureId,plotId:p.plot.id};};
 if(action==='sales'){
  const map:Record<string,WaBusinessType>={create:'enquiry_received',message:'team_reply','follow-up':'followup_recorded',close:'enquiry_closed',reopen:'enquiry_reopened','visit-plan':'visit_planned','visit-reschedule':'visit_rescheduled','visit-complete':'visit_completed','visit-cancel':'visit_cancelled','quote-share':'quotation_shared',link:'sales_linked'};
  return map[command]?enquiry(str(v.enquiryId)||str(request.enquiryId),map[command]):null;
 }
 if(action==='inventory'){
  const kind=request.entity==='venture'?'venture':'plot',id=str(request.entityId);
  return {...make('inventory_updated',kind,id),...(kind==='plot'?{ventureId:after.catalog.plots.find(p=>p.id===id)?.ventureId,plotId:id}:{ventureId:id})};
 }
 if(action==='marketing'){
  const c=after.catalog.marketing?.campaigns.find(c=>c.id===str(request.campaignId));
  return c&&c.status!=='Draft'?{...make('campaign_updated','campaign',c.id),ventureId:c.ventureId,revision:c.revision}:null;
 }
 if(action==='website')return command==='publish'?make('website_published','website',str(v.familyId)):null;
 if(action==='finance')return ['activate','retire','defaults'].includes(command)?make('finance_updated','finance',str(request.familyId)||'defaults'):null;
 if(action==='documents'){
  if(['checklist-publish','checklist-retire'].includes(command))return make('documentation_updated','documentation',str(v.versionId)||str(request.versionId));
  if(!['assign','submit','review','summary-share','acknowledge'].includes(command))return null;
  const c=after.documents.cases.find(c=>c.id===(str(v.caseId)||str(request.caseId)));
  return c?purchase(c.bookingId,command==='submit'?'document_uploaded':command==='review'?'document_reviewed':command==='assign'?'documents_requested':'document_published'):null;
 }
 if(action==='registration'){
  const kind=str(record(request.command).kind);if(!['begin','note','appointment','registration','handover','acknowledge'].includes(kind)&&!(kind==='summary'&&record(record(request.command).input).action==='share'))return null;
  return purchase(str(v.bookingId)||str(request.bookingId),'registration_progress');
 }
 if(action==='support'){
  if(command==='update-publish')return make('support_updated','support',str(v.familyId)||str(record(request.target).familyId));
  if(['category-create','category-save'].includes(command))return make('support_updated','support',str(v.categoryId)||str(record(request.target).categoryId));
  if(!['request-create','start','reply','ask','resolve','reopen','close','note'].includes(command))return null;
  const id=str(v.requestId)||str(record(request.target).requestId),ticket=after.support?.requests.find(t=>t.id===id);
  if(!ticket)return null;
  if(canonical(before.support?.requests)===canonical(after.support?.requests)&&canonical(before.support?.messages)===canonical(after.support?.messages)&&canonical(before.support?.notes)===canonical(after.support?.notes))return null;
  return purchase(ticket.bookingId,'sales_support')??make('support_updated','support',ticket.id);
 }
 if(action==='bank'){
  if(!['authorise','withdraw','authorise-submit','submit','response-authorise','response-withdraw','response-authorise-submit','response-submit','link','note','refresh'].includes(command)||['No new update','Unavailable','Failed'].includes(str(v.status)))return null;
  const id=str(v.referralId)||str(intent.referralId),bank=after.bankLoans?.referrals.find(b=>b.id===id);
  if(!bank)return null;
  if(canonical(before.bankLoans?.publicEvents)===canonical(after.bankLoans?.publicEvents)&&canonical(before.bankLoans?.notes)===canonical(after.bankLoans?.notes))return null;
  const type=command==='note'?'bank_followup':'bank_status';
  return bank.origin.kind==='enquiry'?enquiry(bank.origin.id,type):purchase(bank.origin.id,type);
 }
 if(action==='administration'&&command==='settings'&&canonical(before.contactSettings)!==canonical(after.contactSettings))return make('settings_updated','settings','shared');
 return null;
}
