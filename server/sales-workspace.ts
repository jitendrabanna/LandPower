import type {PoolClient} from 'pg';
import type {DatabaseService} from './service.ts';
import {RequestWorkspaceService,messageSourceHash} from './request-workspace.ts';
import {JourneyService} from './journey.ts';
import {canonical,exact,fail,hash,text,uuid} from './security.ts';
import {readState} from '../src/persistence/demoStorage.ts';
import {statusFor} from '../src/domain/inventory.ts';
import {requestSummary} from './request-workspace.ts';
import {CLOSURE_OUTCOMES,FOLLOWUP_CHANNELS,FOLLOWUP_OUTCOMES} from '../src/domain/salesWorkspace.ts';
import type {ClosureOutcome,SalesWorkflowDetail,SalesFollowup,SalesQueue,SalesActivity} from '../src/domain/salesWorkspace.ts';
import type {Enquiry} from '../src/domain/salesTypes.ts';
const iso=(v:Date|string)=>new Date(v).toISOString();
const open=(e:Enquiry)=>['New','In progress'].includes(e.progress);
const cursor=(v:unknown,total:number)=>{if(v===undefined||v===null||v==='')return total;const n=Number(v);if(!Number.isSafeInteger(n)||n<0||n>total)fail(400,'Refresh before continuing.','sales_stale');return n;};
function instant(v:unknown,optional=false):string|null {if(optional&&(v===null||v===''))return null;if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v)fail(400,'Choose a valid date and time in IST.','sales_time');return v as string;}
export class SalesWorkspaceService {
 readonly requests:RequestWorkspaceService;
 readonly service:DatabaseService;
 constructor(service:DatabaseService){this.service=service;this.requests=new RequestWorkspaceService(service);}
 async bind(db:PoolClient,session:string,ref:string,csrf?:string){const b=await this.requests.bind(db,session,ref,csrf);this.service.staff(b.actor,csrf===undefined?'view':'change');return b;}
 async revision(db:PoolClient,e:Enquiry){const docs=(await db.query('SELECT id,revision,current_version FROM rt_request_documents WHERE enquiry_ref=$1 ORDER BY id',[e.reference])).rows;return hash(canonical({revision:e.revision,documents:docs}));}
 async latest(db:PoolClient,ref:string):Promise<SalesFollowup|null>{const r=(await db.query('SELECT f.*,a.name AS actor FROM rt_sales_followups f JOIN rt_accounts a ON a.id=f.actor_id WHERE enquiry_ref=$1 ORDER BY recorded_at DESC,id DESC LIMIT 1',[ref])).rows[0];return r?{id:r.id,channel:r.channel,outcome:r.outcome,contactAt:iso(r.contact_at),recordedAt:iso(r.recorded_at),actor:r.actor,nextAt:r.next_at?iso(r.next_at):null,noteId:r.note_id,supersedes:r.supersedes,mode:r.mode}:null;}
 async scheduled(db:PoolClient,ref:string){const r=(await db.query("SELECT details FROM rt_sales_workflow_events WHERE enquiry_ref=$1 AND kind IN ('follow-up','correct','reschedule','closed') ORDER BY at DESC,id DESC LIMIT 1",[ref])).rows[0];return r?.details.nextAt??null;}
 async scheduledDate(db:PoolClient,e:Enquiry):Promise<string|null>{const r=(await db.query("SELECT details FROM rt_sales_workflow_events WHERE enquiry_ref=$1 AND kind IN ('follow-up','correct','reschedule','closed') ORDER BY at DESC,id DESC LIMIT 1",[e.reference])).rows[0];return r?r.details.nextDate??null:e.followUpDate||null;}
 async notes(db:PoolClient,e:Enquiry){const rows=(await db.query('SELECT DISTINCT ON(message_id) id,message_id,source_checksum,approved_at FROM rt_request_message_publications WHERE enquiry_ref=$1 ORDER BY message_id,revision DESC',[e.reference])).rows;return rows.filter(r=>e.messages.some(m=>m.id===r.message_id&&messageSourceHash(m)===r.source_checksum)).map(r=>({id:r.id,at:iso(r.approved_at)}));}
 async queue(session:string,query:Record<string,unknown>):Promise<SalesQueue>{
  const q=exact(query,['q','progress','venture','due','before']),search=text(q.q??'','Search',100,false).toLowerCase();
  if(q.progress&&!['New','In progress','Closed','Converted'].includes(String(q.progress))||q.due&&!['true','false'].includes(String(q.due)))fail(400,'Choose a valid queue filter.','sales_invalid');
  return this.service.transaction(async db=>{
   const a=await this.service.actor(db,session);this.service.staff(a);const state=readState(JSON.stringify(await new JourneyService(this.service).state(db)));
   const schedules=(await db.query("SELECT DISTINCT ON(enquiry_ref) enquiry_ref,details FROM rt_sales_workflow_events WHERE kind IN ('follow-up','correct','reschedule','closed') ORDER BY enquiry_ref,at DESC,id DESC")).rows;
   const next=new Map(schedules.map(r=>[r.enquiry_ref,r.details.nextAt as string|null]));
   const dateOnly=new Map(schedules.map(r=>[r.enquiry_ref,r.details.nextDate as string|null]));
   const legacyDate=(e:Enquiry)=>dateOnly.has(e.reference)?dateOnly.get(e.reference)??null:e.followUpDate||null;
   const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   const due=(e:Enquiry)=>!!next.get(e.reference)&&Date.parse(next.get(e.reference)!)<=Date.now()||!!legacyDate(e)&&legacyDate(e)!<=today;
   const all=state.sales.enquiries,rows=all.filter(e=>(!q.progress||e.progress===q.progress)&&(!q.venture||e.ventureId===q.venture)&&(q.due!=='true'||due(e))&&[e.reference,e.contact.name,e.contact.email,e.contact.mobile,e.context.venture].some(v=>v.toLowerCase().includes(search))).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
   const end=cursor(q.before,rows.length),start=Math.max(0,end-20);
   return {items:rows.slice(start,end).reverse().map(e=>({summary:requestSummary(e),name:e.contact.name,source:e.source.channel,nextAt:next.get(e.reference)??null,nextDate:legacyDate(e),assignment:'Unassigned Sales'})),next:start||null,counts:{open:all.filter(open).length,closed:all.filter(e=>e.progress==='Closed').length,due:all.filter(due).length},ventures:state.catalog.ventures.map(v=>({id:v.id,name:v.name}))};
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
  const docs=await this.requests.documents(db,e,'sales'),scheduledNext=await this.scheduled(db,ref),scheduledDate=await this.scheduledDate(db,e);
  const followup=await this.latest(db,ref),approvedNotes=await this.notes(db,e),duplicates=state.sales.enquiries.filter(x=>x.id!==e.id&&open(x)&&(e.customerId?x.customerId===e.customerId:!x.customerId&&x.contact.email.toLowerCase()===e.contact.email.toLowerCase()&&x.contact.mobile===e.contact.mobile)).map(x=>({reference:x.reference,plot:x.context.plot}));
  const closureChoices:ClosureOutcome[]=!open(e)||e.linkedPurchaseId?[]:['notProceeding',...(followup?.outcome==='No answer'?['unreachable' as const]:[]),...(plot&&statusFor(plot,state)!=='Available'?['unavailable' as const]:[]),...(duplicates.length?['duplicate' as const]:[]),...(followup?.outcome==='Contacted'&&approvedNotes.length?['outside' as const]:[])];
  let bank:SalesWorkflowDetail['bank']=null;
  if(e.bookingRequest?.funding==='bank'&&e.bookingRequest.preferredBank){
   const p=(await db.query('SELECT p.*,a.name AS actor FROM rt_sales_bank_preparations p JOIN rt_accounts a ON a.id=p.actor_id WHERE enquiry_ref=$1 ORDER BY created_at DESC,id DESC LIMIT 1',[ref])).rows[0];
   const ids=p?.document_versions??[],versions=ids.length?(await db.query('SELECT v.id,v.number,d.kind,d.current_version FROM rt_request_document_versions v JOIN rt_request_documents d ON d.id=v.document_id WHERE v.id=ANY($1::uuid[]) AND d.enquiry_ref=$2',[ids,ref])).rows:[];
   bank={name:e.bookingRequest.preferredBank.name,status:p?'Preparation in progress':'Preference recorded',preparedAt:p?iso(p.created_at):null,preparedBy:p?.actor??null,versions:versions.map(v=>({id:v.id,number:v.number,type:v.kind,current:v.id===v.current_version})),authorisation:'Not recorded',historicalReferrals:state.bankLoans?.referrals.filter(r=>r.origin.kind==='enquiry'&&r.origin.id===e.id).length??0};
  }
  return {reference:ref,revision:await this.revision(db,e),canChange,canPrepareBank,summary:requestSummary(e),contact:{...e.contact},assignment:'Unassigned Sales',plot:plot?{area:plot.area,facing:plot.facing,road:plot.road,availability:statusFor(plot,state)}:null,documentChoices:docs.filter(d=>d.current).map(d=>({id:d.current!.id,number:d.current!.number,type:d.type})),nextAction:!open(e)?'Review the retained enquiry history.':docs.some(d=>['Received','Under review'].includes(d.state))?'Review the received documents.':docs.some(d=>['Requested','Replacement requested'].includes(d.state))?'Await the requested documents.':scheduledNext||scheduledDate?'Follow up at the scheduled time.':'Contact the customer about the next steps.',followup,scheduledNext,scheduledDate,approvedNotes,visits:state.sales.visits.filter(v=>v.enquiryId===e.id).map(v=>({id:v.id,status:v.status,scheduledAt:v.scheduledAt})),visitRequest:e.siteVisitRequest?{date:e.siteVisitRequest.preferredDate,time:e.siteVisitRequest.preferredTime,pickup:e.siteVisitRequest.visitMode==='pickup'?'Pickup requested':e.siteVisitRequest.visitMode==='self'?'Self-arrival':null}:null,readiness:{canConfirm:false,reasons,identity:customer?customer.aadhaar_last4&&customer.aadhaar_lookup?'Supplied':'Not supplied':'Customer not linked',payment:'Verification process not configured',formalities:'Requirements not configured'},closure:e.salesResolution??null,closureChoices,duplicates,bank};
 });}
 async activity(session:string,ref:string,before?:unknown):Promise<SalesActivity>{return this.service.transaction(async db=>{
  await this.bind(db,session,ref);const rows=(await db.query('SELECT e.*,a.name AS actor FROM rt_sales_workflow_events e JOIN rt_accounts a ON a.id=e.actor_id WHERE enquiry_ref=$1 ORDER BY at,id',[ref])).rows,end=cursor(before,rows.length),start=Math.max(0,end-20);
  return {items:rows.slice(start,end).reverse().map(r=>({id:r.id,at:iso(r.at),actor:r.actor,kind:r.kind,...r.details})),next:start||null};
 });}
 async prior(db:PoolClient,op:string,actor:string,fingerprint:string){const r=(await db.query('SELECT * FROM rt_operations WHERE id=$1',[op])).rows[0];if(!r)return null;if(r.actor_id!==actor)fail(403,'This operation belongs to another account.','sales_access');if(r.action!=='sales-workspace'||r.fingerprint!==fingerprint)fail(409,'Recover the original operation before another save.','sales_identity');return r.result as {reference:string;id:string};}
 async change(session:string,csrf:string,input:unknown){
  const b=exact(input,['operationId','reference','action','data','language']),op=uuid(b.operationId),ref=text(b.reference,'Reference',40),action=String(b.action);
  if(!['en','te','hi','or'].includes(String(b.language)))fail(400,'Choose a supported language.','sales_invalid');
  const fields:Record<string,string[]>={'follow-up':['expectedRevision','channel','outcome','contactAt','nextAt','noteId','mode','supersedes'],'prepare-bank':['expectedRevision','versions'],close:['expectedRevision','outcome','canonicalReference','noteId','followupDisposition'],reopen:['expectedRevision'],'confirm-booking':['expectedRevision'],verify:['expectedRevision']};
  if(!Object.hasOwn(fields,action))fail(400,'This Sales action is unavailable.','sales_invalid');const d=exact(b.data,fields[action]),fingerprint=this.service.secrets.lookup(canonical(b));
  return this.service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[op]);await db.query('SELECT pg_advisory_xact_lock(735104316)');
   const {e,state,actor}=await this.bind(db,session,ref,csrf),prior=await this.prior(db,op,actor.id,fingerprint);if(prior)return prior;
   if(d.expectedRevision!==await this.revision(db,e))fail(409,'This enquiry or its documents changed. Refresh before continuing.','sales_stale');
   if(action==='confirm-booking'||action==='verify')fail(409,'Payment verification and final-booking rules are not configured.','sales_dependency');
   if(action==='reopen'?e.progress!=='Closed':!open(e))fail(409,'This action is not available for the current enquiry state.','sales_closed');
   let unchanged=false;const now=new Date().toISOString();let details:Record<string,unknown>={};let kind:string;
   const notes=await this.notes(db,e);if(d.noteId!==undefined&&d.noteId!==null&&!notes.some(n=>n.id===d.noteId))fail(409,'Choose a current approved note from this enquiry.','sales_note');
   if(action==='follow-up'){
    if(!FOLLOWUP_CHANNELS.includes(d.channel as never)||!FOLLOWUP_OUTCOMES.includes(d.outcome as never)||!['record','correct','reschedule'].includes(String(d.mode)))fail(400,'Choose a contact channel and outcome.','sales_invalid');
    const contactAt=instant(d.contactAt)!,nextAt=instant(d.nextAt,true),old=await this.latest(db,ref);
    if(Date.parse(contactAt)>Date.now()+60000||nextAt&&Date.parse(nextAt)<=Date.now())fail(400,'Record a past contact and choose a future follow-up.','sales_time');
    if(d.mode==='record'?d.supersedes!==null:!old||old.id!==d.supersedes)fail(409,'The follow-up changed. Refresh before continuing.','sales_stale');
    if(d.mode==='reschedule'&&(!old||d.channel!==old.channel||d.outcome!==old.outcome||contactAt!==old.contactAt||d.noteId!==old.noteId))fail(400,'Rescheduling must preserve the recorded contact.','sales_invalid');
    if(d.outcome==='Documents requested'&&!(await db.query("SELECT 1 FROM rt_request_documents WHERE enquiry_ref=$1 AND state IN ('Requested','Replacement requested')",[ref])).rowCount)fail(409,'Request the relevant documents before recording this outcome.','sales_documents');
    unchanged=d.mode!=='record'&&!!old&&old.channel===d.channel&&old.outcome===d.outcome&&old.contactAt===contactAt&&old.nextAt===nextAt&&old.noteId===(d.noteId??null);
    await db.query('INSERT INTO rt_sales_followups(id,enquiry_ref,actor_id,channel,outcome,contact_at,next_at,note_id,supersedes,mode) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[op,ref,actor.id,d.channel,d.outcome,contactAt,nextAt,d.noteId??null,d.supersedes,d.mode]);
    if(e.nextAction||e.followUpDate)e.privateHistory.push({id:op,at:now,action:'Follow-up updated',reason:'Structured follow-up recorded',previousAction:e.nextAction,previousDate:e.followUpDate});e.followUpDate='';e.nextAction='';details={channel:d.channel,outcome:d.outcome,contactAt,nextAt,supersedes:d.supersedes};kind=d.mode==='record'?'follow-up':String(d.mode);
    if(e.progress==='New'){e.progress='In progress';e.events.push({id:op,at:now,kind:'progress'});}
   }else if(action==='prepare-bank'){
    this.service.moduleAccess(actor,'bank-loans','change');const bank=e.bookingRequest?.preferredBank;
    if(e.bookingRequest?.funding!=='bank'||!bank)fail(409,'This request does not ask for bank assistance.','sales_bank');
    if(!Array.isArray(d.versions)||d.versions.length>4||new Set(d.versions).size!==d.versions.length)fail(400,'Choose current document versions.','sales_documents');
    const ids=(d.versions as unknown[]).map(uuid),rows=ids.length?(await db.query('SELECT v.id FROM rt_request_document_versions v JOIN rt_request_documents d ON d.id=v.document_id WHERE d.enquiry_ref=$1 AND d.current_version=v.id AND v.id=ANY($2::uuid[])',[ref,ids])).rows:[];
    if(rows.length!==ids.length)fail(409,'The document changed. Refresh before continuing.','sales_stale');
    await db.query('INSERT INTO rt_sales_bank_preparations(id,enquiry_ref,bank_id,bank_name,document_versions,actor_id) VALUES($1,$2,$3,$4,$5,$6)',[op,ref,bank!.id,bank!.name,JSON.stringify(ids),actor.id]);kind='bank-prepared';
   }else if(action==='close'){
    if(!Object.hasOwn(CLOSURE_OUTCOMES,String(d.outcome))||!['retain','cancel'].includes(String(d.followupDisposition)))fail(400,'Choose a supported closure outcome.','sales_outcome');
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
    const nextAt=d.followupDisposition==='retain'?await this.scheduled(db,ref):null,nextDate=d.followupDisposition==='retain'?await this.scheduledDate(db,e):null;
    e.privateHistory.push({id:op,at:now,action:'Closed',reason:CLOSURE_OUTCOMES[d.outcome as ClosureOutcome],previousAction:e.nextAction,previousDate:e.followUpDate});
    e.salesResolution={outcome:d.outcome as ClosureOutcome,at:now,actorId:actor.id,canonicalReference};e.progress='Closed';e.nextAction='';e.followUpDate='';e.events.push({id:op,at:now,kind:'closed'});
    for(const visit of state.sales.visits.filter(v=>v.enquiryId===e.id&&v.status==='Planned')){visit.status='Cancelled';visit.revision++;visit.history.push({at:now,action:'Cancelled on closure',scheduledAt:visit.scheduledAt,location:visit.location,instructions:visit.instructions,reason:CLOSURE_OUTCOMES[d.outcome as ClosureOutcome]});e.events.push({id:op+'-'+visit.id,at:now,kind:'visit-cancelled'});}
    details={outcome:CLOSURE_OUTCOMES[d.outcome as ClosureOutcome],nextAt,nextDate};kind='closed';
   }else {delete e.salesResolution;e.progress='In progress';e.events.push({id:op,at:now,kind:'reopened'});kind='reopened';}
   e.revision++;await this.requests.storeState(db,state);
   await db.query('INSERT INTO rt_sales_workflow_events(id,enquiry_ref,actor_id,kind,details) VALUES($1,$2,$3,$4,$5)',[op,ref,actor.id,kind,JSON.stringify(details)]);
   const result={reference:ref,id:op};await db.query('INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,$3,$4,$5)',[op,actor.id,'sales-workspace',fingerprint,JSON.stringify(result)]);await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[actor.id,'sales_'+action,op]);if(!unchanged&&action!=='prepare-bank')await this.service.business(db,{operationId:op,type:action==='close'?'enquiry_closed':action==='reopen'?'enquiry_reopened':d.mode==='record'?'followup_recorded':'followup_changed',entity:'enquiry',entityId:ref,reference:ref,revision:e.revision,actorId:actor.id,ventureId:e.ventureId,plotId:e.plotId});return result;
  });
 }
}
