// Explicit isolated browser fixture, never imported by server/index.ts. No messages leave this process.
import { randomBytes,randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import { DatabaseService } from './service.ts';
import { application } from './http.ts';
import { grantRuntime } from './permissions.ts';
import { passwordHash,protection } from './security.ts';
import { FixtureVerification,registeredCustomer } from './tests/verification-fixture.ts';
const name='radiant_customer_review_'+randomBytes(8).toString('hex'),password='Fictional browser review passphrase!';
const management=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL});
const ownerUrl=new URL(process.env.MIGRATION_DATABASE_URL!),appUrl=new URL(process.env.DATABASE_URL!);ownerUrl.pathname=appUrl.pathname='/'+name;
const owner=new Pool({connectionString:ownerUrl.toString()}),pool=new Pool({connectionString:appUrl.toString()});
if(!/^radiant_customer_review_[a-f\d]{16}$/.test(name))throw Error('Unsafe fixture database name.');
await management.query(`CREATE DATABASE "${name}"`);
for(const file of ['schema.sql','phase2.sql','customer-verification.sql','simplified-signup.sql'])await owner.query(readFileSync(new URL('./'+file,import.meta.url),'utf8'));
const db=await owner.connect();try{await grantRuntime(db);}finally{db.release();}
await owner.query("INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,$2,$3,'sales','Fictional Review Employee')",[randomUUID(),'review.employee@example.test',await passwordHash(password)]);
const service=new DatabaseService(pool,protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex')),new FixtureVerification());
await registeredCustomer(service,{customer:{name:'Fictional Doha Customer',email:'review.doha@example.test',mobile:'+97412345678',aadhaar:'310000000019',pan:'',location:'Doha, Qatar'},password,acknowledge:true},'fixture');
const staff=await service.signIn({login:'review.employee@example.test',password},'fixture'),csrf=(await service.me(staff)).csrf;
await service.mutate(staff,csrf,'customer',{operationId:randomUUID(),data:{name:'Fictional Vizag Customer',email:'review.vizag@example.test',mobile:'+919000000001',aadhaar:'310000000020',pan:'ABCDE1234F',location:'Visakhapatnam, Andhra Pradesh, India'}});
const server=application(service,'http://127.0.0.1:5285',false,'dist',{configured:true,search:async q=>q.toLowerCase().includes('doha')?['Doha, Qatar']:['Visakhapatnam, Andhra Pradesh, India'],reverse:async()=>['Doha, Qatar']});
await new Promise<void>(resolve=>server.listen(5285,'127.0.0.1',resolve));console.log('Isolated customer review ready: http://127.0.0.1:5285/portal');
let stopping=false;async function stop(){if(stopping)return;stopping=true;await new Promise<void>(resolve=>server.close(()=>resolve()));await pool.end();await owner.end();if(!/^radiant_customer_review_[a-f\d]{16}$/.test(name))throw Error('Unsafe fixture database name.');await management.query(`DROP DATABASE "${name}"`);await management.end();process.exit(0);}
process.stdin.setEncoding('utf8');process.stdin.on('data',chunk=>{if(String(chunk).trim()==='stop')void stop();});process.stdin.resume();process.once('SIGINT',()=>void stop());process.once('SIGTERM',()=>void stop());
