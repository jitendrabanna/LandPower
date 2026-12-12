import {WA_BUSINESS_EVENTS,WA_ROUTING_VERSION,waBusinessMeaning} from '../src/domain/whatsappBusiness.ts';
import type {WaBusinessInput,WaBusinessSource} from '../src/domain/whatsappBusiness.ts';
import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import type {DatabaseService,Actor} from './service.ts';
import {canonical,exact,fail,uuid} from './security.ts';
import {WA_PROVIDER,WA_TEST_TEXT,WA_EVENT_LABELS,waRender,waReason} from '../src/domain/whatsapp.ts';
import type {WaEvent,WaTemplate,WaTemplateKind,WaConnection,WaSettings,WaRecipient,WaDelivery,WaDetail} from '../src/domain/whatsapp.ts';
import {whatsappConfig,MetaWhatsApp,validateWaChallenge,parseWaWebhook,classifyWaCode} from './whatsapp-provider.ts';
import type {WaConfig,WaProvider,WaStatusEvent} from './whatsapp-provider.ts';
export type WaSetting={routing_activated_at:Date|null;routing_origin:string|null;routing_environment:string|null;routing_version:number|null;controller_id:string|null;sales_id:string|null;paused:boolean;revision:number;configuration_hash:string|null;connection:WaConnection;checked_at:Date|null;webhook_hash:string|null;webhook_verified_at:Date|null;authenticated_post_at:Date|null;authenticated_post_hash:string|null;not_before:Date|null};
export type WaPayload={source?:WaBusinessSource;eventType:WaEvent;sourceEventId:string;occurredAt:string;fingerprint:string;reference:string;destination:string|null;template:WaTemplate|null;templateKind:WaTemplateKind;configurationHash:string;body:string;variables:string[]};
export type WaRow={id:string;enquiry_ref:string;account_id:string|null;actor_id:string|null;actor_revision:number;environment:string;provider_account:string;payload:WaPayload;status:string;reason:string|null;attempt_count:number;created_at:Date;updated_at:Date;next_at:Date|null;archived_at:Date|null};
export type WaAttempt={id:string;operation_id:string;number:number;provider:string;environment:string;provider_account:string;sender_id:string;configuration_hash:string;destination:string;template:WaTemplate;payload:{body:string;variables:string[]};claim_id:string;lease_until:Date;started_at:Date|null;response_at:Date|null;status:string;reason:string|null;error_code:number|null;provider_id:string|null;created_at:Date;updated_at:Date};
export type WaEnqueue={sourceEventId:string;eventType:WaEvent;reference:string;recipientAccountId:string;actorId:string;occurredAt:string};
export const waTime=(d:Date|string|null)=>d?new Date(d).toISOString():null;
export class WhatsAppService{
 service:DatabaseService;origin:string;config:WaConfig;provider:WaProvider;
 constructor(service:DatabaseService,origin:string,config=whatsappConfig(origin),provider:WaProvider=new MetaWhatsApp()){
  this.service=service;this.origin=origin;this.config=config;this.provider=provider;
  if(provider.testOnly){const u=new URL(service.pool.options.connectionString!);if(!['localhost','127.0.0.1','[::1]'].includes(u.hostname)||!/^\/radiant_whatsapp_test_[a-f0-9]{16}$/.test(u.pathname))throw Error('WhatsApp fixtures require an isolated test database.');}
 }

 /** Called only by explicit authoritative commands, in their owning transaction. */
 async business(db:PoolClient,input:WaBusinessInput){
  const s=(await db.query('SELECT * FROM rt_whatsapp_settings WHERE id=1 FOR SHARE')).rows[0] as WaSetting;
  if(!s.routing_activated_at||s.routing_origin!==this.origin||s.routing_environment!==this.config.environment)return [];
  const meaning=waBusinessMeaning(input),sourceEventId='business:'+input.operationId;
  const actor=input.actorId?(await db.query('SELECT id,role,access_revision FROM rt_accounts WHERE id=$1',[uuid(input.actorId)])).rows[0]:null;
  if(input.actorId&&!actor)throw Error('Business notification actor unavailable');
  const fingerprint=this.service.secrets.lookup(canonical(input));
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,73))',[sourceEventId+this.config.environment]);
  const existing=(await db.query("SELECT * FROM rt_outbound_operations WHERE kind='whatsapp' AND environment=$1 AND source_event_id=$2 ORDER BY recipient_slot",[this.config.environment,sourceEventId])).rows as WaRow[];
  if(existing.length){if(existing.some(r=>r.payload.fingerprint!==fingerprint))fail(409,'Business event identity changed.');return existing;}
  const occurredAt=waTime((await db.query('SELECT clock_timestamp() at')).rows[0].at)!;
  const slots:('admin'|'sales')[]=meaning.module==='sales'?['admin','sales']:['admin'],result:WaRow[]=[];
  for(const slot of slots){
   const accountId=slot==='admin'?s.controller_id:s.sales_id,recipient=await this.recipient(db,accountId,s);
   const source:WaBusinessSource={...input,reference:meaning.reference,schema:1,application:'land-power',sourceEventId,occurredAt,actorType:input.actorType??(actor?'account':'guest'),actorRole:actor?.role??(input.actorType==='provider'?'provider':'guest'),module:meaning.module,routingVersion:WA_ROUTING_VERSION,route:meaning.route,recipientSlot:slot};
   const rendered=waRender('business_update',source.reference,this.origin,source),template=this.connection(s)?.templates.business_update?.template??null;
   const reason=recipient.reason??(!this.config.configured?'configuration':!this.ready(s,'business_update')?'template':s.paused?'paused':null);
   const id=randomUUID(),ref='WA-'+id.replaceAll('-','').toUpperCase(),key=this.service.secrets.lookup(canonical(['land-power',this.config.environment,sourceEventId,'whatsapp',accountId??'unresolved:'+slot]));
   const payload:WaPayload={eventType:'business_update',sourceEventId,occurredAt,fingerprint,reference:source.reference,destination:recipient.mobile,template,templateKind:'business_update',configurationHash:this.config.configured?this.config.scopeDigest:'',body:rendered.body,variables:rendered.variables,source};
   const row=(await db.query("INSERT INTO rt_outbound_operations(id,kind,event_key,enquiry_ref,actor_id,actor_revision,account_id,provider,environment,provider_account,test_only,payload,status,reason,next_at,source_event_id,recipient_slot) VALUES($1,'whatsapp',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,clock_timestamp(),$14,$15) RETURNING *",[id,key,ref,actor?.id??null,actor?.access_revision??0,accountId,WA_PROVIDER,this.config.environment,this.config.accountId,!!this.provider.testOnly,payload,reason?'held':'queued',reason,sourceEventId,slot])).rows[0] as WaRow;
   await this.event(db,row,accountId?'Business event routed':'Required recipient unresolved',actor?.id??null,occurredAt,{sourceEventId,recipientSlot:slot,routingVersion:WA_ROUTING_VERSION});result.push(row);
  }
  return result;
 }
 /** Bind provider/template only before a first attempt; never change its captured destination. */
 async prepareBusiness(db:PoolClient,row:WaRow,s:WaSetting){
  if(!row.payload.source||row.archived_at||!['held','queued','retry_scheduled'].includes(row.status))return;
  if(new Date(row.created_at).getTime()<Date.now()-86400000){await db.query("UPDATE rt_outbound_operations SET status='expired',reason='expired',next_at=NULL WHERE id=$1",[row.id]);return;}
  if((await db.query('SELECT 1 FROM rt_outbound_attempts WHERE operation_id=$1 LIMIT 1',[row.id])).rowCount)return;
  if(!s.routing_activated_at||s.routing_origin!==this.origin||s.routing_environment!==row.environment||Date.parse(row.payload.source.occurredAt)<new Date(s.routing_activated_at).getTime())return;
  const r=await this.recipient(db,row.account_id,s);
  const reason=r.mobile!==row.payload.destination?'changed':r.reason??(row.payload.configurationHash&&row.payload.configurationHash!==this.config.scopeDigest?'scope':!this.ready(s,'business_update')?'template':s.paused?'paused':null);
  if(reason){await db.query("UPDATE rt_outbound_operations SET status='held',reason=$2,next_at=clock_timestamp()+interval '5 minutes',updated_at=clock_timestamp() WHERE id=$1",[row.id,reason]);return;}
  const payload={...row.payload,configurationHash:this.config.scopeDigest,template:this.connection(s)!.templates.business_update!.template!};
  await db.query("UPDATE rt_outbound_operations SET provider_account=$2,payload=$3,status='queued',reason=NULL,next_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=$1",[row.id,this.config.accountId,payload]);
  Object.assign(row,{provider_account:this.config.accountId,payload,status:'queued',reason:null});
 }

 async settings(db:PoolClient|DatabaseService['pool']=this.service.pool):Promise<WaSetting>{const s=(await db.query('SELECT * FROM rt_whatsapp_settings WHERE id=1')).rows[0];if(!s)fail(503,'WhatsApp settings are unavailable.');return s;}
 async allowed(session:string,csrf?:string){return this.service.transaction(async db=>{const a=await this.service.actor(db,session,csrf);await this.requireAdmin(db,a);return a;});}
 async requireAdmin(db:PoolClient,a:Actor){this.service.admin(a);this.service.moduleAccess(a,'administration','change');if(a.id!==(await this.settings(db)).controller_id)fail(403,'WhatsApp settings are available only to the assigned administrator.');}
 async recipient(db:PoolClient|DatabaseService['pool'],accountId:string|null,s:WaSetting):Promise<WaRecipient>{
  const label=accountId&&accountId===s.controller_id?'AdminLP':'SalesLP';
  if(!accountId||![s.controller_id,s.sales_id].includes(accountId))return {accountId,label,mobile:null,contactRevision:null,eligible:false,reason:'recipient',permitted:false};
  const a=(await db.query('SELECT active,role,contact_mobile,contact_revision FROM rt_accounts WHERE id=$1 FOR SHARE',[accountId])).rows[0];
  const mobile=a?.contact_mobile??null,p=(await db.query("SELECT * FROM rt_communication_preferences WHERE account_id=$1 AND channel='whatsapp' FOR SHARE",[accountId])).rows[0];
  const reason=!a?.active||a.role!==(label==='AdminLP'?'admin':'sales')?'recipient':!mobile||!/^\+[1-9]\d{6,14}$/.test(mobile)?'contact':p?.source==='opt_out'?'opt_out':!p?.permitted||p.destination!==mobile?'consent':null;
  return {accountId,label,mobile,contactRevision:a?.contact_revision??null,eligible:!reason,reason,permitted:!!p?.permitted&&p.destination===mobile};
 }
 connection(s:WaSetting){return s.configuration_hash===this.config.digest&&s.checked_at&&new Date(s.checked_at).getTime()>Date.now()-900000?s.connection:null;}
 ready(s:WaSetting,kind:WaTemplateKind='connection_check'){
  const c=this.connection(s);return this.config.configured&&c?.credentials==='Metadata access verified'&&c.sender==='Verified'&&c.subscription==='Verified'&&c.templates[kind]?.state==='Approved'&&!!c.templates[kind]?.template&&s.webhook_hash===this.config.webhookDigest&&!!s.webhook_verified_at;
 }
 async status(session:string):Promise<WaSettings>{
  await this.allowed(session);const s=await this.settings(),c=this.connection(s),recipients=await Promise.all([this.recipient(this.service.pool,s.controller_id,s),this.recipient(this.service.pool,s.sales_id,s)]);
  const delivered=(await this.service.pool.query("SELECT max(updated_at) at FROM rt_outbound_operations WHERE kind='whatsapp' AND environment=$1 AND status IN ('delivered','read')",[this.config.environment])).rows[0].at;
  return {routing:{activatedAt:waTime(s.routing_activated_at),active:!!s.routing_activated_at&&s.routing_origin===this.origin&&s.routing_environment===this.config.environment,environment:s.routing_environment,version:s.routing_version,businessTemplateReady:!!this.ready(s,'business_update')},scope:this.origin,provider:'Meta WhatsApp Cloud API',apiVersion:this.config.version||'Not configured',configured:this.config.configured,missing:this.config.missing,paused:s.paused,revision:s.revision,workerEnabled:process.env.OUTBOUND_WORKER_ENABLED==='yes',ready:!!this.ready(s),connection:c,checkedAt:waTime(s.checked_at),webhookVerifiedAt:s.webhook_hash===this.config.webhookDigest?waTime(s.webhook_verified_at):null,authenticatedPostAt:s.authenticated_post_hash===this.config.webhookDigest?waTime(s.authenticated_post_at):null,deliveredAt:waTime(delivered),recipients,preview:WA_TEST_TEXT,templateReady:c?.templates.connection_check?.state==='Approved'};
 }
 async audit(db:PoolClient,actor:string,action:string,target=actor){await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[actor,'whatsapp_'+action,target]);}
 async event(db:PoolClient,row:Pick<WaRow,'id'|'enquiry_ref'>,label:string,actor:string|null=null,occurredAt?:string,evidence:Record<string,unknown>={}){
  await db.query("INSERT INTO rt_outbound_events(operation_id,enquiry_ref,kind,label,source,actor_id,occurred_at,private_evidence) VALUES($1,$2,'whatsapp',$3,$4,$5,COALESCE($6::timestamptz,clock_timestamp()),$7)",[row.id,row.enquiry_ref,label,actor?'Administrator':'Application',actor,occurredAt??null,evidence]);
 }
 async check(session:string,csrf:string){
  const actor=await this.allowed(session,csrf);await this.service.limit('wa-check:'+actor.id,10);
  const result=await this.provider.check(this.config);
  await this.service.transaction(async db=>{await this.requireAdmin(db,await this.service.actor(db,session,csrf));await db.query('UPDATE rt_whatsapp_settings SET configuration_hash=$1,connection=$2,checked_at=clock_timestamp() WHERE id=1',[this.config.digest,result]);await this.audit(db,actor.id,'connection_checked');});
  return this.status(session);
 }
 /** Internal only. The caller's authorised business transaction also owns this enqueue. */
 async enqueue(db:PoolClient,input:WaEnqueue):Promise<WaRow>{
  exact(input,['sourceEventId','eventType','reference','recipientAccountId','actorId','occurredAt']);
  if(typeof input.sourceEventId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9:_-]{0,127}$/.test(input.sourceEventId))fail(400,'A stable source event identifier is required.');uuid(input.recipientAccountId);uuid(input.actorId);
  const s=await this.settings(db);if(![s.controller_id,s.sales_id].includes(input.recipientAccountId))fail(400,'Choose a canonical notification recipient.');
  if(!(Object.hasOwn(WA_EVENT_LABELS,input.eventType))||typeof input.reference!=='string')fail(400,'Unsupported notification event.');
  const rendered=waRender(input.eventType,input.reference,this.origin);
  const key=this.service.secrets.lookup(canonical([WA_PROVIDER,this.config.environment,input.sourceEventId,input.recipientAccountId])),fp=this.service.secrets.lookup(canonical(input));
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,73))',[key]);
  const old=(await db.query("SELECT * FROM rt_outbound_operations WHERE event_key=$1",[key])).rows[0] as WaRow|undefined;
  if(old){if(old.payload.fingerprint!==fp)fail(409,'The source event was already recorded with different details.');return old;}
  const at=Date.parse(input.occurredAt);if(!Number.isFinite(at)||at>Date.now()+60000||at<Date.now()-86400000)fail(400,'The notification event is outside its delivery window.');
  const actor=(await db.query('SELECT id,active,access_revision FROM rt_accounts WHERE id=$1 FOR SHARE',[input.actorId])).rows[0];if(!actor?.active)fail(403,'The source actor is unavailable.');
  const recipient=await this.recipient(db,input.recipientAccountId,s),c=this.connection(s),template=c?.templates[rendered.kind]?.template??null;
  const reason=input.eventType!=='connection_check'?'routing':recipient.reason??(!this.config.configured?'configuration':!this.ready(s,rendered.kind)?'connection':s.paused?'paused':null);
  const id=randomUUID(),reference='WA-'+id.replaceAll('-','').toUpperCase();
  const payload:WaPayload={eventType:input.eventType,sourceEventId:input.sourceEventId,occurredAt:input.occurredAt,fingerprint:fp,reference:input.reference,destination:recipient.mobile,template,templateKind:rendered.kind,configurationHash:this.config.scopeDigest,body:rendered.body,variables:rendered.variables};
  const row=(await db.query("INSERT INTO rt_outbound_operations(id,kind,event_key,enquiry_ref,actor_id,actor_revision,customer_id,account_id,provider,environment,provider_account,test_only,payload,status,reason,next_at) VALUES($1,'whatsapp',$2,$3,$4,$5,NULL,$6,$7,$8,$9,$10,$11,$12,$13,clock_timestamp()) RETURNING *",[id,key,reference,input.actorId,actor.access_revision,input.recipientAccountId,WA_PROVIDER,this.config.environment,this.config.accountId,!!this.provider.testOnly,payload,reason?'held':'queued',reason])).rows[0] as WaRow;
  await this.event(db,row,reason?'Notification blocked':'Notification queued',input.actorId);return row;
 }
 async mutation(session:string,csrf:string,input:unknown){
  const actor=await this.allowed(session,csrf),b=exact(input,['action','operationId','recipientAccountId','contactRevision','permitted','confirmed','paused','revision','id']);
  const op=uuid(b.operationId),fp=this.service.secrets.lookup(canonical(b));
  return this.service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(735104317)');const current=await this.service.actor(db,session,csrf);await this.requireAdmin(db,current);
   const prior=(await db.query('SELECT * FROM rt_operations WHERE id=$1',[op])).rows[0];
   if(prior){if(prior.actor_id!==actor.id||prior.action!=='whatsapp-admin'||prior.fingerprint!==fp)fail(409,'This action belongs to another operation.');return prior.result;}
   const s=await this.settings(db);let result:Record<string,unknown>;
   if(b.action==='preference'){
    const recipient=await this.recipient(db,uuid(b.recipientAccountId),s);if(!recipient.mobile||![s.controller_id,s.sales_id].includes(recipient.accountId)||recipient.contactRevision!==b.contactRevision||typeof b.permitted!=='boolean'||b.confirmed!==true)fail(400,'Record an actual permission or opt-out for the selected recipient.');
    await db.query("INSERT INTO rt_communication_preferences(account_id,channel,permitted,destination,source,recorded_by) VALUES($1,'whatsapp',$2,$3,$4,$5) ON CONFLICT(account_id,channel) DO UPDATE SET permitted=EXCLUDED.permitted,destination=EXCLUDED.destination,source=EXCLUDED.source,recorded_by=EXCLUDED.recorded_by,recorded_at=clock_timestamp()",[recipient.accountId,b.permitted,recipient.mobile,b.permitted?'recorded_permission':'opt_out',actor.id]);
    await this.audit(db,actor.id,b.permitted?'permission_recorded':'opt_out_recorded',recipient.accountId!);result={saved:true};
   }else if(b.action==='pause'){
    if(typeof b.paused!=='boolean'||b.revision!==s.revision)fail(409,'Refresh the current dispatch setting.');
    if(!b.paused&&!this.ready(s))fail(409,'Verify the connection, callback and template before resuming.');
    await db.query('UPDATE rt_whatsapp_settings SET paused=$1,revision=revision+1,changed_by=$2,changed_at=clock_timestamp() WHERE id=1',[b.paused,actor.id]);
    await this.audit(db,actor.id,b.paused?'paused':'resumed');result={paused:b.paused};
   }else if(b.action==='test'){
    const recipient=await this.recipient(db,uuid(b.recipientAccountId),s);
    if(!this.ready(s)||s.paused||!recipient.eligible||process.env.OUTBOUND_WORKER_ENABLED!=='yes'&&!this.provider.testOnly)fail(409,'Verify setup, permission and dispatch readiness before sending a test.');
    await this.service.limit('wa-test:'+actor.id,5,db);
    const row=await this.enqueue(db,{sourceEventId:op,eventType:'connection_check',reference:'',recipientAccountId:recipient.accountId!,actorId:actor.id,occurredAt:new Date().toISOString()});
    await this.audit(db,actor.id,'test_requested',recipient.accountId!);result={id:row.id,reference:row.enquiry_ref,status:row.status};
   }else if(['retry','cancel','supersede'].includes(String(b.action))){
    const row=(await db.query("SELECT * FROM rt_outbound_operations WHERE id=$1 AND kind='whatsapp' FOR UPDATE",[uuid(b.id)])).rows[0] as WaRow;
    if(!row||row.archived_at||row.environment!==this.config.environment)fail(404,'Notification unavailable.');
    const attempts=(await db.query('SELECT * FROM rt_outbound_attempts WHERE operation_id=$1 ORDER BY number DESC FOR UPDATE',[row.id])).rows as WaAttempt[];
    if(b.action==='cancel'){
     if(attempts.some(a=>a.started_at)||!['queued','held','checking'].includes(row.status))fail(409,'Only a notification with no submission attempt can be cancelled.');
     await db.query("UPDATE rt_outbound_attempts SET status='held',reason='cancelled' WHERE operation_id=$1 AND started_at IS NULL",[row.id]);
     await db.query("UPDATE rt_outbound_operations SET status='cancelled',reason='cancelled',claim_id=NULL,lease_until=NULL,next_at=NULL,updated_at=clock_timestamp() WHERE id=$1",[row.id]);
     await this.event(db,row,'Unsent notification cancelled',actor.id);result={id:row.id};
    }else if(b.action==='supersede'){
     if(attempts.some(a=>a.started_at)||!['held','queued'].includes(row.status)||row.reason!=='changed')fail(409,'Only an unsent held item can be replaced after a contact change.');
     await db.query("UPDATE rt_outbound_operations SET status='cancelled',reason='cancelled',next_at=NULL,updated_at=clock_timestamp() WHERE id=$1",[row.id]);
     if(!row.account_id||new Date(row.created_at).getTime()<Date.now()-86400000)fail(409,'This item cannot be redirected.');
     let replacement:WaRow;
     if(row.payload.source){
      const recipient=await this.recipient(db,row.account_id,s),id=randomUUID(),payload={...row.payload,destination:recipient.mobile,template:this.connection(s)?.templates.business_update?.template??null,configurationHash:this.config.scopeDigest};
      const reason=recipient.reason??(!this.ready(s,'business_update')?'template':s.paused?'paused':null);
      replacement=(await db.query("INSERT INTO rt_outbound_operations(id,kind,event_key,enquiry_ref,actor_id,actor_revision,account_id,provider,environment,provider_account,test_only,payload,status,reason,next_at,created_at) SELECT $1,'whatsapp',$2,$3,actor_id,actor_revision,account_id,provider,environment,$4,test_only,$5,$6,$7,clock_timestamp(),created_at FROM rt_outbound_operations WHERE id=$8 RETURNING *",[id,this.service.secrets.lookup('supersede:'+op),'WA-'+id.replaceAll('-','').toUpperCase(),this.config.accountId,payload,reason?'held':'queued',reason,row.id])).rows[0];
     }else replacement=await this.enqueue(db,{sourceEventId:op,eventType:row.payload.eventType,reference:row.payload.reference,recipientAccountId:row.account_id!,actorId:actor.id,occurredAt:new Date().toISOString()});
     await db.query('UPDATE rt_outbound_operations SET replaces=$2 WHERE id=$1',[replacement.id,row.id]);await this.event(db,row,'Unsent notification superseded',actor.id);result={id:replacement.id,reference:replacement.enquiry_ref};
    }else{
     if(!this.retryable(row,attempts))fail(409,'This outcome cannot be retried. Review the delivery evidence.');
     await this.prepareBusiness(db,row,s);const reason=await this.eligibility(db,row,s);if(reason)fail(409,waReason(reason));
     await db.query("UPDATE rt_outbound_operations SET status='queued',reason=NULL,next_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=$1",[row.id]);await this.event(db,row,'Retry requested',actor.id);result={id:row.id};
    }
    await this.audit(db,actor.id,String(b.action),row.account_id??actor.id);
   }else fail(400,'Unsupported WhatsApp action.');
   await db.query("INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,'whatsapp-admin',$3,$4)",[op,actor.id,fp,result!]);return result!;
  });
 }
 async eligibility(db:PoolClient|DatabaseService['pool'],row:WaRow,s:WaSetting){
  if(row.archived_at||new Date(row.created_at).getTime()<Date.now()-86400000)return 'expired';
  if(row.payload.source){if(!s.routing_activated_at||s.routing_origin!==this.origin||s.routing_environment!==row.environment||Date.parse(row.payload.source.occurredAt)<new Date(s.routing_activated_at).getTime())return 'routing';}
  else if(row.payload.eventType!=='connection_check')return 'routing';
  if(row.environment!==this.config.environment||row.provider_account!==this.config.accountId||row.payload.configurationHash!==this.config.scopeDigest)return 'scope';
  const r=await this.recipient(db,row.account_id,s);if(r.mobile!==row.payload.destination)return 'changed';if(!r.eligible)return r.reason;
  const actor=(await db.query('SELECT active,role,access_revision FROM rt_accounts WHERE id=$1 FOR SHARE',[row.actor_id])).rows[0];if(!row.payload.source&&(!actor?.active||actor.access_revision!==row.actor_revision||actor.role!=='admin'||row.actor_id!==s.controller_id))return 'permission';
  if(s.paused)return 'paused';if(!this.ready(s,row.payload.templateKind))return 'connection';
  if(canonical(row.payload.template)!==canonical(this.connection(s)?.templates[row.payload.templateKind]?.template))return 'template';
  return null;
 }
 retryable(row:WaRow,attempts:WaAttempt[]){
  return !row.archived_at&&new Date(row.created_at).getTime()>Date.now()-86400000&&row.attempt_count<3&&['failed','held'].includes(row.status)&&!attempts.some(a=>['accepted','sent','delivered','read','unconfirmed','dispatching'].includes(a.status))&&(!attempts.length||attempts.every(a=>!a.started_at||a.status==='failed'));
 }
 async present(db:PoolClient|DatabaseService['pool'],row:WaRow,s:WaSetting):Promise<WaDelivery>{
  const attempts=(await db.query('SELECT * FROM rt_outbound_attempts WHERE operation_id=$1 ORDER BY number',[row.id])).rows as WaAttempt[];
  const source=row.payload.source,meaning=source?waBusinessMeaning(source):null;
  return {...(source&&meaning?{source:{event:meaning.label,reference:meaning.reference,module:meaning.module,link:waRender('business_update',meaning.reference,this.origin,source).link!,occurredAt:source.occurredAt,entity:source.entity,entityId:source.entityId,revision:source.revision,routingVersion:source.routingVersion,outcome:!row.account_id?'Not routed':row.status==='held'?'Routed — blocked':'Routed'}}:{}),id:row.id,reference:row.enquiry_ref,recipient:source?(source.recipientSlot==='admin'?'AdminLP':'SalesLP'):row.account_id===s.controller_id?'AdminLP':row.account_id===s.sales_id?'SalesLP':'Unavailable account',destination:row.payload.destination??null,event:meaning?.label??WA_EVENT_LABELS[row.payload.eventType]??'Archived notification',status:row.status,reason:row.reason,createdAt:waTime(row.created_at)!,updatedAt:waTime(row.updated_at)!,nextAt:waTime(row.next_at),attemptCount:row.attempt_count,canRetry:this.retryable(row,attempts)&&!await this.eligibility(db,row,s),canCancel:!attempts.some(a=>a.started_at)&&['queued','held','checking'].includes(row.status),canSupersede:!attempts.some(a=>a.started_at)&&row.status==='held'&&row.reason==='changed',archived:!!row.archived_at};
 }
 async history(session:string,query:Record<string,string>){
  await this.allowed(session);exact(query,['status','recipient','before','module','event','reference']);
  const module=query.module||null,event=query.event||null,reference=query.reference||null;
  if(module&&!['sales','administration','workspace','campaigns','website-content','finance','documents','support'].includes(module)||event&&!Object.hasOwn(WA_BUSINESS_EVENTS,event)||reference&&!/^(ENQ-[0-9]{4,12}|LP-[A-Za-z0-9:_-]{1,160}|RT-RES-[A-F0-9-]{36})$/.test(reference))fail(400,'Invalid source filter.');
  const s=await this.settings(),status=query.status||null,recipient=query.recipient||null,before=query.before?uuid(query.before):null;
  if(status&&!['held','queued','checking','dispatching','accepted','sent','delivered','read','failed','unconfirmed','cancelled','retry_scheduled','expired'].includes(status)||recipient&&![s.controller_id,s.sales_id].includes(recipient))fail(400,'Invalid delivery filter.');
  const rows=(await this.service.pool.query("SELECT * FROM rt_outbound_operations WHERE kind='whatsapp' AND environment=$1 AND ($2::text IS NULL OR status=$2) AND ($3::uuid IS NULL OR account_id=$3) AND ($4::uuid IS NULL OR (created_at,id)<(SELECT created_at,id FROM rt_outbound_operations WHERE id=$4 AND kind='whatsapp' AND environment=$1)) AND ($5::text IS NULL OR payload->'source'->>'module'=$5) AND ($6::text IS NULL OR payload->'source'->>'type'=$6) AND ($7::text IS NULL OR payload->>'reference'=$7) ORDER BY created_at DESC,id DESC LIMIT 21",[this.config.environment,status,recipient,before,module,event,reference])).rows as WaRow[];
  return {items:await Promise.all(rows.slice(0,20).map(row=>this.present(this.service.pool,row,s))),next:rows.length>20?rows[19].id:null};
 }
 async detail(session:string,id:string):Promise<WaDetail>{
  await this.allowed(session);const s=await this.settings(),row=(await this.service.pool.query("SELECT * FROM rt_outbound_operations WHERE id=$1 AND kind='whatsapp' AND environment=$2",[uuid(id),this.config.environment])).rows[0] as WaRow;
  if(!row)fail(404,'Notification unavailable.');
  const attempts=(await this.service.pool.query('SELECT * FROM rt_outbound_attempts WHERE operation_id=$1 ORDER BY number',[id])).rows as WaAttempt[];
  const events=(await this.service.pool.query("SELECT id,label,occurred_at,received_at FROM rt_outbound_events WHERE operation_id=$1 AND kind='whatsapp' ORDER BY id DESC LIMIT 100",[id])).rows;
  return {delivery:await this.present(this.service.pool,row,s),body:row.archived_at?'Delivery detail retention period ended.':waRender(row.payload.eventType,row.payload.reference,this.origin,row.payload.source).body,environment:row.environment,attempts:attempts.map(a=>({id:a.id,number:a.number,destination:a.destination,senderId:a.sender_id,status:a.status,reason:a.reason,createdAt:waTime(a.created_at)!,startedAt:waTime(a.started_at),responseAt:waTime(a.response_at)})),events:events.map(e=>({id:String(e.id),label:e.label,occurredAt:waTime(e.occurred_at)!,receivedAt:waTime(e.received_at)!}))};
 }
 async challenge(query:URLSearchParams){const challenge=validateWaChallenge(this.config,query);await this.service.pool.query("UPDATE rt_whatsapp_settings SET webhook_hash=$1,webhook_verified_at=clock_timestamp(),authenticated_post_at=CASE WHEN webhook_hash=$1 THEN authenticated_post_at ELSE NULL END WHERE id=1",[this.config.webhookDigest]);return challenge;}
 async callback(body:Buffer,signature:unknown){
  const events=parseWaWebhook(this.config,body,signature);
  await this.service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(735104317)');
   for(const event of events){
    const inserted=await db.query("INSERT INTO rt_provider_events(provider,environment,provider_account,event_key,provider_id,occurred_at,verified_event) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING id",[WA_PROVIDER,this.config.environment,this.config.accountId,event.key,event.providerId,event.occurredAt,{...event,senderId:this.config.senderId}]);
    if(inserted.rowCount)await this.applyEvent(db,event);
   }
   await db.query('UPDATE rt_whatsapp_settings SET authenticated_post_at=clock_timestamp(),authenticated_post_hash=$1 WHERE id=1',[this.config.webhookDigest]);
  });
 }
 async applyEvent(db:PoolClient,event:WaStatusEvent){
  const attempts=(await db.query("SELECT * FROM rt_outbound_attempts WHERE provider=$1 AND environment=$2 AND provider_account=$3 AND sender_id=$4 AND (provider_id=$5 OR id=$6::uuid) FOR UPDATE",[WA_PROVIDER,this.config.environment,this.config.accountId,this.config.senderId,event.providerId,event.correlation])).rows as WaAttempt[];
  if(attempts.length!==1)return;
  const a=attempts[0];if(!a.started_at||event.correlation&&a.id!==event.correlation||a.provider_id&&a.provider_id!==event.providerId||event.recipient&&event.recipient!==a.destination.slice(1))return;
  const row=(await db.query('SELECT * FROM rt_outbound_operations WHERE id=$1 FOR UPDATE',[a.operation_id])).rows[0] as WaRow;
  const rank:Record<string,number>={accepted:1,sent:2,delivered:3,read:4};
  const next=event.status==='failed'?(rank[a.status]>=2?a.status:'failed'):(rank[event.status]>(rank[a.status]??0)?event.status:a.status);
  await db.query("UPDATE rt_outbound_attempts SET provider_id=$2,status=$3,reason=CASE WHEN $3='failed' THEN 'rejected' ELSE NULL END,error_code=$4,updated_at=clock_timestamp() WHERE id=$1",[a.id,event.providerId,next,event.code]);
  await db.query('UPDATE rt_provider_events SET operation_id=$1,applied=true WHERE provider=$2 AND environment=$3 AND provider_account=$4 AND event_key=$5',[row.id,WA_PROVIDER,this.config.environment,this.config.accountId,event.key]);
  await this.event(db,row,'Provider reported '+event.status,null,event.occurredAt,{attemptId:a.id,code:event.code,conflicting:next!==event.status});
  await this.summarise(db,row);await this.scheduleFailure(db,row.id);
 }
 async applyPending(db:PoolClient,attempt:WaAttempt){
  const rows=(await db.query("SELECT verified_event FROM rt_provider_events WHERE provider=$1 AND environment=$2 AND provider_account=$3 AND NOT applied AND (provider_id=$4 OR verified_event->>'correlation'=$5) ORDER BY id LIMIT 1000",[WA_PROVIDER,attempt.environment,attempt.provider_account,attempt.provider_id,attempt.id])).rows;
  for(const e of rows)if(e.verified_event.senderId===attempt.sender_id)await this.applyEvent(db,e.verified_event);
 }
 async scheduleFailure(db:PoolClient,id:string,retryAfter?:number){
  const row=(await db.query("SELECT * FROM rt_outbound_operations WHERE id=$1 FOR UPDATE",[id])).rows[0] as WaRow;
  if(row.status!=='failed'||row.archived_at)return;
  const a=(await db.query("SELECT * FROM rt_outbound_attempts WHERE operation_id=$1 ORDER BY number DESC LIMIT 1",[id])).rows[0] as WaAttempt;
  if(!a||a.status!=='failed')return;
  const reason=a.error_code===null?(a.reason??'rejected'):classifyWaCode(a.error_code);
  if(reason!=='rate_limit'){await db.query('UPDATE rt_outbound_operations SET reason=$2,next_at=NULL WHERE id=$1',[id,reason]);return;}
  if(row.attempt_count>=3||new Date(row.created_at).getTime()<Date.now()-86400000){await db.query("UPDATE rt_outbound_operations SET reason='exhausted',next_at=NULL WHERE id=$1",[id]);return;}
  const delay=Math.max(retryAfter??0,30*2**Math.max(0,row.attempt_count-1)+Math.floor(Math.random()*15));
  await db.query("UPDATE rt_outbound_operations SET status='retry_scheduled',reason='rate_limit',next_at=clock_timestamp()+($2||' seconds')::interval WHERE id=$1",[id,String(delay)]);
  await db.query("UPDATE rt_whatsapp_settings SET not_before=GREATEST(COALESCE(not_before,clock_timestamp()),clock_timestamp()+($1||' seconds')::interval) WHERE id=1",[String(delay)]);
  await this.event(db,row,'Retry scheduled after definitive rate limit',null,undefined,{attemptId:a.id});
 }
 async summarise(db:PoolClient,row:WaRow){
  const attempts=(await db.query('SELECT * FROM rt_outbound_attempts WHERE operation_id=$1 ORDER BY number DESC',[row.id])).rows as WaAttempt[];
  const positive=['read','delivered','sent','accepted'].find(state=>attempts.some(a=>a.status===state));
  if(positive){await db.query('UPDATE rt_outbound_operations SET status=$2,reason=NULL,next_at=NULL,updated_at=clock_timestamp() WHERE id=$1',[row.id,positive]);return;}
  const latest=attempts[0];if(!latest)return;
  const status=latest.status==='failed'?'failed':latest.status==='unconfirmed'?'unconfirmed':latest.status==='held'?'held':latest.status;
  await db.query('UPDATE rt_outbound_operations SET status=$2,reason=$3,updated_at=clock_timestamp() WHERE id=$1',[row.id,status,latest.reason]);
 }
}
