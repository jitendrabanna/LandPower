import { historicalStaff } from './staffAccess.ts';
import { recordedStaffId } from './staffAccess.ts';
import { staffIdentity, historicalStaffId } from './staffAccess.ts';
import { hasStaffMode } from './staffAccess.ts';
import { BRAND } from '../config/brand.ts';
import { DOCUMENT_SAMPLES, SAMPLE_CATEGORIES } from '../data/documentSamples.ts';
import { validRequestId } from './attempts.ts';
import { plotNumber } from './catalog.ts';
import { priceFor } from './pricing.ts';
import { readAcceptedSchedule } from '../persistence/financeStorage.ts';
import type { DemoState, Purchase, Venture } from './types.ts';
import type { AgreementSummary, ChecklistFields, ChecklistVersion, DocumentAction, DocumentCase, DocumentCaseView, DocumentOutcome, DocumentRequest, DocumentResult, DocumentState, PublicSummary, SummarySource } from './documentTypes.ts';

export const DOCUMENTATION={id:'documentation-team',name:'Documentation Team (Demo)',role:'documentation-editor'} as const;
export const SUMMARY_WARNING='Demo agreement summary - simulated preview only. Not a legal agreement or registration document.';
const canonical=(v:unknown):unknown=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,canonical(x)])):v;
export const documentFingerprint=(v:unknown)=>JSON.stringify(canonical(v));
type Code=Extract<DocumentResult<never>,{ok:false}>['code'];
class DocumentIssue extends Error {code:Code;constructor(code:Code,message:string){super(message);this.code=code;}}
const issue=(code:Code,message:string):never=>{throw new DocumentIssue(code,message);};
const check=(condition:unknown,message:string,code:Code='validation')=>{if(!condition)issue(code,message);};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[-\w]{1,150}$/.test(v);
const string=(v:unknown,max:number,required=false):v is string=>typeof v==='string'&&v.length<=max&&(!required||!!v.trim());
const date=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const integer=(v:unknown)=>Number.isSafeInteger(v)&&Number(v)>=0;
const only=(v:unknown,keys:string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
export const checklistFields=(v:ChecklistFields):ChecklistFields=>({name:v.name,introduction:v.introduction,requirements:structuredClone(v.requirements)});
export function checklistIssues(v:ChecklistFields,complete:boolean):string[] {
  const errors:string[]=[];
  if(!string(v.name,80,true))errors.push('Enter a checklist name of 1–80 characters.');
  if(!string(v.introduction,500))errors.push('Introduction must be plain text up to 500 characters.');
  if(!Array.isArray(v.requirements)||v.requirements.length>12)return [...errors,'Use at most 12 requirement rows.'];
  if(complete&&(!v.requirements.length||!v.requirements.some(r=>r.required)))errors.push('Publication needs 1–12 rows and at least one Required item.');
  if(new Set(v.requirements.map(r=>r.id)).size!==v.requirements.length)errors.push('Requirement IDs must be unique.');
  const labels=v.requirements.map(r=>typeof r.label==='string'?r.label.trim().toLowerCase():'').filter(Boolean);
  if(new Set(labels).size!==labels.length)errors.push('Use distinct requirement labels.');
  v.requirements.forEach((r,i)=>{if(!only(r,['id','label','required','instructions','category','order'])||!id(r.id)||!string(r.label,80,complete)||!string(r.instructions,500,complete)||typeof r.required!=='boolean'||!SAMPLE_CATEGORIES.some(c=>c.id===r.category)||r.order!==i)errors.push(`Check row ${i+1}: label, instructions, supported category and saved order are required.`);});
  return errors;
}
export function newDocuments(ventures:Venture[],at='2026-11-23T00:00:00.000Z'):DocumentState {
  return {version:1,staff:{...DOCUMENTATION},families:ventures.map(v=>({id:'checklist-'+v.id,ventureId:v.id,revision:0})),checklists:ventures.map(v=>({id:`checklist-${v.id}-v1`,familyId:'checklist-'+v.id,ventureId:v.id,number:1,revision:0,status:'Active',name:'Fictional sample checklist',introduction:'Sample-only guidance for this demonstration. No real identity documents are collected.',requirements:SAMPLE_CATEGORIES.map((c,i)=>({id:v.id+'-'+c.id,label:c.label,required:i<2,instructions:'Select a bundled fictional sample for demonstration review only.',category:c.id,order:i})),createdAt:at,publishedAt:at})),cases:[],submissions:[],reviews:[],summaries:[],acknowledgements:[],events:[],nextAction:'success',operations:[]};
}
/** Identity/evidence validation can be reused by reports independently of activity-date coverage. */
export function confirmedBookingEvidence(s:Pick<DemoState,'purchases'|'attempts'|'profiles'>,bookingId:string,requireActivityDate=true):Purchase {
  const ps=s.purchases.filter(p=>p.id===bookingId);check(ps.length===1,'A unique confirmed booking is required.','data');const p=ps[0];
  const attempts=s.attempts.filter(a=>a.outcome==='success'&&a.purchaseId===p.id);
  check(s.profiles.some(c=>c.id===p.profileId)&&p.ventureId===p.venture.id&&p.plot.ventureId===p.ventureId&&attempts.length===1,'Booking ownership or payment relationship is inconsistent.','data');
  const a=attempts[0];
  check(a.request.requestId===p.requestId&&a.request.profileId===p.profileId&&a.request.plotId===p.plot.id&&a.request.ventureId===p.ventureId&&(!requireActivityDate||date(p.createdAt))&&!!p.paymentId&&!!p.receiptId&&s.purchases.filter(x=>x.paymentId===p.paymentId||x.receiptId===p.receiptId).length===1&&p.events.some(e=>e.kind==='booking-confirmed')&&p.events.some(e=>e.kind==='payment-recorded')&&p.events.some(e=>e.kind==='receipt-created'),'Valid successful booking-payment and receipt evidence is required.','data');
  return p;
}
export function confirmedDocumentBooking(s:Pick<DemoState,'purchases'|'attempts'|'profiles'>,bookingId:string):Purchase { return confirmedBookingEvidence(s,bookingId); }
export function activeChecklist(s:Pick<DemoState,'documents'>,ventureId:string){const versions=s.documents.checklists.filter(v=>v.ventureId===ventureId&&v.status==='Active');check(versions.length<=1,'Multiple Active checklists need recovery.','data');return versions[0];}
function assign(c:DocumentCase,v:ChecklistVersion,at:string){c.checklist={sourceVersionId:v.id,number:v.number,...checklistFields(v)};c.assignedAt=at;}
/** Called only inside successful booking commit or the controlled legacy migration. */
export function createDocumentCase(s:Pick<DemoState,'documents'|'purchases'|'attempts'|'profiles'>,bookingId:string,at:string,legacy=false):DocumentCase {
  const p=confirmedDocumentBooking(s,bookingId),existing=s.documents.cases.filter(c=>c.bookingId===p.id);check(existing.length<=1,'Duplicate document cases need recovery.','data');if(existing[0])return existing[0];
  const c:DocumentCase={id:'DOC-'+p.id,bookingId:p.id,customerId:p.profileId,ventureId:p.ventureId,plotId:p.plot.id,createdAt:at,origin:legacy?'system-init':'booking',revision:0,checklist:null,assignedAt:null,currentSubmissions:{},currentSummaryId:null};
  if(!legacy){const v=activeChecklist(s,p.ventureId);if(v){check(!checklistIssues(v,true).length,'The Active checklist is inconsistent.','data');assign(c,v,at);s.documents.events.push({id:'DOC-AUTO-'+p.id,caseId:c.id,at,kind:'assigned'});}}
  s.documents.cases.push(c);return c;
}
export function documentCase(s:DemoState,caseId:string):DocumentCase {
  const cases=s.documents.cases.filter(c=>c.id===caseId);check(cases.length===1,'This document case is not available.','permission');const c=cases[0],p=confirmedDocumentBooking(s,c.bookingId);
  check(s.documents.cases.filter(x=>x.bookingId===c.bookingId).length===1&&c.customerId===p.profileId&&c.ventureId===p.ventureId&&c.plotId===p.plot.id,'Document-case relationships are inconsistent.','data');return c;
}
export function documentAccess(s:DemoState,caseId:string):DocumentCase {const c=documentCase(s,caseId);check(hasStaffMode(s,'documents')||(s.workspace.context.mode==='customer'&&s.profileId===c.customerId),'This case is not available to the active profile.','permission');return c;}
export function readiness(s:Pick<DemoState,'documents'>,c:DocumentCase):DocumentCaseView['readiness'] {
  if(!c.checklist){check(!Object.keys(c.currentSubmissions).length&&!s.documents.submissions.some(x=>x.caseId===c.id)&&!s.documents.reviews.some(x=>x.caseId===c.id),'Unassigned case contains submission or review evidence.','data');return {label:'Checklist not assigned',accepted:null,required:null};}
  check(!checklistIssues(c.checklist,true).length,'Assigned checklist is malformed. Restore supported data.','data');
  check(id(c.checklist.sourceVersionId)&&integer(c.checklist.number)&&c.checklist.number>0&&date(c.assignedAt),'Assigned checklist version or assignment time needs review.','data');
  check(Object.keys(c.currentSubmissions).every(k=>c.checklist!.requirements.some(r=>r.id===k)),'An assigned item reference is invalid.','data');
  check(s.documents.reviews.filter(x=>x.caseId===c.id).every(review=>c.checklist!.requirements.some(r=>r.id===review.itemId)&&s.documents.submissions.some(sub=>sub.id===review.submissionId&&sub.caseId===c.id&&sub.itemId===review.itemId)),'A saved review has an inconsistent submission or item link.','data');
  let accepted=0;const required=c.checklist.requirements.filter(r=>r.required).length;
  for(const r of c.checklist.requirements){
    const sid=c.currentSubmissions[r.id],versions=s.documents.submissions.filter(x=>x.caseId===c.id&&x.itemId===r.id);
    const sub=versions.find(x=>x.id===sid);
    check(sid?!!sub&&sub.sequence===Math.max(...versions.map(v=>v.sequence)):!versions.length,'A current submission reference is missing or invalid.','data');
    if(sub){
      check(s.documents.submissions.filter(x=>x.id===sub.id).length===1&&Number.isSafeInteger(sub.sequence)&&sub.sequence>0&&versions.filter(x=>x.sequence===sub.sequence).length===1&&sub.actorId===c.customerId&&date(sub.submittedAt)&&DOCUMENT_SAMPLES.some(a=>a.id===sub.sampleAssetId&&a.category===r.category),'Current submission ownership, sample or version evidence needs review.','data');
      const reviews=s.documents.reviews.filter(x=>x.submissionId===sub.id),review=reviews[0];
      check(reviews.length<=1,'Duplicate review decisions need recovery.','data');
      if(review)check(s.documents.reviews.filter(x=>x.id===review.id).length===1&&review.caseId===c.id&&review.itemId===r.id&&recordedStaffId(review.actorId)&&date(review.at)&&['Accepted for demo','Needs correction'].includes(review.decision)&&(review.decision!=='Needs correction'||string(review.correction,500,true)),'Current review evidence does not match this case, item and submission.','data');
      if(r.required&&review?.decision==='Accepted for demo')accepted++;
    }
  }
  return {label:accepted===required?'Ready for demo':'In progress',accepted,required};
}
export function summarySource(s:DemoState,c:DocumentCase):SummarySource {
  const p=confirmedDocumentBooking(s,c.bookingId);
  check(p.price&&Object.values(p.price).every(integer)&&p.price.total>0&&p.price.booking===Math.min(p.price.total,5000000)&&p.price.balance===p.price.total-p.price.booking,'Accepted financial data is inconsistent. Summary generation is blocked.','data');
  try{check(documentFingerprint(priceFor(p.plot,p.offer))===documentFingerprint(p.price),'Accepted price inputs and amounts disagree.','data');if(p.schedule)readAcceptedSchedule(p.schedule,p);}catch{issue('data','Accepted financial or schedule data is inconsistent. No summary was generated.');}
  const absent='Not captured in original booking';
  return structuredClone({bookingId:p.id,confirmedAt:p.createdAt,customer:{name:p.customer?.name||absent,email:p.customer?.email||absent,mobile:p.customer?.mobile||absent},ventureId:p.ventureId,ventureName:p.venture?.name||p.ventureId,location:p.venture?.location||absent,plotId:p.plot.id,plotNumber:plotNumber(p.plot)||p.plot.id,dimensions:p.plot.dimensions||absent,area:p.plot.area,rate:p.plot.rate,price:p.price,paymentId:p.paymentId,receiptId:p.receiptId,schedule:p.schedule??null});
}
const actions:Record<DocumentAction,string[]>={'checklist-save':['ventureId','name','introduction','requirements'],'checklist-publish':['ventureId','name','introduction','requirements'],'checklist-revise':['ventureId'],'checklist-retire':['ventureId'],assign:[],submit:['itemId','sampleAssetId'],review:['itemId','submissionId','decision','correction','internalNote'],'summary-generate':[],'summary-replace':[],'summary-save':['summaryId','note'],'summary-share':['summaryId'],acknowledge:['summaryId','confirmed']};
export function applyDocument(state:DemoState,r:DocumentRequest,at=new Date().toISOString()):{state:DemoState;result:DocumentResult<DocumentOutcome>} {
  try {
    check(r.generation===state.generation&&r.contextEpoch===state.workspace.context.epoch,'The profile or reset context changed. Reopen the panel.','cancelled');
    check(validRequestId(r.requestId)&&only(r,['requestId','generation','actorId','contextEpoch','action','caseId','versionId','expectedRevision','expectedVersionRevision','fields'])&&Object.hasOwn(actions,r.action)&&only(r.fields,actions[r.action]),'Unsupported document action or fields.');
    const customerAction=['submit','acknowledge'].includes(r.action),staff=hasStaffMode(state,'documents')&&r.actorId===staffIdentity(state).id;
    check(customerAction?state.workspace.context.mode==='customer'&&r.actorId===state.profileId:staff,customerAction?'Only the owning customer can perform this action.':'Documentation Team mode is required.','permission');
    const original=r.caseId?documentAccess(state,r.caseId):undefined;
    if(original&&customerAction)check(original.customerId===r.actorId,'This case belongs to another customer.','permission');
    check(r.action.startsWith('checklist-')?!r.caseId:!!original,'Select the correct document case.');
    // Relationship checks also precede a successful historical replay.
    if(r.fields.summaryId){const q=state.documents.summaries.find(q=>q.id===r.fields.summaryId);check(q&&q.caseId===original?.id&&q.bookingId===original.bookingId,'The summary does not belong to this case.','permission');if(customerAction)check(q!.publishedTo===original!.customerId&&!!q!.sharedAt&&q!.status!=='Draft','Only published owned summaries are accessible.','permission');}
    if(r.fields.submissionId)check(state.documents.submissions.some(x=>x.id===r.fields.submissionId&&x.caseId===original?.id&&x.itemId===r.fields.itemId),'The submission does not belong to this case/item.','permission');
    const fingerprint=documentFingerprint(r),prior=state.documents.operations.find(o=>o.requestId===r.requestId);
    if(prior){check(prior.actorId===r.actorId&&prior.fingerprint===fingerprint,'This request ID has different contents. Start a new reviewed action.','stale');return {state,result:{ok:true,value:structuredClone(prior.value),replayed:true}};}
    const next=structuredClone(state),d=next.documents,c=original?d.cases.find(x=>x.id===original.id)!:undefined;let value:DocumentOutcome={};let historyEntity='';let before='';let after='';
    const unchanged=(v:DocumentOutcome)=>({state,result:{ok:true as const,value:{...v,unchanged:true}}});
    if(r.action.startsWith('checklist-')){
      const venture=state.catalog.ventures.find(v=>v.id===r.fields.ventureId);check(venture,'Select an existing venture.');const family=d.families.find(f=>f.ventureId===venture!.id);check(family,'The checklist family is unavailable.','data');
      const saved=r.versionId?d.checklists.find(v=>v.id===r.versionId&&v.familyId===family!.id):undefined;
      check(saved,'Select an existing checklist version.');
      if(r.action==='checklist-revise'){const draft=d.checklists.find(v=>v.familyId===family!.id&&v.status==='Draft');if(draft)return unchanged({versionId:draft.id});}
      check(family!.revision===r.expectedRevision&&saved!.revision===r.expectedVersionRevision,'The checklist changed. Reload latest and compare your retained draft.','stale');
      before=`${saved!.name} · v${saved!.number} · ${saved!.status}`;let v=saved!;
      if(r.action==='checklist-revise'){
        check(v.status!=='Draft','Open the existing Draft.');const number=Math.max(...d.checklists.filter(x=>x.familyId===family!.id).map(x=>x.number))+1;
        v={...checklistFields(v),id:family!.id+'-v'+number,familyId:family!.id,ventureId:venture!.id,number,revision:0,status:'Draft',createdAt:at};d.checklists.push(v);
      }else if(r.action==='checklist-retire'){check(v.status==='Active','Only Active checklists can be retired.');v.status='Retired';v.retiredAt=at;v.revision++;}
      else {
        check(v.status==='Draft','Published checklist versions are read-only. Create a revision.');const fields={name:r.fields.name,introduction:r.fields.introduction,requirements:r.fields.requirements} as ChecklistFields;
        check(!checklistIssues(fields,r.action==='checklist-publish').length,checklistIssues(fields,r.action==='checklist-publish').join(' '));fields.name=fields.name.trim();fields.introduction=fields.introduction.trim();fields.requirements=fields.requirements.map(row=>({...row,label:row.label.trim(),instructions:row.instructions.trim()}));
        if(r.action==='checklist-save'&&documentFingerprint(checklistFields(v))===documentFingerprint(fields))return unchanged({versionId:v.id});
        Object.assign(v,fields);v.revision++;
        if(r.action==='checklist-publish'){for(const old of d.checklists.filter(x=>x.familyId===family!.id&&x.status==='Active')){old.status='Retired';old.retiredAt=at;old.revision++;}v.status='Active';v.publishedAt=at;}
      }
      family!.revision++;value={versionId:v.id};historyEntity=family!.id;after=`${v.name} · v${v.number} · ${v.status}; ${v.requirements.map(x=>`${x.label}: ${x.required?'Required':'Optional'} — ${x.instructions}`).join('; ')}`;
    }else{
      check(c,'Select a case.');readiness(state,original!);
      if(r.action==='summary-generate'||r.action==='summary-replace'){const existing=d.summaries.find(q=>q.caseId===c!.id&&q.status==='Draft');if(existing)return unchanged({caseId:c!.id,summaryId:existing.id});}
      if(r.action==='acknowledge'){check(r.fields.confirmed===true,'Select the acknowledgement checkbox after reviewing this summary.');check(c!.currentSummaryId===r.fields.summaryId,'This summary was replaced. Reload the current version for review.','stale');const ack=d.acknowledgements.find(a=>a.summaryId===r.fields.summaryId);if(ack)return unchanged({caseId:c!.id,summaryId:ack.summaryId,acknowledgementId:ack.id});}
      check(c!.revision===r.expectedRevision,'This case changed. Reload latest; your unsaved text is retained for comparison.','stale');
      value={caseId:c!.id};historyEntity=c!.id;before='Before '+r.action;after='Completed '+r.action;
      const event=(kind:DocumentState['events'][number]['kind'],fields:Partial<DocumentState['events'][number]>={})=>d.events.push({id:'DOC-EVENT-'+r.requestId,caseId:c!.id,at,kind,...fields});
      if(r.action==='assign'){
        check(!c!.checklist,'The case already has a fixed assigned checklist.','stale');const v=activeChecklist(next,c!.ventureId);check(v&&v.id===r.versionId&&v.revision===r.expectedVersionRevision,'The Active checklist changed. Reload and review the current version.','stale');check(!checklistIssues(v!,true).length,'The Active checklist is invalid.','data');assign(c!,v!,at);event('assigned');
      }else if(r.action==='submit'){
        const item=c!.checklist?.requirements.find(x=>x.id===r.fields.itemId),asset=DOCUMENT_SAMPLES.find(a=>a.id===r.fields.sampleAssetId);check(item&&asset&&asset.category===item.category,'Select a bundled fictional sample matching this assigned item. Paths, URLs and uploads are not accepted.');
        const sub={id:'SUB-'+r.requestId,caseId:c!.id,itemId:item!.id,sequence:1+Math.max(0,...d.submissions.filter(x=>x.caseId===c!.id&&x.itemId===item!.id).map(x=>x.sequence)),sampleAssetId:asset!.id,actorId:c!.customerId,submittedAt:at};d.submissions.push(sub);c!.currentSubmissions[item!.id]=sub.id;value.submissionId=sub.id;event('submitted',{itemId:item!.id,submissionId:sub.id});
      }else if(r.action==='review'){
        check(c!.currentSubmissions[String(r.fields.itemId)]===r.fields.submissionId&&!d.reviews.some(x=>x.submissionId===r.fields.submissionId),'This exact submission is no longer awaiting review. Reload latest.','stale');
        check(['Accepted for demo','Needs correction'].includes(String(r.fields.decision))&&string(r.fields.correction??'',500,r.fields.decision==='Needs correction')&&string(r.fields.internalNote??'',500),'Correction requires a customer-visible message; messages and internal notes are limited to 500 characters.');
        check(r.fields.decision==='Needs correction'||!String(r.fields.correction??'').trim(),'Acceptance cannot carry a correction message.');
        const review={id:'REVIEW-'+r.requestId,caseId:c!.id,itemId:String(r.fields.itemId),submissionId:String(r.fields.submissionId),decision:r.fields.decision as 'Accepted for demo'|'Needs correction',correction:String(r.fields.correction??'').trim(),internalNote:String(r.fields.internalNote??'').trim(),actorId:staffIdentity(state).id,at};d.reviews.push(review);value.reviewId=review.id;event('reviewed',{itemId:review.itemId,submissionId:review.submissionId,decision:review.decision,correction:review.correction});
      }else if(r.action==='summary-generate'||r.action==='summary-replace'){
        check(r.action==='summary-replace'?!!c!.currentSummaryId:!c!.currentSummaryId,'Use Create replacement for a published summary.');const source=summarySource(next,c!);const number=1+Math.max(0,...d.summaries.filter(x=>x.caseId===c!.id).map(x=>x.number));
        const q:AgreementSummary={id:'SUMMARY-'+r.requestId,caseId:c!.id,bookingId:c!.bookingId,number,revision:0,status:'Draft',generatedAt:at,content:{format:1,brand:BRAND.name,descriptor:BRAND.descriptor,credit:BRAND.credit,title:'Demo agreement summary',warning:SUMMARY_WARNING,balanceLabel:'Historical remaining sale balance at booking',scheduleLabel:source.price.balance===0?'No instalments required':source.schedule?.selection.kind==='selected'?'Accepted payment schedule':'Payment schedule not configured',source,note:''},sourceFingerprint:documentFingerprint(source)};d.summaries.push(q);value.summaryId=q.id;
      }else if(r.action==='summary-save'||r.action==='summary-share'){
        const q=d.summaries.find(x=>x.id===r.fields.summaryId&&x.caseId===c!.id)!;check(q.status==='Draft'&&q.revision===r.expectedVersionRevision,'The summary changed. Reload latest.','stale');
        if(r.action==='summary-save'){check(string(r.fields.note,500),'Use a plain-text sample note up to 500 characters.');const note=(r.fields.note as string).trim();if(q.content.note===note)return unchanged({caseId:c!.id,summaryId:q.id});q.content.note=note;}
        else {check(q.sourceFingerprint===documentFingerprint(summarySource(next,c!))&&q.sourceFingerprint===documentFingerprint(q.content.source),'Accepted source snapshots changed unexpectedly. Sharing is blocked; restore consistent accepted data.','data');for(const old of d.summaries.filter(x=>x.caseId===c!.id&&x.status==='Shared')){old.status='Superseded';old.supersededAt=at;old.revision++;}q.status='Shared';q.sharedAt=at;q.publishedTo=c!.customerId;c!.currentSummaryId=q.id;event('shared',{summaryId:q.id});}q.revision++;value.summaryId=q.id;
      }else if(r.action==='acknowledge'){
        const q=d.summaries.find(x=>x.id===r.fields.summaryId&&x.caseId===c!.id)!;check(q.status==='Shared'&&q.revision===r.expectedVersionRevision,'This summary changed. Reload the current version.','stale');const ack={id:'ACK-'+r.requestId,caseId:c!.id,summaryId:q.id,customerId:c!.customerId,at,requestId:r.requestId};d.acknowledgements.push(ack);value.acknowledgementId=ack.id;value.summaryId=q.id;event('acknowledged',{summaryId:q.id});
      }
      c!.revision++;
    }
    if(state.documents.nextAction==='failure'){const failed=structuredClone(state);failed.documents.nextAction='success';failed.revision++;return {state:failed,result:{ok:false,code:'simulated',message:'Demo document action failed. Nothing was changed. Your input is retained; retry when ready.'}};}
    d.nextAction='success';next.revision++;d.operations.push({requestId:r.requestId,fingerprint,actorId:r.actorId,value:structuredClone(value)});
    const actor=staff?staffIdentity(state):{id:state.profileId,name:state.profiles.find(p=>p.id===state.profileId)!.name,role:'customer' as const};
    next.workspace.history=[{id:'CHANGE-'+r.requestId,requestId:r.requestId,entity:'document' as const,entityId:historyEntity,staff:actor,at,action:r.action,fields:[{field:'Document action',before,after}]},...next.workspace.history].slice(0,50);
    return {state:next,result:{ok:true,value}};
  }catch(e){return {state,result:{ok:false,code:e instanceof DocumentIssue?e.code:'validation',message:e instanceof DocumentIssue?e.message:'Invalid document fields or inconsistent references. Nothing was saved.'}};}
}
export function publicSummary(s:DemoState,c:DocumentCase,q:AgreementSummary):PublicSummary {
  check(q.caseId===c.id&&q.bookingId===c.bookingId,'Summary/case relationship mismatch.','permission');
  if(!hasStaffMode(s,'documents'))check(q.status!=='Draft'&&q.publishedTo===c.customerId&&!!q.sharedAt,'This summary has not been shared with this customer.','permission');
  const acknowledgement=s.documents.acknowledgements.find(a=>a.summaryId===q.id);
  return structuredClone({id:q.id,caseId:q.caseId,bookingId:q.bookingId,number:q.number,revision:q.revision,status:q.status,generatedAt:q.generatedAt,...(q.sharedAt?{sharedAt:q.sharedAt}:{}),...(q.supersededAt?{supersededAt:q.supersededAt}:{}),content:{format:q.content.format,brand:q.content.brand,descriptor:q.content.descriptor,credit:q.content.credit,title:q.content.title,warning:q.content.warning,balanceLabel:q.content.balanceLabel,scheduleLabel:q.content.scheduleLabel,source:q.content.source,note:q.content.note},acknowledgement:acknowledgement?{id:acknowledgement.id,caseId:acknowledgement.caseId,summaryId:acknowledgement.summaryId,customerId:acknowledgement.customerId,at:acknowledgement.at,requestId:acknowledgement.requestId}:null});
}
export function caseView(s:DemoState,caseId:string):DocumentCaseView {
  const c=documentAccess(s,caseId),p=confirmedDocumentBooking(s,c.bookingId);
  const events=s.documents.events.filter(e=>e.caseId===c.id).map(e=>({id:e.id,caseId:e.caseId,at:e.at,kind:e.kind,...(e.itemId?{itemId:e.itemId}:{}),...(e.submissionId?{submissionId:e.submissionId}:{}),...(e.summaryId?{summaryId:e.summaryId}:{}),...(e.decision?{decision:e.decision}:{}),...(e.correction?{correction:e.correction}:{})}));
  return structuredClone({case:{id:c.id,bookingId:c.bookingId,customerId:c.customerId,ventureId:c.ventureId,plotId:c.plotId,createdAt:c.createdAt,origin:c.origin,revision:c.revision,checklist:c.checklist?{sourceVersionId:c.checklist.sourceVersionId,number:c.checklist.number,...checklistFields(c.checklist)}:null,assignedAt:c.assignedAt,currentSubmissions:{...c.currentSubmissions},currentSummaryId:c.currentSummaryId},purchase:{id:p.id,customerName:p.customer.name,ventureName:p.venture.name,plotNumber:plotNumber(p.plot),confirmedAt:p.createdAt},readiness:readiness(s,c),submissions:s.documents.submissions.filter(x=>x.caseId===c.id).map(x=>{const r=s.documents.reviews.find(r=>r.submissionId===x.id);return {id:x.id,caseId:x.caseId,itemId:x.itemId,sequence:x.sequence,sampleAssetId:x.sampleAssetId,actorId:x.actorId,submittedAt:x.submittedAt,review:r?{id:r.id,submissionId:r.submissionId,caseId:r.caseId,itemId:r.itemId,decision:r.decision,correction:r.correction,at:r.at}:null};}),summaries:s.documents.summaries.filter(q=>q.caseId===c.id&&(hasStaffMode(s,'documents')||q.status!=='Draft'&&q.sharedAt&&q.publishedTo===c.customerId)).map(q=>publicSummary(s,c,q)),events,assignmentAvailable:!!activeChecklist(s,c.ventureId),lastActivity:[c.createdAt,...events.map(e=>e.at),...(hasStaffMode(s,'documents')?s.workspace.history.filter(h=>h.entity==='document'&&h.entityId===c.id).map(h=>h.at):[])].sort().at(-1)!});
}
/** Validate references and immutable business records on load; never repair corrupted pointers. */
export function validateDocuments(s:DemoState):void {
  const d=s.documents;check(d?.version===1&&historicalStaff(d.staff)&&['success','failure'].includes(d.nextAction),'Unsupported document configuration.','data');
  for(const list of [d.families,d.checklists,d.cases,d.submissions,d.reviews,d.summaries,d.acknowledgements,d.events])check(Array.isArray(list)&&new Set(list.map(x=>x.id)).size===list.length,'Invalid or duplicate document records.','data');
  check(Array.isArray(d.operations)&&new Set(d.operations.map(o=>o.requestId)).size===d.operations.length,'Invalid document operation records.','data');
  check(s.catalog.ventures.every(v=>v.inventoryMode==='reference-only'||d.families.some(f=>f.ventureId===v.id))&&new Set(d.families.map(f=>f.ventureId)).size===d.families.length,'Each venture needs one checklist family.','data');
  for(const f of d.families){const versions=d.checklists.filter(v=>v.familyId===f.id);check(id(f.id)&&integer(f.revision)&&s.catalog.ventures.some(v=>v.id===f.ventureId)&&versions.length&&versions.filter(v=>v.status==='Active').length<=1&&versions.filter(v=>v.status==='Draft').length<=1&&new Set(versions.map(v=>v.number)).size===versions.length,'Invalid checklist version family.','data');}
  for(const v of d.checklists)check(id(v.id)&&d.families.some(f=>f.id===v.familyId&&f.ventureId===v.ventureId)&&integer(v.revision)&&integer(v.number)&&v.number>0&&['Draft','Active','Retired'].includes(v.status)&&date(v.createdAt)&&(v.status==='Draft'||date(v.publishedAt))&&!checklistIssues(v,v.status!=='Draft').length,'Invalid saved checklist.','data');
  for(const c of d.cases){documentCase(s,c.id);check(integer(c.revision)&&date(c.createdAt)&&['booking','system-init'].includes(c.origin)&&only(c.currentSubmissions,Object.keys(c.currentSubmissions)),'Invalid case metadata.','data');readiness(s,c);if(c.checklist){const v=d.checklists.find(v=>v.id===c.checklist!.sourceVersionId);check(v&&v.status!=='Draft'&&v.ventureId===c.ventureId&&date(c.assignedAt)&&documentFingerprint({...checklistFields(v),number:v.number,sourceVersionId:v.id})===documentFingerprint(c.checklist),'Assigned checklist snapshot is inconsistent.','data');}else check(c.assignedAt===null,'Invalid unassigned case.','data');const qs=d.summaries.filter(q=>q.caseId===c.id);check(qs.filter(q=>q.status==='Draft').length<=1&&qs.filter(q=>q.status==='Shared').length<=1&&(c.currentSummaryId?qs.some(q=>q.id===c.currentSummaryId&&q.status==='Shared'):!qs.some(q=>q.status==='Shared')),'Current summary pointer is inconsistent.','data');}
  for(const sub of d.submissions){const c=d.cases.find(c=>c.id===sub.caseId),r=c?.checklist?.requirements.find(r=>r.id===sub.itemId);check(id(sub.id)&&r&&DOCUMENT_SAMPLES.some(a=>a.id===sub.sampleAssetId&&a.category===r.category)&&sub.actorId===c?.customerId&&integer(sub.sequence)&&sub.sequence>0&&date(sub.submittedAt),'Invalid sample submission.','data');const group=d.submissions.filter(x=>x.caseId===sub.caseId&&x.itemId===sub.itemId);check(new Set(group.map(x=>x.sequence)).size===group.length&&Math.max(...group.map(x=>x.sequence))===group.length,'Submission sequence is inconsistent.','data');}
  check(new Set(d.reviews.map(r=>r.submissionId)).size===d.reviews.length,'Duplicate terminal review.','data');
  for(const r of d.reviews)check(d.submissions.some(x=>x.id===r.submissionId&&x.caseId===r.caseId&&x.itemId===r.itemId)&&['Accepted for demo','Needs correction'].includes(r.decision)&&string(r.correction,500,r.decision==='Needs correction')&&string(r.internalNote,500)&&recordedStaffId(r.actorId)&&date(r.at),'Invalid review decision.','data');
  for(const q of d.summaries){const c=d.cases.find(c=>c.id===q.caseId);check(c&&q.bookingId===c.bookingId&&integer(q.revision)&&integer(q.number)&&q.number>0&&date(q.generatedAt)&&['Draft','Shared','Superseded'].includes(q.status)&&q.content.format===1&&string(q.content.note,500)&&q.sourceFingerprint===documentFingerprint(q.content.source)&&q.content.source.bookingId===c.bookingId&&(q.status==='Draft'?!q.sharedAt&&!q.publishedTo:date(q.sharedAt)&&q.publishedTo===c.customerId),'Invalid summary snapshot/publication.','data');const source=q.content.source;check(documentFingerprint(source)===documentFingerprint(summarySource(s,c!)),'Accepted summary source is inconsistent.','data');}
  check(new Set(d.acknowledgements.map(a=>a.summaryId)).size===d.acknowledgements.length,'Duplicate acknowledgement.','data');
  for(const a of d.acknowledgements)check(d.summaries.some(q=>q.id===a.summaryId&&q.caseId===a.caseId&&q.publishedTo===a.customerId&&q.sharedAt&&q.status!=='Draft')&&date(a.at)&&validRequestId(a.requestId),'Invalid acknowledgement.','data');
  for(const e of d.events)check(d.cases.some(c=>c.id===e.caseId)&&date(e.at)&&['assigned','submitted','reviewed','shared','acknowledged'].includes(e.kind)&&(!e.submissionId||d.submissions.some(x=>x.id===e.submissionId&&x.caseId===e.caseId&&x.itemId===e.itemId))&&(!e.summaryId||d.summaries.some(q=>q.id===e.summaryId&&q.caseId===e.caseId)),'Invalid document event.','data');
  for(const o of d.operations)check(validRequestId(o.requestId)&&string(o.fingerprint,100000)&&(historicalStaffId(s,o.actorId)||/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(o.actorId)||s.profiles.some(p=>p.id===o.actorId))&&(!o.value.caseId||d.cases.some(c=>c.id===o.value.caseId)),'Invalid committed document outcome.','data');
}
