/** Owner-only WhatsApp inspection, binding and pause recovery. Never sends messages. */
import {Pool} from 'pg';
import {whatsappConfig} from './whatsapp-provider.ts';
const pool=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL}),mode=process.argv[2]??'--status';
try{
 if(!process.env.MIGRATION_DATABASE_URL)throw Error('Owner database configuration is required.');
 const c=whatsappConfig(process.env.APP_ORIGIN??'http://127.0.0.1:5190');
 if(mode==='--bind-accounts'){
  const db=await pool.connect();try{await db.query('BEGIN');const s=(await db.query('SELECT * FROM rt_whatsapp_settings WHERE id=1 FOR UPDATE')).rows[0];
   const accounts=(await db.query("SELECT id,lower(login) login FROM rt_accounts WHERE active AND (lower(login)='adminlp' AND role='admin' OR lower(login)='saleslp' AND role='sales')")).rows;
   const admin=accounts.find(a=>a.login==='adminlp')?.id,sales=accounts.find(a=>a.login==='saleslp')?.id;
   if(!admin||!sales||s.controller_id&&s.controller_id!==admin||s.sales_id&&s.sales_id!==sales)throw Error('Existing canonical account binding cannot be replaced.');
   await db.query('UPDATE rt_whatsapp_settings SET controller_id=$1,sales_id=$2 WHERE id=1',[admin,sales]);await db.query("INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,'whatsapp_owner_binding',$1)",[admin]);await db.query('COMMIT');
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 }else if(mode==='--activate-routing'){
  const origin=process.env.APP_ORIGIN,environment=process.env.WHATSAPP_ENVIRONMENT;
  if(!origin||!environment||!/^[a-z][a-z0-9_-]{1,63}$/.test(environment)||new URL(origin).origin!==origin||c.environment!==environment)throw Error('Explicit canonical origin and stable environment are required.');
  const db=await pool.connect();try{await db.query('BEGIN');await db.query('SELECT pg_advisory_xact_lock(735104316)');
   const s=(await db.query('SELECT * FROM rt_whatsapp_settings WHERE id=1 FOR UPDATE')).rows[0];
   if(s.routing_activated_at&&(s.routing_origin!==origin||s.routing_environment!==environment))throw Error('Activation belongs to another deployment.');
   if(!s.routing_activated_at&&(!c.configured||s.configuration_hash!==c.digest||!s.checked_at||new Date(s.checked_at).getTime()<Date.now()-900000||s.connection?.credentials!=='Metadata access verified'||s.connection?.sender!=='Verified'||s.connection?.subscription!=='Verified'||s.connection?.templates?.business_update?.state!=='Approved'||!s.connection?.templates?.business_update?.template||s.webhook_hash!==c.webhookDigest||!s.webhook_verified_at))throw Error('Verify provider configuration, approved business template and callback before activation.');
   if(!s.routing_activated_at){await db.query('UPDATE rt_whatsapp_settings SET routing_activated_at=clock_timestamp(),routing_origin=$1,routing_environment=$2,routing_version=1 WHERE id=1',[origin,environment]);await db.query("INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,'whatsapp_routing_activated',$1)",[s.controller_id]);}
   await db.query('COMMIT');
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 }else if(mode==='--pause'){
  const db=await pool.connect();try{await db.query('BEGIN');await db.query('SELECT pg_advisory_xact_lock(735104317)');
   const s=(await db.query('UPDATE rt_whatsapp_settings SET paused=true,revision=revision+1,changed_by=controller_id,changed_at=clock_timestamp() WHERE id=1 RETURNING controller_id')).rows[0];
   if(s.controller_id)await db.query("INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,'whatsapp_owner_pause',$1)",[s.controller_id]);await db.query('COMMIT');
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 }else if(mode!=='--status')throw Error('Use --status, --bind-accounts, --activate-routing or --pause.');
 const s=(await pool.query('SELECT routing_activated_at,routing_origin,routing_environment,routing_version,paused,revision,controller_id IS NOT NULL AS admin_bound,sales_id IS NOT NULL AS sales_bound,checked_at,webhook_verified_at,authenticated_post_at FROM rt_whatsapp_settings WHERE id=1')).rows[0];
 console.log(JSON.stringify({scope:process.env.APP_ORIGIN,provider:'Meta WhatsApp Cloud API',apiVersion:c.version||null,configurationPresent:c.configured,missing:c.missing,templatesConfigured:Object.keys(c.templates),workerEnabled:process.env.OUTBOUND_WORKER_ENABLED==='yes',settings:s},null,2));
}catch{process.exitCode=1;console.error('WhatsApp setup did not complete. Check the owner configuration and migration 17. No private values were logged.');}finally{await pool.end();}
