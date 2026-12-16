import {bookingActivity,bookingApproval} from './booking-approvals.ts';
import {salesDocuments,salesDocumentActivity} from './sales-documents.ts';
import type {DemoState} from '../src/domain/types.ts';
import type {PoolClient} from 'pg';
import {eligibleSalesAgents} from './admin-users.ts';
import {permissionAllowed} from '../src/domain/accountPermissions.ts';
import type {Actor,DatabaseService} from './service.ts';
import {RequestWorkspaceService,messageSourceHash} from './request-workspace.ts';
import {JourneyService} from './journey.ts';
import {canonical,exact,fail,hash,text,uuid} from './security.ts';
import {readState} from '../src/persistence/demoStorage.ts';
import {statusFor} from '../src/domain/inventory.ts';
import {requestSummary} from './request-workspace.ts';
import {SALES_RESPONSES,isSalesResponse,RESPONSE_REMARKS_LIMIT,salesBookingPlotNumber,CLOSURE_OUTCOMES,FOLLOWUP_CHANNELS,FOLLOWUP_OUTCOMES} from '../src/domain/salesWorkspace.ts';
import type {SalesAgent,SalesOwnership,SalesAssignmentEvent,ClosureOutcome,SalesWorkflowDetail,SalesFollowup,SalesQueue,SalesActivity} from '../src/domain/salesWorkspace.ts';
import {followupStatus,followupDue} from '../src/domain/salesTime.ts';
import type {CallbackSchedule} from '../src/domain/salesTime.ts';
import type {SalesInteraction} from '../src/domain/salesWorkspace.ts';
import type {Enquiry} from '../src/domain/salesTypes.ts';
const iso=(v:Date|string)=>new Date(v).toISOString();
const open=(e:Enquiry)=>['New','In progress'].includes(e.progress);
const cursor=(v:unknown,total:number)=>{if(v===undefined||v===null||v==='')return total;const n=Number(v);if(!Number.isSafeInteger(n)||n<0||n>total)fail(400,'Refresh before continuing.','sales_stale');return n;};
function instant(v:unknown,optional=false):string|null {if(optional&&(v===null||v===''))return null;if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v)fail(400,'Choose a valid date and time in IST.','sales_time');return v as string;}
const assignable=(e:Enquiry)=>open(e)&&!e.linkedPurchaseId;
function staffLabel(a:{name:string;login:string}){
 const name=a.name?.trim();
 if(name&&!/^(?:sales|administration|admin)(?: team| agent)?(?: \(demo\))?$/i.test(name))return name;
 // Demo logins are stored case-folded. Preserve the LP branding in staff labels.
 return a.login.replace(/^([a-z])([a-z]+)lp$/,(_,first,rest)=>first.toUpperCase()+rest+'LP');
}

function ownership(e:Enquiry,actor:Actor,names:Map<string,string>):SalesOwnership{
 const last=e.salesAssignments?.at(-1),owner=last?.owner;
 const editable=assignable(e)&&permissionAllowed(actor.role,actor.permission_overrides,'sales','change');
 return {assignment:owner?names.get(owner.id)??owner.name:'Unassigned Sales',ownerId:owner?.id??null,
  assignedAt:last?.at??null,assignmentVersion:last?.id??null,
  canAssignSelf:!owner&&editable&&actor.role==='sales',canReassign:editable&&actor.role==='admin'};
}
async function ownerNames(db:PoolClient,enquiries:Enquiry[]){
 const ids=enquiries.flatMap(e=>e.salesAssignments?.at(-1)?.owner.id??[]);
 const names=new Map<string,string>();
 if(ids.length)for(const a of (await db.query('SELECT id,name,login FROM rt_accounts WHERE id=ANY($1::uuid[])',[ids])).rows)
  names.set(a.id,staffLabel(a));
 return names;
}

function callback(e:Enquiry,details?:Partial<CallbackSchedule>):CallbackSchedule{
 return {nextAt:details?.nextAt??null,nextDate:details?details.nextDate??null:e.followUpDate||null,completed:details?.completed===true};
}

function salesRemarks(value:unknown){
 if(value===undefined)return '';
 if(typeof value!=='string'||value.length>RESPONSE_REMARKS_LIMIT||
    [...value].some(c=>c.charCodeAt(0)===127||c.charCodeAt(0)<32&&!['\r','\n','\t'].includes(c)))
  fail(400,'Enter valid Sales remarks.','sales_remarks');
 return (value as string).replace(/\r\n?/g,'\n').trim();
}

export class SalesWorkspaceService {
 readonly requests:RequestWorkspaceService;
 readonly service:DatabaseService;
 constructor(service:DatabaseService){this.service=service;this.requests=new RequestWorkspaceService(service);}
 async bind(db:PoolClient,session:string,ref:string,csrf?:string){const b=await this.requests.bind(db,session,ref,csrf);this.service.staff(b.actor,csrf===undefined?'view':'change');return b;}
 async recorder(db:PoolClient,id:string){return staffLabel((await db.query('SELECT name,login FROM rt_accounts WHERE id=$1',[id])).rows[0]);}
 async revision(db:PoolClient,e:Enquiry){const docs=(await db.query('SELECT id,revision,current_version FROM rt_request_documents WHERE enquiry_ref=$1 ORDER BY id',[e.reference])).rows;const files=(await db.query('SELECT id,current_version FROM rt_sales_document_index WHERE enquiry_ref=$1 ORDER BY id',[e.reference])).rows;
  return hash(canonical({revision:e.revision,documents:docs,files}));}
 async latest(db:PoolClient,ref:string):Promise<SalesFollowup|null>{
  // A schedule-only revision has its own ID for concurrency and audit, but
  // the person and time shown for the contact still belong to the interaction.
  const r=(await db.query(`WITH latest AS (
   SELECT * FROM rt_sales_followups WHERE enquiry_ref=$1 ORDER BY recorded_at DESC,id DESC LIMIT 1
  ), interaction AS (
   SELECT * FROM rt_sales_followups WHERE enquiry_ref=$1 AND mode<>'reschedule' ORDER BY recorded_at DESC,id DESC LIMIT 1
  )
  SELECT f.*,i.recorded_at AS interaction_at,a.name,a.login,w.details
  FROM latest f JOIN interaction i ON i.enquiry_ref=f.enquiry_ref
  JOIN rt_accounts a ON a.id=i.actor_id
  LEFT JOIN rt_sales_workflow_events w ON w.id=i.id AND w.enquiry_ref=i.enquiry_ref`,[ref])).rows[0];
  return r?{
   id:r.id,channel:r.channel,outcome:r.outcome,contactAt:iso(r.contact_at),recordedAt:iso(r.interaction_at),
   actor:staffLabel(r),nextAt:r.next_at?iso(r.next_at):null,noteId:r.note_id,supersedes:r.supersedes,mode:r.mode,
   responseCode:r.details?.responseCode,remarks:r.details?.remarks,
  }:null;
 }
 async schedule(db:PoolClient,e:Enquiry){
  const r=(await db.query("SELECT details FROM rt_sales_workflow_events WHERE enquiry_ref=$1 AND kind IN ('follow-up','correct','reschedule','closed') ORDER BY at DESC,id DESC LIMIT 1",[e.reference])).rows[0];
  return callback(e,r?.details);
 }
 // Corrections replace the preceding interaction, even across schedule-only edits.
 // Use actual contact time for the card and keep write order for the edit controls.
 async recent(db:PoolClient,ref:string){
  const {rows}=await db.query(`WITH interactions AS (
   SELECT *,lead(mode) OVER (ORDER BY recorded_at,id) AS next_mode
   FROM rt_sales_followups WHERE enquiry_ref=$1 AND mode<>'reschedule'
  ), latest AS (
   SELECT DISTINCT ON (outcome) * FROM interactions WHERE next_mode IS DISTINCT FROM 'correct'
   ORDER BY outcome,contact_at DESC,recorded_at DESC,id DESC
  )
  SELECT i.contact_at,i.channel,i.outcome,a.name,a.login,w.details FROM latest i
  JOIN rt_accounts a ON a.id=i.actor_id
  LEFT JOIN rt_sales_workflow_events w ON w.id=i.id AND w.enquiry_ref=i.enquiry_ref
  ORDER BY i.contact_at DESC,i.recorded_at DESC,i.id DESC`,[ref]);
  const events:SalesInteraction[]=rows.map(r=>({channel:r.channel,outcome:r.outcome,actor:staffLabel(r),
   contactAt:iso(r.contact_at),responseCode:r.details?.responseCode,remarks:r.details?.remarks}));
  return {lastInteraction:events[0]??null,lastContact:events.find(v=>v.outcome!=='No answer'&&v.outcome!=='Other')??null};
 }
 async notes(db:PoolClient,e:Enquiry){const rows=(await db.query('SELECT DISTINCT ON(message_id) id,message_id,source_checksum,approved_at FROM rt_request_message_publications WHERE enquiry_ref=$1 ORDER BY message_id,revision DESC',[e.reference])).rows;return rows.filter(r=>e.messages.some(m=>m.id===r.message_id&&messageSourceHash(m)===r.source_checksum)).map(r=>({id:r.id,at:iso(r.approved_at)}));}
 async queue(session:string,query:Record<string,unknown>):Promise<SalesQueue>{
  const q=exact(query,['q','progress','venture','due','before']),search=text(q.q??'','Search',100,false).toLowerCase();
  if(q.progress&&!['New','In progress','Closed','Converted'].includes(String(q.progress))||q.due&&!['true','false'].includes(String(q.due)))fail(400,'Choose a valid queue filter.','sales_invalid');
  return this.service.transaction(async db=>{
   const a=await this.service.actor(db,session);this.service.staff(a);const state=readState(JSON.stringify(await new JourneyService(this.service).state(db)));
   const schedules=(await db.query(`SELECT DISTINCT ON(enquiry_ref) enquiry_ref,
    jsonb_build_object('nextAt',details->'nextAt','nextDate',details->'nextDate','completed',details->'completed') AS schedule
    FROM rt_sales_workflow_events WHERE kind IN ('follow-up','correct','reschedule','closed')
    ORDER BY enquiry_ref,at DESC,id DESC`)).rows;
   const byRef=new Map(schedules.map(r=>[r.enquiry_ref,r.schedule])),now=Date.now();
   const schedule=(e:Enquiry)=>callback(e,byRef.get(e.reference));
   const due=(e:Enquiry)=>followupDue(followupStatus(schedule(e),now));
   const all=state.sales.enquiries,rows=all.filter(e=>(!q.progress||e.progress===q.progress)&&(!q.venture||e.ventureId===q.venture)&&(q.due!=='true'||due(e))&&[e.reference,e.contact.name,e.contact.email,e.contact.mobile,e.context.venture].some(v=>v.toLowerCase().includes(search))).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
   const end=cursor(q.before,rows.length),start=Math.max(0,end-20),page=rows.slice(start,end).reverse();
   const names=await ownerNames(db,page);
   return {items:page.map(e=>({summary:requestSummary(e),name:e.contact.name,source:e.source.channel,...schedule(e),...ownership(e,a,names)})),next:start||null,counts:{open:all.filter(open).length,closed:all.filter(e=>e.progress==='Closed').length,due:all.filter(due).length},ventures:state.catalog.ventures.map(v=>({id:v.id,name:v.name}))};
  });
 }
 async detail(session:string,ref:string):Promise<SalesWorkflowDetail>{return this.service.transaction(async db=>{
  const b=await this.bind(db,session,ref),{e,state,actor}=b,plot=state.catalog.plots.find(p=>p.id===e.plotId&&p.ventureId===e.ventureId);let canChange=false,canPrepareBank=false;
  try{this.service.staff(actor,'change');canChange=true;}catch{/* Read-only scope. */}
  try{this.service.moduleAccess(actor,'bank-loans','change');canPrepareBank=canChange;}catch{/* Existing bank preparation permission. */}
  const customer=e.customerId?(await db.query("SELECT id,aadhaar_last4,aadhaar_lookup FROM rt_customers WHERE source_profile_id=$1 OR 'customer-'||id::text=$1",[e.customerId])).rows[0]:null;
  const reasons=['Payment verification and final-booking rules are not configured.'];
  if(!customer)reasons.push('Link an existing customer through the authorised customer process.');else if(!customer.aadhaar_last4||!customer.aadhaar_lookup)reasons.push('Booking identity information has not been supplied.');
  if(!plot)reasons.push('A specific plot must be linked before booking.');else if(statusFor(plot,state)!=='Available')reasons.push('The selected plot is not available.');
  if(!open(e))reasons.push('This enquiry is not open.');if(e.linkedPurchaseId)reasons.push('Historical simulated bookings cannot confirm a real booking.');
  const documents=await salesDocuments(db,ref,staffLabel);
  const docs=await this.requests.documents(db,e,'sales'),{nextAt:scheduledNext,nextDate:scheduledDate,completed}=await this.schedule(db,e);
  const recorder=await this.recorder(db,actor.id),approval=await bookingApproval(db,e,state,actor,canChange);
  const followup=await this.latest(db,ref),approvedNotes=await this.notes(db,e),duplicates=state.sales.enquiries.filter(x=>x.id!==e.id&&open(x)&&(e.customerId?x.customerId===e.customerId:!x.customerId&&x.contact.email.toLowerCase()===e.contact.email.toLowerCase()&&x.contact.mobile===e.contact.mobile)).map(x=>({reference:x.reference,plot:x.context.plot}));
  const closureChoices:ClosureOutcome[]=!open(e)||e.linkedPurchaseId||e.bookingConfirmed||approval?.history[0]?.status==='Pending Admin Approval'?[]:['notProceeding',...(followup?.outcome==='No answer'?['unreachable' as const]:[]),...(plot&&statusFor(plot,state)!=='Available'?['unavailable' as const]:[]),...(duplicates.length?['duplicate' as const]:[]),...(followup?.outcome==='Contacted'&&approvedNotes.length?['outside' as const]:[])];
  let bank:SalesWorkflowDetail['bank']=null;
  if(e.bookingRequest?.funding==='bank'&&e.bookingRequest.preferredBank){
   const p=(await db.query('SELECT p.*,a.name AS actor FROM rt_sales_bank_preparations p JOIN rt_accounts a ON a.id=p.actor_id WHERE enquiry_ref=$1 ORDER BY created_at DESC,id DESC LIMIT 1',[ref])).rows[0];
   const ids=p?.document_versions??[],versions=ids.length?(await db.query('SELECT id,number,kind,current_version FROM rt_sales_document_index WHERE id=ANY($1::uuid[]) AND enquiry_ref=$2',[ids,ref])).rows:[];
   bank={name:e.bookingRequest.preferredBank.name,status:p?'Preparation in progress':'Preference recorded',preparedAt:p?iso(p.created_at):null,preparedBy:p?.actor??null,versions:versions.map(v=>({id:v.id,number:v.number,type:v.kind,current:v.id===v.current_version})),authorisation:'Not recorded',historicalReferrals:state.bankLoans?.referrals.filter(r=>r.origin.kind==='enquiry'&&r.origin.id===e.id).length??0};
  }
  const summary=requestSummary(e);
  if(summary.booking)summary.plot.number=salesBookingPlotNumber(summary,plot);
  return {approval,reference:ref,revision:await this.revision(db,e),canChange,canPrepareBank,summary,contact:{...e.contact},...ownership(e,actor,await ownerNames(db,[e])),plot:plot?{area:plot.area,facing:plot.facing,road:plot.road,availability:statusFor(plot,state)}:null,documents,documentChoices:documents.filter(d=>d.current).map(({id,number,type})=>({id,number,type})),nextAction:!open(e)?'Review the retained enquiry history.':docs.some(d=>['Received','Under review'].includes(d.state))?'Review the received documents.':docs.some(d=>['Requested','Replacement requested'].includes(d.state))?'Await the requested documents.':scheduledNext||scheduledDate?'Follow up at the scheduled time.':'Contact the customer about the next steps.',followup,scheduledNext,scheduledDate,completed,recorder,...await this.recent(db,ref),approvedNotes,visits:state.sales.visits.filter(v=>v.enquiryId===e.id).map(v=>({id:v.id,status:v.status,scheduledAt:v.scheduledAt})),visitRequest:e.siteVisitRequest?{date:e.siteVisitRequest.preferredDate,time:e.siteVisitRequest.preferredTime,pickup:e.siteVisitRequest.visitMode==='pickup'?'Pickup requested':e.siteVisitRequest.visitMode==='self'?'Self-arrival':null}:null,readiness:{canConfirm:false,reasons,identity:customer?customer.aadhaar_last4&&customer.aadhaar_lookup?'Supplied':'Not supplied':'Customer not linked',payment:'Verification process not configured',formalities:'Requirements not configured'},closure:e.salesResolution??null,closureChoices,duplicates,bank};
 });}
 async activity(session:string,ref:string,before?:unknown):Promise<SalesActivity>{return this.service.transaction(async db=>{
  const {e}=await this.bind(db,session,ref);
  const rows=(await db.query('SELECT e.*,a.name,a.login FROM rt_sales_workflow_events e JOIN rt_accounts a ON a.id=e.actor_id WHERE enquiry_ref=$1 ORDER BY at,id',[ref])).rows;
  const items:SalesActivity['items']=rows.map(r=>({id:r.id,at:iso(r.at),actor:staffLabel(r),kind:r.kind,...r.details}));
  items.push(...await salesDocumentActivity(db,ref,staffLabel),...await bookingActivity(db,e));
  for(const event of e.salesAssignments??[])items.push({id:event.id,at:event.at,actor:event.actor.name,kind:event.kind,ownership:event});
  items.sort((a,b)=>a.at.localeCompare(b.at));
  const end=cursor(before,items.length),start=Math.max(0,end-20);
  return {items:items.slice(start,end).reverse(),next:start||null};
 });}
 async agents(session:string,ref:string):Promise<SalesAgent[]>{return this.service.transaction(async db=>{
  const {actor,e}=await this.bind(db,session,ref);
  this.service.admin(actor);this.service.staff(actor,'change');
  if(!assignable(e))fail(409,'This enquiry is no longer editable.','sales_closed');
  return (await eligibleSalesAgents(db)).filter(a=>a.id!==e.salesAssignments?.at(-1)?.owner.id)
   .map(a=>({id:a.id,name:staffLabel(a)}));
 });}

 // Called under the same operation and journey locks as the other Sales writes.
 // The history is also the ownership record. An absent history means the queue.
 private async assign(db:PoolClient,e:Enquiry,actor:Actor,action:'assign-self'|'reassign',
  d:Record<string,unknown>,op:string,fingerprint:string,state:DemoState,replay:boolean){
  const self=action==='assign-self';
  if(self){
   if(actor.role!=='sales')fail(403,'Only Sales agents can claim an enquiry.','sales_access');
  }else this.service.admin(actor);
  if(!assignable(e))fail(409,'This enquiry is no longer editable.','sales_closed');
  const last=e.salesAssignments?.at(-1),current=ownership(e,actor,await ownerNames(db,[e]));
  if(self&&last&&last.owner.id!==actor.id)fail(409,'The enquiry has an owner.','sales_assigned');
  if(replay||self&&last)return {reference:e.reference,id:current.assignmentVersion,ownership:current};
  if(!self&&d.expectedAssignment!==(last?.id??null))fail(409,'The assignment changed.','sales_assignment_stale');
  const targetId=self?actor.id:uuid(d.agentId);
  const [account]=await eligibleSalesAgents(db,targetId);
  if(!account||account.id===last?.owner.id)fail(409,'Select an eligible Sales agent.','sales_agent');
  const owner={id:account.id,name:staffLabel(account)};
  const by=self?owner:{id:actor.id,name:staffLabel((await db.query('SELECT name,login FROM rt_accounts WHERE id=$1',[actor.id])).rows[0])};
  const event:SalesAssignmentEvent={id:op,enquiryId:e.id,kind:action,at:new Date().toISOString(),actor:by,
   previous:last?{id:last.owner.id,name:current.assignment}:null,owner};
  (e.salesAssignments??=[]).push(event);
  // Assignment versions are independent so open contact/document drafts stay valid.
  await this.requests.storeState(db,state);
  const result={reference:e.reference,id:op};
  await db.query("INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,'sales-workspace',$3,$4)",[op,actor.id,fingerprint,JSON.stringify(result)]);
  await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[actor.id,'sales_'+action,op]);
  return {...result,ownership:ownership(e,actor,new Map())};
 }
 async prior(db:PoolClient,op:string,actor:string,fingerprint:string,scope='sales-workspace'){const r=(await db.query('SELECT * FROM rt_operations WHERE id=$1',[op])).rows[0];if(!r)return null;if(r.actor_id!==actor)fail(403,'This operation belongs to another account.','sales_access');if(r.action!==scope||r.fingerprint!==fingerprint)fail(409,'Recover the original operation before another save.','sales_identity');return r.result as {reference:string;id:string};}
 async change(session:string,csrf:string,input:unknown){
  const b=exact(input,['operationId','reference','action','data','language']),op=uuid(b.operationId),ref=text(b.reference,'Reference',40),action=String(b.action);
  if(!['en','te','hi','or'].includes(String(b.language)))fail(400,'Choose a supported language.','sales_invalid');
  const fields:Record<string,string[]>={'assign-self':[],reassign:['agentId','expectedAssignment'],'follow-up':['expectedRevision','channel','outcome','contactAt','nextAt','noteId','mode','supersedes','responseCode','remarks','schedule'],'prepare-bank':['expectedRevision','versions'],close:['expectedRevision','outcome','canonicalReference','noteId','followupDisposition'],reopen:['expectedRevision'],'confirm-booking':['expectedRevision'],verify:['expectedRevision']};
  if(!Object.hasOwn(fields,action))fail(400,'This Sales action is unavailable.','sales_invalid');const d=exact(b.data,fields[action]),fingerprint=this.service.secrets.lookup(canonical(b));
  return this.service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[op]);await db.query('SELECT pg_advisory_xact_lock(735104316)');
   const {e,state,actor}=await this.bind(db,session,ref,csrf),prior=await this.prior(db,op,actor.id,fingerprint);
   if(action==='assign-self'||action==='reassign')return this.assign(db,e,actor,action,d,op,fingerprint,state,!!prior);
   if(prior)return prior;
   if(d.expectedRevision!==await this.revision(db,e))fail(409,'This enquiry or its documents changed. Refresh before continuing.','sales_stale');
   if(action==='confirm-booking'||action==='verify')fail(409,'Payment verification and final-booking rules are not configured.','sales_dependency');
   if(action==='reopen'?e.progress!=='Closed':!open(e))fail(409,'This action is not available for the current enquiry state.','sales_closed');
   let unchanged=false;const now=new Date().toISOString();let details:Record<string,unknown>={};let kind:string;
   const notes=await this.notes(db,e);if(d.noteId!==undefined&&d.noteId!==null&&!notes.some(n=>n.id===d.noteId))fail(409,'Choose a current approved note from this enquiry.','sales_note');
   if(action==='follow-up'){
    if(!FOLLOWUP_CHANNELS.includes(d.channel as never)||!['record','correct','reschedule'].includes(d.mode as string))
     fail(400,'Choose a contact channel and outcome.','sales_invalid');
    const old=await this.latest(db,ref);
    if(d.mode==='record'?d.supersedes!==null:!old||old.id!==d.supersedes)fail(409,'The follow-up changed. Refresh before continuing.','sales_stale');
    const rescheduling=d.mode==='reschedule';
    // Older clients submit one of the original outcomes. For a detailed response
    // the server alone determines contact success and closure eligibility.
    const responseCode=rescheduling?old?.responseCode:d.responseCode;
    if(rescheduling&&(d.responseCode!==undefined||d.remarks!==undefined))
     fail(400,'Rescheduling cannot change a response.','sales_invalid');
    if(responseCode!==undefined&&!isSalesResponse(responseCode)||responseCode===undefined&&
       (d.remarks!==undefined||!FOLLOWUP_OUTCOMES.includes(d.outcome as never)||d.mode==='correct'&&old?.responseCode))
     fail(400,'Choose a valid customer response.','sales_response');
    const response=isSalesResponse(responseCode)?SALES_RESPONSES[responseCode]:null;
    const outcome=response?.outcome??d.outcome;
    if(response&&d.outcome!==undefined&&d.outcome!==outcome)fail(400,'The response and outcome must match.','sales_response');
    const remarks=rescheduling?undefined:salesRemarks(d.remarks);
    const contactAt=instant(d.contactAt)!;
    if(Date.parse(contactAt)>Date.now())fail(400,'Record a past interaction.','sales_time');
    if(rescheduling&&(!old||d.channel!==old.channel||outcome!==old.outcome||contactAt!==old.contactAt||d.noteId!==old.noteId))fail(400,'Rescheduling must preserve the recorded contact.','sales_invalid');
    const supplied=instant(d.nextAt??null,true);
    const schedule=d.schedule===undefined?(supplied?'set':rescheduling?'clear':'keep'):d.schedule;
    if(!['keep','clear','set','complete'].includes(schedule as string)||(schedule==='set')!==!!supplied||
       supplied&&Date.parse(supplied)<=Math.max(Date.now(),Date.parse(contactAt)))
     fail(400,'Choose a future follow-up or keep the current schedule.','sales_time');
    // A carried appointment can already be due. Validate only newly entered times.
    const current=await this.schedule(db,e);
    if(schedule==='complete'&&(d.mode!=='record'||!response||!['Contacted','Callback requested'].includes(response.outcome)||!current.nextAt&&!current.nextDate))
     fail(400,'Choose a successful contact to complete a scheduled follow-up.','sales_completion');
    const nextAt=schedule==='keep'?current.nextAt:supplied;
    const nextDate=schedule==='keep'?current.nextDate:null;
    const completed=schedule==='complete'||schedule==='keep'&&current.completed;
    if(outcome==='Documents requested'&&!(await db.query("SELECT 1 FROM rt_request_documents WHERE enquiry_ref=$1 AND state IN ('Requested','Replacement requested')",[ref])).rowCount)fail(409,'Request the relevant documents before recording this outcome.','sales_documents');
    unchanged=d.mode!=='record'&&!!old&&old.channel===d.channel&&old.outcome===outcome&&old.contactAt===contactAt&&old.nextAt===nextAt&&old.noteId===(d.noteId??null);
    await db.query('INSERT INTO rt_sales_followups(id,enquiry_ref,actor_id,channel,outcome,contact_at,next_at,note_id,supersedes,mode) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[op,ref,actor.id,d.channel,outcome,contactAt,nextAt,d.noteId??null,d.supersedes,d.mode]);
    if(e.nextAction||e.followUpDate)e.privateHistory.push({id:op,at:now,action:'Follow-up updated',reason:'Structured follow-up recorded',previousAction:e.nextAction,previousDate:e.followUpDate});
    e.followUpDate='';e.nextAction='';
    details={channel:d.channel,outcome,contactAt,nextAt,nextDate,completed,schedule,supersedes:d.supersedes,...(response?{responseCode,...(remarks?{remarks}:{})}:{})};
    kind=d.mode==='record'?'follow-up':String(d.mode);
    if(d.mode!=='reschedule'&&e.progress==='New'&&(!response||outcome==='Contacted'||outcome==='Callback requested')){
     e.progress='In progress';e.events.push({id:op,at:now,kind:'progress'});
    }
   }else if(action==='prepare-bank'){
    this.service.moduleAccess(actor,'bank-loans','change');const bank=e.bookingRequest?.preferredBank;
    if(e.bookingRequest?.funding!=='bank'||!bank)fail(409,'This request does not ask for bank assistance.','sales_bank');
    if(!Array.isArray(d.versions)||d.versions.length>4||new Set(d.versions).size!==d.versions.length)fail(400,'Choose current document versions.','sales_documents');
    const ids=(d.versions as unknown[]).map(uuid),rows=ids.length?(await db.query('SELECT id FROM rt_sales_document_index WHERE enquiry_ref=$1 AND current_version=id AND id=ANY($2::uuid[])',[ref,ids])).rows:[];
    if(rows.length!==ids.length)fail(409,'The document changed. Refresh before continuing.','sales_stale');
    await db.query('INSERT INTO rt_sales_bank_preparations(id,enquiry_ref,bank_id,bank_name,document_versions,actor_id) VALUES($1,$2,$3,$4,$5,$6)',[op,ref,bank!.id,bank!.name,JSON.stringify(ids),actor.id]);kind='bank-prepared';
   }else if(action==='close'){
    if(!Object.hasOwn(CLOSURE_OUTCOMES,String(d.outcome))||!['retain','cancel'].includes(String(d.followupDisposition)))fail(400,'Choose a supported closure outcome.','sales_outcome');
    if(e.bookingConfirmed||e.bookingRequest&&(await db.query("SELECT 1 FROM rt_booking_queue WHERE enquiry_ref=$1 AND status='Pending Admin Approval'",[ref])).rowCount)fail(409,'Review the booking request before closing this enquiry.','sales_booking_link');
    if(e.linkedPurchaseId||state.purchases.some(p=>p.enquiryId===e.id))fail(409,'A linked booking requires its separate booking or cancellation process.','sales_booking_link');
    const latest=await this.latest(db,ref),plot=state.catalog.plots.find(p=>p.id===e.plotId);
    if(d.outcome==='unreachable'&&latest?.outcome!=='No answer')fail(409,'Record the actual unsuccessful contact before using this outcome.','sales_outcome');
    if(d.outcome==='unavailable'&&(!plot||statusFor(plot,state)==='Available'))fail(409,'The selected plot is still available.','sales_outcome');
    if(d.outcome==='outside'&&(latest?.outcome!=='Contacted'||!d.noteId))fail(409,'Record the actual contact and link an approved outcome note.','sales_note');
    let canonicalReference:string|null=null;
    if(d.outcome==='duplicate'){
     const target=state.sales.enquiries.find(x=>x.reference===d.canonicalReference&&x.id!==e.id&&open(x));
     if(!target||(e.customerId?target.customerId!==e.customerId:target.customerId||target.contact.email.toLowerCase()!==e.contact.email.toLowerCase()||target.contact.mobile!==e.contact.mobile))fail(404,'Choose an authorised request for this same customer.','sales_duplicate');canonicalReference=target!.reference;
    }else if(d.canonicalReference!==null)fail(400,'A canonical reference is only used for a duplicate enquiry.','sales_invalid');
    const current=await this.schedule(db,e);
    const {nextAt,nextDate}=d.followupDisposition==='retain'?current:{nextAt:null,nextDate:null};
    e.privateHistory.push({id:op,at:now,action:'Closed',reason:CLOSURE_OUTCOMES[d.outcome as ClosureOutcome],previousAction:e.nextAction,previousDate:e.followUpDate});
    e.salesResolution={outcome:d.outcome as ClosureOutcome,at:now,actorId:actor.id,canonicalReference};e.progress='Closed';e.nextAction='';e.followUpDate='';e.events.push({id:op,at:now,kind:'closed'});
    for(const visit of state.sales.visits.filter(v=>v.enquiryId===e.id&&v.status==='Planned')){visit.status='Cancelled';visit.revision++;visit.history.push({at:now,action:'Cancelled on closure',scheduledAt:visit.scheduledAt,location:visit.location,instructions:visit.instructions,reason:CLOSURE_OUTCOMES[d.outcome as ClosureOutcome]});e.events.push({id:op+'-'+visit.id,at:now,kind:'visit-cancelled'});}
    details={outcome:CLOSURE_OUTCOMES[d.outcome as ClosureOutcome],nextAt,nextDate,completed:current.completed};kind='closed';
   }else {delete e.salesResolution;e.progress='In progress';e.events.push({id:op,at:now,kind:'reopened'});kind='reopened';}
   e.revision++;await this.requests.storeState(db,state);
   await db.query('INSERT INTO rt_sales_workflow_events(id,enquiry_ref,actor_id,kind,details) VALUES($1,$2,$3,$4,$5)',[op,ref,actor.id,kind,JSON.stringify(details)]);
   const result={reference:ref,id:op};await db.query('INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,$3,$4,$5)',[op,actor.id,'sales-workspace',fingerprint,JSON.stringify(result)]);await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[actor.id,'sales_'+action,op]);
   // Internal responses do not emit notification or business delivery events.
   if(!details.responseCode&&!unchanged&&action!=='prepare-bank')await this.service.business(db,{operationId:op,type:action==='close'?'enquiry_closed':action==='reopen'?'enquiry_reopened':d.mode==='record'?'followup_recorded':'followup_changed',entity:'enquiry',entityId:ref,reference:ref,revision:e.revision,actorId:actor.id,ventureId:e.ventureId,plotId:e.plotId});return result;
  });
 }
}
