import { Pool } from 'pg';
import { readFileSync } from 'node:fs';
import { hash } from './security.ts';
import { grantRuntime } from './permissions.ts';
const url=process.env.MIGRATION_DATABASE_URL,appUrl=process.env.DATABASE_URL;
if(!url||!appUrl)throw new Error('Database configuration is missing.');
const pool=new Pool({connectionString:url}); const db=await pool.connect();
try{
  await db.query('BEGIN');await db.query("SELECT pg_advisory_xact_lock(735104315)");
  await db.query('CREATE TABLE IF NOT EXISTS rt_schema(version integer PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT clock_timestamp())');
  for(const [version,file] of [[1,'schema.sql'],[2,'phase2.sql'],[3,'customer-verification.sql'],[4,'site-visits.sql'],[5,'simplified-signup.sql'],[6,'account-access.sql'],[7,'admin-users.sql'],[8,'gallery-capacity.sql'],[9,'public-translations.sql'],[10,'request-workspace.sql'],[11,'sales-workspace.sql'],[12,'request-integrations.sql'],[13,'venture-content.sql'],[14,'account-contacts.sql'],[15,'bot-protection.sql'],[16,'whatsapp.sql'],[17,'whatsapp-routing.sql'],[18,'website-appearance.sql'],[19,'portfolio-metadata.sql'],[20,'customer-access.sql'],[21,'sales-responses.sql'],[22,'sales-documents.sql'],[23,'booking-approvals.sql'],[24,'inventory-changes.sql'],[25,'inventory-approvals.sql'],[26,'sales-hierarchy.sql']] as const){
    const sql=readFileSync(new URL('./'+file,import.meta.url),'utf8'),checksum=hash(sql),prior=(await db.query('SELECT checksum FROM rt_schema WHERE version=$1',[version])).rows[0];
    if(prior&&prior.checksum!==checksum)throw new Error('Migration checksum differs. Add a new migration; do not overwrite saved evidence.');
    if(!prior){await db.query(sql);await db.query('INSERT INTO rt_schema(version,checksum) VALUES($1,$2)',[version,checksum]);}
  }
  // The runtime uses a separate non-owner, non-superuser account. Password is generated locally.
  const app=new URL(appUrl);if(app.username!=='radiant_app')throw new Error('Expected the isolated radiant_app runtime role.');
  const pass=decodeURIComponent(app.password);if(!/^[a-f\d]{64}$/.test(pass))throw new Error('Unexpected generated runtime password format.');
  if(!(await db.query("SELECT 1 FROM pg_roles WHERE rolname='radiant_app'")).rows.length)await db.query(`CREATE ROLE radiant_app LOGIN PASSWORD '${pass}' NOSUPERUSER NOCREATEDB NOCREATEROLE`);
  const database=(await db.query('SELECT current_database() AS name')).rows[0].name as string;
  await db.query('GRANT CONNECT ON DATABASE "'+database.replaceAll('"','""')+'" TO radiant_app');
  await grantRuntime(db);
  await db.query('REVOKE ALL ON rt_schema FROM radiant_app');
  await db.query('COMMIT');process.stdout.write('Database migrations 1–26 verified. Existing records preserved.\n');
}catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();await pool.end();}
