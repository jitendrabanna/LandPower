import { before,after,test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes,randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import { DatabaseService } from '../service.ts';
import { JourneyService } from '../journey.ts';
import { application } from '../http.ts';
import { grantRuntime } from '../permissions.ts';
import { ApiError,passwordHash,protection } from '../security.ts';
import { verificationProvider } from '../customer-providers.ts';
import { SignupFixture } from './signup-fixture.ts';

const name='radiant_signup_test_'+randomBytes(8).toString('hex');
const root=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL}),u=new URL(process.env.MIGRATION_DATABASE_URL!),v=new URL(process.env.DATABASE_URL!);u.pathname=v.pathname='/'+name;
const owner=new Pool({connectionString:u.toString()}),pool=new Pool({connectionString:v.toString()}),provider=new SignupFixture(),secrets=protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex')),service=new DatabaseService(pool,secrets,provider);
const pass='  Fictional signup passphrase 2026  ';let serial=900000000;
const legacyId=randomUUID(),legacyCustomer=randomUUID(),legacyCipher=secrets.seal('200000000012',legacyCustomer+':aadhaar');
const denied=(p:Promise<unknown>,status:number)=>assert.rejects(p,e=>e instanceof ApiError&&e.status===status);
const input=(channel:'email'|'sms'='email')=>({attemptId:randomUUID(),flowToken:randomBytes(32).toString('hex'),operationId:randomUUID(),expectedRevision:0,customer:{name:'Fictional Signup',email:randomUUID()+'@example.test',mobile:'+974'+(++serial)},channel});
async function start(channel:'email'|'sms'='email'){const request=input(channel),result=await service.signUp(request,randomUUID());return {request,result,code:provider.deliveries.at(-1)!.code};}
async function verify(f:Awaited<ReturnType<typeof start>>){return service.signup.verify({attemptId:f.request.attemptId,flowToken:f.request.flowToken,revision:f.result.revision,code:f.code},randomUUID());}
const finish=(f:Awaited<ReturnType<typeof start>>)=>({attemptId:f.request.attemptId,flowToken:f.request.flowToken,operationId:randomUUID(),revision:f.result.revision,password:pass});
const counts=async()=> (await owner.query('SELECT (SELECT count(*) FROM rt_customers)::int AS customers,(SELECT count(*) FROM rt_accounts)::int AS accounts,(SELECT count(*) FROM rt_sessions)::int AS sessions')).rows[0];
before(async()=>{
  assert.match(name,/^radiant_signup_test_[a-f\d]{16}$/);await root.query(`CREATE DATABASE "${name}"`);
  for(const file of ['schema.sql','phase2.sql','customer-verification.sql','site-visits.sql'])await owner.query(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
  await owner.query('INSERT INTO rt_customers(id,name,email,mobile,aadhaar_cipher,aadhaar_lookup,aadhaar_last4) VALUES($1,$2,$3,$4,$5,$6,$7)',[legacyCustomer,'Legacy Fixture','legacy@example.test','+919111111111',legacyCipher,secrets.lookup('legacy-identity'),'0012']);
  await owner.query("INSERT INTO rt_accounts(id,login,password_hash,role,name,customer_id) VALUES($1,'legacy@example.test',$2,'customer','Legacy Fixture',$3)",[legacyId,await passwordHash(pass),legacyCustomer]);
  const before=(await owner.query('SELECT to_jsonb(c) AS customer FROM rt_customers c WHERE id=$1',[legacyCustomer])).rows[0].customer;
  await owner.query(readFileSync(new URL('../simplified-signup.sql',import.meta.url),'utf8'));
  await owner.query(readFileSync(new URL('../account-access.sql',import.meta.url),'utf8'));
  await owner.query(readFileSync(new URL('../admin-users.sql',import.meta.url),'utf8'));
  await owner.query(readFileSync(new URL('../gallery-capacity.sql',import.meta.url),'utf8'));
  await owner.query(readFileSync(new URL('../public-translations.sql',import.meta.url),'utf8'));
  await owner.query(readFileSync(new URL('../account-contacts.sql',import.meta.url),'utf8'));
  await owner.query(readFileSync(new URL('../bot-protection.sql',import.meta.url),'utf8'));
  for(const file of ['request-workspace.sql','sales-workspace.sql','request-integrations.sql','whatsapp.sql','whatsapp-routing.sql','website-appearance.sql','customer-access.sql'])await owner.query(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
  await owner.query('UPDATE rt_website_settings SET customer_login_enabled=true WHERE id=1');
  assert.deepEqual((await owner.query("SELECT to_jsonb(c)-'signup_origin'-'source_profile_id' AS customer FROM rt_customers c WHERE id=$1",[legacyCustomer])).rows[0].customer,before);
  const db=await owner.connect();try{await grantRuntime(db);}finally{db.release();}
});
after(async()=>{await pool.end();await owner.end();assert.match(name,/^radiant_signup_test_[a-f\d]{16}$/);await root.query(`DROP DATABASE "${name}"`);await root.end();});
test('no provider means no pending record; one enabled channel works independently',async()=>{
  const unavailable=new DatabaseService(pool,secrets,verificationProvider({})),n=await counts();await denied(unavailable.signUp(input(),randomUUID()),503);assert.deepEqual(await counts(),n);
  provider.channels=['email'];const f=await start();assert.equal(f.result.delivery,'Requested');await denied(service.signUp(input('sms'),randomUUID()),503);provider.channels=['email','sms'];
});
test('pending details create no customer/session; forbidden identity and privileged fields reject',async()=>{
  const n=await counts(),f=await start();assert.deepEqual(await counts(),n);assert.ok(!JSON.stringify(f.result).match(/flowToken|sid|password|aadhaar|pan|token_hash/));
  await denied(service.signup.finish(finish(f),randomUUID()),400);
  for(const extra of [{role:'admin'},{verified:true},{ownerId:randomUUID()},{purpose:'reset-password'}])await denied(service.signUp({...input(),...extra},randomUUID()),400);
  await denied(service.signUp({...input(),customer:{...input().customer,aadhaar:''}},randomUUID()),400);
  await denied(service.signup.finish({...finish(f),role:'admin'},randomUUID()),400);
});
test('email chosen: null KYC, secondary phone unverified, committed account survives a new service and new session',async()=>{
  const f=await start();await verify(f);const request=finish(f),raw=await service.signup.finish(request,randomUUID()),me=await service.me(raw);
  assert.equal(me.role,'customer');assert.ok(me.customer.emailVerifiedAt);assert.equal(me.customer.phoneVerifiedAt,null);assert.equal(me.customer.aadhaarLast4,null);
  const c=(await owner.query('SELECT * FROM rt_customers WHERE id=$1',[me.customer.id])).rows[0];assert.equal(c.aadhaar_cipher,null);assert.equal(c.aadhaar_lookup,null);assert.equal(c.pan_cipher,null);
  const stored=(await owner.query('SELECT * FROM rt_accounts WHERE id=$1',[me.id])).rows[0];assert.match(stored.password_hash,/^scrypt-v1:/);assert.ok(!stored.password_hash.includes(pass));
  await denied(service.signIn({login:f.request.customer.mobile,password:pass},randomUUID()),401);await denied(service.signIn({login:f.request.customer.email,password:pass.trim()},randomUUID()),401);
  await service.signOut(raw,me.csrf);const fresh=new DatabaseService(pool,secrets,provider),login=await fresh.signIn({login:f.request.customer.email.toUpperCase(),password:pass},randomUUID());assert.equal((await fresh.me(login)).id,me.id);assert.notEqual(login,raw);
  assert.deepEqual((await new JourneyService(fresh).account(login)).purchases,[]);assert.deepEqual(await fresh.reservations(login),[]);
});
test('mobile chosen signs in with normalized international number; secondary email cannot reserve or claim another login',async()=>{
  const first=await start('sms');await verify(first);const raw=await service.signup.finish(finish(first),randomUUID()),me=await service.me(raw);assert.equal(me.customer.emailVerifiedAt,null);assert.ok(me.customer.phoneVerifiedAt);
  await denied(service.signIn({login:first.request.customer.email,password:pass},randomUUID()),401);
  assert.equal((await service.me(await service.signIn({login:first.request.customer.mobile.slice(0,4)+' '+first.request.customer.mobile.slice(4),password:pass},randomUUID()))).id,me.id);
  const r={...input(),customer:{...input().customer,email:first.request.customer.email}},state=await service.signUp(r,randomUUID());const second={request:r,result:state,code:provider.deliveries.at(-1)!.code};await verify(second);const next=await service.signup.finish(finish(second),randomUUID());assert.notEqual((await service.me(next)).customer.id,me.customer.id);
  assert.equal((await service.me(raw)).customer.emailVerifiedAt,null);
});
test('wrong, expired, foreign-attempt and changed-purpose codes fail; five checks remain enforced',async()=>{
  const a=await start(),b=await start();await denied(service.signup.verify({attemptId:b.request.attemptId,flowToken:b.request.flowToken,revision:1,code:a.code},randomUUID()),400);
  await denied(service.signup.verify({attemptId:a.request.attemptId,flowToken:b.request.flowToken,revision:1,code:a.code},randomUUID()),401);
  await denied(service.signup.verify({attemptId:a.request.attemptId,flowToken:a.request.flowToken,revision:1,code:a.code,purpose:'activation'},randomUUID()),400);
  await owner.query("UPDATE rt_signup_deliveries SET expires_at=clock_timestamp()-interval '1 second' WHERE attempt_id=$1",[a.request.attemptId]);await denied(verify(a),400);
  const c=await start();for(let i=0;i<5;i++)await denied(service.signup.verify({attemptId:c.request.attemptId,flowToken:c.request.flowToken,revision:1,code:'000000'},randomUUID()),400);await denied(verify(c),429);
});
test('resend cancels old challenge, respects cooldown and issuance cap, exact request replay sends once',async()=>{
  const f=await start(),n=provider.deliveries.length;await service.signUp(f.request,randomUUID());assert.equal(provider.deliveries.length,n);
  await denied(service.signUp({...f.request,customer:{...f.request.customer,name:'Changed'}},randomUUID()),409);
  const resend={...f.request,operationId:randomUUID(),expectedRevision:1};await denied(service.signUp(resend,randomUUID()),429);
  await owner.query("UPDATE rt_signup_deliveries SET created_at=clock_timestamp()-interval '61 seconds' WHERE attempt_id=$1",[f.request.attemptId]);const r=await service.signUp(resend,randomUUID());assert.equal(r.revision,2);
  await denied(service.signup.verify({attemptId:f.request.attemptId,flowToken:f.request.flowToken,revision:2,code:f.code},randomUUID()),400);
  await owner.query("UPDATE rt_signup_deliveries SET created_at=clock_timestamp()-interval '61 seconds' WHERE attempt_id=$1",[f.request.attemptId]);await service.signUp({...resend,operationId:randomUUID(),expectedRevision:2},randomUUID());
  await owner.query("UPDATE rt_signup_deliveries SET created_at=clock_timestamp()-interval '61 seconds' WHERE attempt_id=$1",[f.request.attemptId]);await denied(service.signUp({...resend,operationId:randomUUID(),expectedRevision:3},randomUUID()),429);
});
test('editing destination or channel invalidates prior proof and cannot finish with a client flag',async()=>{
  const f=await start();await verify(f);await owner.query("UPDATE rt_signup_deliveries SET created_at=clock_timestamp()-interval '61 seconds' WHERE attempt_id=$1",[f.request.attemptId]);
  const changed=await service.signUp({...f.request,channel:'sms',expectedRevision:1,operationId:randomUUID()},randomUUID());assert.equal(changed.verified,false);await denied(service.signup.finish({...finish(f),revision:changed.revision},randomUUID()),400);await denied(verify(f),409);
});
test('grant expiry and a code expiring during provider verification cannot create an account',async()=>{
  const f=await start();await verify(f);await owner.query("UPDATE rt_signup_attempts SET grant_expires_at=clock_timestamp()-interval '1 second' WHERE id=$1",[f.request.attemptId]);await denied(service.signup.finish(finish(f),randomUUID()),400);
  const g=await start(),delayed=new DatabaseService(pool,secrets,{configured:true,send:(ch,to)=>provider.send(ch,to),check:async(sid,code,to)=>{const result=await provider.check(sid,code,to);await owner.query("UPDATE rt_signup_deliveries SET expires_at=clock_timestamp()-interval '1 second' WHERE sid=$1",[sid]);return result;}});
  await denied(delayed.signup.verify({attemptId:g.request.attemptId,flowToken:g.request.flowToken,revision:1,code:g.code},randomUUID()),409);assert.equal((await service.signup.status({attemptId:g.request.attemptId,flowToken:g.request.flowToken})).verified,false);
});
test('simultaneous completion and terminal recovery create one profile, account and event; changed password cannot replay',async()=>{
  const f=await start();await verify(f);const req=finish(f),n=await counts();const [a,b]=await Promise.all([service.signup.finish(req,randomUUID()),service.signup.finish(req,randomUUID())]);assert.equal(a,b);assert.deepEqual(await counts(),{customers:n.customers+1,accounts:n.accounts+1,sessions:n.sessions+1});
  assert.equal(await service.signup.finish(req,randomUUID()),a);await denied(service.signup.finish({...req,password:pass+'changed'},randomUUID()),409);await denied(service.signup.finish({...req,operationId:randomUUID()},randomUUID()),409);
  assert.equal((await owner.query("SELECT count(*) FROM rt_audit WHERE actor_id=$1 AND action='customer_registered_selected_contact'",[(await service.me(a)).id])).rows[0].count,'1');
});
test('duplicate trusted identifier rolls back the entire new profile and never changes existing credentials',async()=>{
  const f=await start();await verify(f);await service.signup.finish(finish(f),randomUUID());const n=await counts();await owner.query("UPDATE rt_signup_deliveries SET created_at=clock_timestamp()-interval '16 minutes',expires_at=clock_timestamp()-interval '1 second' WHERE attempt_id=$1",[f.request.attemptId]);
  const request={...input(),customer:{...input().customer,email:f.request.customer.email}},result=await service.signUp(request,randomUUID()),g={request,result,code:provider.deliveries.at(-1)!.code};await verify(g);await denied(service.signup.finish(finish(g),randomUUID()),409);assert.deepEqual(await counts(),n);
});
test('known/uncertain delivery failures never verify and wait out unknown provider code validity',async()=>{
  const n=await counts();provider.available=false;const f=await start();provider.available=true;assert.equal(f.result.delivery,'Unavailable');assert.ok(Date.parse(f.result.resendAt)-Date.now()>590000);
  const sends=provider.deliveries.length;await service.signUp(f.request,randomUUID());assert.equal(provider.deliveries.length,sends);await denied(service.signUp({...f.request,operationId:randomUUID(),expectedRevision:1},randomUUID()),429);assert.deepEqual(await counts(),n);
});
test('persistence failure rolls back account, profile, grant consumption and session; same request recovers',async()=>{
  const f=await start();await verify(f);const req=finish(f),n=await counts();await owner.query("CREATE FUNCTION fail_signup_fixture() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture'; END $$; CREATE TRIGGER fail_signup BEFORE INSERT ON rt_accounts FOR EACH ROW EXECUTE FUNCTION fail_signup_fixture()");
  await assert.rejects(service.signup.finish(req,randomUUID()));assert.deepEqual(await counts(),n);assert.equal((await service.signup.status({attemptId:f.request.attemptId,flowToken:f.request.flowToken})).completed,false);
  await owner.query('DROP TRIGGER fail_signup ON rt_accounts; DROP FUNCTION fail_signup_fixture()');assert.ok(await service.signup.finish(req,randomUUID()));
});
test('KYC gate is preserved; no signup action creates reservations, allocations, enquiries or source history',async()=>{
  const f=await start();await verify(f);const raw=await service.signup.finish(finish(f),randomUUID()),me=await service.me(raw),journey=new JourneyService(service);
  await denied(service.mutate(raw,me.csrf,'reserve',{operationId:randomUUID(),data:{customerId:me.customer.id,plotId:randomUUID(),expectedRevision:0,acknowledge:true}}),400);
  await denied(journey.change(raw,me.csrf,{operationId:randomUUID(),action:'book',data:{}}),409);
  for(const table of ['rt_reservations','rt_projects','rt_plots','rt_demo_journey'])assert.equal((await owner.query('SELECT count(*) FROM '+table)).rows[0].count,'0');
});
test('legacy staff/customer credentials and encrypted evidence survive nullable identity migration without verification backfill',async()=>{
  const raw=await service.signIn({login:'legacy@example.test',password:pass},randomUUID()),me=await service.me(raw);assert.equal(me.customer.emailVerifiedAt,null);assert.equal(me.customer.aadhaarLast4,'0012');
  const r={...input(),customer:{...input().customer,mobile:'+919111111111'},channel:'sms' as const},result=await service.signUp(r,randomUUID()),g={request:r,result,code:provider.deliveries.at(-1)!.code};await verify(g);await denied(service.signup.finish(finish(g),randomUUID()),409);
  assert.equal((await owner.query('SELECT aadhaar_cipher FROM rt_customers WHERE id=$1',[legacyCustomer])).rows[0].aadhaar_cipher,legacyCipher);assert.equal((await service.me(raw)).id,legacyId);
});
test('concurrent issuance replays once; a new attempt cannot inherit the prior attempt proof',async()=>{
  const r=input(),n=provider.deliveries.length;const results=await Promise.all([service.signUp(r,randomUUID()),service.signUp(r,randomUUID())]);assert.equal(provider.deliveries.length,n+1);
  const f={request:r,result:results[0],code:provider.deliveries.at(-1)!.code};await verify(f);
  await owner.query("UPDATE rt_signup_deliveries SET created_at=clock_timestamp()-interval '61 seconds' WHERE attempt_id=$1",[r.attemptId]);
  const next={...input(),customer:r.customer};await service.signUp(next,randomUUID());await denied(service.signup.finish(finish(f),randomUUID()),400);await denied(verify(f),409);
});
test('expired attempt cannot be revived even with an unexpired verification grant',async()=>{
  const f=await start();await verify(f);await owner.query("UPDATE rt_signup_attempts SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1",[f.request.attemptId]);
  await denied(service.signup.finish(finish(f),randomUUID()),400);await denied(verify(f),409);assert.equal((await service.signup.status({attemptId:f.request.attemptId,flowToken:f.request.flowToken})).expired,true);
});
test('a legacy activation code is cancelled before a new registration purpose is issued',async()=>{
  const r=input(),c=await service.transaction(db=>service.insertCustomer(db,{...r.customer,aadhaar:'200000000045',pan:'',location:'Fictional'}));
  await service.activation.requestEmail({email:r.customer.email,operationId:randomUUID()},randomUUID());const old=provider.deliveries.at(-1)!;
  const result=await service.signUp(r,randomUUID());assert.equal(old.cancelled,true);
  await denied(service.signup.verify({attemptId:r.attemptId,flowToken:r.flowToken,revision:result.revision,code:old.code},randomUUID()),400);
  assert.equal((await owner.query('SELECT count(*) FROM rt_accounts WHERE customer_id=$1',[c])).rows[0].count,'0');
});
test('HTTP same-origin, cookie, CSRF and response boundaries; no debug-code routes',async()=>{
  const server=application(service,'http://127.0.0.1',false);await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const address=server.address();assert.ok(address&&typeof address!=='string');const base='http://127.0.0.1:'+address.port;
  try{const post=(path:string,body:unknown,origin='http://127.0.0.1')=>fetch(base+'/api'+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)});
    assert.equal((await post('/signup',input(),'https://foreign.example')).status,403);assert.equal((await fetch(base+'/api/debug-code')).status,404);
    const f=await start();await verify(f);const r=await post('/signup/complete',finish(f));assert.equal(r.status,200);assert.deepEqual(await r.json(),{signedIn:true});const cookie=r.headers.get('set-cookie')!;assert.match(cookie,/HttpOnly; SameSite=Strict/);
    const response=await fetch(base+'/api/session',{headers:{Cookie:cookie.split(';')[0]}});const me=await response.json();assert.equal(me.role,'customer');assert.ok(!JSON.stringify(me).includes('password'));
    assert.equal((await fetch(base+'/api/signout',{method:'POST',headers:{Origin:'http://127.0.0.1','Content-Type':'application/json',Cookie:cookie.split(';')[0]},body:'{}'})).status,403);
  }finally{await new Promise<void>(r=>server.close(()=>r()));}
});
test('test adapter cannot use the ordinary database or a shared origin',()=>{
  const live=new Pool({connectionString:process.env.DATABASE_URL});assert.throws(()=>new DatabaseService(live,secrets,provider));void live.end();assert.throws(()=>application(service,'https://shared.example',true));assert.throws(()=>verificationProvider({VERIFICATION_PROVIDER:'fixture'}));
});
