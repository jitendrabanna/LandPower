import {customerAccess} from './customer-access.ts';
import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import type {DatabaseService} from './service.ts';
import {JourneyService} from './journey.ts';
import {canonical,exact,fail,hash,text,uuid} from './security.ts';
import {prepareRequestFile,displayFile} from './request-files.ts';
import {readState} from '../src/persistence/demoStorage.ts';
import type {Enquiry,RequestMessage} from '../src/domain/salesTypes.ts';
import type {HeaderLocale} from '../src/domain/headerLocale.ts';
import {publicText} from '../src/domain/publicLocale.ts';
import {statusFor} from '../src/domain/inventory.ts';
import {websiteText,monetaryText} from '../src/domain/websitePresentation.ts';
import {DOCUMENT_TYPES,DOCUMENT_INSTRUCTIONS,REQUEST_MESSAGE_TEMPLATES,SALES_MESSAGES} from '../src/domain/requestWorkspace.ts';
import type {DocumentType,DocumentInstruction,DocumentState,RequestDocument,RequestDocumentVersion,RequestDetail,RequestSummary,RequestList,DisplayMessage,MessagePage,ActivityPage,RequestAcknowledgement,RequestTemplateId,RequestActionResult} from '../src/domain/requestWorkspace.ts';
const reference=(v:unknown)=>{if(typeof v!=='string'||!/^ENQ-[0-9]{4,}$/.test(v))fail(400,'Choose a valid request.','request_invalid');return v as string;};
const language=(v:unknown):HeaderLocale=>{if(typeof v!=='string'||!['en','te','hi','or'].includes(v))fail(400,'Choose a supported language.','request_language');return v as HeaderLocale;};
const cursor=(v:unknown,max:number)=>{if(v===undefined||v===null||v==='')return max;const n=Number(v);if(!Number.isSafeInteger(n)||n<0||n>max)fail(400,'Refresh this request and try again.','request_stale');return n;};
const editable=(e:Enquiry)=>['New','In progress'].includes(e.progress);
const stamp=(v:Date|string)=>new Date(v).toISOString();
export const messageSourceHash=(m:RequestMessage)=>hash(canonical(m));
export function requestSummary(e:Enquiry):RequestSummary {const b=e.bookingRequest;return {reference:e.reference,venture:{id:e.ventureId,name:websiteText(e.context.venture)},plot:{id:e.plotId,number:e.context.plot},submittedAt:e.createdAt,progress:e.progress,language:b?.language??e.siteVisitRequest?.language??e.publicEnquiry?.language??'en',funding:b?.funding??null,preferredBank:b?.preferredBank??null,campaign:b?.campaign??null,booking:!!b,...(e.bookingConfirmed?{bookingConfirmed:true}:{}),...(e.salesResolution?{closure:{outcome:e.salesResolution.outcome,at:e.salesResolution.at}}:{})};}
interface DocRow {id:string;kind:DocumentType;instruction:DocumentInstruction;language:HeaderLocale;state:DocumentState;revision:number;current_version:string|null;requested_at:Date;}
interface VersionRow {id:string;document_id:string;number:number;size:number;mime:string;pages:number;created_at:Date;review:DocumentState;checksum:string}
export class RequestWorkspaceService {
 readonly service:DatabaseService;constructor(service:DatabaseService){this.service=service;}
 private async lookup(db:PoolClient,session:string,ref:string,csrf?:string){
  const actor=await this.service.actor(db,session,csrf);
  const state=readState(JSON.stringify(await new JourneyService(this.service).state(db)));
  const e=state.sales.enquiries.find(e=>e.reference===reference(ref));if(!e)fail(404,'Request not found for this account.','request_missing');

  if(actor.role==='customer'){
   const c=(await db.query('SELECT source_profile_id FROM rt_customers WHERE id=$1',[actor.customer_id])).rows[0];
   const profile=c?.source_profile_id??'customer-'+actor.customer_id;
   if(!actor.customer_id||e!.customerId!==profile||e!.bookingRequest&&(e!.bookingRequest.customerId!==actor.customer_id||e!.bookingRequest.accountId!==actor.id))fail(404,'Request not found for this account.','request_missing');
  }
  return {actor,state,e:e!};
 }
 // Preserve customer ownership checks before disclosing whether a reference exists.
 // A department grant is valid for enquiry projections only, never the private workspace.
 async enquiryView(db:PoolClient,session:string,ref:string){
  const request=await this.lookup(db,session,ref);
  this.service.moduleAccess(request.actor,'sales');
  return request;
 }
 async bind(db:PoolClient,session:string,ref:string,csrf?:string){
  const request=await this.lookup(db,session,ref,csrf);
  if(request.actor.role!=='customer')this.service.staff(request.actor,csrf===undefined?'view':'change');
  return {...request,role:request.actor.role==='customer'?'customer' as const:'sales' as const};
 }
 async list(session:string,before?:unknown):Promise<RequestList>{return this.service.transaction(async db=>{
  const a=await this.service.actor(db,session);if(a.role!=='customer'||!a.customer_id)fail(403,'Customer access is required.');
  const c=(await db.query('SELECT source_profile_id FROM rt_customers WHERE id=$1',[a.customer_id])).rows[0],profile=c?.source_profile_id??'customer-'+a.customer_id;
  const s=readState(JSON.stringify(await new JourneyService(this.service).state(db))),rows=s.sales.enquiries.filter(e=>e.customerId===profile&&(!e.bookingRequest||e.bookingRequest.accountId===a.id&&e.bookingRequest.customerId===a.customer_id)).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
  const end=cursor(before,rows.length),start=Math.max(0,end-20);return {items:rows.slice(start,end).reverse().map(requestSummary),next:start||null,historicalCount:s.purchases.filter(p=>p.profileId===profile).length};
 });}
 async version(db:PoolClient,v:VersionRow):Promise<RequestDocumentVersion>{
  const p=(await db.query('SELECT id,mime,pages,approved_at FROM rt_request_display_copies WHERE source_version=$1 AND source_checksum=$2 ORDER BY revision DESC LIMIT 1',[v.id,v.checksum])).rows[0];
  return {id:v.id,number:v.number,size:v.size,mime:v.mime,pages:v.pages,createdAt:stamp(v.created_at),review:v.review,preview:p?{id:p.id,mime:p.mime,pages:p.pages,approvedAt:stamp(p.approved_at)}:null};
 }
 async documents(db:PoolClient,e:Enquiry,role:'customer'|'sales'):Promise<RequestDocument[]>{
  const rows=(await db.query('SELECT id,kind,instruction,language,state,revision,current_version,requested_at FROM rt_request_documents WHERE enquiry_ref=$1 ORDER BY requested_at,id',[e.reference])).rows as DocRow[];
  const result:RequestDocument[]=[];
  for(const d of rows){const v=d.current_version?(await db.query('SELECT id,document_id,number,size,mime,pages,created_at,review,checksum FROM rt_request_document_versions WHERE id=$1 AND document_id=$2',[d.current_version,d.id])).rows[0] as VersionRow:undefined;
   const count=Number((await db.query('SELECT count(*) FROM rt_request_document_versions WHERE document_id=$1',[d.id])).rows[0].count);
   result.push({id:d.id,type:d.kind,instruction:d.instruction,language:d.language,state:d.state,revision:d.revision,requestedAt:stamp(d.requested_at),current:v?await this.version(db,v):null,versionCount:count,canUpload:role==='customer'&&editable(e)&&d.state!=='Accepted for this request'});
  }return result;
 }
 // Manual Sales replies are publications to the customer's My Requests inbox.
 // Guest enquiries have no authenticated destination. Never infer one from contact text.
 private async manualMessaging(db:PoolClient,e:Enquiry,lock=false){
  const result={revision:e.revision,available:false,receipt:false};
  if(!e.customerId||!editable(e)||!(await customerAccess(db,lock)).customerLoginEnabled)return result;
  const accounts=await db.query(`SELECT a.id,c.id AS customer FROM rt_customers c JOIN rt_accounts a ON a.customer_id=c.id
   WHERE a.role='customer' AND a.active AND coalesce(c.source_profile_id,'customer-'||c.id::text)=$1
   ${lock?'FOR SHARE OF a,c':''}`,[e.customerId]);
  const request=e.bookingRequest;
  if(accounts.rows.length!==1||request&&(request.accountId!==accounts.rows[0].id||request.customerId!==accounts.rows[0].customer))return result;
  result.available=true;
  if(request&&(await db.query("SELECT to_regclass('rt_booking_queue') AS present")).rows[0].present){
   result.receipt=!!(await db.query(`SELECT 1 FROM rt_booking_queue q
    JOIN rt_booking_submissions s ON s.reference=q.reference AND s.revision=q.revision
    JOIN rt_booking_approvals a ON a.reference=q.reference
    WHERE q.enquiry_ref=$1 AND q.status IN ('Pending Admin Approval','Approved') AND s.received
    AND a.source_id=$2 AND a.plot_id=$3 AND a.venture_id=$4 AND a.account_id=$5 AND a.customer_id=$6`,
    [e.reference,request.operationId,e.plotId,e.ventureId,request.accountId,request.customerId])).rowCount;
  }
  return result;
 }
 templates(role:'customer'|'sales',docs:RequestDocument[],open:boolean,bank=false):RequestTemplateId[]{return open?(Object.keys(REQUEST_MESSAGE_TEMPLATES) as RequestTemplateId[]).filter(id=>!Object.hasOwn(SALES_MESSAGES,id)&&REQUEST_MESSAGE_TEMPLATES[id].role===role&&(id!=='sales-bank-authorisation'||bank)&&(id!=='customer-uploaded'||docs.length>0&&docs.every(d=>d.current&&!['Requested','Replacement requested'].includes(d.state)))&&(!['customer-help','sales-upload'].includes(id)||docs.some(d=>['Requested','Replacement requested'].includes(d.state)))&&(id!=='sales-clearer'||docs.some(d=>d.state==='Replacement requested'))):[];}
 async detail(session:string,ref:string):Promise<RequestDetail>{return this.service.transaction(async db=>{
  const b=await this.bind(db,session,ref),docs=await this.documents(db,b.e,b.role),p=b.state.catalog.plots.find(p=>p.id===b.e.plotId&&p.ventureId===b.e.ventureId);
  let canManage=false;if(b.role==='sales')try{this.service.staff(b.actor,'change');canManage=true;}catch{/* Read-only Sales assignment. */}
  return {...(canManage?{manualMessaging:await this.manualMessaging(db,b.e)}:{}),summary:requestSummary(b.e),customerName:b.e.contact.name,role:b.role,canManage,canWrite:editable(b.e)&&(b.role==='customer'||canManage),plotFacts:p?{area:p.area,facing:p.facing,road:p.road,availability:statusFor(p,b.state)}:null,documents:docs,templates:this.templates(b.role,docs,editable(b.e)&&(b.role==='customer'||canManage),b.e.bookingRequest?.funding==='bank'),nextDocumentId:docs.find(d=>['Requested','Replacement requested'].includes(d.state))?.id??null};
 });}
 async history(session:string,ref:string,documentId:string,before?:unknown){return this.service.transaction(async db=>{
  await this.bind(db,session,ref);if(!(await db.query('SELECT 1 FROM rt_request_documents WHERE id=$1 AND enquiry_ref=$2',[uuid(documentId),ref])).rowCount)fail(404,'Document not found.','document_missing');
  const rows=(await db.query('SELECT id,document_id,number,size,mime,pages,created_at,review,checksum FROM rt_request_document_versions WHERE document_id=$1 ORDER BY number',[documentId])).rows as VersionRow[];
  const end=cursor(before,rows.length),start=Math.max(0,end-10);return {items:await Promise.all(rows.slice(start,end).reverse().map(v=>this.version(db,v))),next:start||null};
 });}
 async messages(session:string,ref:string,before?:unknown):Promise<MessagePage>{return this.service.transaction(async db=>{
  const {e}=await this.bind(db,session,ref),rows=e.messages,end=cursor(before,rows.length),start=Math.max(0,end-20),items:DisplayMessage[]=[];
  for(const m of rows.slice(start,end)){
   const meta=m.requestMeta,template=meta?.templateId&&REQUEST_MESSAGE_TEMPLATES[meta.templateId];
   const initial=e.bookingRequest?.operationId===m.id&&m.text===publicText(e.bookingRequest.language,'Booking request received. Sales follow-up requested.');
   const controlled=!!template&&template.role===meta!.author&&m.text===publicText(meta!.language,template.text);
   const p=(await db.query('SELECT body,language,revision FROM rt_request_message_publications WHERE enquiry_ref=$1 AND message_id=$2 AND source_checksum=$3 ORDER BY revision DESC LIMIT 1',[ref,m.id,messageSourceHash(m)])).rows[0];
   items.push({id:m.id,at:m.at,author:initial?'system':meta?.author??'history',language:initial?e.bookingRequest!.language:controlled?meta!.language:meta?.language??p?.language??null,body:initial||controlled?m.text:p?.body??null,state:initial||controlled||p?'Published':'Received for review',source:initial||controlled?'Website':meta?.source??'Earlier history',...(p?{approvalRevision:p.revision}:{})});
  }return {items,next:start||null};
 });}
 async activity(session:string,ref:string,before?:unknown):Promise<ActivityPage>{return this.service.transaction(async db=>{
  const {e}=await this.bind(db,session,ref),r=(await db.query('SELECT a.id,a.kind,a.at,d.kind AS document_type FROM rt_request_activity a LEFT JOIN rt_request_documents d ON d.id=a.document_id WHERE a.enquiry_ref=$1 ORDER BY a.id',[ref])).rows;
  const all=[...e.events.map(v=>({id:'event-'+v.id,at:v.at,kind:v.kind})),...r.map(v=>({id:'activity-'+v.id,at:stamp(v.at),kind:v.kind,...(v.document_type?{documentType:v.document_type as DocumentType}:{})}))].sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id)),end=cursor(before,all.length),start=Math.max(0,end-20);return {items:all.slice(start,end).reverse(),next:start||null};
 });}
 async acknowledgement(session:string,ref:string):Promise<RequestAcknowledgement>{return this.service.transaction(async db=>{const {e}=await this.bind(db,session,ref);return {reference:e.reference,submittedAt:e.createdAt,customerName:e.contact.name,venture:websiteText(e.context.venture),plot:e.context.plot,funding:e.bookingRequest?.funding??null,preferredBank:e.bookingRequest?.preferredBank?.name??null,campaign:e.bookingRequest?.campaign??null,language:e.bookingRequest?.language??e.siteVisitRequest?.language??e.publicEnquiry?.language??'en'};});}
 async copy(session:string,ref:string,copyId:string){return this.service.transaction(async db=>{
  await this.bind(db,session,ref);const r=(await db.query('SELECT c.bytes,c.mime,c.id,v.number,d.kind FROM rt_request_display_copies c JOIN rt_request_document_versions v ON v.id=c.source_version AND v.checksum=c.source_checksum JOIN rt_request_documents d ON d.id=v.document_id WHERE c.id=$1 AND d.enquiry_ref=$2 AND c.revision=(SELECT max(revision) FROM rt_request_display_copies WHERE source_version=v.id)',[uuid(copyId),ref])).rows[0];if(!r)fail(404,'Document received. Preview unavailable.','preview_unavailable');return {bytes:r.bytes as Buffer,mime:r.mime as string,filename:'Land-Power-'+ref+'-preview-v'+r.number+(r.mime==='application/pdf'?'.pdf':'.png')};
 });}
 async event(db:PoolClient,ref:string,actor:string,kind:string,document?:string,version?:string){await db.query('INSERT INTO rt_request_activity(enquiry_ref,actor_id,kind,document_id,version_id) VALUES($1,$2,$3,$4,$5)',[ref,actor,kind,document??null,version??null]);}
 async storeState(db:PoolClient,state:Awaited<ReturnType<RequestWorkspaceService['bind']>>['state']){state.revision++;await db.query('UPDATE rt_demo_journey SET state=$1,revision=revision+1 WHERE id=1',[JSON.stringify(state)]);}
 async prior(db:PoolClient,id:string,actor:string,fingerprint:string){const p=(await db.query('SELECT actor_id,action,fingerprint,result FROM rt_operations WHERE id=$1',[id])).rows[0];if(!p)return null;if(p.actor_id!==actor)fail(403,'This operation belongs to another account.','request_access');if(p.action!=='request-workspace'||p.fingerprint!==fingerprint)fail(409,'Recover the original operation before another save.','request_identity');return p.result as RequestActionResult;}
 async change(session:string,csrf:string,input:unknown):Promise<RequestActionResult>{
  const b=exact(input,['operationId','reference','action','data','language']),op=uuid(b.operationId),ref=reference(b.reference),locale=language(b.language),action=text(b.action,'Action',40);
  const fields:Record<string,string[]>={'request-documents':['types','instruction'],upload:['documentId','expectedRevision','filename','mime','base64'],review:['documentId','versionId','expectedRevision','decision'],message:['templateId'],'sales-message':['templateId','expectedRevision']};
  if(!Object.hasOwn(fields,action))fail(400,'This request action is unavailable.','request_invalid');const d=exact(b.data,fields[action]),fingerprint=this.service.secrets.lookup(canonical(b));
  const previous=await this.service.transaction(async db=>{const {actor}=await this.bind(db,session,ref,csrf);return this.prior(db,op,actor.id,fingerprint);});if(previous)return previous;
  const file=action==='upload'?await prepareRequestFile(d.filename,d.base64,d.mime):null;
  return this.service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[op]);await db.query('SELECT pg_advisory_xact_lock(735104316)');
   const bound=await this.bind(db,session,ref,csrf),{actor,e,role,state}=bound,prior=await this.prior(db,op,actor.id,fingerprint);if(prior)return prior;
   if(!editable(e))fail(409,'This request is closed. Its history remains available.','request_closed');let result:RequestActionResult;
   if(action==='request-documents'){
    if(role!=='sales')fail(403,'Sales access is required.','request_access');
    if(!Array.isArray(d.types)||!d.types.length||d.types.length>4||new Set(d.types).size!==d.types.length||d.types.some(k=>typeof k!=='string'||!Object.hasOwn(DOCUMENT_TYPES,k))||typeof d.instruction!=='string'||!Object.hasOwn(DOCUMENT_INSTRUCTIONS,d.instruction))fail(400,'Choose documents and an instruction.','document_requirement');
    const kinds=d.types as DocumentType[];
    if(d.instruction==='receipt'&&kinds.some(k=>k!=='receipt'))fail(400,'Choose an instruction appropriate to these documents.','document_requirement');let created=0;
    for(const kind of kinds){const id=randomUUID();const r=await db.query('INSERT INTO rt_request_documents(id,enquiry_ref,kind,instruction,language,requested_by) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(enquiry_ref,kind) DO NOTHING RETURNING id',[id,ref,kind,d.instruction,locale,actor.id]);if(r.rowCount){created++;await this.event(db,ref,actor.id,'document-requested',id);}}
    result={reference:ref,id:op,unchanged:created===0};
   }else if(action==='upload'||action==='review'){
    const doc=(await db.query('SELECT id,kind,instruction,language,state,revision,current_version,requested_at FROM rt_request_documents WHERE id=$1 AND enquiry_ref=$2 FOR UPDATE',[uuid(d.documentId),ref])).rows[0] as DocRow|undefined;if(!doc)fail(404,'Document not found.','document_missing');
    if(typeof d.expectedRevision!=='number'||doc!.revision!==d.expectedRevision)fail(409,'The document changed. Refresh before continuing.','document_stale');
    if(action==='upload'){
     if(role!=='customer')fail(403,'Only the owning customer can upload here.','request_access');if(doc!.state==='Accepted for this request')fail(409,'Ask Sales to request a replacement before uploading.','document_accepted');
     const id=randomUUID(),number=Number((await db.query('SELECT coalesce(max(number),0)+1 AS number FROM rt_request_document_versions WHERE document_id=$1',[doc!.id])).rows[0].number);
     await db.query('INSERT INTO rt_request_document_versions(id,document_id,number,original,private_filename,checksum,mime,size,pages,uploaded_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[id,doc!.id,number,file!.bytes,file!.filename,file!.checksum,file!.mime,file!.size,file!.pages,actor.id]);
     await db.query("UPDATE rt_request_documents SET current_version=$2,state='Received',revision=revision+1 WHERE id=$1",[doc!.id,id]);await this.event(db,ref,actor.id,'document-received',doc!.id,id);result={reference:ref,id};
    }else{
     if(role!=='sales')fail(403,'Sales access is required.','request_access');const version=uuid(d.versionId);
     if(version!==doc!.current_version||!['Under review','Replacement requested','Accepted for this request'].includes(String(d.decision))||typeof d.decision!=='string')fail(409,'The document changed. Refresh before continuing.','document_stale');
     if(doc!.state===d.decision){result={reference:ref,id:version,unchanged:true};}else {await db.query('UPDATE rt_request_document_versions SET review=$2 WHERE id=$1 AND document_id=$3',[version,d.decision,doc!.id]);await db.query('UPDATE rt_request_documents SET state=$2,revision=revision+1 WHERE id=$1',[doc!.id,d.decision]);await this.event(db,ref,actor.id,d.decision==='Under review'?'document-review-started':d.decision==='Replacement requested'?'replacement-requested':'document-accepted',doc!.id,version);result={reference:ref,id:version};}
    }
   }else{
    if(action==='sales-message'){
     if(role!=='sales')fail(403,'Sales access is required.','request_access');
     if(typeof d.templateId!=='string'||!Object.hasOwn(SALES_MESSAGES,d.templateId))fail(400,'Choose an available message.','message_template');
     const target=await this.manualMessaging(db,e,true);
     if(!target.available||d.templateId==='sales-booking-receipt'&&!target.receipt)fail(409,'This message is unavailable.','message_unavailable');
     if(d.expectedRevision!==target.revision)fail(409,'Refresh this request and try again.','request_stale');
    }else{
     const docs=await this.documents(db,e,role),available=this.templates(role,docs,true,e.bookingRequest?.funding==='bank');if(typeof d.templateId!=='string'||!available.includes(d.templateId as RequestTemplateId))fail(400,'Choose an available message.','message_template');
    }
    const id=op,template=d.templateId as RequestTemplateId,at=new Date().toISOString();e.messages.push({id,at,text:publicText(locale,REQUEST_MESSAGE_TEMPLATES[template].text),requestMeta:{authorId:actor.id,author:role,language:locale,templateId:template,source:'Website'}});e.events.push({id,at,kind:'message'});e.revision++;await this.storeState(db,state);if(template==='customer-callback')await this.event(db,ref,actor.id,'callback-requested');result={reference:ref,id};
   }
   await db.query('INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,$3,$4,$5)',[op,actor.id,'request-workspace',fingerprint,JSON.stringify(result)]);await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[actor.id,'request_'+action,result.id]);
   if(!result.unchanged)await this.service.business(db,{operationId:op,type:action==='message'||action==='sales-message'?(role==='customer'?'customer_message':'team_reply'):action==='request-documents'?'documents_requested':action==='upload'?'document_uploaded':d.decision==='Replacement requested'?'document_replacement':'document_reviewed',entity:'enquiry',entityId:ref,reference:ref,revision:e.revision,actorId:actor.id,ventureId:e.ventureId,plotId:e.plotId});return result;
  });
 }

 // These methods are intentionally NOT HTTP routes. Preparation/review runs through the authenticated local operator tool.
 async originalForReview(session:string,ref:string,versionId:string){return this.service.transaction(async db=>{const b=await this.bind(db,session,ref);this.service.staff(b.actor,'change');const r=(await db.query('SELECT v.original,v.checksum,v.mime,v.id,(SELECT coalesce(max(revision),0) FROM rt_request_display_copies WHERE source_version=v.id) AS publication_revision FROM rt_request_document_versions v JOIN rt_request_documents d ON d.id=v.document_id WHERE v.id=$1 AND d.enquiry_ref=$2',[uuid(versionId),ref])).rows[0];if(!r)fail(404,'Document not found.');return {bytes:r.original as Buffer,checksum:r.checksum as string,mime:r.mime as string,publicationRevision:r.publication_revision as number};});}
 async messageForReview(session:string,ref:string,messageId:string){return this.service.transaction(async db=>{const b=await this.bind(db,session,ref);this.service.staff(b.actor,'change');const m=b.e.messages.find(m=>m.id===messageId);if(!m)fail(404,'Message not found.');const revision=Number((await db.query('SELECT coalesce(max(revision),0) AS revision FROM rt_request_message_publications WHERE enquiry_ref=$1 AND message_id=$2',[ref,messageId])).rows[0].revision);return {message:structuredClone(m!),sourceChecksum:messageSourceHash(m!),publicationRevision:revision};});}
 async offsite(session:string,csrf:string,input:unknown):Promise<RequestActionResult>{
  const b=exact(input,['operationId','reference','action','data']),op=uuid(b.operationId),ref=reference(b.reference),action=text(b.action,'Action',40);
  const fields:Record<string,string[]>={'publish-copy':['versionId','sourceChecksum','expectedPublicationRevision','filename','mime','base64','attestation'],'capture-note':['body','language','channel'],'publish-text':['messageId','sourceChecksum','expectedPublicationRevision','body','language','attestation']};
  if(!Object.hasOwn(fields,action))fail(400,'Unsupported review action.');const d=exact(b.data,fields[action]),fingerprint=this.service.secrets.lookup(canonical(b));
  const previous=await this.service.transaction(async db=>{const {actor}=await this.bind(db,session,ref,csrf);this.service.staff(actor,'change');return this.prior(db,op,actor.id,fingerprint);});if(previous)return previous;
  if(action.startsWith('publish-')&&(d.attestation!=='reviewed-amount-free'||typeof d.sourceChecksum!=='string'||!/^[a-f0-9]{64}$/.test(d.sourceChecksum)||typeof d.expectedPublicationRevision!=='number'||!Number.isSafeInteger(d.expectedPublicationRevision)||d.expectedPublicationRevision<0))fail(400,'Exact source review and publication revision are required.');
  const file=action==='publish-copy'?await displayFile(await prepareRequestFile(d.filename,d.base64,d.mime)):null;
  return this.service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[op]);await db.query('SELECT pg_advisory_xact_lock(735104316)');
   const {actor,e,state}=await this.bind(db,session,ref,csrf);this.service.staff(actor,'change');const prior=await this.prior(db,op,actor.id,fingerprint);if(prior)return prior;let id:string=randomUUID(),unchanged=false;
   if(action==='publish-copy'){
    const v=(await db.query('SELECT v.id,v.checksum,d.id AS document_id,d.current_version FROM rt_request_document_versions v JOIN rt_request_documents d ON d.id=v.document_id WHERE v.id=$1 AND d.enquiry_ref=$2 FOR UPDATE OF d',[uuid(d.versionId),ref])).rows[0];
    if(!v||v.current_version!==v.id||v.checksum!==d.sourceChecksum)fail(409,'The source version changed. Review the exact current original.');
    const revision=Number((await db.query('SELECT coalesce(max(revision),0) AS revision FROM rt_request_display_copies WHERE source_version=$1',[v.id])).rows[0].revision);if(revision!==d.expectedPublicationRevision)fail(409,'The approved copy changed. Review the current publication.');
    const last=(await db.query('SELECT id,checksum FROM rt_request_display_copies WHERE source_version=$1 AND revision=$2',[v.id,revision])).rows[0];unchanged=last?.checksum===file!.checksum;
    await db.query('INSERT INTO rt_request_display_copies(id,source_version,source_checksum,bytes,checksum,mime,pages,size,approved_by,revision) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[id,v.id,v.checksum,file!.bytes,file!.checksum,file!.mime,file!.pages,file!.size,actor.id,revision+1]);await this.event(db,ref,actor.id,'preview-published',v.document_id,v.id);
   }else if(action==='capture-note'){
    const locale=language(d.language);if(typeof d.body!=='string'||!d.body.trim()||d.body.length>1000||!['Telephone','In person','External correspondence'].includes(String(d.channel))||typeof d.channel!=='string')fail(400,'Provide an original note, language and actual channel.');
    id=op;const at=new Date().toISOString();e.messages.push({id,at,text:d.body as string,requestMeta:{authorId:actor.id,author:'sales-recorded',language:locale,source:d.channel as 'Telephone'|'In person'|'External correspondence'}});e.events.push({id,at,kind:'message'});e.revision++;await this.storeState(db,state);
   }else{
    const m=e.messages.find(m=>m.id===d.messageId),locale=language(d.language);if(!m||messageSourceHash(m)!==d.sourceChecksum)fail(409,'The source message changed. Review the exact original.');
    if(m!.requestMeta?.templateId||e.bookingRequest?.operationId===m!.id)fail(400,'Server-controlled messages cannot be rewritten.');
    if(m!.requestMeta?.language&&m!.requestMeta.language!==locale)fail(400,'Keep the original writer language.');
    if(typeof d.body!=='string'||!d.body.trim()||d.body.length>1000||monetaryText.test(d.body))fail(400,'Provide reviewed amount-free display text.');
    const revision=Number((await db.query('SELECT coalesce(max(revision),0) AS revision FROM rt_request_message_publications WHERE enquiry_ref=$1 AND message_id=$2',[ref,m!.id])).rows[0].revision);if(revision!==d.expectedPublicationRevision)fail(409,'The published text changed. Review the current publication.');
    const last=(await db.query('SELECT id,body,language,source_checksum FROM rt_request_message_publications WHERE enquiry_ref=$1 AND message_id=$2 AND revision=$3',[ref,m!.id,revision])).rows[0];unchanged=!!last&&last.body===d.body&&last.language===locale&&last.source_checksum===d.sourceChecksum;
    await db.query('INSERT INTO rt_request_message_publications(id,enquiry_ref,message_id,source_checksum,body,language,revision,approved_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[id,ref,m!.id,d.sourceChecksum,d.body,locale,revision+1,actor.id]);await this.event(db,ref,actor.id,'message-published');
   }
   const result={reference:ref,id};await db.query('INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,$3,$4,$5)',[op,actor.id,'request-workspace',fingerprint,JSON.stringify(result)]);await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[actor.id,'request_'+action,id]);if(!unchanged)await this.service.business(db,{operationId:op,type:action==='capture-note'?'sales_note':action==='publish-copy'?'document_published':'message_published',entity:'enquiry',entityId:ref,reference:ref,revision:e.revision,actorId:actor.id,ventureId:e.ventureId,plotId:e.plotId});return result;
  });
 }
}
