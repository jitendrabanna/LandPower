import { FixtureVerification, registeredCustomer } from './verification-fixture.ts';
import sharp from 'sharp';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { GalleryService } from '../gallery.ts';
import { JourneyService } from '../journey.ts';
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
const service=new DatabaseService(runtimePool,secrets,new FixtureVerification());
const password='Isolated testing passphrase 2026!';
let adminSession='',adminCsrf='',adminId='',server:Server,base='';
let serial=10000000000;
const customer=()=>({name:'Fictional Test Customer',email:`customer-${randomUUID()}@example.test`,mobile:'+91 00000 00000',location:'Fictional City, India',aadhaar:'2'+(++serial),pan:''});
const gallery=new GalleryService(service),journey=new JourneyService(service,true);
let marketingSession='',marketingCsrf='',marketingId='';
const action=async(name:string,data:unknown,session=adminSession,csrf=adminCsrf,operationId=randomUUID())=>service.mutate(session,csrf,name,{operationId,data});
const rejects=(work:Promise<unknown>,status:number)=>assert.rejects(work,e=>e instanceof ApiError&&e.status===status);
async function account(){const input=customer();const session=await registeredCustomer(service,{customer:input,password,acknowledge:true},randomUUID());const me=await service.me(session);return {session,me,input};}
async function projectPlot(){const p=await action('project',{name:'Fictional review project',location:'Test location',description:''});const plot=await action('plot',{projectId:p.id,number:randomUUID(),area:'200 sq yd',price:'1000000.01',status:'Available'});return {project:p,plot};}
before(async()=>{
  assert.match(dbName,/^radiant_test_[a-f\d]{16}$/);await management.query(`CREATE DATABASE "${dbName}"`);
  await pool.query(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
  await pool.query(readFileSync(new URL('../phase2.sql',import.meta.url),'utf8'));
  await pool.query(readFileSync(new URL('../customer-verification.sql',import.meta.url),'utf8'));
  await pool.query(readFileSync(new URL('../simplified-signup.sql',import.meta.url),'utf8'));
  await pool.query(readFileSync(new URL('../account-access.sql',import.meta.url),'utf8'));
  await pool.query(readFileSync(new URL('../admin-users.sql',import.meta.url),'utf8'));
  await pool.query(readFileSync(new URL('../gallery-capacity.sql',import.meta.url),'utf8'));
  await pool.query(readFileSync(new URL('../public-translations.sql',import.meta.url),'utf8'));
  await pool.query(readFileSync(new URL('../account-contacts.sql',import.meta.url),'utf8'));
  await pool.query(readFileSync(new URL('../bot-protection.sql',import.meta.url),'utf8'));
  for(const file of ['request-workspace.sql','sales-workspace.sql','request-integrations.sql','whatsapp.sql','whatsapp-routing.sql','website-appearance.sql','customer-access.sql'])await pool.query(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
  await pool.query('UPDATE rt_website_settings SET customer_login_enabled=true WHERE id=1');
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
  for(let i=0;i<3;i++){const c=customer();const r=await action('customer',c);assert.ok(r.id);await rejects(action('customer',{...c,email:`other-${randomUUID()}@example.test`}),409);await rejects(registeredCustomer(service,{customer:c,password,acknowledge:true},randomUUID()),409);}
  assert.ok((await service.customers(adminSession,'Fictional')).length>=3);
});
test('employee activation sends email; only both contact verifications can activate the customer',async()=>{
  const input=customer(),c=await action('customer',input),r=await action('invite',{customerId:c.id});assert.equal(r.delivery,'Requested');
  await rejects(service.invitation(adminSession,'old-code'),410);
  const flowToken=randomBytes(32).toString('hex');
  await service.activation.verifyEmail({email:input.email,code:'246810',flowToken},randomUUID());
  await rejects(service.activate({flowToken,password,operationId:randomUUID()},randomUUID()),400);
  await service.activation.sendPhone({flowToken,operationId:randomUUID()},randomUUID());
  await service.activation.verifyPhone({flowToken,code:'246810'},randomUUID());
  const op=randomUUID(),session=await service.activate({flowToken,password,operationId:op},randomUUID());
  assert.equal((await service.me(session)).customer.id,c.id);
  assert.equal(await service.activate({flowToken,password,operationId:op},randomUUID()),session);
  await rejects(action('invite',{customerId:c.id}),409);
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

test('Phase 2 seed uses durable bytes and stable keys, and reruns preserve edits, unpublication and archives',async()=>{
  marketingId=randomUUID();await pool.query("INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,$2,$3,'marketing',$4)",[marketingId,'marketing.demo@example.test',await passwordHash(password),'Land Power Marketing Demo']);
  await pool.query("INSERT INTO rt_gallery_ventures(venture_id) VALUES('grove'),('meadows')");await pool.query("INSERT INTO rt_gallery_assignments(account_id,venture_id) VALUES($1,'grove')",[marketingId]);
  const run=()=>promisify(execFile)(process.execPath,['server/seed-gallery.ts'],{cwd:process.cwd(),env:{...process.env,MIGRATION_DATABASE_URL:testUrl.toString(),APP_ORIGIN:'http://127.0.0.1:5183'}});
  const first=await run();assert.match(first.stdout,/"imported": 10/);
  const rows=(await pool.query("SELECT id,seed_key,checksum,octet_length(original) AS bytes FROM rt_gallery_media WHERE venture_id='grove' ORDER BY position")).rows;
  assert.equal(rows.length,10);assert.ok(rows.every(r=>r.bytes>0&&r.checksum.length===64));
  marketingSession=await service.signIn({login:'marketing.demo@example.test',password},'marketing-test');marketingCsrf=(await service.me(marketingSession)).csrf;
  const g=await gallery.list('grove',marketingSession),m=g.media[0];
  await gallery.change(marketingSession,marketingCsrf,{ventureId:'grove',operationId:randomUUID(),expectedRevision:g.revision,action:'edit',data:{id:m.id,title:'Edited by marketing',caption:'Retained edit',alt:'Retained alt',category:'Entrance',state:'draft'}});
  const edited=await gallery.list('grove',marketingSession);await gallery.change(marketingSession,marketingCsrf,{ventureId:'grove',operationId:randomUUID(),expectedRevision:edited.revision,action:'archive',data:{id:g.media[1].id}});
  const second=await run();assert.match(second.stdout,/"imported": 0/);
  const after=(await pool.query("SELECT id,title,state FROM rt_gallery_media WHERE venture_id='grove' ORDER BY position")).rows;
  assert.deepEqual(after.map(r=>r.id),rows.map(r=>r.id));assert.equal(after[0].title,'Edited by marketing');assert.equal(after[0].state,'draft');assert.equal(after[1].state,'archived');assert.equal((await gallery.list('grove')).media.length,8);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM rt_projects')).rows[0].n>0,true); // Existing test business records remain.
});

test('gallery mutations enforce assignment, identity, CSRF, safe decoding, conflict checks and protected bytes',async()=>{
  const bytes=await sharp({create:{width:64,height:48,channels:3,background:'#aa9933'}}).png().toBuffer();
  const g=await gallery.list('grove',marketingSession),operationId=randomUUID(),upload={ventureId:'grove',operationId,expectedRevision:g.revision,action:'upload',data:{filename:'test.png',base64:bytes.toString('base64')}};
  const a=await account();await rejects(gallery.change(a.session,a.me.csrf,upload),403);
  await rejects(gallery.change(marketingSession,'bad',upload),403);await rejects(gallery.change(marketingSession,marketingCsrf,{...upload,ventureId:'meadows'}),403);
  await rejects(gallery.change(marketingSession,marketingCsrf,{...upload,data:{...upload.data,uploadedBy:adminId}}),400);
  await rejects(gallery.change(marketingSession,marketingCsrf,{...upload,data:{filename:'bad.png',base64:Buffer.from('<script>bad</script>').toString('base64')}}),400);
  await rejects(gallery.change(marketingSession,marketingCsrf,{...upload,data:{filename:'too-big.jpg',base64:Buffer.alloc(8*1024*1024+1).toString('base64')}}),413);
  const created=await gallery.change(marketingSession,marketingCsrf,upload);assert.deepEqual(await gallery.change(marketingSession,marketingCsrf,upload),created);
  await rejects(gallery.asset(created.id,'original',''),401);assert.ok((await gallery.asset(created.id,'original',marketingSession)).bytes.equals(bytes));
  assert.equal((await gallery.list('grove')).media.some(m=>m.id===created.id),false);
  const current=await gallery.list('grove',marketingSession),draft=current.media.find(m=>m.id===created.id)!;
  const edit={ventureId:'grove',operationId:randomUUID(),expectedRevision:current.revision,action:'edit',data:{id:draft.id,title:'New test photo',caption:'<b>Escaped plain caption</b>',alt:'Golden test image',category:'Site views',state:'published'}};
  await gallery.change(marketingSession,marketingCsrf,edit);await rejects(gallery.change(marketingSession,marketingCsrf,{...edit,operationId:randomUUID()}),409);
  assert.ok((await new GalleryService(service).list('grove')).media.some(m=>m.id===draft.id));assert.ok((await gallery.asset(String(draft.id),'original','')).bytes.equals(bytes));
  const publicResponse=JSON.stringify(await gallery.list('grove'));assert.ok(!publicResponse.includes('uploader'));assert.ok(!publicResponse.includes('example.test'));assert.ok(!publicResponse.includes('seed_key'));
  const reorder=await gallery.list('grove',marketingSession),ids=reorder.media.map(m=>m.id).reverse();await gallery.change(marketingSession,marketingCsrf,{ventureId:'grove',operationId:randomUUID(),expectedRevision:reorder.revision,action:'reorder',data:{ids}});assert.deepEqual((await gallery.list('grove',marketingSession)).media.map(m=>m.id),ids);
  const cover=await gallery.list('grove',marketingSession);await gallery.change(marketingSession,marketingCsrf,{ventureId:'grove',operationId:randomUUID(),expectedRevision:cover.revision,action:'cover',data:{id:draft.id}});
  const replacement=await sharp(bytes).webp().toBuffer(),replace=await gallery.list('grove',marketingSession);await gallery.change(marketingSession,marketingCsrf,{ventureId:'grove',operationId:randomUUID(),expectedRevision:replace.revision,action:'replace',data:{id:draft.id,filename:'replace.webp',base64:replacement.toString('base64')}});assert.ok((await gallery.asset(String(draft.id),'original','')).bytes.equals(replacement));
  const unpublish=await gallery.list('grove',marketingSession);await gallery.change(marketingSession,marketingCsrf,{...edit,operationId:randomUUID(),expectedRevision:unpublish.revision,data:{...edit.data,state:'draft'}});
  await rejects(gallery.asset(String(draft.id),'thumbnail',''),401);assert.equal((await gallery.list('grove')).media.filter(m=>m.cover).length,1);assert.equal((await gallery.list('meadows')).media.length,0);
  // Return this isolated test's slot for the later independent HTTP upload.
  const cleanup=await gallery.list('grove',marketingSession);
  await gallery.change(marketingSession,marketingCsrf,{ventureId:'grove',operationId:randomUUID(),expectedRevision:cleanup.revision,action:'remove',data:{id:draft.id}});
  await rejects(service.customers(marketingSession,'Test'),403);await rejects(service.reservations(marketingSession),403);await rejects(action('reserve',{},marketingSession,marketingCsrf),403);await rejects(journey.account(marketingSession),403);
});

test('public venture preserves source geometry and precision while excluding private source fields',async()=>{
  const v=await journey.venture('grove');assert.equal(v.plots.length,143);assert.equal(v.plots.filter(p=>p.sourceRecord).length,141);assert.ok(v.plots.filter(p=>p.sourceMissing).every(p=>p.initialStatus==='Restricted'));
  assert.ok(v.plots.some(p=>p.area!==Math.round(p.area)));assert.ok(v.plots.every(p=>p.sitePlan?.points.length));
  const serialized=JSON.stringify(v);for(const key of ['"customer"','"documentNo"','"registrationDate"','aadhaar','"purchases"','"profiles"'])assert.ok(!serialized.includes(key),key);
  await rejects(journey.venture('missing'),404);
});

test('customer booking is session-bound, atomic and idempotent; stale quotes and restricted plots create no purchase',async()=>{
  const a=await account(),b=await account(),v=await journey.venture('grove'),available=v.plots.filter(p=>p.initialStatus==='Available'),quote=await journey.quote(a.session,available[0].id);
  const data={plotId:quote.plot.id,quote:quote.quote,planId:quote.plan.selection.kind==='selected'?quote.plan.selection.plan.versionId:undefined,businessDate:quote.plan.businessDate,funding:'self',bank:'Demo Bank A',acknowledge:true};
  const invoke=(op:string,values:unknown,session=a.session,csrf=a.me.csrf)=>journey.change(session,csrf,{operationId:op,action:'book',data:values});
  await rejects(invoke(randomUUID(),{...data,customerId:b.me.customer.id}),400);await rejects(invoke(randomUUID(),{...data,quote:'stale'}),409);await rejects(invoke(randomUUID(),{...data,plotId:v.plots.find(p=>p.sourceMissing)!.id}),409);
  assert.equal((await journey.account(a.session)).purchases.length,0);
  const op=randomUUID(),results=await Promise.all([invoke(op,data),invoke(op,data)]);assert.deepEqual(results[0],results[1]);
  const own=await journey.account(a.session),purchase=own.purchases[0];assert.equal(own.purchases.length,1);assert.equal(purchase.customer.email,a.input.email);assert.equal(purchase.price.total,quote.price.total);assert.equal(purchase.plot.area,quote.plot.area);
  await rejects(journey.account(b.session,purchase.id),404);assert.equal((await journey.account(b.session)).purchases.length,0);
  await rejects(invoke(randomUUID(),data,b.session,b.me.csrf),409);assert.equal(own.details[0].financial.financial!.amountPaid,purchase.price.booking);
  const detail=own.details[0],pay={operationId:randomUUID(),action:'pay',data:{purchaseId:purchase.id,review:detail.payable!.intent}};
  await rejects(journey.change(b.session,b.me.csrf,pay),404);
  const paid=await journey.change(a.session,a.me.csrf,pay);assert.deepEqual(await journey.change(a.session,a.me.csrf,pay),paid);
  const after=await journey.account(a.session);assert.equal(after.details[0].financial.financial!.amountPaid,purchase.price.booking+detail.payable!.intent.amount);assert.equal(after.details[0].receipts.length,1);
  const doc=after.details[0].documents[0],item=doc.case.checklist!.requirements[0],submit={operationId:randomUUID(),action:'document',data:{purchaseId:purchase.id,caseId:doc.case.id,expectedRevision:doc.case.revision,itemId:item.id,sampleAssetId:'sample-'+item.category+'-a'}};
  await rejects(journey.change(b.session,b.me.csrf,submit),404);await journey.change(a.session,a.me.csrf,submit);
  const category=after.categories[0],support={operationId:randomUUID(),action:'support',data:{purchaseId:purchase.id,action:'request-create',target:{categoryId:category.id},expected:{categoryRevision:category.revision},fields:{subject:'Local test request',description:'Fictional request for isolated verification.'}}};
  await rejects(journey.change(b.session,b.me.csrf,support),404);await journey.change(a.session,a.me.csrf,support);
  const final=await journey.account(a.session);assert.equal(final.details[0].support.rows.length,1);assert.equal(final.details[0].documents[0].submissions.length,1);
  // Public service cannot create simulated financial success, even with valid old review data.
  const live=new JourneyService(service),snapshot=await pool.query('SELECT state,revision FROM rt_demo_journey WHERE id=1'),count=await pool.query('SELECT count(*) FROM rt_operations');
  await rejects(live.quote(a.session,available[1].id),409);
  await rejects(live.change(a.session,a.me.csrf,{operationId:randomUUID(),action:'book',data}),409);
  await rejects(live.change(a.session,a.me.csrf,{...pay,operationId:randomUUID()}),409);
  await rejects(live.change('',a.me.csrf,{...pay,operationId:randomUUID()}),401);
  assert.deepEqual(await live.change(a.session,a.me.csrf,{operationId:op,action:'book',data}),results[0]);
  assert.deepEqual(await live.change(a.session,a.me.csrf,pay),paid);
  await rejects(live.change(b.session,b.me.csrf,pay),409);
  await rejects(live.change(a.session,a.me.csrf,{...pay,data:{}}),409);
  assert.deepEqual((await pool.query('SELECT state,revision FROM rt_demo_journey WHERE id=1')).rows,snapshot.rows);
  assert.deepEqual((await pool.query('SELECT count(*) FROM rt_operations')).rows,count.rows);
  assert.deepEqual((await live.account(a.session)).purchases,final.purchases);
  const before=(await pool.query('SELECT revision FROM rt_demo_journey WHERE id=1')).rows[0].revision;await journey.account(a.session);await journey.account(b.session);assert.equal((await pool.query('SELECT revision FROM rt_demo_journey WHERE id=1')).rows[0].revision,before);
});

test('customer enquiries persist before purchase and reject another customer and stale replies',async()=>{
  const a=await account(),b=await account(),op=randomUUID(),request={operationId:op,action:'enquiry',data:{action:'create',message:'Local review: may I request site information?'}};
  const saved=await journey.change(a.session,a.me.csrf,request);assert.deepEqual(await journey.change(a.session,a.me.csrf,request),saved);
  const own=await journey.account(a.session);assert.equal(own.purchases.length,0);assert.equal(own.enquiries.length,1);assert.equal((await journey.account(b.session)).enquiries.length,0);
  const e=own.enquiries[0],reply={operationId:randomUUID(),action:'enquiry',data:{action:'message',enquiryId:e.id,expectedRevision:e.revision,message:'Second private message'}};
  await rejects(journey.change(b.session,b.me.csrf,reply),404);await journey.change(a.session,a.me.csrf,reply);
  await rejects(journey.change(a.session,a.me.csrf,{...reply,operationId:randomUUID()}),409);
  const refreshed=await journey.account(a.session);assert.equal(refreshed.enquiries[0].messages.length,2);
  assert.equal('notes' in refreshed.enquiries[0],false);assert.equal('privateHistory' in refreshed.enquiries[0],false);
  assert.equal((await journey.venture('grove')).plots.find(p=>p.id==='RO-012')!.number,'12');
});

test('employee HTTP login and upload publish to an independent anonymous session after service restart',async()=>{
  const origin='http://127.0.0.1:5183';
  const login=await fetch(base+'/api/signin',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({login:'marketing.demo@example.test',password})});assert.equal(login.status,200);
  const cookie=login.headers.get('set-cookie')!.split(';')[0],session=await (await fetch(base+'/api/session',{headers:{Cookie:cookie}})).json() as {csrf:string};
  const change=async(body:unknown)=>{const response=await fetch(base+'/api/gallery-change',{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json','X-CSRF-Token':session.csrf},body:JSON.stringify(body)});assert.equal(response.status,200);return response.json() as Promise<{id:string}>;};
  const initial=await gallery.list('grove',marketingSession),bytes=await sharp({create:{width:40,height:30,channels:3,background:'#889922'}}).jpeg().toBuffer();
  const upload=await change({ventureId:'grove',operationId:randomUUID(),expectedRevision:initial.revision,action:'upload',data:{filename:'http-upload.jpg',base64:bytes.toString('base64')}});
  assert.equal((await fetch(base+'/api/media/'+upload.id+'/original')).status,401);
  const draft=await gallery.list('grove',marketingSession);await change({ventureId:'grove',operationId:randomUUID(),expectedRevision:draft.revision,action:'edit',data:{id:upload.id,title:'HTTP upload',caption:'Isolated test photograph',alt:'Green test image',category:'Site views',state:'published'}});
  const restarted=application(new DatabaseService(runtimePool,secrets,new FixtureVerification()),origin,false);await new Promise<void>(r=>restarted.listen(0,'127.0.0.1',r));
  try{const address=restarted.address();assert.ok(address&&typeof address!=='string');const fresh='http://127.0.0.1:'+address.port;const result=await (await fetch(fresh+'/api/gallery/grove')).json() as {media:{id:string;original:string}[]};assert.ok(result.media.some(m=>m.id===upload.id));const image=await fetch(fresh+result.media.find(m=>m.id===upload.id)!.original);assert.equal(image.status,200);assert.ok(Buffer.from(await image.arrayBuffer()).equals(bytes));}finally{await new Promise<void>(r=>restarted.close(()=>r()));}
});

test('competing server-simulation bookings and storage failures preserve atomic allocations and accepted terms',async()=>{
  const a=await account(),b=await account(),v=await journey.venture('grove'),plot=v.plots.find(p=>p.initialStatus==='Available')!,q=await journey.quote(a.session,plot.id);
  const data={plotId:plot.id,quote:q.quote,planId:q.plan.selection.kind==='selected'?q.plan.selection.plan.versionId:undefined,businessDate:q.plan.businessDate,funding:'self',bank:'Demo Bank A',acknowledge:true};
  const results=await Promise.allSettled([journey.change(a.session,a.me.csrf,{operationId:randomUUID(),action:'book',data}),journey.change(b.session,b.me.csrf,{operationId:randomUUID(),action:'book',data})]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.filter(r=>r.status==='rejected').length,1);
  const other=(await journey.venture('grove')).plots.find(p=>p.initialStatus==='Available')!,quote=await journey.quote(a.session,other.id),op=randomUUID(),before=await journey.account(a.session);
  await pool.query("CREATE FUNCTION phase2_reject_save() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated failure'; END $$");await pool.query('CREATE TRIGGER phase2_reject_save BEFORE UPDATE ON rt_demo_journey FOR EACH ROW EXECUTE FUNCTION phase2_reject_save()');
  try{await assert.rejects(journey.change(a.session,a.me.csrf,{operationId:op,action:'book',data:{...data,plotId:other.id,quote:quote.quote,businessDate:quote.plan.businessDate}}));}finally{await pool.query('DROP TRIGGER phase2_reject_save ON rt_demo_journey');await pool.query('DROP FUNCTION phase2_reject_save()');}
  assert.equal((await journey.account(a.session)).purchases.length,before.purchases.length);assert.equal((await pool.query('SELECT 1 FROM rt_operations WHERE id=$1',[op])).rows.length,0);assert.equal((await journey.venture('grove')).plots.find(p=>p.id===other.id)!.initialStatus,'Available');
});
