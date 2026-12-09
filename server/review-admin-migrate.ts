/** Local 05B migration/preservation evidence. No provisioning or credential changes. */
import { Pool } from 'pg';
import { execFileSync } from 'node:child_process';
import { mkdirSync,writeFileSync } from 'node:fs';
import { hash } from './security.ts';
const url=new URL(process.env.MIGRATION_DATABASE_URL!);
if(!['127.0.0.1','localhost'].includes(url.hostname)||!/^\/radiant_access_review_[a-f\d]{16}$/.test(url.pathname))throw Error('Only the isolated access review database is permitted.');
const pool=new Pool({connectionString:url.toString()});
async function evidence(){
  const accounts=(await pool.query("SELECT to_jsonb(a)-'record_revision'-'permission_overrides'-'last_sign_in_at' AS row FROM rt_accounts a ORDER BY id")).rows;
  const business=(await pool.query('SELECT state FROM rt_demo_journey ORDER BY id')).rows;
  const customers=(await pool.query('SELECT to_jsonb(c) AS row FROM rt_customers c ORDER BY id')).rows;
  return {accounts:hash(JSON.stringify(accounts)),business:hash(JSON.stringify(business)),customers:hash(JSON.stringify(customers))};
}
try{
  const before=await evidence();execFileSync(process.execPath,['server/migrate.ts'],{stdio:'pipe'});const after=await evidence();
  if(JSON.stringify(before)!==JSON.stringify(after))throw Error('Migration preservation comparison failed.');
  execFileSync(process.execPath,['server/migrate.ts'],{stdio:'pipe'});const repeated=await evidence();
  if(JSON.stringify(after)!==JSON.stringify(repeated))throw Error('Repeated migration changed existing data.');
  mkdirSync('verification/admin-access',{recursive:true});writeFileSync('verification/admin-access/migration.json',JSON.stringify({at:new Date().toISOString(),database:url.pathname.slice(1),versions:(await pool.query('SELECT version,checksum FROM rt_schema ORDER BY version')).rows,before,after,repeated,credentialsProvisioned:false,preservationPassed:true},null,2));
  console.log('Migration 7 verified twice in the isolated review database. Existing accounts, customers and source business data unchanged. No credential provisioning.');
}finally{await pool.end();}
