import type { DemoState } from './types.ts';
import { supportRole, supportPurchase, supportRequestAccess, validateSupportRequest, updateAccess, validateUpdate } from './supportAccess.ts';
import { supportState, supportCheck as check, instant, validateSupportCategories } from './supportState.ts';
import { documentCase, readiness, confirmedDocumentBooking } from './documents.ts';
import { collectionProjection } from './collections.ts';
import { validatedPurchaseBankStatuses } from './registrationPurchaseContext.ts';
import { registrationState, validateRegistrationLinks } from './registrationState.ts';
import { validateRegistrationRecord } from './registrationCompletion.ts';
import { validateStaffHandover, validateHandoverAcknowledgement } from './handoverCompletion.ts';
import { registrationFingerprint } from './registrationEvidence.ts';
import { publicRegistrationAppointment, scopedAppointments } from './registrationAppointments.ts';

export function listSupportCategories(s:DemoState){const staff=supportRole(s),d=supportState(s);validateSupportCategories(d);return d.categories.filter(c=>staff||c.active).map(c=>({id:c.id,revision:c.revision,name:c.name,description:c.description,active:c.active}));}
export function supportVentures(s:DemoState){check(supportRole(s),'permission','Support Team mode is required.');return s.catalog.ventures.map(v=>({id:v.id,name:v.name}));}
export function getSupportRequest(s:DemoState,bookingId:string,requestId:string){
  const r=supportRequestAccess(s,bookingId,requestId);validateSupportRequest(s,r);const d=supportState(s);
  const actor=(a:{name:string;role:string})=>({name:a.name,role:a.role});
  const timeline=d.events.filter(e=>e.requestId===r.id).sort((a,b)=>a.order-b.order).map(e=>{const m=d.messages.find(m=>m.id===e.messageId);return {id:e.id,at:e.at,order:e.order,kind:e.kind,actor:actor(e.actor),body:m?.body??(e.kind==='start'?'Support started work.':'Owner closed this resolution.'),status:e.status,resolutionId:e.resolutionId,messageId:e.messageId};});
  const resolutions=d.resolutions.filter(v=>v.requestId===r.id).map(v=>({id:v.id,at:v.at,actor:actor(v.actor),messageId:v.messageId,body:d.messages.find(m=>m.id===v.messageId)!.body}));
  return {id:r.id,reference:r.reference,bookingId:r.bookingId,ventureId:r.ventureId,context:{customerName:r.context.customerName,ventureName:r.context.ventureName,plot:r.context.plot,confirmedAt:r.context.confirmedAt},category:{id:r.category.id,revision:r.category.revision,name:r.category.name,description:r.category.description},subject:r.subject,status:r.status,createdAt:r.createdAt,publicRevision:r.publicRevision,lastPublicAt:r.lastPublicAt,currentResolutionId:r.currentResolutionId,closureId:r.closureId,relatedClosedRequestId:r.relatedClosedRequestId,timeline,resolutions,
    related:d.requests.filter(c=>c.relatedClosedRequestId===r.id).flatMap(c=>{try{supportRequestAccess(s,bookingId,c.id);validateSupportRequest(s,c);return [{id:c.id,reference:c.reference,status:c.status}];}catch{return [];}})};
}
export function getSupportChild(s:DemoState,bookingId:string,requestId:string,kind:'message'|'resolution'|'closure'|'note'|'related',id:string){
  const view=getSupportRequest(s,bookingId,requestId),d=supportState(s);
  if(kind==='note'){check(supportRole(s),'permission','Private notes are unavailable.');const n=d.notes.find(n=>n.id===id&&n.requestId===requestId);check(n,'permission','This entry is unavailable for the selected request.');return {id:n.id,body:n.body,at:n.at,actor:n.actor.name};}
  if(kind==='related'){check(view.related.some(x=>x.id===id),'permission','This follow-up is unavailable for the selected request.');return getSupportRequest(s,bookingId,id);}
  if(kind==='resolution'){const v=view.resolutions.find(x=>x.id===id);check(v,'permission','This resolution is unavailable for the selected request.');return v;}
  if(kind==='closure'){const c=d.closures.find(c=>c.id===id&&c.requestId===requestId);check(c,'permission','This closure is unavailable for the selected request.');return {id:c.id,at:c.at,resolutionId:c.resolutionId,actor:c.actor.name};}
  const m=view.timeline.find(e=>e.messageId===id);check(m,'permission','This message is unavailable for the selected request.');return m;
}
export function getSupportNotes(s:DemoState,bookingId:string,requestId:string){check(supportRole(s),'permission','Private notes are unavailable.');supportRequestAccess(s,bookingId,requestId);return supportState(s).notes.filter(n=>n.requestId===requestId).map(n=>({id:n.id,body:n.body,at:n.at,actor:n.actor.name}));}
export function listSupportRequests(s:DemoState,bookingId?:string){
  const staff=supportRole(s);if(bookingId)supportPurchase(s,bookingId,staff);
  const rows:ReturnType<typeof getSupportRequest>[]=[];let issues=0;
  for(const r of supportState(s).requests){if(bookingId&&r.bookingId!==bookingId)continue;const p=s.purchases.find(p=>p.id===r.bookingId);if(!staff&&p?.profileId!==s.profileId)continue;
    try{rows.push(getSupportRequest(s,r.bookingId,r.id));}catch{issues++;}}
  rows.sort((a,b)=>b.lastPublicAt.localeCompare(a.lastPublicAt)||(b.timeline.at(-1)?.order??0)-(a.timeline.at(-1)?.order??0)||a.id.localeCompare(b.id));return {rows,issue:issues?'Some support records need review. Original records are retained.':''};
}
export function narrowRegistration(s:DemoState,bookingId:string,currentReady:boolean,at:string){
  const p=confirmedDocumentBooking(s,bookingId),d=registrationState(s);validateRegistrationLinks(d,bookingId,p);const c=d.cases.find(c=>c.bookingId===bookingId);
  if(!c)return {status:'Not started',reference:null,recordedAt:null,handover:'Not recorded',acknowledgement:'Awaiting staff handover',followUp:false,appointments:[]};
  const regs=d.registrations.filter(r=>r.bookingId===bookingId);check(regs.length<=1,'unavailable','Registration evidence needs review.');const r=regs[0];
  if(r){validateRegistrationRecord(r);check(r.caseId===c.id&&r.customerId===p.profileId&&r.ventureId===p.ventureId&&r.plotId===p.plot.id&&r.generation===s.generation,'unavailable','Registration relationships need review.');}
  const hs=d.completions.handovers.filter(h=>h.bookingId===bookingId),acks=d.completions.acknowledgements.filter(a=>a.bookingId===bookingId);check(hs.length<=1&&acks.length<=1,'unavailable','Handover evidence needs review.');const h=hs[0],ack=acks[0];
  if(h){validateStaffHandover(h);const version=d.summaries.versions.find(v=>v.id===h.summary.id);check(r&&h.caseId===c.id&&h.customerId===p.profileId&&h.generation===s.generation&&h.registration.id===r.id&&h.registration.fingerprint===r.integrity&&h.registration.evidenceFingerprint===r.evidenceFingerprint&&version&&registrationFingerprint(version)===registrationFingerprint(h.summary),'unavailable','Handover relationships need review.');}
  if(ack){check(h,'unavailable','Acknowledgement is missing its handover.');validateHandoverAcknowledgement(ack,h);}
  const appointments=scopedAppointments(d.appointments,{caseId:c.id,bookingId,registrationRecorded:!!r});
  for(const a of appointments)check(instant(a.slot.scheduledAt)&&a.history.every(h=>instant(h.changedAt)),'unavailable','Appointment information needs review.');
  return {status:r?'Registration recorded (Demo)':'Preparing',reference:r?.reference??null,recordedAt:r?.recordedAt??null,handover:h?'Handover recorded (Demo)':'Not recorded',acknowledgement:ack?'Acknowledged by customer':h?'Awaiting customer acknowledgement':'Awaiting staff handover',followUp:!!r&&!currentReady,appointments:appointments.map(a=>publicRegistrationAppointment(a,at))};
}
export function getSupportPurchaseContext(s:DemoState,bookingId:string,requestId:string,at=new Date().toISOString()):ReturnType<typeof computeSupportContext>{
  if(s.serverView?.supportContext){supportRequestAccess(s,bookingId,requestId);const v=s.serverView.supportContext[bookingId+':'+requestId];check(v,'unavailable','This request context is unavailable.');return structuredClone(v);}
  return computeSupportContext(s,bookingId,requestId,at);
}
function computeSupportContext(s:DemoState,bookingId:string,requestId:string,at:string){
  const r=supportRequestAccess(s,bookingId,requestId),p=supportPurchase(s,bookingId,true);validateSupportRequest(s,r);
  let documents:{label:string;accepted:number|null;required:number|null;issue:string}={label:'Unavailable',accepted:null,required:null,issue:'Document progress is unavailable and needs review.'};
  try{const cs=s.documents.cases.filter(c=>c.bookingId===bookingId);check(cs.length<=1,'unavailable','Document cases need review.');if(cs[0])documents={...readiness(s,documentCase(s,cs[0].id)),issue:''};else documents={label:'Checklist not assigned',accepted:null,required:null,issue:''};}catch{/* Isolated ancillary issue, never a support gate. */}
  const f=collectionProjection(s,bookingId,at),financial={available:!!f.financial,sale:f.financial?.total??null,collected:f.financial?.amountPaid??null,outstanding:f.financial?.outstanding??null,schedule:p.price.balance===0?'No instalments required':p.schedule?.selection.kind==='selected'?'Configured':'Payment schedule not configured',issue:f.issue};
  const bank=validatedPurchaseBankStatuses(s,p);const banks={referrals:bank.referrals.map(b=>({bank:b.bank.name,stage:b.stage,lastKnownAt:b.lastKnownUpdate?.at??null,availability:b.availability})),issue:bank.issue,legacyAssistance:bank.legacyAssistance?{bank:bank.legacyAssistance.bank,label:bank.legacyAssistance.label}:null,legacyIssue:bank.legacyIssue};
  let registration:ReturnType<typeof narrowRegistration>|null=null;let registrationIssue='';try{registration=narrowRegistration(s,bookingId,documents.label==='Ready for demo'&&f.financial?.outstanding===0,at);}catch{registrationIssue='Registration & Handover information is unavailable and needs review.';}
  return {accepted:{bookingId:p.id,customerName:p.customer.name,ventureName:p.venture.name,plot:r.context.plot},documents,financial,banks,registration,registrationIssue};
}
export function getProjectUpdateVersion(s:DemoState,familyId:string,versionId:string,bookingId?:string){
  const staff=supportRole(s),f=updateAccess(s,familyId,bookingId);validateUpdate(s,f);const v=supportState(s).versions.find(v=>v.id===versionId&&v.familyId===familyId);
  check(v&&(staff||['Published','Superseded'].includes(v.state)&&v.publication),'permission','This version is unavailable for the selected update.');
  return {id:v.id,familyId:f.id,ventureId:f.ventureId,ventureName:s.catalog.ventures.find(x=>x.id===f.ventureId)!.name,number:v.number,revision:v.revision,familyRevision:f.revision,state:v.state,title:v.title,body:v.body,targetDate:v.targetDate,correctionReason:v.correctionReason,publication:v.publication?{at:v.publication.at,actor:v.publication.actor.name,order:v.publication.order}:null,current:f.publishedId===v.id};
}
export function getProjectUpdateHistory(s:DemoState,familyId:string,bookingId?:string){const staff=supportRole(s),f=updateAccess(s,familyId,bookingId);validateUpdate(s,f);return supportState(s).versions.filter(v=>v.familyId===f.id&&(staff||v.publication&&['Published','Superseded'].includes(v.state))).sort((a,b)=>b.number-a.number).map(v=>getProjectUpdateVersion(s,f.id,v.id,bookingId));}
export function listProjectUpdates(s:DemoState,ventureId?:string,bookingId?:string){
  const staff=supportRole(s);let eligible:string[]=[];
  if(!staff){const ps=bookingId?[supportPurchase(s,bookingId)]:s.purchases.filter(p=>p.profileId===s.profileId);eligible=[...new Set(ps.flatMap(p=>{try{return [confirmedDocumentBooking(s,p.id).ventureId];}catch{return [];}}))];if(ventureId)check(eligible.includes(ventureId),'permission','This venture feed is unavailable for the selected purchase.');}
  const rows:ReturnType<typeof getProjectUpdateVersion>[]=[];let issues=0;
  for(const f of supportState(s).families){if(ventureId&&f.ventureId!==ventureId||!staff&&!eligible.includes(f.ventureId))continue;try{updateAccess(s,f.id,bookingId);validateUpdate(s,f);const id=staff?(f.draftId??f.publishedId):f.publishedId;if(id)rows.push(getProjectUpdateVersion(s,f.id,id,bookingId));}catch{issues++;}}
  rows.sort((a,b)=>(b.publication?.at??'').localeCompare(a.publication?.at??'')||(b.publication?.order??0)-(a.publication?.order??0)||a.familyId.localeCompare(b.familyId));return {rows,issue:issues?'Some update versions need review. Original records are retained.':''};
}
