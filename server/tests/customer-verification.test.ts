import { before,after,test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes,randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import { DatabaseService } from '../service.ts';
import { grantRuntime } from '../permissions.ts';
import { ApiError,hash,passwordHash,protection } from '../security.ts';
import { FixtureVerification } from './verification-fixture.ts';
import { verificationProvider } from '../customer-providers.ts';
const name='radiant_verify_test_'+randomBytes(8).toString('hex');
const ownerUrl=new URL(process.env.MIGRATION_DATABASE_URL!),appUrl=new URL(process.env.DATABASE_URL!);
const control=new Pool({connectionString:ownerUrl.toString()});ownerUrl.pathname=appUrl.pathname='/'+name;
const owner=new Pool({connectionString:ownerUrl.toString()}),pool=new Pool({connectionString:appUrl.toString()});
const secrets=protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex')),provider=new FixtureVerification(),service=new DatabaseService(pool,secrets,provider);
const pass='Fictional verification passphrase 2026';let admin='',csrf='',marketing='',serial=310000000000;
const customer=()=>({name:'Fictional '+randomUUID(),email:randomUUID()+'@example.test',mobile:'+919000000000',aadhaar:String(++serial),pan:'',location:'Doha, Qatar'});
const denied=(p:Promise<unknown>,status:number)=>assert.rejects(p,e=>e instanceof ApiError&&e.status===status);
const action=(action:string,data:unknown,operationId=randomUUID())=>service.mutate(admin,csrf,action,{operationId,data});
async function start(){const c=customer(),flowToken=randomBytes(32).toString('hex'),operationId=randomUUID();const request={customer:c,password:pass,acknowledge:true,flowToken,operationId};const result=await service.activation.register(request,randomUUID());return {c,flowToken,request,result};}
async function verify(flow:Awaited<ReturnType<typeof start>>){const {c,flowToken}=flow;await service.activation.verifyEmail({email:c.email,code:'246810',flowToken},randomUUID());await service.activation.sendPhone({flowToken,operationId:randomUUID()},randomUUID());await service.activation.verifyPhone({flowToken,code:'246810'},randomUUID());}
before(async()=>{
  assert.match(name,/^radiant_verify_test_[a-f\d]{16}$/);await control.query(`CREATE DATABASE "${name}"`);
  for(const f of ['schema.sql','phase2.sql','customer-verification.sql','simplified-signup.sql','account-access.sql','admin-users.sql','gallery-capacity.sql','public-translations.sql','account-contacts.sql','bot-protection.sql','request-workspace.sql','sales-workspace.sql','request-integrations.sql','whatsapp.sql','whatsapp-routing.sql','website-appearance.sql','customer-access.sql'])await owner.query(readFileSync(new URL('../'+f,import.meta.url),'utf8'));
  await owner.query('UPDATE rt_website_settings SET customer_login_enabled=true WHERE id=1');
  const db=await owner.connect();try{await grantRuntime(db);}finally{db.release();}
  for(const role of ['admin','marketing'])await owner.query('INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,$2,$3,$4,$5)',[randomUUID(),role,await passwordHash(pass),role,'Fictional '+role]);
  admin=await service.signIn({login:'admin',password:pass},'admin');csrf=(await service.me(admin)).csrf;marketing=await service.signIn({login:'marketing',password:pass},'marketing');
});
after(async()=>{await pool.end();await owner.end();assert.match(name,/^radiant_verify_test_[a-f\d]{16}$/);await control.query(`DROP DATABASE "${name}"`);await control.end();});
test('missing providers create no customer, account or send intent',async()=>{
  const unavailable=new DatabaseService(pool,secrets,verificationProvider({})),before=(await owner.query('SELECT count(*) FROM rt_customers')).rows[0].count;
  await denied(unavailable.activation.register({customer:customer(),password:pass,acknowledge:true,flowToken:randomBytes(32).toString('hex'),operationId:randomUUID()},'missing'),503);
  assert.equal((await owner.query('SELECT count(*) FROM rt_customers')).rows[0].count,before);
});
test('registration sends to supplied email but creates no active account/session before both checks',async()=>{
  const f=await start();assert.equal(f.result.delivery,'Requested');assert.equal(provider.deliveries.at(-1)?.destination,f.c.email);
  await denied(service.signIn({login:f.c.email,password:pass},randomUUID()),401);
  await denied(service.activate({flowToken:f.flowToken,operationId:randomUUID()},randomUUID()),400);
  await denied(service.activation.sendPhone({flowToken:f.flowToken,operationId:randomUUID()},randomUUID()),403);
  await verify(f);const op=randomUUID(),session=await service.activate({flowToken:f.flowToken,operationId:op},randomUUID());
  const me=await service.me(session);assert.equal(me.customer.location,'Doha, Qatar');assert.ok(me.customer.emailVerifiedAt);assert.ok(me.customer.phoneVerifiedAt);
  assert.equal(await service.activate({flowToken:f.flowToken,operationId:op},randomUUID()),session);
  await denied(service.activate({flowToken:f.flowToken,operationId:op,password:pass+'different'},randomUUID()),409);
  assert.ok(!JSON.stringify(me).includes(f.c.aadhaar));
});
test('same registration operation replays without duplicate customer/email, changed content conflicts',async()=>{
  const f=await start(),calls=provider.deliveries.length;await service.activation.register(f.request,randomUUID());assert.equal(provider.deliveries.length,calls);
  await denied(service.activation.register({...f.request,customer:{...f.c,name:'Changed'}},randomUUID()),409);
  assert.equal((await owner.query('SELECT count(*) FROM rt_customers WHERE email=$1',[f.c.email])).rows[0].count,'1');
});
test('provider failure retains pending registration, never marks contacts verified, and does not auto resend',async()=>{
  provider.available=false;const f=await start();provider.available=true;
  assert.equal(f.result.delivery,'Unavailable');const count=provider.deliveries.length;
  assert.equal((await service.activation.register(f.request,randomUUID())).delivery,'Unavailable');assert.equal(provider.deliveries.length,count);
  assert.equal((await service.activation.status({flowToken:f.flowToken})).emailVerified,false);
});
test('wrong, expired and foreign email/phone challenges cannot activate a customer',async()=>{
  const a=await start(),b=await start();
  await denied(service.activation.verifyEmail({email:a.c.email,code:'000000',flowToken:a.flowToken},randomUUID()),400);
  await owner.query("UPDATE rt_customer_activation SET email_expires_at=clock_timestamp()-interval '1 second' WHERE token_hash=$1",[hash(a.flowToken)]);
  await denied(service.activation.verifyEmail({email:a.c.email,code:'246810',flowToken:a.flowToken},randomUUID()),400);
  await denied(service.activation.verifyPhone({flowToken:b.flowToken,code:'246810'},randomUUID()),403);
  await denied(service.activation.status({flowToken:randomBytes(32).toString('hex')}),401);
});
test('resends cool down and duplicate send IDs consume no second provider request',async()=>{
  const f=await start();await denied(service.activation.requestEmail({email:f.c.email,operationId:randomUUID()},randomUUID()),429);
  await service.activation.verifyEmail({email:f.c.email,code:'246810',flowToken:f.flowToken},randomUUID());
  const op=randomUUID();await service.activation.sendPhone({flowToken:f.flowToken,operationId:op},randomUUID());const n=provider.deliveries.length;
  await service.activation.sendPhone({flowToken:f.flowToken,operationId:op},randomUUID());assert.equal(provider.deliveries.length,n);
});
test('codes expiring during provider checks are rejected at the final database save',async()=>{
  const f=await start();let channel:'email'|'phone'='email';
  const delayed=new DatabaseService(pool,secrets,{configured:true,send:(kind,to)=>provider.send(kind,to),check:async(sid,code,to)=>{
    const approved=await provider.check(sid,code,to);
    await owner.query(`UPDATE rt_customer_activation SET ${channel}_expires_at=clock_timestamp()-interval '1 second' WHERE token_hash=$1`,[hash(f.flowToken)]);
    return approved;
  }});
  await denied(delayed.activation.verifyEmail({email:f.c.email,code:'246810',flowToken:f.flowToken},randomUUID()),400);
  assert.equal((await service.activation.status({flowToken:f.flowToken})).emailVerified,false);
  await owner.query("UPDATE rt_customer_activation SET email_expires_at=clock_timestamp()+interval '1 minute' WHERE token_hash=$1",[hash(f.flowToken)]);
  await service.activation.verifyEmail({email:f.c.email,code:'246810',flowToken:f.flowToken},randomUUID());
  await service.activation.sendPhone({flowToken:f.flowToken,operationId:randomUUID()},randomUUID());channel='phone';
  await denied(delayed.activation.verifyPhone({flowToken:f.flowToken,code:'246810'},randomUUID()),409);
  assert.equal((await service.activation.status({flowToken:f.flowToken})).phoneVerified,false);
});
test('expired activation restarts both verifications; a past phone approval cannot be reused',async()=>{
  const f=await start();await verify(f);
  await owner.query("UPDATE rt_customer_activation SET expires_at=clock_timestamp()-interval '1 second' WHERE token_hash=$1",[hash(f.flowToken)]);
  await owner.query("UPDATE rt_verification_delivery SET created_at=clock_timestamp()-interval '16 minutes' WHERE customer_id=(SELECT id FROM rt_customers WHERE email=$1)",[f.c.email]);
  await service.activation.requestEmail({email:f.c.email,operationId:randomUUID()},randomUUID());
  await service.activation.verifyEmail({email:f.c.email,code:'246810',flowToken:f.flowToken},randomUUID());
  const state=await service.activation.status({flowToken:f.flowToken});assert.equal(state.emailVerified,true);assert.equal(state.phoneVerified,false);
  await denied(service.activate({flowToken:f.flowToken,operationId:randomUUID()},randomUUID()),400);
});
test('simultaneous activation completions create one account and one activation event',async()=>{
  const f=await start();await verify(f);const op=randomUUID();const [a,b]=await Promise.all([service.activate({flowToken:f.flowToken,operationId:op},randomUUID()),service.activate({flowToken:f.flowToken,operationId:op},randomUUID())]);assert.equal(a,b);
  const id=(await service.me(a)).customer.id;assert.equal((await owner.query('SELECT count(*) FROM rt_accounts WHERE customer_id=$1',[id])).rows[0].count,'1');
  assert.equal((await owner.query("SELECT count(*) FROM rt_audit WHERE target_id=$1 AND action='customer_activated_after_verification'",[id])).rows[0].count,'1');
});
test('staff directory lists every page with location and masked details; customer/marketing/anonymous are denied',async()=>{
  for(let i=0;i<27;i++)await action('customer',{...customer(),name:'Directory Fixture '+String(i).padStart(2,'0')});
  const first=await service.customerDirectory(admin,'Directory Fixture','1'),second=await service.customerDirectory(admin,'Directory Fixture','2');assert.equal(first.total,27);assert.equal(first.rows.length,25);assert.equal(second.rows.length,2);assert.equal(new Set([...first.rows,...second.rows].map(r=>r.id)).size,27);
  assert.equal(first.rows[0].location,'Doha, Qatar');assert.equal(first.rows[0].emailVerifiedAt,null);assert.equal(first.rows[0].accountActive,false);assert.ok(!JSON.stringify(first).match(/cipher|password_hash|token_hash|aadhaar_lookup/));
  const f=await start();await verify(f);const customerSession=await service.activate({flowToken:f.flowToken,operationId:randomUUID()},randomUUID());
  await denied(service.customerDirectory(customerSession,'','1'),403);await denied(service.customerDirectory(marketing,'','1'),403);await denied(service.customerDirectory('','','1'),401);await denied(service.customerDirectory(admin,'','-1'),400);
  await owner.query('UPDATE rt_accounts SET active=false WHERE login=$1',[f.c.email]);
  const inactive=await service.customerDirectory(admin,f.c.email,'1');assert.equal(inactive.rows[0].hasAccount,true);assert.equal(inactive.rows[0].accountActive,false);
});
test('directory reads and activation leave existing commercial/source records untouched',async()=>{
  const before=(await owner.query("SELECT md5(coalesce(jsonb_agg(row_to_json(x))::text,'')) AS fingerprint FROM (SELECT * FROM rt_accounts WHERE role<>'customer' ORDER BY id) x")).rows[0].fingerprint;
  await service.customerDirectory(admin,'Doha','1');
  const after=(await owner.query("SELECT md5(coalesce(jsonb_agg(row_to_json(x))::text,'')) AS fingerprint FROM (SELECT * FROM rt_accounts WHERE role<>'customer' ORDER BY id) x")).rows[0].fingerprint;
  assert.equal(after,before);for(const table of ['rt_reservations','rt_projects','rt_plots'])assert.equal((await owner.query('SELECT count(*) FROM '+table)).rows[0].count,'0');
});
