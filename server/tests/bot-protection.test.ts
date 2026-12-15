import {before,after,beforeEach,test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Pool} from 'pg';
import {DatabaseService} from '../service.ts';
import {BotProtection,botCheckpoint} from '../bot-protection.ts';
import type {BotProvider,FormConfig,EdgeProvider,EdgeBinding,EdgeRule} from '../bot-provider.ts';
import {formConfig,ruleDefinition,TurnstileProvider,CloudflareRules} from '../bot-provider.ts';
import {SiteVisitService} from '../site-visits.ts';
import {BookingRequestService} from '../booking-requests.ts';
import {JourneyService} from '../journey.ts';
import {grantRuntime} from '../permissions.ts';
import {ApiError,passwordHash,protection,canonical} from '../security.ts';
import {FixtureVerification,registeredCustomer} from './verification-fixture.ts';
import {application} from '../http.ts';

const name='radiant_bot_test_'+randomBytes(8).toString('hex'),manager=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL});
const ownerURL=new URL(process.env.MIGRATION_DATABASE_URL!),runtimeURL=new URL(process.env.DATABASE_URL!);ownerURL.pathname=runtimeURL.pathname='/'+name;
const owner=new Pool({connectionString:ownerURL.toString()}),runtime=new Pool({connectionString:runtimeURL.toString()});
const service=new DatabaseService(runtime,protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex')),new FixtureVerification());
const config:FormConfig={ready:true,siteKey:'isolated-representative-key',secret:'isolated-secret',hosts:['bot.test'],digest:'isolated-config-digest'};
class Proof implements BotProvider {
 calls=0;before:undefined|(()=>Promise<void>);
 async verify(_config:FormConfig,token:string,action:string){this.calls++;if(this.before)await this.before();if(token==='timeout')throw Error('isolated timeout');
 return {success:token!=='invalid',hostname:token==='wrong-host'?'other.test':'bot.test',action:token==='wrong-action'?'else':action};}
}
class Edge implements EdgeProvider{
 rule:EdgeRule={id:'c'.repeat(32),ref:'land-power-bot-test',action:'managed_challenge',expression:'reviewed isolated navigation expression',description:'Preserve this description',enabled:false,action_parameters:{sample:true}};
 unrelated={id:'unrelated',action:'block',enabled:true};calls=0;fail=false;timeoutAfter=false;pause:undefined|(()=>Promise<void>);
 async read(){if(this.fail)throw Error('isolated read failure');return structuredClone(this.rule);}
 async set(_binding:EdgeBinding,rule:EdgeRule,enabled:boolean){this.calls++;if(this.pause)await this.pause();this.rule={...rule,enabled};if(this.timeoutAfter)throw Error('lost response');}
}
const proof=new Proof(),edge=new Edge(),origin='https://bot.test',bot=new BotProtection(service,origin,config,proof,edge);
const server=application(service,origin,false,undefined,undefined,bot),visits=new SiteVisitService(service),booking=new BookingRequestService(service);
const password=randomBytes(24).toString('base64url');let admin='',sales='',otherAdmin='',customer='',other='',base='',csrf='',customerCsrf='',plot='';
const accounts:Record<string,string>={};
const denied=(p:Promise<unknown>,status:number,code?:string)=>assert.rejects(p,e=>e instanceof ApiError&&e.status===status&&(!code||e.code===code));
const input=()=>({operationId:randomUUID(),identity:'guest',name:'Isolated Bot Guest',mobile:'+910000000010',email:'',ventureId:'grove',remarks:''});
const enquiry=(b=input(),token:unknown='',session='',which=bot,address=randomUUID())=>which.run('/enquiries',b,token,undefined,address,()=>visits.submitGeneral(b,session,address));
const change=async(enabled:boolean)=>{const s=await bot.settings();await bot.change(admin,csrf,{enabled,revision:s.revision,operationId:randomUUID()});await settled();};
async function settled(){for(let n=0;n<100;n++){if((await bot.settings()).outcome!=='Applying')return;await new Promise(r=>setTimeout(r,20));}throw Error('reconciliation did not settle');}
const binding=():EdgeBinding=>({zoneId:'a'.repeat(32),rulesetId:'b'.repeat(32),ruleId:edge.rule.id,ref:edge.rule.ref,hostname:'bot.test',definition:ruleDefinition(edge.rule),recoveryVerifiedAt:new Date().toISOString(),ingressVerifiedAt:new Date().toISOString(),reviewedBy:'Isolated reviewer'});
const count=async()=>Number((await owner.query('SELECT count(*) n FROM rt_public_enquiry_requests')).rows[0].n);
before(async()=>{
 assert.match(name,/^radiant_bot_test_[a-f0-9]{16}$/);await manager.query('CREATE DATABASE "'+name+'"');
 for(const f of ['schema.sql','phase2.sql','customer-verification.sql','site-visits.sql','simplified-signup.sql','account-access.sql','admin-users.sql','gallery-capacity.sql','public-translations.sql','account-contacts.sql','request-workspace.sql','sales-workspace.sql','request-integrations.sql','bot-protection.sql','whatsapp.sql','whatsapp-routing.sql','website-appearance.sql','customer-access.sql'])await owner.query(readFileSync(new URL('../'+f,import.meta.url),'utf8'));
 // These tests exercise signed-in customers in a disposable database.
 await owner.query('UPDATE rt_website_settings SET customer_login_enabled=true');
 const db=await owner.connect();try{await grantRuntime(db);}finally{db.release();}
 for(const [login,role] of [['AdminLP','admin'],['SalesLP','sales'],['OtherAdmin','admin']]){
  accounts[login]=randomUUID();await owner.query('INSERT INTO rt_accounts(id,login,password_hash,role,name,contact_email,contact_mobile) VALUES($1,$2,$3,$4,$2,$5,$6)',[accounts[login],login,await passwordHash(password),role,'shared@example.test','+910000000020']);
 }
 await owner.query('UPDATE rt_bot_settings SET controller_id=$1,form_digest=$2 WHERE id=1',[accounts.AdminLP,config.digest]);
 admin=await service.signIn({login:'AdminLP',password},'admin');sales=await service.signIn({login:'SalesLP',password},'sales');otherAdmin=await service.signIn({login:'OtherAdmin',password},'otheradmin');csrf=(await service.me(admin)).csrf;
 customer=await registeredCustomer(service,{customer:{name:'Bot Owner',email:'bot-owner@example.test',mobile:'+910000000011',aadhaar:'200000000046'},password,acknowledge:true},'owner');
 other=await registeredCustomer(service,{customer:{name:'Bot Other',email:'bot-other@example.test',mobile:'+910000000012',aadhaar:'300000000050'},password,acknowledge:true},'other');
 customerCsrf=(await service.me(customer)).csrf;
 const state=await service.transaction(db=>new JourneyService(service).state(db));plot=state.catalog.plots.find(p=>p.ventureId==='grove'&&p.initialStatus==='Available'&&!p.sourceMissing)!.id;
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+(server.address() as {port:number}).port;
});
beforeEach(async()=>{proof.before=undefined;edge.pause=undefined;edge.fail=false;edge.timeoutAfter=false;edge.rule.enabled=false;await owner.query("UPDATE rt_bot_settings SET requested=false,edge_binding=NULL,form_digest=$1,outcome='Applied' WHERE id=1",[config.digest]);});
after(async()=>{await new Promise<void>(r=>server.close(()=>r()));await runtime.end();await owner.end();assert.match(name,/^radiant_bot_test_[a-f0-9]{16}$/);await manager.query('DROP DATABASE "'+name+'"');await manager.end();});
test('immutable AdminLP control rejects guest, shared-contact Sales, other admin, customer and bad CSRF',async()=>{
 for(const session of ['',sales,otherAdmin,customer]){await denied(bot.status(session),session?403:401);await denied(bot.change(session,'',{enabled:true,revision:0,operationId:randomUUID()}),session?403:401);}
 await denied(bot.change(admin,'wrong',{enabled:true,revision:0,operationId:randomUUID()}),403);
 assert.equal((await bot.status(admin)).requested,false);
 await assert.rejects(runtime.query('UPDATE rt_bot_settings SET controller_id=$1 WHERE id=1',[accounts.SalesLP]),/permission denied/);
});
test('ON is partial without edge; persisted decision survives new instance and OFF removes token requirement',async()=>{
 await change(true);assert.equal((await bot.status(admin)).outcome,'Partially applied');
 const fresh=new BotProtection(service,origin,config,proof,edge);
 assert.equal((await fresh.policy('/enquiries','network')).required,true);
 await denied(enquiry(input(),'',undefined,fresh),428,'bot_required');
 await change(false);assert.equal((await fresh.policy('/enquiries','network')).required,false);await enquiry(input(),'invalid',undefined,fresh);
});
test('missing, malformed, invalid, expired/wrong-host/action and timeout never save a protected record',async()=>{
 await change(true);const before=await count();
 for(const [token,status,code] of [['',428,'bot_required'],[' '.repeat(3),400,'bot_invalid'],['x'.repeat(2049),400,'bot_invalid'],['invalid',400,'bot_invalid'],['wrong-host',400,'bot_invalid'],['wrong-action',400,'bot_invalid'],['timeout',503,'bot_unavailable']] as const)await denied(enquiry(input(),token),status,code);
 assert.equal(await count(),before);assert.equal((await bot.settings()).requested,true);
});
test('guest committed replay works without token; payload mismatch cannot retrieve a guessed result',async()=>{
 await change(true);const b=input(),before=await count(),r=await enquiry(b,randomUUID());assert.deepEqual(Object.keys(r),['reference']);
 assert.deepEqual(await enquiry(b),r);assert.equal(await count(),before+1);await denied(enquiry({...b,name:'Changed'}),409);
});
test('concurrent same token across different operation keys admits exactly one, despite permissive provider',async()=>{
 await change(true);const token=randomUUID(),before=await count(),one=input(),two=input();
 const results=await Promise.allSettled([enquiry(one,token),enquiry(two,token)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(await count(),before+1);
 const saved=results[0].status==='fulfilled'?one:two;assert.equal((await enquiry(saved)).reference,(results.find(r=>r.status==='fulfilled') as PromiseFulfilledResult<{reference:string}>).value.reference);
});
test('same logical operation concurrently resolves one receipt and one provider admission',async()=>{
 await change(true);const b=input(),token=randomUUID(),before=await count(),calls=proof.calls;
 const [a,c]=await Promise.all([enquiry(b,token),enquiry(b,token)]);assert.deepEqual(a,c);assert.equal(await count(),before+1);assert.equal(proof.calls,calls+1);
});
test('open form across ON/OFF retains operation; accepted prior revision finishes without duplicating',async()=>{
 const b=input();await change(true);await denied(enquiry(b),428);await change(false);const r=await enquiry(b,'invalid');assert.deepEqual(await enquiry(b),r);
 await change(true);const accepted=input();proof.before=async()=>{await owner.query('UPDATE rt_bot_settings SET requested=false,revision=revision+1 WHERE id=1');};
 const receipt=await enquiry(accepted,randomUUID());assert.ok(receipt.reference);const admission=(await owner.query('SELECT revision FROM rt_bot_admissions WHERE operation_id=$1',[accepted.operationId])).rows[0];
 assert.ok(admission.revision<(await bot.settings()).revision);
});
test('configuration outage fails closed; no fully active state for missing or inconsistent credentials',async()=>{
 await change(true);await owner.query('UPDATE rt_bot_settings SET form_digest=NULL WHERE id=1');await denied(enquiry(input(),randomUUID()),503,'bot_unavailable');
 const s=await bot.status(admin);assert.equal(s.outcome,'Setup incomplete');assert.equal(s.components.forms.state,'Unavailable');
 await owner.query('ALTER TABLE rt_bot_settings RENAME TO rt_bot_settings_unavailable');try{await assert.rejects(enquiry(input(),randomUUID()));}finally{await owner.query('ALTER TABLE rt_bot_settings_unavailable RENAME TO rt_bot_settings');}
 assert.equal((await bot.settings()).requested,true);
});
test('customer booking keeps one reference, funding and ownership through token retry',async()=>{
 await change(true);const c=await booking.context(customer,'grove',plot),b={operationId:randomUUID(),ventureId:'grove',plotId:plot,funding:'bank',bankId:'hdfc',contextToken:c.contextToken,language:'te',sourceRoute:'/#projects/river-oaks'};
 const run=(session=customer,csrfValue=customerCsrf,token:unknown='')=>bot.run('/booking-request',b,token,undefined,'book-'+randomUUID(),()=>booking.submit(session,csrfValue,b,'book-'+randomUUID()));
 await denied(run(),428);const saved=await run(customer,customerCsrf,randomUUID());assert.equal(saved.preferredBank?.id,'hdfc');assert.equal(saved.language,'te');assert.deepEqual(await run(),saved);
 await denied(run(other,(await service.me(other)).csrf),403);await denied(run(customer,'wrong'),403);
});
test('site visit and chatbot use actual handlers and preserve pickup/lead context',async()=>{
 await change(true);
 const b={operationId:randomUUID(),requestVersion:2,identity:'guest',name:'Isolated Pickup',mobile:'+910000000022',callingCode:'+91',email:'',remarks:'',ventureId:'grove',language:'en',visitMode:'pickup',pickup:{address:'Isolated test landmark',mapsUrl:'',position:null},sourceRoute:'/#projects/river-oaks'};
 const visit=()=>bot.run('/site-visits',b,randomUUID(),undefined,randomUUID(),()=>visits.submit(b,'',randomUUID()));
 const receipt=await visit(),state=await service.transaction(db=>new JourneyService(service).state(db));assert.equal(state.sales.enquiries.find(e=>e.reference===receipt.reference)?.siteVisitRequest?.pickup?.address,'Isolated test landmark');
 const chat={...input(),requestVersion:2,language:'en',callingCode:'+91',requireQuestion:false,chatbot:{intent:'callback',topicId:'FAQ-10'}};
 await denied(enquiry(chat),428);const saved=await enquiry(chat,randomUUID());const after=await service.transaction(db=>new JourneyService(service).state(db));assert.equal(after.sales.enquiries.find(e=>e.reference===saved.reference)?.source.channel,'Website chatbot');
});
test('login risk is server-decided; authenticated AdminLP can recover through a provider outage',async()=>{
 await change(true);const address='risky';await owner.query('INSERT INTO rt_login_limits(key,attempts) VALUES($1,3) ON CONFLICT(key) DO UPDATE SET attempts=3,window_start=clock_timestamp()',[service.secrets.lookup('ip:'+address)]);
 assert.equal((await bot.policy('/signin',address)).required,true);
 const b={login:'SalesLP',password,entry:'employee'};await denied(bot.run('/signin',b,'',randomUUID(),address,()=>service.signIn(b,address)),428);
 const a={login:'AdminLP',password,entry:'employee'};const session=await bot.run('/signin',a,'timeout',randomUUID(),address,()=>service.signIn(a,address));assert.equal((await service.me(session)).id,accounts.AdminLP);
});
test('OTP sends are admitted before provider calls; committed send retries return the existing outcome',async()=>{
 await change(true);const flowToken=randomBytes(32).toString('hex'),b={attemptId:randomUUID(),flowToken,operationId:randomUUID(),expectedRevision:0,customer:{name:'Isolated signup',email:'signup-bot@example.test',mobile:'+910000000024',location:'Test'},channel:'email'};
 const p=service.signup.provider as FixtureVerification,before=p.deliveries.length;
 const run=(token:string)=>bot.run('/signup',b,token,undefined,randomUUID(),()=>service.signUp(b,randomUUID()));
 await denied(run(''),428);assert.equal(p.deliveries.length,before);const sent=await run(randomUUID());assert.equal(sent.delivery,'Requested');assert.equal(p.deliveries.length,before+1);const replay=await run('');assert.deepEqual({...replay,serverNow:null},{...sent,serverNow:null});assert.equal(p.deliveries.length,before+1);
});
test('feature limits are shared by account identity, not common contacts; OFF retains baseline limits',async()=>{
 await change(true);await bot.extraLimit(sales,(await service.me(sales)).csrf,'messages');await bot.extraLimit(otherAdmin,(await service.me(otherAdmin)).csrf,'messages');
 const keys=[accounts.SalesLP,accounts.OtherAdmin].map(id=>service.secrets.lookup('bot:workspace:messages:'+id));assert.equal((await owner.query('SELECT count(*)::int n FROM rt_login_limits WHERE key=ANY($1)',[keys])).rows[0].n,2);
 await change(false);for(let i=0;i<42;i++)await bot.extraLimit(sales,(await service.me(sales)).csrf,'messages');
 assert.equal((await owner.query('SELECT attempts FROM rt_login_limits WHERE key=$1',[keys[0]])).rows[0].attempts,1);
 for(let i=0;i<2;i++)await service.limit('baseline',2);await denied(service.limit('baseline',2),429);
});
test('edge timeout readback, rule preservation, drift and failed OFF are truthful',async()=>{
 const original=canonical(edge.unrelated),definition=canonical(ruleDefinition(edge.rule));await owner.query('UPDATE rt_bot_settings SET edge_binding=$1 WHERE id=1',[binding()]);
 edge.timeoutAfter=true;await change(true);assert.equal(edge.rule.enabled,true);assert.equal((await bot.status(admin)).outcome,'Applied');assert.equal(canonical(ruleDefinition(edge.rule)),definition);assert.equal(canonical(edge.unrelated),original);
 edge.fail=true;await change(false);const failed=await bot.status(admin);assert.equal(failed.outcome,'Partially applied');assert.equal(failed.components.edge.state,'Unknown');assert.equal(edge.rule.enabled,true);
 edge.fail=false;await bot.reconcile(true);assert.equal(edge.rule.enabled,false);
 edge.rule.description='External edit';await change(true);const drift=await bot.status(admin);assert.equal(drift.components.edge.state,'Pending');assert.match(drift.components.edge.detail,/changed/);assert.equal(edge.rule.description,'External edit');edge.rule.description='Preserve this description';
});
test('newest toggle wins when older provider call finishes late; stale revisions cannot overwrite',async()=>{
 await owner.query('UPDATE rt_bot_settings SET edge_binding=$1 WHERE id=1',[binding()]);
 let release!:()=>void,entered!:()=>void;const enteredPromise=new Promise<void>(r=>entered=r);edge.pause=()=>{entered();return new Promise<void>(r=>release=r);};
 const first=await bot.settings();await bot.change(admin,csrf,{enabled:true,revision:first.revision,operationId:randomUUID()});await enteredPromise;
 const newest=await bot.settings();await bot.change(admin,csrf,{enabled:false,revision:newest.revision,operationId:randomUUID()});edge.pause=undefined;release();await settled();assert.equal(edge.rule.enabled,false);assert.equal((await bot.settings()).requested,false);
 await denied(bot.change(admin,csrf,{enabled:true,revision:first.revision,operationId:randomUUID()}),409,'bot_revision');
});
test('HTTP rejects spoofed bypass/IP, preserves JSON APIs/callback auth, and allows normal reads',async()=>{
 await change(true);const b=input(),headers={Origin:origin,'Content-Type':'application/json','X-Turnstile-Bypass':'true','CF-Connecting-IP':'1.1.1.1','X-Forwarded-For':'8.8.8.8'};
 const r=await fetch(base+'/api/enquiries',{method:'POST',headers,body:JSON.stringify(b)});assert.equal(r.status,428);assert.equal((await r.json() as {code:string}).code,'bot_required');
 assert.equal((await fetch(base+'/api/site-visits/options')).status,200);
 assert.equal((await fetch(base+'/api/admin/security')).status,401);
 assert.equal((await fetch(base+'/api/journey/change',{method:'POST',headers:{...headers,Cookie:'radiant_local_session='+customer,'X-CSRF-Token':customerCsrf},body:JSON.stringify({operationId:randomUUID(),action:'enquiry',data:{action:'create',message:'Legacy bypass'}})})).status,410);
 assert.notEqual((await fetch(base+'/api/outbound/callback/sms',{method:'POST',body:'{}'})).status,200);
 assert.equal((await fetch(base+'/api/enquiries',{method:'POST',headers,body:JSON.stringify({...b,enabled:false,skip:true})})).status,400);
});
test('runtime configuration rejects official dummy keys and incomplete hostname/mode setup',()=>{
 assert.equal(formConfig({TURNSTILE_SITE_KEY:'1x00000000000000000000AA',TURNSTILE_SECRET_KEY:'1x0000000000000000000000000000000AA',TURNSTILE_HOSTNAMES:'localhost',TURNSTILE_WIDGET_MODE:'managed'}).ready,false);
 assert.equal(formConfig({TURNSTILE_SITE_KEY:'key',TURNSTILE_SECRET_KEY:'secret',TURNSTILE_HOSTNAMES:'*.example.test',TURNSTILE_WIDGET_MODE:'managed'}).ready,false);
 assert.equal(formConfig({}).ready,false);
 assert.ok(new TurnstileProvider());assert.ok(new CloudflareRules());
});
test('an accepted admission binds owner, payload and operation even before a business effect; policy revision is server-recorded',async()=>{
 await change(true);const b={operationId:randomUUID(),sample:'test'},run=(body:unknown,who:string)=>bot.run('/enquiries',body,randomUUID(),undefined,'admission',()=>service.transaction(db=>botCheckpoint(db,who)));
 await run(b,accounts.SalesLP);await denied(run({...b,sample:'changed'},accounts.SalesLP),409,'bot_identity');await denied(run(b,accounts.OtherAdmin),409,'bot_identity');
 assert.equal((await owner.query('SELECT fingerprint FROM rt_bot_admissions WHERE operation_id=$1',[b.operationId])).rows[0].fingerprint,service.secrets.lookup(canonical(b)));
});
