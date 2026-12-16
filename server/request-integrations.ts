import type {PoolClient} from 'pg';
import type {DatabaseService} from './service.ts';
import type {Enquiry} from '../src/domain/salesTypes.ts';
import type {HeaderLocale} from '../src/domain/headerLocale.ts';
import {RequestWorkspaceService} from './request-workspace.ts';
import {SalesWorkspaceService} from './sales-workspace.ts';
import {canonical,exact,fail,text,uuid} from './security.ts';
import {monetaryText} from '../src/domain/websitePresentation.ts';
import {recipientVersion} from './reference-sms.ts';
import {BANK_PURPOSE,BANK_AUTHORISATION_VERSION,MANUAL_BANK_OUTCOMES,SMS_TEMPLATE_VERSION} from '../src/domain/requestIntegrations.ts';
import type {IntegrationDetail,IntegrationActivity,OutboundSummary,ManualBankOutcome,OutboundStatus,OutboundReason} from '../src/domain/requestIntegrations.ts';
const stamp=(v:Date|string)=>new Date(v).toISOString();
const isOpen=(e:Enquiry)=>['New','In progress'].includes(e.progress);
export interface BankSnapshot {bank:{id:string;name:string};purpose:string;customerId:string;accountId:string;contact:{name:string;email:string;mobile:string};venture:{id:string|null;name:string};plot:{id:string|null;number:string|null};documents:{id:string;number:number;type:string;checksum:string;review:string}[]}
export class RequestIntegrationService {
 readonly service:DatabaseService;readonly requests:RequestWorkspaceService;readonly sales:SalesWorkspaceService;
 constructor(service:DatabaseService){this.service=service;this.requests=new RequestWorkspaceService(service);this.sales=new SalesWorkspaceService(service);}
 async bankScope(db:PoolClient,e:Enquiry){
  const b=e.bookingRequest;if(b?.funding!=='bank'||!b.preferredBank||!b.customerId||!b.accountId)return null;
  const preparation=(await db.query('SELECT * FROM rt_sales_bank_preparations WHERE enquiry_ref=$1 ORDER BY created_at DESC,id DESC LIMIT 1',[e.reference])).rows[0];
  const c=(await db.query('SELECT id,name,email,mobile FROM rt_current_customer_contacts WHERE id=$1',[b.customerId])).rows[0];
  if(!preparation||!c)return {preparation:null,snapshot:null,scope:null,current:false};
  const ids=preparation.document_versions as string[],docs=ids.length?(await db.query('SELECT v.id,v.number,v.checksum,v.review,d.kind,i.current_version FROM rt_request_document_versions v JOIN rt_request_documents d ON d.id=v.document_id JOIN rt_sales_document_index i ON i.request_version=v.id AND i.enquiry_ref=d.enquiry_ref WHERE d.enquiry_ref=$1 AND v.id=ANY($2::uuid[]) ORDER BY v.id',[e.reference,ids])).rows:[];
  const current=docs.length===ids.length&&docs.every(d=>d.id===d.current_version)&&preparation.bank_id===b.preferredBank.id;
  const snapshot:BankSnapshot={bank:b.preferredBank,purpose:BANK_PURPOSE,customerId:b.customerId,accountId:b.accountId,contact:{name:c.name,email:c.email,mobile:c.mobile},venture:{id:e.ventureId,name:e.context.venture},plot:{id:e.plotId,number:e.context.plot},documents:docs.map(d=>({id:d.id,number:d.number,type:d.kind,checksum:d.checksum,review:d.review}))};
  // Business review can change independently. Consent binds source identities, not review labels.
  const material={...snapshot,documents:snapshot.documents.map(d=>({id:d.id,number:d.number,type:d.type,checksum:d.checksum}))};
  return {preparation,snapshot,scope:this.service.secrets.lookup(canonical(material)),current};
 }
 async grant(db:PoolClient,ref:string){return (await db.query('SELECT * FROM rt_bank_authorisations WHERE enquiry_ref=$1 ORDER BY granted_at DESC,id DESC LIMIT 1',[ref])).rows[0]??null;}
 async revision(db:PoolClient,e:Enquiry){const grants=(await db.query('SELECT id,revoked_at FROM rt_bank_authorisations WHERE enquiry_ref=$1 ORDER BY granted_at,id',[e.reference])).rows,ops=(await db.query('SELECT id,status,updated_at FROM rt_outbound_operations WHERE enquiry_ref=$1 ORDER BY id',[e.reference])).rows,manual=(await db.query('SELECT id FROM rt_bank_manual_events WHERE enquiry_ref=$1 ORDER BY id',[e.reference])).rows;return this.service.secrets.lookup(canonical({request:await this.sales.revision(db,e),scope:await this.bankScope(db,e),grants,ops,manual}));}
 async event(db:PoolClient,ref:string,kind:'sms'|'bank',label:string,actor:string|null,operation:string|null=null,source='Application',occurredAt=new Date().toISOString(),evidence:unknown={}){await db.query('INSERT INTO rt_outbound_events(operation_id,enquiry_ref,kind,label,source,actor_id,occurred_at,private_evidence) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[operation,ref,kind,label,source,actor,occurredAt,JSON.stringify(evidence??{})]);}
 async detail(session:string,ref:string):Promise<IntegrationDetail>{return this.service.transaction(async db=>{
  const {e,actor,role}=await this.requests.bind(db,session,ref),base=await this.requests.documents(db,e,role);let canChange=role==='customer',canBank=false;
  if(role==='sales'){try{this.service.staff(actor,'change');canChange=true;this.service.moduleAccess(actor,'bank-loans','change');canBank=true;}catch{/* Respect module permissions. */}}
  const ops=(await db.query('SELECT * FROM rt_outbound_operations WHERE enquiry_ref=$1 ORDER BY created_at DESC,id DESC LIMIT 20',[ref])).rows;
  const show=(r:typeof ops[number]):OutboundSummary=>({id:r.id,status:r.status,reason:r.reason,createdAt:stamp(r.created_at),updatedAt:stamp(r.updated_at),recipient:r.kind==='sms'&&r.payload.recipient?'•••• '+String(r.payload.recipient).slice(-4):null,bankReference:r.display_reference??null,canRelease:role==='sales'&&canChange&&r.kind==='sms'&&r.status==='held'&&r.attempt_count===0&&!!this.service.outbound.sms?.configured,canResend:role==='sales'&&canChange&&r.kind==='sms'&&['failed','delivered'].includes(r.status)&&!!this.service.outbound.sms?.configured,testOnly:r.test_only});
  const scope=await this.bankScope(db,e),g=await this.grant(db,ref);let bank:IntegrationDetail['bank']=null;
  if(scope){const current=!!g&&!g.revoked_at&&scope.current&&g.scope_hash===scope.scope;
   const ongoing=!!(await db.query("SELECT 1 FROM rt_outbound_operations WHERE enquiry_ref=$1 AND kind='bank' AND status IN ('queued','checking','dispatching','unconfirmed','accepted','acknowledged') LIMIT 1",[ref])).rowCount;
   const alreadyManual=!!(await db.query("SELECT 1 FROM rt_bank_manual_events m JOIN rt_bank_manual_evidence e ON e.id=m.evidence_id WHERE m.enquiry_ref=$1 AND e.outcome IN ('submitted','acknowledged','approved') LIMIT 1",[ref])).rowCount;
   const manual=(await db.query('SELECT m.id,m.recorded_at,a.name,e.outcome,e.occurred_at,e.display_reference FROM rt_bank_manual_events m JOIN rt_bank_manual_evidence e ON e.id=m.evidence_id JOIN rt_accounts a ON a.id=m.actor_id WHERE m.enquiry_ref=$1 ORDER BY m.recorded_at DESC,m.id DESC LIMIT 10',[ref])).rows;
   const adapter=this.service.outbound.bank;
   const blocker=!isOpen(e)?'The request is no longer open':ongoing?'A bank operation already exists. Review its status.':alreadyManual?'Review the existing manual submission before another send.':!scope.current?'Save a current selection before authorising sharing.':!current?'Current customer authorisation is required':!adapter?.configured?'The bank partner contract and connection are not configured.':null;
   const notes=await this.sales.notes(db,e),evidence=role==='sales'?(await db.query('SELECT id,note_id,outcome,occurred_at,channel FROM rt_bank_manual_evidence WHERE enquiry_ref=$1 AND bank_id=$2 AND id NOT IN(SELECT evidence_id FROM rt_bank_manual_events) ORDER BY captured_at DESC LIMIT 20',[ref,e.bookingRequest!.preferredBank!.id])).rows.filter(r=>notes.some(n=>n.id===r.note_id)):[];
   bank={name:e.bookingRequest!.preferredBank!.name,scope:scope.scope,preparationId:scope.preparation?.id??null,documents:base,selectedVersions:role==='sales'?scope.preparation?.document_versions??[]:scope.snapshot?.documents.map(d=>d.id)??[],preparationCurrent:scope.current,
    authorisation:g?{id:g.id,at:stamp(g.granted_at),bankName:g.snapshot.bank.name,state:g.revoked_at?'Revoked':current?'Current':'Needs renewal',language:g.language,versions:g.snapshot.documents.map((v:{id:string;number:number;type:never})=>({id:v.id,number:v.number,type:v.type}))}:null,
    canAuthorise:role==='customer'&&isOpen(e)&&scope.current&&!current,canRevoke:role==='customer'&&!!g&&!g.revoked_at,canSend:role==='sales'&&canBank&&!blocker,blocker,submissions:ops.filter(r=>r.kind==='bank').map(show),evidence:evidence.map(r=>({id:r.id,outcome:r.outcome,at:stamp(r.occurred_at),channel:r.channel})),manual:manual.map(r=>({id:r.id,outcome:r.outcome,at:stamp(r.occurred_at),recordedAt:stamp(r.recorded_at),actor:r.name,bankReference:r.display_reference??null}))};
  }
  return {reference:ref,revision:await this.revision(db,e),role,canChange,summary:(await import('./request-workspace.ts')).requestSummary(e),customerName:e.contact.name,sms:ops.filter(r=>r.kind==='sms').map(show),bank};
 });}
 async history(session:string,ref:string,kind:unknown,before?:unknown):Promise<IntegrationActivity>{return this.service.transaction(async db=>{
  await this.requests.bind(db,session,ref);if(!['sms','bank'].includes(String(kind)))fail(400,'Choose a valid history.','integration_invalid');const cursor=before===undefined||before===null||before===''?Number.MAX_SAFE_INTEGER:Number(before);if(!Number.isSafeInteger(cursor)||cursor<=0)fail(400,'Refresh before continuing.','integration_stale');
  const rows=(await db.query('SELECT e.id,e.label,e.source,e.occurred_at,e.received_at,a.name FROM rt_outbound_events e LEFT JOIN rt_accounts a ON a.id=e.actor_id WHERE enquiry_ref=$1 AND kind=$2 AND e.id<$3 ORDER BY e.id DESC LIMIT 21',[ref,kind,cursor])).rows;return {items:rows.slice(0,20).map(r=>({id:Number(r.id),at:stamp(r.received_at),occurredAt:stamp(r.occurred_at),kind:kind as 'sms'|'bank',label:r.label,source:r.source,actor:r.name??null})),next:rows.length>20?Number(rows[19].id):null};
 });}
 async prior(db:PoolClient,op:string,actor:string,fingerprint:string){const p=(await db.query('SELECT * FROM rt_operations WHERE id=$1',[op])).rows[0];if(!p)return null;if(p.actor_id!==actor)fail(403,'This operation belongs to another account.','integration_access');if(p.action!=='request-integrations'||p.fingerprint!==fingerprint)fail(409,'Recover the original operation before another save.','integration_identity');return p.result as {reference:string;id:string};}
 async change(session:string,csrf:string,input:unknown){
  const b=exact(input,['operationId','reference','action','data','language']),op=uuid(b.operationId),ref=text(b.reference,'Reference',40),action=String(b.action),locale=String(b.language) as HeaderLocale;
  if(!['en','te','hi','or'].includes(locale))fail(400,'Choose a supported language.','integration_invalid');
  const fields:Record<string,string[]>={authorise:['expectedRevision','scope'],revoke:['expectedRevision','grantId'],'send-bank':['expectedRevision','scope'],'release-sms':['expectedRevision','notificationId'],'resend-sms':['expectedRevision','notificationId'],'manual-bank':['expectedRevision','evidenceId']};
  if(!Object.hasOwn(fields,action))fail(400,'This integration action is unavailable.','integration_invalid');const d=exact(b.data,fields[action]),fingerprint=this.service.secrets.lookup(canonical(b));
  const account=await this.service.me(session);await this.service.limit('integration:'+account.id,30);
  return this.service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[op]);await db.query('SELECT pg_advisory_xact_lock(735104316)');
   const {e,actor,role}=await this.requests.bind(db,session,ref,csrf),prior=await this.prior(db,op,actor.id,fingerprint);if(prior)return prior;
   if(d.expectedRevision!==await this.revision(db,e))fail(409,'This request or its sharing details changed. Refresh before continuing.','integration_stale');
   if(['authorise','revoke'].includes(action)?role!=='customer':role!=='sales')fail(403,'Your account cannot perform this action.','integration_access');
   let meaningful=true;const scope=await this.bankScope(db,e),g=await this.grant(db,ref),validGrant=!!scope&&scope.current&&!!g&&!g.revoked_at&&g.scope_hash===scope.scope;
   if(action==='authorise'){
    if(!isOpen(e)||!scope?.current||!scope.snapshot||d.scope!==scope.scope)fail(409,'Save a current selection before authorising sharing.','integration_scope');
    meaningful=!validGrant;if(!validGrant)await db.query('INSERT INTO rt_bank_authorisations(id,enquiry_ref,account_id,customer_id,bank_id,purpose,scope_hash,snapshot,wording_version,language) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[op,ref,actor.id,actor.customer_id,scope!.snapshot!.bank.id,BANK_PURPOSE,scope!.scope,JSON.stringify(scope!.snapshot),BANK_AUTHORISATION_VERSION,locale]);
    await this.event(db,ref,'bank','Customer authorisation recorded',actor.id);
   }else if(action==='revoke'){
    if(!g||d.grantId!==g.id)fail(409,'Refresh the current authorisation.','integration_scope');
    meaningful=!g.revoked_at;await db.query('UPDATE rt_bank_authorisations SET revoked_at=COALESCE(revoked_at,clock_timestamp()) WHERE id=$1',[g.id]);
    await db.query("UPDATE rt_outbound_operations SET status='cancelled',reason='revoked',updated_at=clock_timestamp() WHERE grant_id=$1 AND status IN ('held','queued','checking')",[g.id]);
    await this.event(db,ref,'bank','Customer authorisation revoked',actor.id);
   }else if(action==='send-bank'){
    this.service.moduleAccess(actor,'bank-loans','change');const adapter=this.service.outbound.bank;
    if(!isOpen(e)||!validGrant||d.scope!==scope!.scope)fail(409,'Current customer authorisation is required.','integration_authority');
    if(!adapter?.configured)fail(409,'The bank partner contract and connection are not configured.','integration_configuration');
    if((await db.query("SELECT 1 FROM rt_outbound_operations WHERE enquiry_ref=$1 AND kind='bank' AND status IN ('queued','checking','dispatching','accepted','acknowledged','unconfirmed')",[ref])).rowCount||(await db.query("SELECT 1 FROM rt_bank_manual_events m JOIN rt_bank_manual_evidence e ON e.id=m.evidence_id WHERE m.enquiry_ref=$1 AND e.outcome IN ('submitted','acknowledged','approved')",[ref])).rowCount)fail(409,'A bank operation already exists. Review its status.','integration_pending');
    await db.query(`INSERT INTO rt_outbound_operations(id,kind,event_key,enquiry_ref,actor_id,actor_revision,customer_id,account_id,provider,environment,provider_account,test_only,payload,grant_id,preparation_id,status,next_at) VALUES($1,'bank',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'queued',clock_timestamp())`,[op,'bank:'+op,ref,actor.id,actor.access_revision,scope!.snapshot!.customerId,scope!.snapshot!.accountId,adapter!.id,adapter!.environment,adapter!.account,!!adapter!.testOnly,JSON.stringify({snapshot:scope!.snapshot,scope:scope!.scope}),g.id,scope!.preparation.id]);
    await this.event(db,ref,'bank','Bank request queued',actor.id,op);
   }else if(action==='release-sms'||action==='resend-sms'){
    const old=(await db.query("SELECT * FROM rt_outbound_operations WHERE id=$1 AND enquiry_ref=$2 AND kind='sms' FOR UPDATE",[uuid(d.notificationId),ref])).rows[0],adapter=this.service.outbound.sms;
    if(!old||!isOpen(e))fail(409,'This notification cannot be sent again.','integration_state');
    if(action==='release-sms'?old.status!=='held'||old.attempt_count!==0:!['failed','delivered'].includes(old.status))fail(409,'The provider outcome must be known before another send.','integration_pending');
    if(!adapter?.configured)fail(409,'The notification service is not configured.','integration_configuration');
    if((await db.query("SELECT count(*)::int AS n FROM rt_outbound_operations WHERE enquiry_ref=$1 AND kind='sms' AND created_at>clock_timestamp()-interval '1 day'",[ref])).rows[0].n>=4)fail(429,'Please wait before requesting another notification.','integration_limit');
    const c=(await db.query('SELECT id,mobile,phone_verified_at FROM rt_current_customer_contacts WHERE id=$1',[old.customer_id])).rows[0],template=adapter!.smsTemplates?.[old.payload.language as HeaderLocale];
    if(!c?.phone_verified_at||recipientVersion(c,old.account_id)!==old.payload.recipientVersion)fail(409,'The saved mobile changed or is not verified. Contact the customer through the agreed channel.','integration_contact');
    if(!template||template.version!==SMS_TEMPLATE_VERSION)fail(409,'An approved language template is unavailable.','integration_language');
    if((await db.query("SELECT 1 FROM rt_outbound_operations WHERE replaces=$1",[old.id])).rowCount)fail(409,'A linked notification already exists. Review its status.','integration_pending');
    await db.query(`INSERT INTO rt_outbound_operations(id,kind,event_key,enquiry_ref,actor_id,actor_revision,customer_id,account_id,provider,environment,provider_account,test_only,payload,replaces,status,next_at) VALUES($1,'sms',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'queued',clock_timestamp())`,[op,'sms-'+action+':'+op,ref,actor.id,actor.access_revision,old.customer_id,old.account_id,adapter!.id,adapter!.environment,adapter!.account,!!adapter!.testOnly,JSON.stringify({...old.payload,templateId:template!.providerTemplateId}),old.id]);
    if(old.status==='held')await db.query("UPDATE rt_outbound_operations SET status='cancelled',reason='stale',updated_at=clock_timestamp() WHERE id=$1",[old.id]);await this.event(db,ref,'sms',action==='resend-sms'?'Reference SMS resend requested':'Held reference SMS released',actor.id,op);
   }else{
    this.service.moduleAccess(actor,'bank-loans','change');if(!scope)fail(409,'This request does not ask for bank assistance.','integration_scope');
    const evidence=(await db.query('SELECT * FROM rt_bank_manual_evidence WHERE id=$1 AND enquiry_ref=$2 AND bank_id=$3',[uuid(d.evidenceId),ref,e.bookingRequest!.preferredBank!.id])).rows[0],notes=await this.sales.notes(db,e);
    if(!evidence||!notes.some(n=>n.id===evidence.note_id))fail(409,'Choose a current reviewed bank evidence record.','integration_evidence');
    if(evidence.outcome==='submitted'){
     if(!isOpen(e)||!validGrant||new Date(evidence.occurred_at).getTime()<new Date(g.granted_at).getTime())fail(409,'Current customer authorisation is required.','integration_authority');
     if((await db.query("SELECT 1 FROM rt_bank_manual_events m JOIN rt_bank_manual_evidence e ON e.id=m.evidence_id WHERE m.enquiry_ref=$1 AND e.outcome='submitted'",[ref])).rowCount)fail(409,'A manual submission is already recorded. Review its follow-up.','integration_pending');
     if((await db.query("SELECT 1 FROM rt_outbound_operations WHERE enquiry_ref=$1 AND kind='bank' AND status IN ('queued','checking','dispatching','accepted','acknowledged','unconfirmed')",[ref])).rowCount)fail(409,'Reconcile the existing bank operation before a manual submission.','integration_pending');
    }
    if(['acknowledged','information','declined','approved','withdrawal'].includes(evidence.outcome)&&!(await db.query("SELECT 1 FROM rt_bank_manual_events m JOIN rt_bank_manual_evidence e ON e.id=m.evidence_id WHERE m.enquiry_ref=$1 AND e.outcome='submitted' UNION ALL SELECT 1 FROM rt_outbound_operations WHERE enquiry_ref=$1 AND kind='bank' AND status IN ('accepted','acknowledged','unconfirmed')",[ref])).rowCount)fail(409,'Record or reconcile the actual submission first.','integration_pending');
    await db.query('INSERT INTO rt_bank_manual_events(id,enquiry_ref,evidence_id,actor_id,grant_id,preparation_id) VALUES($1,$2,$3,$4,$5,$6)',[op,ref,evidence.id,actor.id,validGrant?g.id:null,scope!.preparation?.id??null]);await this.event(db,ref,'bank',MANUAL_BANK_OUTCOMES[evidence.outcome as ManualBankOutcome],actor.id,null,'Recorded by Sales',stamp(evidence.occurred_at));
   }
   const result={reference:ref,id:op};await db.query('INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,$3,$4,$5)',[op,actor.id,'request-integrations',fingerprint,JSON.stringify(result)]);await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[actor.id,'integration_'+action,op]);if(meaningful&&!action.endsWith('-sms'))await this.service.business(db,{operationId:op,type:action==='authorise'?'bank_authorised':action==='revoke'?'bank_revoked':action==='send-bank'?'bank_requested':'bank_followup',entity:'enquiry',entityId:ref,reference:ref,revision:e.revision,actorId:actor.id,ventureId:e.ventureId,plotId:e.plotId});return result;
  });
 }
 /** Private/off-site operator action only. No HTTP route exposes source evidence or this editor. */
 async captureEvidence(session:string,csrf:string,input:unknown){
  const d=exact(input,['operationId','reference','noteId','outcome','channel','occurredAt','privateReference','displayReference','attestation']),op=uuid(d.operationId),ref=text(d.reference,'Reference',40);
  if(!Object.hasOwn(MANUAL_BANK_OUTCOMES,String(d.outcome))||!['Telephone','In person','External correspondence'].includes(String(d.channel))||d.attestation!=='actual-bank-event-reviewed-amount-free')fail(400,'Review the actual bank evidence.','integration_evidence');
  const at=String(d.occurredAt);if(!Number.isFinite(Date.parse(at))||new Date(at).toISOString()!==at||Date.parse(at)>Date.now())fail(400,'Record a valid past event time.','integration_time');
  const privateRef=d.privateReference===null?null:text(d.privateReference,'Private bank reference',200),display=d.displayReference===null?null:text(d.displayReference,'Approved bank reference',80);
  if(display&&(!privateRef||display!==privateRef||!/^[A-Za-z0-9][A-Za-z0-9/-]{1,79}$/.test(display)||monetaryText.test(display)))fail(400,'Use a neutral approved bank reference.','integration_evidence');
  const fingerprint=this.service.secrets.lookup(canonical(d));return this.service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[op]);await db.query('SELECT pg_advisory_xact_lock(735104316)');const {e,actor,role}=await this.requests.bind(db,session,ref,csrf);if(role!=='sales')fail(403,'Sales access is required.');this.service.moduleAccess(actor,'bank-loans','change');const prior=await this.prior(db,op,actor.id,fingerprint);if(prior)return prior;
   if(!e.bookingRequest?.preferredBank||!(await this.sales.notes(db,e)).some(n=>n.id===d.noteId))fail(409,'Choose a current approved note for this bank request.','integration_evidence');
   await db.query('INSERT INTO rt_bank_manual_evidence(id,enquiry_ref,bank_id,note_id,outcome,channel,occurred_at,private_reference,display_reference,captured_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[op,ref,e.bookingRequest!.preferredBank!.id,uuid(d.noteId),d.outcome,d.channel,at,privateRef,display,actor.id]);const result={reference:ref,id:op};await db.query('INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,$3,$4,$5)',[op,actor.id,'request-integrations',fingerprint,JSON.stringify(result)]);await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[actor.id,'integration_evidence_review',op]);return result;
  });
 }
}
export type OutboundRecord={id:string;kind:'sms'|'bank';enquiry_ref:string;actor_id:string;actor_revision:number;customer_id:string;account_id:string;provider:string;environment:string;provider_account:string;test_only:boolean;payload:Record<string,unknown>;grant_id:string|null;preparation_id:string|null;status:OutboundStatus;reason:OutboundReason|null;attempt_count:number;provider_id:string|null;claim_id:string|null;last_provider_event:string|null};
