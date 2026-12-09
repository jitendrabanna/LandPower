// Explicit isolated local UI fixture. Never imported by the runtime server.
import { randomBytes,randomUUID } from 'node:crypto';
import { readFileSync,writeFileSync,mkdirSync } from 'node:fs';
import { Pool } from 'pg';
import { SignupFixture } from './tests/signup-fixture.ts';
import { DatabaseService } from './service.ts';
import { application } from './http.ts';
import { grantRuntime } from './permissions.ts';
import { passwordHash,protection } from './security.ts';
const name='radiant_signup_review_'+randomBytes(8).toString('hex');
const own=new URL(process.env.MIGRATION_DATABASE_URL!),app=new URL(process.env.DATABASE_URL!);
if(!['127.0.0.1','localhost'].includes(own.hostname)||!['127.0.0.1','localhost'].includes(app.hostname))throw Error('Local fixtures only.');
const manager=new Pool({connectionString:own.toString()});own.pathname=app.pathname='/'+name;
const owner=new Pool({connectionString:own.toString()}),pool=new Pool({connectionString:app.toString()});
await manager.query(`CREATE DATABASE "${name}"`);
for(const file of ['schema.sql','phase2.sql','customer-verification.sql','site-visits.sql','simplified-signup.sql'])await owner.query(readFileSync(new URL('./'+file,import.meta.url),'utf8'));
const db=await owner.connect();try{await grantRuntime(db);}finally{db.release();}
const provider=new SignupFixture(),service=new DatabaseService(pool,protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex')),provider);
await owner.query("INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,'fixture-admin',$2,'admin','Isolated Review Administrator')",[randomUUID(),await passwordHash('Fictional review administrator passphrase!')]);
const admin=await service.signIn({login:'fixture-admin',password:'Fictional review administrator passphrase!'},'fixture-admin'),me=await service.me(admin);
await service.mutate(admin,me.csrf,'customer',{operationId:randomUUID(),data:{name:'Fictional Invited Customer',email:'invited.review@example.test',mobile:'+97400000000',aadhaar:'200000000010',pan:'',location:'Fictional City, Qatar'}});
await service.signOut(admin,me.csrf);
const server=application(service,'http://127.0.0.1:5288',false,'dist',{configured:false,search:async()=>[],reverse:async()=>[]});
await new Promise<void>(r=>server.listen(5288,'127.0.0.1',r));console.log('Isolated simulated signup review: http://127.0.0.1:5288/portal?entry=customer — commands: code, fail, restore, evidence, stop');
let stopped=false;async function stop(){if(stopped)return;stopped=true;await new Promise<void>(r=>server.close(()=>r()));await pool.end();await owner.end();if(!/^radiant_signup_review_[a-f0-9]{16}$/.test(name))throw Error('Invalid fixture name');await manager.query(`DROP DATABASE "${name}"`);await manager.end();process.exit(0);}
process.stdin.setEncoding('utf8');process.stdin.on('data',data=>{void(async()=>{
  const command=String(data).trim();
  if(command==='code')console.log('ISOLATED TEST ONLY: '+(provider.deliveries.at(-1)?.code??'No requested code'));
  if(command==='fail'){provider.available=false;console.log('Isolated delivery failure enabled.');}
  if(command==='restore'){provider.available=true;console.log('Isolated delivery restored.');}
  if(command==='evidence'){const rows=(await owner.query("SELECT c.name,c.signup_origin,c.aadhaar_last4 IS NULL AS no_signup_kyc,c.email_verified_at IS NOT NULL AS email_verified,c.phone_verified_at IS NOT NULL AS phone_verified,a.role FROM rt_customers c LEFT JOIN rt_accounts a ON a.customer_id=c.id ORDER BY c.created_at")).rows;const count=(await owner.query('SELECT count(*)::int AS n FROM rt_signup_attempts WHERE completed_at IS NOT NULL')).rows[0].n;mkdirSync('verification/signup',{recursive:true});writeFileSync('verification/signup/browser-fixture.json',JSON.stringify({isolated:true,capturedAt:new Date().toISOString(),completedRegistrations:count,customers:rows},null,2));console.log('Saved isolated fixture evidence.');}
  if(command==='stop')await stop();
})().catch(()=>console.error('Isolated fixture command failed.'));});process.stdin.resume();process.once('SIGINT',()=>void stop());process.once('SIGTERM',()=>void stop());
