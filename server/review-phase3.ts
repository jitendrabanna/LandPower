import { FixtureVerification, registeredCustomer } from './tests/verification-fixture.ts';
/** Isolated, disposable browser-review server. Never writes the application database. */
import { Pool } from 'pg';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { grantRuntime } from './permissions.ts';
import { passwordHash, protection } from './security.ts';
import { DatabaseService } from './service.ts';
import { WorkspaceService } from './workspace.ts';
import { application } from './http.ts';
if(process.env.NODE_ENV==='production')throw new Error('Review is local only.');
const name='radiant_phase3_review_'+randomBytes(8).toString('hex');
const management=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL});
const owner=new URL(process.env.MIGRATION_DATABASE_URL!),runtime=new URL(process.env.DATABASE_URL!);owner.pathname=runtime.pathname='/'+name;
if(!['localhost','127.0.0.1'].includes(owner.hostname))throw new Error('Review requires the local database.');
await management.query(`CREATE DATABASE "${name}"`);
const ownerPool=new Pool({connectionString:owner.toString()}),pool=new Pool({connectionString:runtime.toString()});
await ownerPool.query(await readFile(new URL('./schema.sql',import.meta.url),'utf8'));await ownerPool.query(await readFile(new URL('./phase2.sql',import.meta.url),'utf8'));await ownerPool.query(await readFile(new URL('./customer-verification.sql',import.meta.url),'utf8'));
const db=await ownerPool.connect();try{await grantRuntime(db);}finally{db.release();}
const employeePassword=randomBytes(24).toString('base64url'),customerPassword=randomBytes(24).toString('base64url'),id=randomUUID();
await ownerPool.query("INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,'marketing.demo@example.test',$2,'marketing','Land Power Marketing Demo')",[id,await passwordHash(employeePassword)]);
await ownerPool.query("INSERT INTO rt_gallery_ventures(venture_id) VALUES('grove'),('meadows')");await ownerPool.query("INSERT INTO rt_gallery_assignments(account_id,venture_id) VALUES($1,'grove')",[id]);
const service=new DatabaseService(pool,protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex')),new FixtureVerification());
const customerSession=await registeredCustomer(service,{customer:{name:'Phase Three Review Customer',email:'phase3.review@example.test',mobile:'+91 00000 00000',aadhaar:'200000000019',pan:''},password:customerPassword,acknowledge:true},'isolated-browser-review');
const adminPassword=randomBytes(24).toString('base64url'),adminId=randomUUID();
await ownerPool.query("INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,'phase3.admin@example.test',$2,'admin','Land Power Administrator · Review')",[adminId,await passwordHash(adminPassword)]);
await ownerPool.query("INSERT INTO rt_gallery_assignments(account_id,venture_id) VALUES($1,'grove'),($1,'meadows')",[adminId]);
const adminSession=await service.signIn({login:'phase3.admin@example.test',password:adminPassword},'review-admin'),adminMe=await service.me(adminSession),customerMe=await service.me(customerSession),workspace=new WorkspaceService(service);
let state=await workspace.read(adminSession,'sales');
const change=async(action:string,fields:Record<string,unknown>,extra={})=>{const out=await workspace.change(adminSession,adminMe.csrf,{operationId:randomUUID(),module:'sales',action:'sales',request:{requestId:'REQ-DEMO-'+randomUUID(),generation:state.generation,actorId:adminId,contextEpoch:state.workspace.context.epoch,action,fields,...extra}});if(!(out.result as {ok:boolean}).ok)throw Error(JSON.stringify(out.result));state=out.state;};
await change('create',{customerId:'customer-'+customerMe.customer.id,ventureId:'grove',plotId:'RO-012',contact:{name:customerMe.customer.name,email:customerMe.customer.email,mobile:customerMe.customer.mobile},message:'Please share the current details for Plot 12 and arrange a site visit. This is an isolated review record.'});
let enquiry=state.sales.enquiries[0];
await change('follow-up',{note:'Review fixture: discuss road access and visit timing. Internal only.',nextAction:'Confirm a convenient site-visit time',followUpDate:'2026-12-10'},{enquiryId:enquiry.id,expectedRevision:enquiry.revision});
enquiry=state.sales.enquiries[0];
await change('message',{message:'Thank you. We can discuss the plot details and arrange a convenient visit. No inventory is reserved by this enquiry.'},{enquiryId:enquiry.id,expectedRevision:enquiry.revision});
await mkdir('server-data',{recursive:true});await writeFile('server-data/phase3-browser-check.json',JSON.stringify({database:name,admin:{login:'phase3.admin@example.test',password:adminPassword},employee:{login:'marketing.demo@example.test',password:employeePassword},customer:{login:'phase3.review@example.test',password:customerPassword}},null,2));
const server=application(service,'http://localhost:5284',false,resolve('dist'));
await new Promise<void>(r=>server.listen(5284,'127.0.0.1',r));process.stdout.write('Isolated review ready at http://localhost:5284/\n');
let stopping=false;const stop=async()=>{if(stopping)return;stopping=true;await new Promise<void>(r=>server.close(()=>r()));await pool.end();await ownerPool.end();if(!/^radiant_phase3_review_[a-f0-9]{16}$/.test(name))throw new Error('Unsafe review database name.');await management.query(`DROP DATABASE "${name}"`);await management.end();process.exit(0);};
process.once('SIGINT',()=>void stop());process.once('SIGTERM',()=>void stop());

// A typed stop is reliable in retained Windows terminals as well as POSIX signals.
process.stdin.setEncoding('utf8');process.stdin.on('data',chunk=>{if(String(chunk).trim()==='stop')void stop();});process.stdin.resume();
