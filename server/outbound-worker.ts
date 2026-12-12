import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import type {Actor,DatabaseService} from './service.ts';
import {JourneyService} from './journey.ts';
import {RequestIntegrationService} from './request-integrations.ts';
import type {OutboundRecord} from './request-integrations.ts';
import {canonical,fail} from './security.ts';
import {recipientVersion} from './reference-sms.ts';
import {prepareRequestFile,bytesHash} from './request-files.ts';
import type {OutboundAdapter,DispatchResult,PrivateDispatch,VerifiedProviderEvent,OutboundKind} from './outbound-adapters.ts';
import {monetaryText} from '../src/domain/websitePresentation.ts';
import {SMS_TEMPLATE_VERSION,OUTBOUND_STATUS} from '../src/domain/requestIntegrations.ts';
import type {OutboundReason,OutboundStatus} from '../src/domain/requestIntegrations.ts';
const allowedExternal=['accepted','delivered','acknowledged','failed'] as const;
const safeReference=(v:unknown)=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9/-]{1,79}$/.test(v)&&!monetaryText.test(v)?v:null;
export class OutboundWorker {
 readonly service:DatabaseService;readonly integrations:RequestIntegrationService;
 constructor(service:DatabaseService){this.service=service;this.integrations=new RequestIntegrationService(service);}
 adapter(row:OutboundRecord){const a=this.service.outbound[row.kind];return a?.configured&&a.id===row.provider&&a.environment===row.environment&&a.account===row.provider_account?a:null;}
 async authority(db:PoolClient,row:OutboundRecord):Promise<OutboundReason|null>{
  const actor=(await db.query('SELECT * FROM rt_accounts WHERE id=$1 FOR SHARE',[row.actor_id])).rows[0],account=(await db.query('SELECT * FROM rt_accounts WHERE id=$1 FOR SHARE',[row.account_id])).rows[0];
  if(!actor?.active||actor.access_revision!==row.actor_revision||!account?.active||account.customer_id!==row.customer_id)return 'permission';
  try{if(actor.role==='customer'){if(row.kind!=='sms'||row.actor_id!==row.account_id)return 'permission';}else{this.service.staff({...actor,csrf:''} as Actor,'change');if(row.kind==='bank')this.service.moduleAccess(actor,'bank-loans','change');}}catch{return 'permission';}
  const state=await new JourneyService(this.service).state(db),e=state.sales.enquiries.find(e=>e.reference===row.enquiry_ref);
  if(!e||e.bookingRequest?.accountId!==row.account_id||e.bookingRequest.customerId!==row.customer_id)return 'authority';
  if(!['New','In progress'].includes(e.progress))return 'closed';
  if(row.kind==='sms'){
   const c=(await db.query('SELECT id,mobile,phone_verified_at FROM rt_current_customer_contacts WHERE id=$1',[row.customer_id])).rows[0];
   if(!c?.phone_verified_at)return 'contact';if(recipientVersion(c,row.account_id)!==row.payload.recipientVersion)return 'changed';
   const a=this.adapter(row),template=a?.smsTemplates?.[row.payload.language as 'en'|'te'|'hi'|'or'];
   if(!template||template.version!==SMS_TEMPLATE_VERSION||template.providerTemplateId!==row.payload.templateId)return 'language';
  }else{
   const grant=(await db.query('SELECT * FROM rt_bank_authorisations WHERE id=$1 FOR SHARE',[row.grant_id])).rows[0],scope=await this.integrations.bankScope(db,e);
   if(!grant||grant.revoked_at||grant.account_id!==row.account_id||grant.customer_id!==row.customer_id)return 'revoked';
   if(!scope?.current||scope.scope!==grant.scope_hash||scope.scope!==row.payload.scope||canonical(scope.snapshot)!==canonical(row.payload.snapshot))return 'changed';
  }
  return null;
 }
 async hold(db:PoolClient,row:OutboundRecord,reason:OutboundReason){await db.query("UPDATE rt_outbound_operations SET status='held',reason=$2,lease_until=NULL,claim_id=NULL,next_at=NULL,updated_at=clock_timestamp() WHERE id=$1",[row.id,reason]);await this.integrations.event(db,row.enquiry_ref,row.kind,'Outbound operation held',null,row.id,'Application',undefined,{reason});}
 async recoverExpired(){return this.service.transaction(async db=>{const rows=(await db.query("UPDATE rt_outbound_operations SET status='unconfirmed',reason='uncertain',claim_id=NULL,lease_until=NULL,next_at=clock_timestamp(),updated_at=clock_timestamp() WHERE kind IN ('sms','bank') AND status='dispatching' AND lease_until<clock_timestamp() RETURNING id,enquiry_ref,kind")).rows;for(const r of rows)await this.integrations.event(db,r.enquiry_ref,r.kind,'Provider outcome unconfirmed',null,r.id);return rows.length;});}
 async claim():Promise<OutboundRecord|null>{return this.service.transaction(async db=>{
  await db.query('SELECT pg_advisory_xact_lock(735104316)');
  const rows=(await db.query("SELECT * FROM rt_outbound_operations WHERE kind IN ('sms','bank') AND (status='queued' AND next_at<=clock_timestamp() OR status='checking' AND lease_until<clock_timestamp()) ORDER BY created_at,id LIMIT 20 FOR UPDATE SKIP LOCKED")).rows as OutboundRecord[];
  for(const row of rows){if(!this.adapter(row)){await this.hold(db,row,'configuration');continue;}
   const age=(await db.query("SELECT created_at<clock_timestamp()-interval '24 hours' AS stale FROM rt_outbound_operations WHERE id=$1",[row.id])).rows[0].stale;
   const reason=age?'stale':await this.authority(db,row);if(reason){await this.hold(db,row,reason);continue;}
   const claim=randomUUID();await db.query("UPDATE rt_outbound_operations SET status='checking',claim_id=$2,lease_until=clock_timestamp()+interval '2 minutes',updated_at=clock_timestamp() WHERE id=$1",[row.id,claim]);return {...row,status:'checking',claim_id:claim};
  }return null;
 });}
 async input(row:OutboundRecord,signal:AbortSignal,files=true):Promise<PrivateDispatch>{
  const documents:PrivateDispatch['documents']=[];
  if(row.kind==='bank'&&files){const snapshot=row.payload.snapshot as {documents:{id:string;checksum:string}[]};for(const d of snapshot.documents){const v=(await this.service.pool.query('SELECT v.* FROM rt_request_document_versions v JOIN rt_request_documents d ON d.id=v.document_id WHERE v.id=$1 AND d.enquiry_ref=$2',[d.id,row.enquiry_ref])).rows[0];if(!v||v.checksum!==d.checksum||bytesHash(v.original)!==d.checksum)throw Error('Source version unavailable');const file=await prepareRequestFile(v.private_filename,(v.original as Buffer).toString('base64'),v.mime);documents.push({id:d.id,mime:file.mime,checksum:file.checksum,bytes:file.bytes});}}
  return {operationId:row.id,reference:row.enquiry_ref,payload:structuredClone(row.payload),documents,signal};
 }
 async runOnce(){
  await this.recoverExpired();const row=await this.claim();if(!row)return false;const adapter=this.adapter(row)!;let input:PrivateDispatch;
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),30000);
  try{input=await this.input(row,abort.signal);if(!await Promise.race([adapter.check(input),new Promise<boolean>(resolve=>{if(abort.signal.aborted)resolve(false);else abort.signal.addEventListener('abort',()=>resolve(false),{once:true});})]))throw Error('Required facts unavailable');}catch{clearTimeout(timer);await this.service.transaction(async db=>{const r=(await db.query('SELECT * FROM rt_outbound_operations WHERE id=$1 FOR UPDATE',[row.id])).rows[0];if(r.status==='checking'&&r.claim_id===row.claim_id)await this.hold(db,r,'evidence');});return true;}
  const dispatch=await this.service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(735104316)');const r=(await db.query('SELECT * FROM rt_outbound_operations WHERE id=$1 FOR UPDATE',[row.id])).rows[0] as OutboundRecord;
   if(r.status!=='checking'||r.claim_id!==row.claim_id)return false;const reason=await this.authority(db,r);if(reason){await this.hold(db,r,reason);return false;}
   await db.query("UPDATE rt_outbound_operations SET status='dispatching',attempt_count=attempt_count+1,lease_until=clock_timestamp()+interval '2 minutes',updated_at=clock_timestamp() WHERE id=$1",[row.id]);await this.integrations.event(db,r.enquiry_ref,r.kind,'Dispatch started',null,r.id,adapter.testOnly?'Local test adapter':'Provider');return true;
  });
  if(!dispatch){clearTimeout(timer);return true;}
  // The committed dispatch marker is the ordering point for revocation. No network call is inside a transaction.
  let result:DispatchResult;try{result=await Promise.race([adapter.send(input!),new Promise<DispatchResult>(resolve=>{if(abort.signal.aborted)resolve({type:'uncertain'});else abort.signal.addEventListener('abort',()=>resolve({type:'uncertain'}),{once:true});})]);}catch{result={type:'uncertain'};}finally{clearTimeout(timer);}
  await this.finish(row.id,row.claim_id!,adapter,result);return true;
 }
 async bankEvent(db:PoolClient,row:OutboundRecord,type:'bank_accepted'|'bank_failed'|'bank_status',identity:string){
  if(row.kind!=='bank')return;
  const data=(await db.query('SELECT state FROM rt_demo_journey WHERE id=1')).rows[0]?.state;
  const enquiry=data?.sales?.enquiries?.find((e:{reference:string})=>e.reference===row.enquiry_ref);
  if(enquiry)await this.service.business(db,{operationId:'bank:'+row.id+':'+identity,type,entity:'enquiry',entityId:enquiry.id,reference:enquiry.reference,revision:enquiry.revision,ventureId:enquiry.ventureId,plotId:enquiry.plotId,actorId:null,actorType:'provider',acquisition:'provider'});
 }
 async finish(id:string,claim:string,adapter:OutboundAdapter,result:DispatchResult){await this.service.transaction(async db=>{
  const row=(await db.query('SELECT * FROM rt_outbound_operations WHERE id=$1 FOR UPDATE',[id])).rows[0] as OutboundRecord;
  if(!row||row.claim_id!==claim||this.adapter(row)!==adapter)return;
  if(result.type==='accepted'){
   if(!result.providerId||result.providerId.length>200||!['accepted','acknowledged'].includes(result.state)||row.kind==='sms'&&result.state==='acknowledged')result={type:'uncertain'};
   else{await db.query("UPDATE rt_outbound_operations SET provider_id=$2,display_reference=$3,status=CASE WHEN last_provider_event IS NULL THEN $4 ELSE status END,reason=NULL,claim_id=NULL,lease_until=NULL,next_at=clock_timestamp()+interval '1 minute',updated_at=clock_timestamp() WHERE id=$1",[id,result.providerId,row.kind==='bank'?safeReference(result.displayReference):null,result.state]);await this.integrations.event(db,row.enquiry_ref,row.kind,result.state==='acknowledged'?'Bank acknowledged the request':'Provider accepted the request',null,id,adapter.testOnly?'Local test adapter':'Provider',undefined,result.privateEvidence);if(!row.last_provider_event&&row.status!==result.state)await this.bankEvent(db,row,'bank_accepted',result.state);await this.applyPending(db,{...row,provider_id:result.providerId,status:result.state},adapter);return;}
  }
  const attempts=(await db.query('SELECT attempt_count FROM rt_outbound_operations WHERE id=$1',[id])).rows[0].attempt_count;
  const retry=result.type==='retryable'&&attempts<3,status:OutboundStatus=retry?'queued':result.type==='uncertain'?'unconfirmed':'failed',reason=retry?'retry':result.type==='uncertain'?'uncertain':result.type==='retryable'?'exhausted':'rejected';
  const delay=result.type==='retryable'?Math.max(30,Math.min(3600,result.retryAfterSeconds??30*2**attempts)):60;
  await db.query("UPDATE rt_outbound_operations SET status=$2,reason=$3,claim_id=NULL,lease_until=NULL,next_at=CASE WHEN $2 IN ('queued','unconfirmed') THEN clock_timestamp()+($4||' seconds')::interval ELSE NULL END,updated_at=clock_timestamp() WHERE id=$1",[id,status,reason,String(delay)]);await this.integrations.event(db,row.enquiry_ref,row.kind,status==='unconfirmed'?'Provider outcome unconfirmed':retry?'Retry scheduled':'Outbound operation failed',null,id,adapter.testOnly?'Local test adapter':'Provider',undefined,result.privateEvidence);
  if(status==='failed'&&row.status!=='failed')await this.bankEvent(db,row,'bank_failed','failed:'+attempts);
 });}
 async receive(adapter:OutboundAdapter,event:VerifiedProviderEvent){
  if(this.service.outbound[adapter.kind]!==adapter||!adapter.configured||!event.eventKey||event.eventKey.length>200||!event.providerId||event.providerId.length>200||!allowedExternal.includes(event.status as never)||adapter.kind==='sms'&&event.status==='acknowledged'||adapter.kind==='bank'&&event.status==='delivered'||!Number.isFinite(Date.parse(event.occurredAt)))fail(400,'Provider event could not be correlated.','integration_callback');
  // Persisted JSON and duplicate comparisons use the same representation; optional adapter fields may be undefined.
  event=JSON.parse(JSON.stringify(event)) as VerifiedProviderEvent;
  return this.service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[canonical([adapter.id,adapter.environment,adapter.account,event.eventKey])]);
   const prior=(await db.query('SELECT verified_event FROM rt_provider_events WHERE provider=$1 AND environment=$2 AND provider_account=$3 AND event_key=$4',[adapter.id,adapter.environment,adapter.account,event.eventKey])).rows[0];if(prior){if(canonical(prior.verified_event)!==canonical(event))fail(409,'Provider event identity conflicts.','integration_callback');return;}
   await db.query('INSERT INTO rt_provider_events(provider,environment,provider_account,event_key,provider_id,occurred_at,verified_event) VALUES($1,$2,$3,$4,$5,$6,$7)',[adapter.id,adapter.environment,adapter.account,event.eventKey,event.providerId,event.occurredAt,JSON.stringify(event)]);
   const row=(await db.query('SELECT * FROM rt_outbound_operations WHERE provider=$1 AND environment=$2 AND provider_account=$3 AND provider_id=$4 FOR UPDATE',[adapter.id,adapter.environment,adapter.account,event.providerId])).rows[0] as OutboundRecord|undefined;if(row)await this.applyPending(db,row,adapter);
  });
 }
 async applyPending(db:PoolClient,row:OutboundRecord,adapter:OutboundAdapter){
  const rows=(await db.query('SELECT * FROM rt_provider_events WHERE provider=$1 AND environment=$2 AND provider_account=$3 AND provider_id=$4 AND NOT applied ORDER BY id FOR UPDATE',[adapter.id,adapter.environment,adapter.account,row.provider_id])).rows;
  for(const r of rows){const prior=row.last_provider_event?(await db.query('SELECT verified_event FROM rt_provider_events WHERE provider=$1 AND environment=$2 AND provider_account=$3 AND event_key=$4',[adapter.id,adapter.environment,adapter.account,row.last_provider_event])).rows[0]?.verified_event??null:null;
   const event=r.verified_event as VerifiedProviderEvent,next=adapter.reduce({status:row.status,lastEvent:prior},event);if(next&&!allowedExternal.includes(next as never))fail(400,'Unsupported provider transition.','integration_callback');
   await db.query('UPDATE rt_provider_events SET operation_id=$2,applied=true WHERE id=$1',[r.id,row.id]);
   if(next){const changed=next!==row.status;row={...row,status:next,last_provider_event:event.eventKey};await db.query('UPDATE rt_outbound_operations SET status=$2,reason=NULL,last_provider_event=$3,updated_at=clock_timestamp() WHERE id=$1',[row.id,next,event.eventKey]);await this.integrations.event(db,row.enquiry_ref,row.kind,OUTBOUND_STATUS[next],null,row.id,adapter.testOnly?'Local test adapter':'Authenticated provider report',event.occurredAt,event.privateEvidence);if(changed)await this.bankEvent(db,row,'bank_status',this.service.secrets.lookup(event.eventKey).slice(0,32));}
  }
 }
 async callback(kind:OutboundKind,body:Buffer,headers:Record<string,string|string[]|undefined>,url:string){const adapter=this.service.outbound[kind];if(!adapter?.configured||!adapter.verifyCallback)fail(404,'This provider callback is not configured.');const event=await adapter!.verifyCallback!({body,headers,url});if(!event)fail(403,'Provider authentication failed.');await this.receive(adapter!,event!);}
 async pollOnce(){
  await this.recoverExpired();const picked=await this.service.transaction(async db=>{
   const rows=(await db.query("SELECT * FROM rt_outbound_operations WHERE kind IN ('sms','bank') AND status IN ('accepted','unconfirmed') AND poll_count<10 AND (next_at IS NULL OR next_at<=clock_timestamp()) AND (lease_until IS NULL OR lease_until<clock_timestamp()) ORDER BY updated_at LIMIT 20 FOR UPDATE SKIP LOCKED")).rows as OutboundRecord[];
   for(const row of rows){const adapter=this.adapter(row);if(!adapter?.reconcile)continue;const claim=randomUUID();await db.query("UPDATE rt_outbound_operations SET claim_id=$2,lease_until=clock_timestamp()+interval '2 minutes',poll_count=poll_count+1,next_at=clock_timestamp()+interval '5 minutes' WHERE id=$1",[row.id,claim]);return {row:{...row,claim_id:claim},adapter};}return null;
  });if(!picked)return false;
  const {row,adapter}=picked;let result:DispatchResult|VerifiedProviderEvent|null=null;const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),30000);
  try{const input=await this.input(row,abort.signal,false);result=await Promise.race([adapter.reconcile!(input,row.provider_id),new Promise<null>(resolve=>abort.signal.addEventListener('abort',()=>resolve(null),{once:true}))]);}catch{/* Unknown remains unknown; never resend on failed reconciliation. */}finally{clearTimeout(timer);}
  if(result&&'eventKey' in result){await this.receive(adapter,result);await this.service.pool.query('UPDATE rt_outbound_operations SET claim_id=NULL,lease_until=NULL WHERE id=$1 AND claim_id=$2',[row.id,row.claim_id]);}
  else if(result?.type==='accepted')await this.finish(row.id,row.claim_id!,adapter,result);
  else await this.service.pool.query('UPDATE rt_outbound_operations SET claim_id=NULL,lease_until=NULL WHERE id=$1 AND claim_id=$2',[row.id,row.claim_id]);
  return true;
 }
}
