import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { passwordHash } from './security.ts';

const origin=new URL(process.env.APP_ORIGIN||'http://127.0.0.1:5183');
const connection=process.env.MIGRATION_DATABASE_URL;
if(process.env.NODE_ENV==='production'||!connection||!['localhost','127.0.0.1'].includes(origin.hostname)||!['localhost','127.0.0.1'].includes(new URL(connection).hostname))throw Error('Administrator setup requires the local development database.');
const pool=new Pool({connectionString:connection}),db=await pool.connect();
try {
  await db.query('BEGIN');await db.query('SELECT pg_advisory_xact_lock(735104318)');
  const owners=(await db.query("SELECT id,login,name,active FROM rt_accounts WHERE role='admin' ORDER BY created_at")).rows;
  if(owners.length>1)throw Error('Multiple administrators exist. Select the intended owner explicitly; no account was changed.');
  let account=owners[0];const created=!account;
  if(!account){
    const login='admin@landpower.local';
    if((await db.query('SELECT 1 FROM rt_accounts WHERE login=$1',[login])).rowCount)throw Error('The administrator login belongs to another role. No account was changed.');
    const password=randomBytes(24).toString('base64url');
    account={id:randomUUID(),login,name:'Land Power Administrator',active:true};
    await db.query("INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,$2,$3,'admin',$4)",[account.id,login,await passwordHash(password),account.name]);
    await db.query("INSERT INTO rt_gallery_ventures(venture_id) VALUES('grove'),('meadows') ON CONFLICT DO NOTHING");
    await db.query("INSERT INTO rt_gallery_assignments(account_id,venture_id) VALUES($1,'grove'),($1,'meadows')",[account.id]);
    await mkdir('server-data',{recursive:true});
    await writeFile('server-data/local-admin-login.txt',`Local administrator access\nURL: ${origin.origin}/portal?entry=employee\nUsername: ${login}\nPassword: ${password}\n\nKeep this file private. Setup reruns retain this account and password.\n`,{flag:'wx',mode:0o600});
  }
  await db.query('COMMIT');
  console.log(JSON.stringify({created,...account,credentials:created?'server-data/local-admin-login.txt':'Existing password and assignments retained; disabled accounts remain disabled.'}));
}catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();await pool.end();}
