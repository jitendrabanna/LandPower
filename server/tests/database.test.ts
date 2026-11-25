import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import type { Server } from 'node:http';
import { DatabaseService } from '../service.ts';
import { application } from '../http.ts';
import { grantRuntime } from '../permissions.ts';
import { ApiError, customerInput, paise, passwordHash, passwordMatches, protection } from '../security.ts';

// Every run uses an isolated database. Never truncate or reset the application database.
const dbName='radiant_test_'+randomBytes(8).toString('hex');
const ownerUrl=process.env.MIGRATION_DATABASE_URL;
if(!ownerUrl)throw new Error('Run npm run test:server with local database configuration.');
const management=new Pool({connectionString:ownerUrl});
const testUrl=new URL(ownerUrl);testUrl.pathname='/'+dbName;
const pool=new Pool({connectionString:testUrl.toString(),max:12});
const runtimeUrl=new URL(process.env.DATABASE_URL!);runtimeUrl.pathname='/'+dbName;
const runtimePool=new Pool({connectionString:runtimeUrl.toString(),max:12});
const secrets=protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex'));
const service=new DatabaseService(runtimePool,secrets);
const password='Isolated testing passphrase 2026!';
let adminSession='',adminCsrf='',adminId='',server:Server,base='';
let serial=10000000000;
const customer=()=>({name:'Fictional Test Customer',email:`customer-${randomUUID()}@example.test`,mobile:'+91 00000 00000',aadhaar:'2'+(++serial),pan:''});
const action=async(name:string,data:unknown,session=adminSession,csrf=adminCsrf,operationId=randomUUID())=>service.mutate(session,csrf,name,{operationId,data});
const rejects=(work:Promise<unknown>,status:number)=>assert.rejects(work,e=>e instanceof ApiError&&e.status===status);
async function account(){const input=customer();const session=await service.signUp({customer:input,password,acknowledge:true},randomUUID());const me=await service.me(session);return {session,me,input};}
async function projectPlot(){const p=await action('project',{name:'Fictional review project',location:'Test location',description:''});const plot=await action('plot',{projectId:p.id,number:randomUUID(),area:'200 sq yd',price:'1000000.01',status:'Available'});return {project:p,plot};}
before(async()=>{
  assert.match(dbName,/^radiant_test_[a-f\d]{16}$/);await management.query(`CREATE DATABASE "${dbName}"`);
  await pool.query(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
  const grantConnection=await pool.connect();try{await grantRuntime(grantConnection);}finally{grantConnection.release();}
  adminId=randomUUID();await pool.query('INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,$2,$3,$4,$5)',[adminId,'test-admin',await passwordHash(password),'admin','Fictional staff']);
  adminSession=await service.signIn({login:'test-admin',password},'test-admin-ip');adminCsrf=(await service.me(adminSession)).csrf;
  server=application(service,'http://127.0.0.1:5183',false);await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
  const addr=server.address();assert.ok(addr&&typeof addr!=='string');base='http://127.0.0.1:'+addr.port;
});
after(async()=>{if(server)await new Promise<void>(r=>server.close(()=>r()));await runtimePool.end();await pool.end();assert.match(dbName,/^radiant_test_[a-f\d]{16}$/);await management.query(`DROP DATABASE "${dbName}"`);await management.end();});

test('password hashes are salted; full identity encryption is randomized and bound to its customer/field',async()=>{
  const a=await passwordHash(password),b=await passwordHash(password);assert.notEqual(a,b);assert.ok(await passwordMatches(password,a));assert.equal(await passwordMatches('wrong',a),false);
  const x=secrets.seal('synthetic identity','one:aadhaar'),y=secrets.seal('synthetic identity','one:aadhaar');assert.notEqual(x,y);assert.equal(secrets.open(x,'one:aadhaar'),'synthetic identity');assert.throws(()=>secrets.open(x,'two:aadhaar'));
});
test('mandatory Aadhaar and optional PAN validate server-side, with exact positive INR',()=>{
  assert.throws(()=>customerInput({...customer(),aadhaar:''}));assert.throws(()=>customerInput({...customer(),aadhaar:'111111111111'}));assert.equal(customerInput(customer()).pan,'');assert.throws(()=>customerInput({...customer(),pan:'invalid'}));assert.equal(customerInput({...customer(),pan:'abcde1234f'}).pan,'ABCDE1234F');assert.equal(paise('1000000.01'),'100000001');assert.throws(()=>paise('0'));assert.throws(()=>paise('1.001'));assert.throws(()=>paise('90071992547409.92'));
});
test('customer signup, login and session return only owned masked identity; raw Aadhaar is absent from stored outcomes/audit',async()=>{
  const a=await account();assert.equal(a.me.role,'customer');assert.equal(a.me.customer.aadhaarLast4,a.input.aadhaar.slice(-4));assert.ok(!JSON.stringify(a.me).includes(a.input.aadhaar));
  const stored=(await pool.query('SELECT * FROM rt_customers WHERE id=$1',[a.me.customer.id])).rows[0];assert.ok(!JSON.stringify(stored).includes(a.input.aadhaar));assert.equal(secrets.open(stored.aadhaar_cipher,stored.id+':aadhaar'),a.input.aadhaar);
  const session=await service.signIn({login:a.input.email,password},randomUUID());assert.equal((await service.me(session)).customer.id,a.me.customer.id);
  await rejects(service.customers(session,'Test'),403);await rejects(action('project',{name:'Forbidden',location:'Test',description:''},session,(await service.me(session)).csrf),403);
});
test('staff creates more than two customers; duplicate Aadhaar/email cannot claim an existing account',async()=>{
  for(let i=0;i<3;i++){const c=customer();const r=await action('customer',c);assert.ok(r.id);await rejects(action('customer',{...c,email:`other-${randomUUID()}@example.test`}),409);await rejects(service.signUp({customer:c,password,acknowledge:true},randomUUID()),409);}
  assert.ok((await service.customers(adminSession,'Fictional')).length>=3);
});
test('activation code is encrypted, expires/consumes once, and creates only the selected customer account',async()=>{
  const c=await action('customer',customer()),r=await action('invite',{customerId:c.id});const code=await service.invitation(adminSession,String(r.invitation));
  const session=await service.activate({code:code.code,password},randomUUID());assert.equal((await service.me(session)).customer.id,c.id);
  await rejects(service.activate({code:code.code,password},randomUUID()),400);await rejects(action('invite',{customerId:c.id}),409);
});
test('staff can reserve for an existing customer and preserves accepted price/context without payment evidence',async()=>{
  const c=await action('customer',customer()),{plot}=await projectPlot();const r=await action('reserve',{customerId:c.id,plotId:plot.id,expectedRevision:1,acknowledge:true});
  assert.match(String(r.reference),/^RT-RES-/);const row=(await service.reservations(adminSession)).find(row=>row.id===r.id&&row.customerId===c.id);assert.ok(row);assert.equal(row.pricePaise,'100000001');assert.equal(row.status,'Awaiting payment verification');assert.equal((await pool.query('SELECT count(*) FROM rt_reservations WHERE id=$1',[r.id])).rows[0].count,'1');
});
test('customer cannot reserve for another owner or list their reservations; role/price injection is rejected',async()=>{
  const a=await account(),b=await account(),{plot}=await projectPlot();
  await rejects(action('reserve',{customerId:b.me.customer.id,plotId:plot.id,expectedRevision:1,acknowledge:true},a.session,a.me.csrf),403);
  await rejects(action('reserve',{customerId:a.me.customer.id,plotId:plot.id,expectedRevision:1,acknowledge:true,price:'0',role:'admin'},a.session,a.me.csrf),400);
  await action('reserve',{customerId:a.me.customer.id,plotId:plot.id,expectedRevision:1,acknowledge:true},a.session,a.me.csrf);
  assert.equal((await service.reservations(a.session)).length,1);assert.equal((await service.reservations(b.session)).length,0);
});
test('two concurrent customers cannot reserve the same plot',async()=>{
  const a=await account(),b=await account(),{plot}=await projectPlot();
  const result=await Promise.allSettled([a,b].map(c=>action('reserve',{customerId:c.me.customer.id,plotId:plot.id,expectedRevision:1,acknowledge:true},c.session,c.me.csrf)));
  assert.equal(result.filter(r=>r.status==='fulfilled').length,1);assert.equal((await pool.query('SELECT count(*) FROM rt_reservations WHERE plot_id=$1',[plot.id])).rows[0].count,'1');
});
test('same operation double-click produces one reservation; terminal replay ignores changed lifecycle but never overwrites',async()=>{
  const c=await action('customer',customer()),{plot}=await projectPlot(),operationId=randomUUID(),data={customerId:c.id,plotId:plot.id,expectedRevision:1,acknowledge:true};
  const [a,b]=await Promise.all([action('reserve',data,adminSession,adminCsrf,operationId),action('reserve',data,adminSession,adminCsrf,operationId)]);assert.deepEqual(a,b);
  assert.deepEqual(await action('reserve',{acknowledge:true,expectedRevision:1,plotId:plot.id,customerId:c.id},adminSession,adminCsrf,operationId),a);
  await rejects(action('reserve',{...data,expectedRevision:2},adminSession,adminCsrf,operationId),409);
  const other=await account();await rejects(service.outcome(other.session,operationId),404);
});
test('stale revisions and status/allocation conflicts block new reservations',async()=>{
  const c=await action('customer',customer()),{plot}=await projectPlot();await pool.query('UPDATE rt_plots SET revision=2 WHERE id=$1',[plot.id]);
  await rejects(action('reserve',{customerId:c.id,plotId:plot.id,expectedRevision:1,acknowledge:true}),409);
  await action('reserve',{customerId:c.id,plotId:plot.id,expectedRevision:2,acknowledge:true});await pool.query("UPDATE rt_plots SET status='Available' WHERE id=$1",[plot.id]);
  assert.equal((await service.catalogue()).plots.find(p=>p.id===plot.id)?.status,'Reserved');await rejects(action('reserve',{customerId:c.id,plotId:plot.id,expectedRevision:3,acknowledge:true}),409);
});
test('a database save failure rolls back plot, reservation, audit and operation together',async()=>{
  const c=await action('customer',customer()),{plot}=await projectPlot(),op=randomUUID();
  await pool.query("CREATE FUNCTION fail_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='reserve' THEN RAISE EXCEPTION 'isolated test'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_audit BEFORE INSERT ON rt_audit FOR EACH ROW EXECUTE FUNCTION fail_audit()");
  try{await assert.rejects(action('reserve',{customerId:c.id,plotId:plot.id,expectedRevision:1,acknowledge:true},adminSession,adminCsrf,op));}finally{await pool.query('DROP TRIGGER fail_audit ON rt_audit; DROP FUNCTION fail_audit()');}
  assert.equal((await pool.query('SELECT status FROM rt_plots WHERE id=$1',[plot.id])).rows[0].status,'Available');assert.equal((await pool.query('SELECT count(*) FROM rt_operations WHERE id=$1',[op])).rows[0].count,'0');assert.equal((await pool.query('SELECT count(*) FROM rt_reservations WHERE plot_id=$1',[plot.id])).rows[0].count,'0');
});
test('lost-response recovery returns committed result; uncommitted recovery tombstone stops a delayed original',async()=>{
  const op=randomUUID(),data=customer(),saved=await action('customer',data,adminSession,adminCsrf,op);const recovered=await service.recover(adminSession,adminCsrf,{operationId:op});assert.deepEqual(recovered.result,saved);
  const absent=randomUUID();assert.equal((await service.recover(adminSession,adminCsrf,{operationId:absent})).action,'cancelled');await rejects(action('customer',customer(),adminSession,adminCsrf,absent),409);
});
test('deactivate/reactivate and role changes invalidate old sessions and outcome access',async()=>{
  const id=randomUUID();await pool.query('INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,$2,$3,$4,$5)',[id,id,await passwordHash(password),'admin','Test staff']);
  const session=await service.signIn({login:id,password},randomUUID()),me=await service.me(session),op=randomUUID();await action('project',{name:'Historic',location:'Test',description:''},session,me.csrf,op);
  await pool.query('UPDATE rt_accounts SET active=false,access_revision=access_revision+1 WHERE id=$1',[id]);await rejects(service.me(session),401);
  await pool.query("UPDATE rt_accounts SET active=true,role='sales',access_revision=access_revision+1 WHERE id=$1",[id]);await rejects(service.me(session),401);
  const fresh=await service.signIn({login:id,password},randomUUID());await rejects(service.outcome(fresh,op),403);
});
test('HTTP boundary rejects CSRF, cross-origin, anonymous access and request oversize; cookie is HttpOnly',async()=>{
  const anonymous=await fetch(base+'/api/customers?q=Test');assert.equal(anonymous.status,401);
  const bad=await fetch(base+'/api/signin',{method:'POST',headers:{'Content-Type':'application/json','Origin':'https://foreign.example'},body:JSON.stringify({login:'test-admin',password})});assert.equal(bad.status,403);
  const sign=await fetch(base+'/api/signin',{method:'POST',headers:{'Content-Type':'application/json','Origin':'http://127.0.0.1:5183'},body:JSON.stringify({login:'test-admin',password})});assert.equal(sign.status,200);const cookie=sign.headers.get('set-cookie')!;assert.match(cookie,/HttpOnly/);assert.match(cookie,/SameSite=Strict/);
  const missing=await fetch(base+'/api/actions/customer',{method:'POST',headers:{'Content-Type':'application/json','Origin':'http://127.0.0.1:5183',Cookie:cookie.split(';')[0]},body:JSON.stringify({operationId:randomUUID(),data:customer()})});assert.equal(missing.status,403);
  const large=await fetch(base+'/api/signin',{method:'POST',headers:{'Content-Type':'application/json','Origin':'http://127.0.0.1:5183'},body:JSON.stringify({login:'a'.repeat(18000),password})});assert.equal(large.status,413);
});
test('public catalogue DTO contains no customer, credentials, identity or operation data; repeat reads are side effect free',async()=>{
  const before=(await pool.query('SELECT count(*) FROM rt_audit')).rows[0].count;const a=await service.catalogue(),b=await service.catalogue();assert.deepEqual(a,b);assert.ok(!JSON.stringify(a).match(/aadhaar|password|csrf|customer_id|cipher|operation/));assert.equal((await pool.query('SELECT count(*) FROM rt_audit')).rows[0].count,before);
});
test('server rate limiting persists across requests',async()=>{for(let i=0;i<3;i++)await service.limit('isolated-limit',3);await rejects(service.limit('isolated-limit',3),429);});
test('runtime database role is not a superuser and cannot edit/delete immutable audit or outcomes',async()=>{
  assert.equal((await runtimePool.query('SELECT rolsuper FROM pg_roles WHERE rolname=current_user')).rows[0].rolsuper,false);
  await assert.rejects(runtimePool.query('DELETE FROM rt_audit'));await assert.rejects(runtimePool.query("UPDATE rt_operations SET action='changed'"));
});
