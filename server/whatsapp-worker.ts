import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {canonical} from './security.ts';
import {WhatsAppService} from './whatsapp.ts';
import type {WaRow,WaAttempt} from './whatsapp.ts';
import type {WaSendResult} from './whatsapp-provider.ts';
export class WhatsAppWorker{
 wa:WhatsAppService;
 constructor(wa:WhatsAppService){this.wa=wa;}
 async hold(db:PoolClient,row:WaRow,attempt:WaAttempt,reason:string){
  await db.query("UPDATE rt_outbound_attempts SET status='held',reason=$2,updated_at=clock_timestamp() WHERE id=$1 AND started_at IS NULL",[attempt.id,reason]);
  await db.query("UPDATE rt_outbound_operations SET status='held',reason=$2,claim_id=NULL,lease_until=NULL,next_at=NULL,updated_at=clock_timestamp() WHERE id=$1",[row.id,reason]);
  await this.wa.event(db,row,'Dispatch held for review',null,undefined,{reason,attemptId:attempt.id});
 }
 async recover(){
  await this.wa.service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(735104317)');
   const attempts=(await db.query("SELECT * FROM rt_outbound_attempts WHERE provider='meta_whatsapp' AND environment=$1 AND status IN ('checking','dispatching') AND lease_until<clock_timestamp() FOR UPDATE",[this.wa.config.environment])).rows as WaAttempt[];
   for(const a of attempts){
    const row=(await db.query('SELECT * FROM rt_outbound_operations WHERE id=$1 FOR UPDATE',[a.operation_id])).rows[0] as WaRow;
    await db.query("UPDATE rt_outbound_attempts SET status=$2,reason=$3,updated_at=clock_timestamp() WHERE id=$1",[a.id,a.started_at?'unconfirmed':'held',a.started_at?'uncertain':'unavailable']);
    await db.query("UPDATE rt_outbound_operations SET status=$2,reason=$3,claim_id=NULL,lease_until=NULL,next_at=CASE WHEN $2='queued' THEN clock_timestamp() ELSE NULL END,updated_at=clock_timestamp() WHERE id=$1",[row.id,a.started_at?'unconfirmed':'queued',a.started_at?'uncertain':null]);
    await this.wa.event(db,row,a.started_at?'Submission outcome unknown after worker recovery':'Unsubmitted claim recovered');
   }
   await db.query("UPDATE rt_outbound_operations SET status='expired',reason='expired',next_at=NULL,updated_at=clock_timestamp() WHERE kind='whatsapp' AND environment=$1 AND (status IN ('queued','retry_scheduled') OR status='held' AND payload ? 'source') AND created_at<clock_timestamp()-interval '24 hours'",[this.wa.config.environment]);
  });
 }
 async claim():Promise<{row:WaRow;attempt:WaAttempt}|null>{
  return this.wa.service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(735104317)');const s=await this.wa.settings(db);
   if(s.paused||s.not_before&&new Date(s.not_before).getTime()>Date.now())return null;
   // Limit concurrent external requests across workers sharing this deployment.
   if(Number((await db.query("SELECT count(*) n FROM rt_outbound_attempts WHERE environment=$1 AND status IN ('checking','dispatching') AND lease_until>clock_timestamp()",[this.wa.config.environment])).rows[0].n)>=2)return null;
   const rows=(await db.query("SELECT * FROM rt_outbound_operations WHERE kind='whatsapp' AND environment=$1 AND status IN ('queued','retry_scheduled') AND next_at<=clock_timestamp() ORDER BY created_at,id LIMIT 20 FOR UPDATE SKIP LOCKED",[this.wa.config.environment])).rows as WaRow[];
   for(const row of rows){
    const reason=row.attempt_count>=3?'exhausted':await this.wa.eligibility(db,row,s);
    if(reason){await db.query("UPDATE rt_outbound_operations SET status='held',reason=$2,next_at=NULL,updated_at=clock_timestamp() WHERE id=$1",[row.id,reason]);await this.wa.event(db,row,'Dispatch blocked',null,undefined,{reason});continue;}
    const num=Number((await db.query('SELECT COALESCE(max(number),0)+1 n FROM rt_outbound_attempts WHERE operation_id=$1',[row.id])).rows[0].n),claim=randomUUID();
    const a=(await db.query("INSERT INTO rt_outbound_attempts(id,operation_id,number,provider,environment,provider_account,sender_id,configuration_hash,destination,template,payload,claim_id,lease_until,status) VALUES($1,$2,$3,'meta_whatsapp',$4,$5,$6,$7,$8,$9,$10,$11,clock_timestamp()+interval '2 minutes','checking') RETURNING *",[randomUUID(),row.id,num,row.environment,row.provider_account,this.wa.config.senderId,this.wa.config.digest,row.payload.destination,row.payload.template,{body:row.payload.body,variables:row.payload.variables},claim])).rows[0] as WaAttempt;
    await db.query("UPDATE rt_outbound_operations SET status='checking',claim_id=$2,lease_until=clock_timestamp()+interval '2 minutes',updated_at=clock_timestamp() WHERE id=$1",[row.id,claim]);
    return {row,attempt:a};
   }return null;
  });
 }
 async releaseBusiness(){
  const pending=await this.wa.service.pool.query("SELECT 1 FROM rt_outbound_operations WHERE kind='whatsapp' AND environment=$1 AND payload ? 'source' AND status='held' AND archived_at IS NULL AND created_at>clock_timestamp()-interval '24 hours' LIMIT 1",[this.wa.config.environment]);
  if(!pending.rowCount)return;
  const settings=await this.wa.settings();
  if(settings.paused||!this.wa.config.configured)return;
  if(!this.wa.connection(settings)){
   let connection;try{connection=await this.wa.provider.check(this.wa.config);}catch{return;}
   await this.wa.service.pool.query('UPDATE rt_whatsapp_settings SET connection=$1,configuration_hash=$2,checked_at=clock_timestamp() WHERE id=1',[connection,this.wa.config.digest]);
  }
  await this.wa.service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(735104317)');const s=await this.wa.settings(db);
   const rows=(await db.query("SELECT * FROM rt_outbound_operations WHERE kind='whatsapp' AND environment=$1 AND payload ? 'source' AND status='held' AND archived_at IS NULL AND (next_at IS NULL OR next_at<=clock_timestamp()) ORDER BY created_at,id LIMIT 20 FOR UPDATE SKIP LOCKED",[this.wa.config.environment])).rows as WaRow[];
   for(const row of rows)await this.wa.prepareBusiness(db,row,s);
  });
 }
 async runOnce(){
  await this.recover();await this.releaseBusiness();const picked=await this.claim();if(!picked)return false;
  const {row,attempt}=picked;let connection;
  try{connection=await this.wa.provider.check(this.wa.config);}catch{connection=null;}
  const dispatch=await this.wa.service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(735104317)');
   const a=(await db.query('SELECT * FROM rt_outbound_attempts WHERE id=$1 FOR UPDATE',[attempt.id])).rows[0] as WaAttempt;
   const r=(await db.query('SELECT * FROM rt_outbound_operations WHERE id=$1 FOR UPDATE',[row.id])).rows[0] as WaRow;
   if(a.status!=='checking'||r.status!=='checking'||a.claim_id!==attempt.claim_id||new Date(a.lease_until).getTime()<Date.now())return false;
   if(connection)await db.query('UPDATE rt_whatsapp_settings SET connection=$1,configuration_hash=$2,checked_at=clock_timestamp() WHERE id=1',[connection,this.wa.config.digest]);
   const s=await this.wa.settings(db),reason=!connection?'connection':await this.wa.eligibility(db,r,s);
   if(reason||canonical(r.payload.template)!==canonical(a.template)){await this.hold(db,r,a,reason??'template');return false;}
   // Commit submission intent before crossing the network boundary.
   await db.query("UPDATE rt_outbound_attempts SET status='dispatching',started_at=clock_timestamp(),lease_until=clock_timestamp()+interval '2 minutes',updated_at=clock_timestamp() WHERE id=$1",[a.id]);
   await db.query("UPDATE rt_outbound_operations SET status='dispatching',attempt_count=attempt_count+1,updated_at=clock_timestamp() WHERE id=$1",[row.id]);
   await this.wa.event(db,r,'Submission started',null,undefined,{attemptId:a.id});return true;
  });
  if(!dispatch)return true;
  let result:WaSendResult;try{result=await this.wa.provider.send(this.wa.config,{attemptId:attempt.id,destination:attempt.destination,template:attempt.template,variables:attempt.payload.variables});}catch{result={type:'unknown',reason:'uncertain'};}
  await this.finish(attempt,result);return true;
 }
 async finish(attempt:WaAttempt,result:WaSendResult){
  await this.wa.service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(735104317)');
   const a=(await db.query('SELECT * FROM rt_outbound_attempts WHERE id=$1 FOR UPDATE',[attempt.id])).rows[0] as WaAttempt;
   if(!a||a.claim_id!==attempt.claim_id||a.response_at||!a.started_at)return;
   const row=(await db.query('SELECT * FROM rt_outbound_operations WHERE id=$1 FOR UPDATE',[a.operation_id])).rows[0] as WaRow;
   if(result.type==='accepted'&&a.provider_id&&a.provider_id!==result.providerId){await this.wa.event(db,row,'Conflicting provider response retained',null,undefined,{attemptId:a.id});result={type:'unknown',reason:'conflict'};}
   const status=result.type==='accepted'?'accepted':result.type==='unknown'?'unconfirmed':'failed';
   const next=['dispatching','unconfirmed'].includes(a.status)?status:a.status;
   await db.query("UPDATE rt_outbound_attempts SET provider_id=COALESCE(provider_id,$2),status=$3,reason=$4,error_code=$5,response_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=$1",[a.id,result.type==='accepted'?result.providerId:null,next,next===status?(result.type==='accepted'?null:result.reason):a.reason,result.type==='accepted'?a.error_code:result.code??a.error_code]);
   await db.query('UPDATE rt_outbound_operations SET claim_id=NULL,lease_until=NULL,updated_at=clock_timestamp() WHERE id=$1',[row.id]);
   await this.wa.event(db,row,result.type==='accepted'?'Provider accepted submission':result.type==='unknown'?'Submission outcome unknown':'Provider rejected submission',null,undefined,{attemptId:a.id,code:result.type==='accepted'?null:result.code??null});
   const updated=(await db.query('SELECT * FROM rt_outbound_attempts WHERE id=$1',[a.id])).rows[0] as WaAttempt;
   await this.wa.applyPending(db,updated);await this.wa.summarise(db,row);
   await this.wa.scheduleFailure(db,row.id,result.type==='retryable'?result.retryAfter:undefined);
  });
 }
 async retain(){
  // Minimal logical receipts remain for deduplication; detailed destinations expire after 90 days.
  await this.wa.service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(735104317)');
   await db.query("DELETE FROM rt_provider_events WHERE provider='meta_whatsapp' AND environment=$1 AND received_at<clock_timestamp()-CASE WHEN applied THEN interval '30 days' ELSE interval '8 days' END",[this.wa.config.environment]);
   const rows=(await db.query("SELECT id FROM rt_outbound_operations WHERE kind='whatsapp' AND environment=$1 AND archived_at IS NULL AND created_at<clock_timestamp()-interval '90 days' LIMIT 100 FOR UPDATE",[this.wa.config.environment])).rows;
   for(const r of rows){
    await db.query('DELETE FROM rt_outbound_attempts WHERE operation_id=$1',[r.id]);
    await db.query("DELETE FROM rt_outbound_events WHERE operation_id=$1 AND kind='whatsapp'",[r.id]);
    await db.query("UPDATE rt_outbound_operations SET archived_at=clock_timestamp(),payload=payload-'destination'-'template'-'body'-'variables',next_at=NULL,lease_until=NULL,claim_id=NULL WHERE id=$1",[r.id]);
   }
  });
 }
}
