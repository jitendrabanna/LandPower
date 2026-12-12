import {AsyncLocalStorage} from 'node:async_hooks';
import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import type {DatabaseService} from './service.ts';
import {canonical,exact,fail,hash,uuid} from './security.ts';
import {BOT_ROUTES} from '../src/domain/botProtection.ts';
import type {BotPolicy,BotStatus,BotComponent} from '../src/domain/botProtection.ts';
import {formConfig,TurnstileProvider,CloudflareRules,ruleDefinition} from './bot-provider.ts';
import type {FormConfig,BotProvider,EdgeProvider,EdgeBinding} from './bot-provider.ts';

type Setting={requested:boolean;revision:number;controller_id:string|null;form_digest:string|null;
 edge_binding:EdgeBinding|null;operation_id:string|null;changed_by:string|null;changed_at:string|null;
 outcome:string;components:BotStatus['components'];checked_at:string|null};
type Admission={id:string;op:string;owner:string;fingerprint:string;action:string;revision:number;required:boolean};
type Context={bot:BotProtection;action:string;operation:unknown;fingerprint:string;token:unknown;address:string;replay:boolean};
const context=new AsyncLocalStorage<Context>();
class NeedsProof extends Error {admission:Admission;constructor(admission:Admission){super('Verification admission required');this.admission=admission;}}
export function botReplay(){return context.getStore()?.replay===true;}
/** Called after validation/ownership/replay checks, immediately before the first durable effect. */
export async function botCheckpoint(db:PoolClient,ownerId:string|null=null,operation?:string,fingerprint?:string,recovery=false){
 const c=context.getStore();if(c)await c.bot.checkpoint(db,c,ownerId,operation,fingerprint,recovery);
}
export class BotProtection {
 service:DatabaseService;config:FormConfig;provider:BotProvider;edge:EdgeProvider;origin:string;
 instance=randomUUID();timer:ReturnType<typeof setInterval>|undefined;
 constructor(service:DatabaseService,origin:string,config=formConfig(),provider:BotProvider=new TurnstileProvider(),edge:EdgeProvider=new CloudflareRules()){
  this.service=service;this.origin=origin;this.config=config;this.provider=provider;this.edge=edge;
 }
 async settings(db:PoolClient|DatabaseService['pool']=this.service.pool):Promise<Setting>{
  const r=(await db.query('SELECT * FROM rt_bot_settings WHERE id=1')).rows[0];
  if(!r)fail(503,'Verification policy is unavailable. Please retry.','bot_unavailable');return r as Setting;
 }
 async allowed(session:string,csrf?:string){return this.service.transaction(async db=>{
  const actor=await this.service.actor(db,session,csrf),s=await this.settings(db);
  this.service.admin(actor);this.service.moduleAccess(actor,'administration','change');
  if(actor.id!==s.controller_id)fail(403,'Security settings are available only to the assigned administrator.');
  return actor;
 });}
 ready(s:Setting){return this.config.ready&&!!s.form_digest&&s.form_digest===this.config.digest;}
 async risky(address:string,db:PoolClient|DatabaseService['pool']=this.service.pool){
  const row=(await db.query("SELECT attempts FROM rt_login_limits WHERE key=$1 AND window_start>clock_timestamp()-interval '15 minutes'",[this.service.secrets.lookup('ip:'+address)])).rows[0];
  return (row?.attempts??0)>=3;
 }
 async policy(route:string,address:string):Promise<BotPolicy>{
  const action=BOT_ROUTES[route];if(!action)fail(404,'Verification action not found.');
  const s=await this.settings(),required=s.requested&&(action!=='signin'||await this.risky(address));
  return {revision:s.revision,action,required,siteKey:required&&this.ready(s)?this.config.siteKey:null,available:!required||this.ready(s)};
 }
 async run<T>(route:string,body:unknown,token:unknown,operation:unknown,address:string,fn:()=>Promise<T>):Promise<T>{
  const action=BOT_ROUTES[route];if(!action)return fn();
  const b=body as {operationId?:unknown},c:Context={bot:this,action,operation:b?.operationId??operation,
   fingerprint:this.service.secrets.lookup(canonical(body)),token,address,replay:false};
  for(let attempt=0;attempt<3;attempt++){
   try{return await context.run({...c,replay:attempt>0},fn);}catch(error){
    if(!(error instanceof NeedsProof))throw error;
    await this.admit(error.admission,c);
   }
  }
  return fail(428,'Verification policy changed. Retry this request.','bot_required');
 }
 async checkpoint(db:PoolClient,c:Context,ownerId:string|null,operation?:string,fingerprint?:string,recovery=false){
  const s=await this.settings(db);
  // Password authentication and active admin role have already passed at this call site.
  if(recovery&&ownerId===s.controller_id)return;
  const required=s.requested&&(c.action!=='signin'||await this.risky(c.address,db));
  // OFF needs no additional operation/header contract for legacy clients.
  if(!required&&!operation&&!c.operation)return;
  const op=uuid(operation??c.operation),owner=ownerId??'guest';
  const id=this.service.secrets.lookup(c.action+':'+op),fp=fingerprint??c.fingerprint;
  const prior=(await db.query('SELECT * FROM rt_bot_admissions WHERE id=$1 AND expires_at>clock_timestamp()',[id])).rows[0];
  if(prior){
   if(prior.owner_key!==owner||prior.fingerprint!==fp)fail(409,'Retry the original unchanged request.','bot_identity');
   return;
  }
  if(!required){
   await db.query("INSERT INTO rt_bot_admissions(id,operation_id,action,owner_key,fingerprint,revision) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO NOTHING",[id,op,c.action,owner,fp,s.revision]);return;
  }
  throw new NeedsProof({id,op,owner,fingerprint:fp,action:c.action,revision:s.revision,required:true});
 }
 async admit(a:Admission,c:Context){
  // Serialize one logical admission with a DB session lock, without a transaction across Siteverify.
  const db=await this.service.pool.connect();
  try{
   await db.query('SELECT pg_advisory_lock(hashtextextended($1,39))',[a.id]);
   const old=(await db.query('SELECT * FROM rt_bot_admissions WHERE id=$1',[a.id])).rows[0];
   if(old){if(old.owner_key!==a.owner||old.fingerprint!==a.fingerprint)fail(409,'Retry the original unchanged request.','bot_identity');if(new Date(old.expires_at).getTime()>Date.now())return;}
   const s=await this.settings(db);
   // This read is the server's admission boundary. Accepted work may finish under this revision.
   if(!s.requested)return;
   if(!this.ready(s))fail(503,'Verification is temporarily unavailable. Your details are retained. Please retry later.','bot_unavailable');
   if(typeof c.token!=='string'||!c.token)fail(428,'Complete verification, then retry this request.','bot_required');
   const proof=c.token as string;
   if(proof.length>2048||!proof.trim()||[...proof].some(ch=>ch.charCodeAt(0)<=32))fail(400,'Verification expired or is invalid. Please retry verification.','bot_invalid');
   const th=hash(proof),verifyId=randomUUID();
   await db.query('INSERT INTO rt_bot_tokens(token_hash,admission_id,verification_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[th,a.id,verifyId]);
   const binding=(await db.query('SELECT admission_id,verification_id FROM rt_bot_tokens WHERE token_hash=$1',[th])).rows[0];
   if(binding.admission_id!==a.id)fail(409,'Use fresh verification for this request.','bot_invalid');
   await this.service.limit('bot:'+a.action+':'+(a.owner==='guest'?'ip:'+c.address:'account:'+a.owner),a.owner==='guest'?15:12,db);
   let result;
   try{result=await this.provider.verify(this.config,proof,a.action,binding.verification_id);}
   catch{
    await db.query("INSERT INTO rt_bot_events(actor_id,operation_id,revision,event,details) VALUES($1,$2,$3,'Verification unavailable',$4)",[a.owner==='guest'?null:a.owner,a.op,s.revision,{action:a.action,reason:'Provider request failed or timed out'}]);
    return fail(503,'Verification could not be reached. Your details are retained. Please retry.','bot_unavailable');}
   if(result.success!==true||!this.config.hosts.includes(String(result.hostname).toLowerCase())||result.action!==a.action)
    fail(400,'Verification expired or is invalid. Please retry verification.','bot_invalid');
   await db.query("INSERT INTO rt_bot_events(actor_id,operation_id,revision,event,details) VALUES($1,$2,$3,'Verification checked',$4)",[a.owner==='guest'?null:a.owner,a.op,s.revision,{action:a.action}]);
   await db.query("INSERT INTO rt_bot_admissions(id,operation_id,action,owner_key,fingerprint,revision) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO UPDATE SET revision=EXCLUDED.revision,accepted_at=clock_timestamp(),expires_at=clock_timestamp()+interval '10 minutes'",[a.id,a.op,a.action,a.owner,a.fingerprint,s.revision]);
  }finally{await db.query('SELECT pg_advisory_unlock(hashtextextended($1,39))',[a.id]).catch(()=>undefined);db.release();}
 }
 async extraLimit(session:string,csrf:string,action:string){
  const actor=await this.service.transaction(db=>this.service.actor(db,session,csrf)),s=await this.settings();
  if(s.requested)await this.service.limit('bot:workspace:'+action+':'+actor.id,40);
 }
 async heartbeat(){
  const s=await this.settings();
  await this.service.pool.query('INSERT INTO rt_bot_instances(id,form_digest,revision) VALUES($1,$2,$3) ON CONFLICT(id) DO UPDATE SET form_digest=EXCLUDED.form_digest,revision=EXCLUDED.revision,seen_at=clock_timestamp()',[this.instance,this.config.digest,s.revision]);
 }
 start(){
  const check=async()=>{try{await this.heartbeat();await this.reconcile(false);}catch{/* Requests fail closed; the control read reports unavailable. */}};
  void check();this.timer=setInterval(()=>void check(),15000);this.timer.unref();
 }
 stop(){if(this.timer)clearInterval(this.timer);}
 async change(session:string,csrf:string,input:unknown){
  const actor=await this.allowed(session,csrf),b=exact(input,['enabled','revision','operationId','retry']);
  if(typeof b.enabled!=='boolean'||!Number.isSafeInteger(b.revision)||b.retry!==undefined&&b.retry!==true)fail(400,'Review the current security setting.');
  const op=uuid(b.operationId),fp=this.service.secrets.lookup(canonical(b));
  await this.service.transaction(async db=>{
   // Recheck immutable access inside the same transaction as the change.
   const current=await this.service.actor(db,session,csrf);this.service.admin(current);this.service.moduleAccess(current,'administration','change');
   const s=(await db.query('SELECT * FROM rt_bot_settings WHERE id=1 FOR UPDATE')).rows[0] as Setting;
   if(current.id!==s.controller_id)fail(403,'Security settings are unavailable.');
   const old=(await db.query('SELECT * FROM rt_operations WHERE id=$1',[op])).rows[0];
   if(old){if(old.actor_id!==actor.id||old.action!=='bot-settings'||old.fingerprint!==fp)fail(409,'This operation belongs to another change.');return;}
   if(s.revision!==b.revision)fail(409,'Security settings changed. Reload before trying again.','bot_revision');
   if(b.retry&&b.enabled!==s.requested)fail(409,'Retry the current requested setting.');
   const revision=s.revision+1;
   await db.query("UPDATE rt_bot_settings SET requested=$1,revision=$2,operation_id=$3,changed_by=$4,changed_at=clock_timestamp(),outcome='Applying' WHERE id=1",[b.enabled,revision,op,actor.id]);
   const details={previous:s.requested,requested:b.enabled,retry:!!b.retry};
   await db.query("INSERT INTO rt_bot_events(actor_id,operation_id,revision,event,details) VALUES($1,$2,$3,'Requested',$4)",[actor.id,op,revision,details]);
   await db.query("INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,'bot-settings',$3,$4)",[op,actor.id,fp,{revision,requested:b.enabled}]);
   await db.query("INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,'bot_protection_requested',$1)",[actor.id]);
   if(s.requested!==b.enabled)await this.service.business(db,{operationId:op,type:'security_requested',entity:'settings',entityId:'security',revision,actorId:actor.id});
  });
  // Durable request returns promptly. Reconciliation does not hold its transaction open.
  void this.reconcile(true).catch(()=>undefined);
  return this.status(session,false);
 }
 async reconcile(apply:boolean){
  const db=await this.service.pool.connect();
  try{
   if(!(await db.query('SELECT pg_try_advisory_lock(735104332) AS held')).rows[0].held)return;
   for(let pass=0;pass<8;pass++){
    const s=await this.settings(db),ready=this.ready(s);
    const instances=(await db.query("SELECT form_digest,revision FROM rt_bot_instances WHERE seen_at>clock_timestamp()-interval '90 seconds'")).rows;
    const mismatch=instances.some(i=>i.form_digest!==s.form_digest);
    const observed=(await db.query("SELECT event FROM rt_bot_events WHERE event IN ('Verification unavailable','Verification checked') AND revision=$1 ORDER BY id DESC LIMIT 1",[s.revision])).rows[0];
    const forms:BotComponent=!s.requested?{state:'Off',detail:ready?'Configured; verification is not required.':'Setup incomplete: configure and validate Turnstile.'}
     :ready&&!mismatch?{state:'Active',detail:'Server verification is enforced. New requests require a valid token.'}
     :{state:'Unavailable',detail:'New protected requests are paused. Turnstile setup is missing or differs between instances.'};
    if(s.requested&&forms.state==='Active'&&observed?.event==='Verification unavailable'){forms.state='Unavailable';forms.detail='Verification is enforced, but the latest provider request failed. New submissions remain protected and can retry.';}
    const limits:BotComponent={state:s.requested?'Active':'Off',detail:s.requested?'Shared per-account/action limits are enforced.':'Feature limits are off; baseline security remains active.'};
    let edge:BotComponent={state:'Not connected',detail:'A compatible public ingress, owned rule and verified recovery path are required.'};
    const binding=s.edge_binding,changing=apply||s.outcome==='Applying';
    if(binding){
     try{
      let rule=await this.edge.read(binding);
      let unchanged=canonical(ruleDefinition(rule))===canonical(binding.definition);
      const host=new URL(this.origin);
      const recovery=!!binding.recoveryVerifiedAt&&!!binding.ingressVerifiedAt&&host.protocol==='https:'&&(!host.port||host.port==='443')&&host.hostname===binding.hostname;
      if(rule.enabled!==s.requested&&changing&&(!s.requested||unchanged&&recovery)){
       try{await this.edge.set(binding,rule,s.requested);}catch{/* Timeout is unknown: read back before deciding. */}
       rule=await this.edge.read(binding);unchanged=canonical(ruleDefinition(rule))===canonical(binding.definition);
      }
      edge=rule.enabled===s.requested&&(!s.requested||unchanged&&recovery)?
       {state:rule.enabled?'Active':'Off',detail:'Owned rule state read back from Cloudflare.'}:
       {state:rule.enabled?'Still active':'Pending',detail:!unchanged?'Owned rule definition changed; review before enabling.':!recovery?'Recovery and public ingress verification are required.':'Owned rule differs from the requested state. Retry reconciliation.'};
     }catch{edge={state:'Unknown',detail:'Owned rule could not be read. It may still be active. Check the connection and retry.'};}
    }
    const components={forms,limits,edge};
    const outcome=s.requested?(forms.state==='Active'&&edge.state==='Active'?'Applied':forms.state==='Active'?'Partially applied':forms.state==='Unavailable'?(ready?'Partially applied':'Setup incomplete'):'Failed')
     :binding&&edge.state!=='Off'?'Partially applied':ready?'Applied':'Setup incomplete';
    const saved=await this.service.transaction(async tx=>{
     const current=(await tx.query('SELECT * FROM rt_bot_settings WHERE id=1 FOR UPDATE')).rows[0] as Setting;
     if(current.revision!==s.revision)return false;
     const changed=current.outcome!==outcome||canonical(current.components)!==canonical(components);
     await tx.query('UPDATE rt_bot_settings SET outcome=$1,components=$2,checked_at=clock_timestamp() WHERE id=1',[outcome,components]);
     if(changed){
      await tx.query("INSERT INTO rt_bot_events(actor_id,operation_id,revision,event,details) VALUES($1,$2,$3,'Reconciled',$4)",[s.changed_by,s.operation_id,s.revision,{outcome,components}]);
      if(s.changed_by)await tx.query("INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,'bot_protection_reconciled',$1)",[s.changed_by]);
     }return true;
    });
    if(saved)return;
    apply=true; // A later request arrived during the network call: reconcile the newest decision.
   }
  }finally{await db.query('SELECT pg_advisory_unlock(735104332)').catch(()=>undefined);db.release();}
 }
 async status(session:string,observe=true):Promise<BotStatus>{
  await this.allowed(session);if(observe){await this.heartbeat();await this.reconcile(false);}
  const s=await this.settings(),history=(await this.service.pool.query('SELECT e.id,e.event,e.revision,e.created_at AS at,a.name AS actor,e.details FROM rt_bot_events e LEFT JOIN rt_accounts a ON a.id=e.actor_id ORDER BY e.id DESC LIMIT 20')).rows;
  const name=s.changed_by?(await this.service.pool.query('SELECT name FROM rt_accounts WHERE id=$1',[s.changed_by])).rows[0]?.name:null;
  return {requested:s.requested,revision:s.revision,operationId:s.operation_id,outcome:s.outcome,changedBy:name??null,changedAt:s.changed_at,checkedAt:s.checked_at,scope:this.origin,components:s.components,history};
 }
}
