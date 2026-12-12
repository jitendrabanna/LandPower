/** Owner-only operational setup/recovery. Never exposed as an HTTP bypass. */
import {Pool} from 'pg';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {DatabaseService} from './service.ts';
import {BotProtection} from './bot-protection.ts';
import {CloudflareRules,formConfig,ruleDefinition} from './bot-provider.ts';
import type {EdgeBinding} from './bot-provider.ts';
import {canonical,hash,protection,uuid} from './security.ts';
const mode=process.argv[2]??'--status',url=process.env.MIGRATION_DATABASE_URL;
if(!url)throw Error('Owner database configuration is required.');
const pool=new Pool({connectionString:url});
try{
 const s=(await pool.query('SELECT * FROM rt_bot_settings WHERE id=1')).rows[0];if(!s)throw Error('Apply migration 15 first.');
 const origin=new URL(process.env.APP_ORIGIN??'http://127.0.0.1:5190'),forms=formConfig();
 if(mode==='--status'){
  console.log(JSON.stringify({requested:s.requested,revision:s.revision,controllerBound:!!s.controller_id,formsReady:forms.ready&&forms.digest===s.form_digest,edgeBound:!!s.edge_binding,outcome:s.outcome,components:s.components},null,2));
 }else if(mode==='--bind-controller'){
  const id=uuid(process.argv[3]),a=(await pool.query("SELECT id FROM rt_accounts WHERE id=$1 AND lower(login)='adminlp' AND role='admin' AND active",[id])).rows[0];
  if(!a||s.controller_id&&s.controller_id!==id)throw Error('Cannot replace the immutable controller binding.');
  await pool.query('UPDATE rt_bot_settings SET controller_id=$1 WHERE id=1 AND controller_id IS NULL',[id]);console.log('Existing AdminLP identity bound. No permissions or credentials changed.');
 }else if(['--configure-forms','--connect-edge'].includes(mode)){
  if(s.requested||s.edge_binding&&s.components?.edge?.state!=='Off')throw Error('Disable and reconcile the feature before changing its configuration.');
  let binding:EdgeBinding|undefined;
  if(mode==='--configure-forms'){
   if(!forms.ready||!forms.hosts.includes(origin.hostname))throw Error('Configure real Managed-mode Turnstile keys and the exact application hostname. Test keys are not accepted by this runtime.');
  }else{
   if(origin.protocol!=='https:'||origin.port&&origin.port!=='443')throw Error('Use a verified standard-HTTPS public ingress before binding website challenges.');
   const review=JSON.parse(await readFile(process.argv[3]??'','utf8'));
   for(const field of ['recoveryVerifiedAt','ingressVerifiedAt']){const time=Date.parse(review[field]);if(!Number.isFinite(time)||time>Date.now()+60000||time<Date.now()-30*86400000)throw Error('Recent recorded ingress and authenticated operational recovery checks are required.');}
   if(review.hostname!==origin.hostname||typeof review.reviewedBy!=='string'||!review.reviewedBy.trim()||typeof review.notes!=='string'||review.notes.length<20||!/^[a-f0-9]{64}$/.test(review.definitionSha256))throw Error('Provide a reviewed hostname, rule definition digest and verification evidence.');
   binding={zoneId:process.env.CLOUDFLARE_BOT_ZONE_ID??'',rulesetId:process.env.CLOUDFLARE_BOT_RULESET_ID??'',ruleId:process.env.CLOUDFLARE_BOT_RULE_ID??'',ref:process.env.CLOUDFLARE_BOT_RULE_REF??'',hostname:origin.hostname,definition:{},recoveryVerifiedAt:review.recoveryVerifiedAt,ingressVerifiedAt:review.ingressVerifiedAt,reviewedBy:review.reviewedBy};
   if(!binding.ref.startsWith('land-power-bot-'))throw Error('Use an explicitly owned Land Power bot rule reference.');
   const rule=await new CloudflareRules().read(binding);if(rule.enabled)throw Error('The owned rule must initially be disabled.');
   const definition=ruleDefinition(rule);
   if(hash(canonical(definition))!==review.definitionSha256)throw Error('The rule differs from the reviewed definition. Review it again.');
   binding.definition=definition;
  }
  const db=await pool.connect();try{
   await db.query('BEGIN');const current=(await db.query('SELECT * FROM rt_bot_settings WHERE id=1 FOR UPDATE')).rows[0];
   if(current.revision!==s.revision||current.requested)throw Error('The setting changed. Retry from the current state.');
   if(binding)await db.query("UPDATE rt_bot_settings SET edge_binding=$1,revision=revision+1,outcome='Applying' WHERE id=1",[binding]);
   else await db.query("UPDATE rt_bot_settings SET form_digest=$1,revision=revision+1,outcome='Applying' WHERE id=1",[forms.digest]);
   await db.query("INSERT INTO rt_bot_events(actor_id,revision,event,details) VALUES($1,$2,'Configuration reviewed',$3)",[s.controller_id,s.revision+1,{component:binding?'edge':'forms',source:'Owner CLI'}]);
   await db.query('COMMIT');console.log('Configuration recorded. Restart each instance and inspect Security Settings before enabling.');
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 }else if(mode==='--disable'){
  const db=await pool.connect();try{
   await db.query('BEGIN');const current=(await db.query('SELECT * FROM rt_bot_settings WHERE id=1 FOR UPDATE')).rows[0],op=randomUUID(),revision=current.revision+1;
   await db.query("UPDATE rt_bot_settings SET requested=false,revision=$1,operation_id=$2,changed_by=controller_id,changed_at=clock_timestamp(),outcome='Applying' WHERE id=1",[revision,op]);
   await db.query("INSERT INTO rt_bot_events(actor_id,operation_id,revision,event,details) VALUES($1,$2,$3,'Requested',$4)",[current.controller_id,op,revision,{previous:current.requested,requested:false,source:'Owner recovery CLI'}]);
   if(current.controller_id)await db.query("INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,'bot_protection_owner_recovery',$1)",[current.controller_id]);
   await db.query('COMMIT');
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
  const service=new DatabaseService(pool,protection(process.env.IDENTITY_ENCRYPTION_KEY??'',process.env.IDENTITY_LOOKUP_KEY??''));
  await new BotProtection(service,origin.origin).reconcile(true);
  const result=(await pool.query('SELECT requested,outcome,components FROM rt_bot_settings WHERE id=1')).rows[0];console.log(JSON.stringify(result,null,2));
 }else throw Error('Use --status, --bind-controller UUID, --configure-forms, --connect-edge REVIEW_FILE, or --disable.');
}finally{await pool.end();}
