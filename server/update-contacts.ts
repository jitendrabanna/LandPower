import {readFileSync} from 'node:fs';
import {hostname,userInfo} from 'node:os';
import {Pool} from 'pg';
import {DatabaseService} from './service.ts';
import {ContactBatch,requestedContact,SCREENSHOT_LOGINS} from './contact-batch.ts';
import type {ContactScope} from './contact-batch.ts';
import {protection} from './security.ts';
import {verificationProvider} from './customer-providers.ts';
const args=process.argv.slice(2),value=(key:string)=>args[args.indexOf(key)+1];
if(args.some(a=>a.startsWith('--')&&!['--database','--scope','--actor','--password-env','--apply','--rollback'].includes(a))||!args.includes('--database'))throw Error('Use --database NAME --scope REVIEWED_JSON [--apply | --rollback] --actor USERNAME --password-env ENV_NAME');
if(args.includes('--apply')&&args.includes('--rollback'))throw Error('Choose apply or rollback.');
const pool=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL}),service=new DatabaseService(pool,protection(process.env.IDENTITY_ENCRYPTION_KEY??'',process.env.IDENTITY_LOOKUP_KEY??''),verificationProvider({}),{});let session='';
try{
 const database=(await pool.query('SELECT current_database() AS name')).rows[0].name;
 if(database!==value('--database'))throw Error('Configured database differs from the explicitly selected target.');
 const prior=(await pool.query("SELECT to_regclass('rt_contact_batches') AS present")).rows[0].present?(await pool.query("SELECT id,state FROM rt_contact_batches WHERE id='B3-01'")).rows[0]:null;
 const scope=args.includes('--scope')?(JSON.parse(readFileSync(value('--scope'),'utf8')) as {database:string;accounts:ContactScope[]}):null;
 if(scope&&scope.database!==database)throw Error('The reviewed scope belongs to another database.');
 if(!prior&&!scope)throw Error('First run requires the reviewed fixed account-ID scope.');
 if(!args.includes('--apply')&&!args.includes('--rollback')){
  process.stdout.write(JSON.stringify({database,batch:'B3-01',prior:prior??null,scope:scope?.accounts.map(r=>({id:r.id,username:r.login,contact:requestedContact(r.login)})),missingScreenshot:scope?SCREENSHOT_LOGINS.filter(l=>!scope.accounts.some(a=>a.login===l)):undefined,changed:false},null,2)+'\n');
 }else{
  if(!args.includes('--actor')||!args.includes('--password-env')||!process.env[value('--password-env')])throw Error('Use an existing authorised administrator and password environment variable.');
  session=await service.signIn({login:value('--actor'),password:process.env[value('--password-env')],entry:'employee'},'contact-batch-local');
  const me=await service.me(session),result=await new ContactBatch(service).run(session,me.csrf,scope?.accounts??[],{database,operator:userInfo().username,host:hostname(),tool:'server/update-contacts.ts'},args.includes('--rollback'));
  process.stdout.write(JSON.stringify({database,...result},null,2)+'\n');
 }
}finally{if(session){const me=await service.me(session);await service.signOut(session,me.csrf);}await pool.end();}
