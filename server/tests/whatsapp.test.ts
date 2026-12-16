import {readState} from '../../src/persistence/demoStorage.ts';
import {book as bookFixture,intent as supportIntent} from '../../tests/supportFixture.ts';
import {setDemoMode} from '../../src/domain/workspace.ts';
import {applyDocument} from '../../src/domain/documents.ts';
import {applySupport} from '../../src/domain/supportMutations.ts';
import {LocalOutboundFixture} from './outbound-fixture.ts';
import {RequestIntegrationService} from '../request-integrations.ts';
import {SiteVisitService} from '../site-visits.ts';
import {BookingRequestService} from '../booking-requests.ts';
import {RequestWorkspaceService} from '../request-workspace.ts';
import {SalesWorkspaceService} from '../sales-workspace.ts';
import {JourneyService} from '../journey.ts';
import {WorkspaceService} from '../workspace.ts';
import {WebsiteViewService} from '../website-views.ts';
import {requestPdf} from './request-fixtures.ts';
import {before,after,beforeEach,test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomBytes,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Pool} from 'pg';
import {DatabaseService} from '../service.ts';
import {grantRuntime} from '../permissions.ts';
import {passwordHash,protection,ApiError,customerInput} from '../security.ts';
import {WhatsAppService} from '../whatsapp.ts';
import type {WaRow,WaAttempt,WaEnqueue} from '../whatsapp.ts';
import {WhatsAppWorker} from '../whatsapp-worker.ts';
import {whatsappConfig,parseWaWebhook,validateWaChallenge,MetaWhatsApp} from '../whatsapp-provider.ts';
import type {WaProvider,WaConfig,WaSendInput,WaSendResult} from '../whatsapp-provider.ts';
import {WA_TEST_TEXT,WA_BODIES,waRender} from '../../src/domain/whatsapp.ts';
import type {WaConnection} from '../../src/domain/whatsapp.ts';
import {application} from '../http.ts';
import {OutboundWorker} from '../outbound-worker.ts';

const name='radiant_whatsapp_test_'+randomBytes(8).toString('hex'),manager=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL});
const ownerUrl=new URL(process.env.MIGRATION_DATABASE_URL!),runtimeUrl=new URL(process.env.DATABASE_URL!);ownerUrl.pathname=runtimeUrl.pathname='/'+name;
const owner=new Pool({connectionString:ownerUrl.toString()}),runtime=new Pool({connectionString:runtimeUrl.toString()});
const service=new DatabaseService(runtime,protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex')));
const origin='https://wa.example.test';
const config=whatsappConfig(origin,{WHATSAPP_PROVIDER:'meta',WHATSAPP_API_VERSION:'v25.0',WHATSAPP_ENVIRONMENT:'isolated',WHATSAPP_APP_ID:'111111',WHATSAPP_WABA_ID:'222222',WHATSAPP_PHONE_NUMBER_ID:'333333',WHATSAPP_ACCESS_TOKEN:'isolated-token-never-real',WHATSAPP_APP_SECRET:'isolated-app-secret-not-real',WHATSAPP_VERIFY_TOKEN:'isolated-verification-secret',WHATSAPP_CALLBACK_URL:origin+'/api/outbound/callback/whatsapp',WHATSAPP_TEMPLATE_MAP:JSON.stringify({connection_check:{name:'isolated_check',language:'en_US',version:'1'},business_update:{name:'isolated_update',language:'en_US',version:'1'}})});
const connection=():WaConnection=>({credentials:'Metadata access verified',sender:'Verified',subscription:'Verified',senderNumber:'+910000000030',templates:{connection_check:{state:'Approved',template:{...config.templates.connection_check!,id:'444444',digest:'reviewed-check'}},business_update:{state:'Approved',template:{...config.templates.business_update!,id:'555555',digest:'reviewed-update'}}}});
class Fixture implements WaProvider{
 readonly testOnly=true;checks=0;sends:WaSendInput[]=[];result:WaSendResult={type:'accepted',providerId:'wamid.isolated'};checkHook:(()=>Promise<void>)|undefined;sendHook:((input:WaSendInput)=>Promise<void>)|undefined;state=connection();
 async check(){this.checks++;if(this.checkHook)await this.checkHook();return structuredClone(this.state);}
 async send(_c:WaConfig,input:WaSendInput){this.sends.push(structuredClone(input));if(this.sendHook)await this.sendHook(input);return this.result;}
}
const fixture=new Fixture(),wa=new WhatsAppService(service,origin,config,fixture),worker=new WhatsAppWorker(wa);
const ids={admin:randomUUID(),sales:randomUUID(),other:randomUUID(),customer:randomUUID(),finance:randomUUID()},sessions:Record<string,{raw:string;csrf:string}>={};
const server=application(service,origin,false,undefined,undefined,undefined,wa);let base='';
const deny=(p:Promise<unknown>,status:number)=>assert.rejects(p,e=>e instanceof ApiError&&e.status===status);
const mutation=(data:Record<string,unknown>,as='admin',operationId=randomUUID())=>wa.mutation(sessions[as]?.raw??'',sessions[as]?.csrf??'',{...data,operationId});
const input=(extra:Partial<WaEnqueue>={}):WaEnqueue=>({sourceEventId:randomUUID(),eventType:'connection_check',reference:'',recipientAccountId:ids.admin,actorId:ids.admin,occurredAt:new Date().toISOString(),...extra});
const enqueue=(i=input())=>service.transaction(db=>wa.enqueue(db,i));
const row=async(id:string)=>(await owner.query('SELECT * FROM rt_outbound_operations WHERE id=$1',[id])).rows[0] as WaRow;
const attempt=async(id:string)=>(await owner.query('SELECT * FROM rt_outbound_attempts WHERE operation_id=$1 ORDER BY number DESC LIMIT 1',[id])).rows[0] as WaAttempt;
const payload=(statuses:Record<string,unknown>[],account=config.accountId,sender=config.senderId)=>Buffer.from(JSON.stringify({object:'whatsapp_business_account',entry:[{id:account,changes:[{field:'messages',value:{messaging_product:'whatsapp',metadata:{phone_number_id:sender},statuses}}]}]}));
const sign=(body:Buffer)=>'sha256='+createHmac('sha256',config.secret).update(body).digest('hex');
const statusEvent=(id:string,status:string,correlation?:string,extra:Record<string,unknown>={})=>({id,status,timestamp:String(Math.floor(Date.now()/1000)),...(correlation?{biz_opaque_callback_data:correlation}:{}),...extra});
const callback=async(statuses:Record<string,unknown>[])=>{const body=payload(statuses);await wa.callback(body,sign(body));};
before(async()=>{
 assert.match(name,/^radiant_whatsapp_test_[a-f0-9]{16}$/);await manager.query('CREATE DATABASE "'+name+'"');
 for(const f of ['schema.sql','phase2.sql','customer-verification.sql','site-visits.sql','simplified-signup.sql','account-access.sql','admin-users.sql','gallery-capacity.sql','public-translations.sql','request-workspace.sql','sales-workspace.sql','sales-documents.sql','booking-approvals.sql','request-integrations.sql','venture-content.sql','account-contacts.sql','bot-protection.sql','whatsapp.sql','whatsapp-routing.sql','website-appearance.sql','customer-access.sql'])await owner.query(readFileSync(new URL('../'+f,import.meta.url),'utf8'));
  await owner.query('UPDATE rt_website_settings SET customer_login_enabled=true WHERE id=1');
 const grant=await owner.connect();try{await grantRuntime(grant);}finally{grant.release();}
 const password=randomBytes(24).toString('base64url');
 for(const [key,role] of [['admin','admin'],['sales','sales'],['other','admin'],['customer','customer'],['finance','finance']] as const){
  const customerId=key==='customer'?await service.transaction(db=>service.insertCustomer(db,customerInput({name:'Isolated customer',email:'customer@example.test',mobile:'+910000000040',aadhaar:'200000000046',pan:'',location:''}))):null;
  await owner.query('INSERT INTO rt_accounts(id,login,password_hash,role,name,contact_mobile,contact_email,customer_id) VALUES($1,$2,$3,$4,$2,$5,$6,$7)',[ids[key],key,await passwordHash(password),role,key==='admin'?'+910000000010':'+910000000020','shared@example.test',customerId]);
  const raw=await service.signIn({login:key,password},key);sessions[key]={raw,csrf:(await service.me(raw)).csrf};
 }
 await owner.query('UPDATE rt_whatsapp_settings SET controller_id=$1,sales_id=$2 WHERE id=1',[ids.admin,ids.sales]);
 await owner.query('UPDATE rt_bot_settings SET controller_id=$1 WHERE id=1',[ids.admin]);
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+(server.address() as {port:number}).port;
});
beforeEach(async()=>{
 assert.match(name,/^radiant_whatsapp_test_[a-f0-9]{16}$/);
 await owner.query('TRUNCATE rt_outbound_attempts,rt_outbound_events,rt_provider_events,rt_outbound_operations,rt_operations,rt_audit,rt_login_limits');
 await owner.query('UPDATE rt_whatsapp_settings SET routing_activated_at=NULL,routing_origin=NULL,routing_environment=NULL,controller_id=$4,sales_id=$5,paused=false,configuration_hash=$1,connection=$2,checked_at=clock_timestamp(),webhook_hash=$3,webhook_verified_at=clock_timestamp(),authenticated_post_at=NULL,authenticated_post_hash=NULL,not_before=NULL WHERE id=1',[config.digest,connection(),config.webhookDigest,ids.admin,ids.sales]);
 await owner.query('UPDATE rt_accounts SET active=true,contact_mobile=CASE WHEN id=$1 THEN $2 ELSE $3 END',[ids.admin,'+910000000010','+910000000020']);
 await owner.query("INSERT INTO rt_communication_preferences(account_id,channel,permitted,destination,source,recorded_by) SELECT id,'whatsapp',true,contact_mobile,'recorded_permission',$1 FROM rt_accounts WHERE id=ANY($2::uuid[]) ON CONFLICT(account_id,channel) DO UPDATE SET permitted=true,destination=EXCLUDED.destination,source='recorded_permission'",[ids.admin,[ids.admin,ids.sales]]);
 await owner.query('UPDATE rt_bot_settings SET requested=false WHERE id=1');
 for(const key of Object.keys(ids) as (keyof typeof ids)[]){const raw=await service.transaction(db=>service.session(db,ids[key]));sessions[key]={raw,csrf:(await service.me(raw)).csrf};}
 fixture.sends=[];fixture.checks=0;fixture.result={type:'accepted',providerId:'wamid.'+randomUUID()};fixture.state=connection();fixture.checkHook=undefined;fixture.sendHook=undefined;
});
after(async()=>{await new Promise<void>(resolve=>server.close(()=>resolve()));await runtime.end();await owner.end();assert.match(name,/^radiant_whatsapp_test_[a-f0-9]{16}$/);await manager.query('DROP DATABASE "'+name+'"');await manager.end();});

test('immutable AdminLP access rejects guests, shared-contact Sales, other admin, finance and customers including direct requests',async()=>{
 for(const key of ['sales','other','finance','customer','guest']){
  await deny(wa.status(sessions[key]?.raw??''),key==='guest'?401:403);
  await deny(wa.history(sessions[key]?.raw??'',{}),key==='guest'?401:403);
  await deny(mutation({action:'test',recipientAccountId:ids.admin},key),key==='guest'?401:403);
 }
 await deny(wa.mutation(sessions.admin.raw,'bad',{action:'pause',paused:true,revision:0,operationId:randomUUID()}),403);
 await assert.rejects(runtime.query('UPDATE rt_whatsapp_settings SET controller_id=$1',[ids.sales]),/permission denied/);
 const response=await fetch(base+'/api/admin/whatsapp',{headers:{Cookie:'radiant_local_session='+sessions.sales.raw}});assert.equal(response.status,403);
 assert.equal((await wa.status(sessions.admin.raw)).recipients.length,2);
});
test('missing configuration, unavailable templates and unknown callback do not become ready; connection check never sends',async()=>{
 const missing=new WhatsAppService(service,origin,whatsappConfig(origin,{}),fixture);
 assert.equal((await missing.status(sessions.admin.raw)).ready,false);await deny(missing.mutation(sessions.admin.raw,sessions.admin.csrf,{action:'test',recipientAccountId:ids.admin,operationId:randomUUID()}),409);
 await owner.query('UPDATE rt_whatsapp_settings SET webhook_verified_at=NULL');assert.equal((await wa.status(sessions.admin.raw)).ready,false);
 await wa.check(sessions.admin.raw,sessions.admin.csrf);assert.equal(fixture.sends.length,0);
 fixture.state.templates.connection_check={state:'PAUSED'};await wa.check(sessions.admin.raw,sessions.admin.csrf);await deny(mutation({action:'test',recipientAccountId:ids.admin}),409);
 assert.equal(Number((await owner.query("SELECT count(*) n FROM rt_outbound_operations")).rows[0].n),0);
});
test('one source event/recipient deduplicates transactionally; distinct events on one reference remain distinct and routing stays unwired',async()=>{
 const i=input();const many=await Promise.all(Array.from({length:8},()=>enqueue(i)));assert.equal(new Set(many.map(r=>r.id)).size,1);
 const one=await enqueue(input({eventType:'request_message',reference:'ENQ-0001'})),two=await enqueue(input({eventType:'request_message',reference:'ENQ-0001'}));assert.notEqual(one.id,two.id);assert.equal(one.reason,'routing');
 const n=Number((await owner.query('SELECT count(*) n FROM rt_outbound_operations')).rows[0].n);
 await assert.rejects(service.transaction(async db=>{await wa.enqueue(db,input());throw Error('business rollback');}));
 assert.equal(Number((await owner.query('SELECT count(*) n FROM rt_outbound_operations')).rows[0].n),n);
 await deny(enqueue({...i,reference:'different'}),409);
});
test('one deliberate test click has a durable operation; simultaneous workers cannot submit it twice; acceptance is not delivery',async()=>{
 const op=randomUUID(),data={action:'test',recipientAccountId:ids.admin};
 const [a,b]=await Promise.all([mutation(data,'admin',op),mutation(data,'admin',op)]);assert.equal(a.id,b.id);
 await Promise.all([worker.runOnce(),new WhatsAppWorker(wa).runOnce()]);assert.equal(fixture.sends.length,1);assert.equal((await row(String(a.id))).status,'accepted');
 const detail=await wa.detail(sessions.admin.raw,String(a.id));assert.equal(detail.delivery.canRetry,false);assert.equal(detail.body,WA_TEST_TEXT);
 await deny(mutation({action:'retry',id:a.id}),409);
 await deny(mutation({...data,destination:'+919999999999',message:'Amount Rs 500'}),400);
 assert.equal(await new OutboundWorker(service).runOnce(),false);
});
test('contact changes before the final dispatch checkpoint hold the immutable attempt, and only an unsent item can be superseded',async()=>{
 const r=await enqueue();fixture.checkHook=async()=>{await owner.query('UPDATE rt_accounts SET contact_mobile=$2 WHERE id=$1',[ids.admin,'+910000000099']);};
 await worker.runOnce();assert.equal(fixture.sends.length,0);assert.equal((await row(r.id)).reason,'changed');assert.equal((await attempt(r.id)).destination,'+910000000010');
 const replacement=await mutation({action:'supersede',id:r.id});assert.notEqual(replacement.id,r.id);assert.equal((await row(r.id)).status,'cancelled');assert.equal((await row(String(replacement.id))).payload.destination,'+910000000099');assert.equal((await row(String(replacement.id))).reason,'consent');
});
test('opt-out and inactive recipients prevent dispatch; a shared contact never substitutes another identity',async()=>{
 const r=await enqueue(input({recipientAccountId:ids.sales}));await owner.query("UPDATE rt_communication_preferences SET permitted=false,source='opt_out' WHERE account_id=$1",[ids.sales]);await worker.runOnce();assert.equal((await row(r.id)).reason,'opt_out');assert.equal(fixture.sends.length,0);
 await owner.query('UPDATE rt_accounts SET active=false WHERE id=$1',[ids.admin]);const second=await enqueue(input({actorId:ids.sales}));assert.equal(second.reason,'recipient');
 await deny(enqueue(input({recipientAccountId:ids.finance,actorId:ids.sales})),400);
});
test('claim recovery distinguishes before-submit from an unknown submission and never automatically reposts uncertainty',async()=>{
 const r=await enqueue(),claimed=await worker.claim();assert.ok(claimed);await owner.query("UPDATE rt_outbound_attempts SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",[claimed.attempt.id]);
 await worker.recover();assert.equal((await row(r.id)).status,'queued');await worker.runOnce();assert.equal(fixture.sends.length,1);
 const r2=await enqueue(),claim2=await worker.claim();assert.ok(claim2);
 await owner.query("UPDATE rt_outbound_attempts SET status='dispatching',started_at=clock_timestamp(),lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",[claim2.attempt.id]);
 await owner.query("UPDATE rt_outbound_operations SET status='dispatching',attempt_count=1 WHERE id=$1",[r2.id]);await worker.recover();assert.equal((await row(r2.id)).status,'unconfirmed');await worker.runOnce();assert.equal(fixture.sends.length,1);await deny(mutation({action:'retry',id:r2.id}),409);
 await callback([statusEvent('wamid.recovered','delivered',claim2.attempt.id)]);assert.equal((await row(r2.id)).status,'delivered');
});
test('definitive rate limits use bounded shared backoff and stop after three attempts; permanent failure requires correction',async()=>{
 const r=await enqueue();fixture.result={type:'retryable',reason:'rate_limit',code:130429,retryAfter:120};
 for(let i=1;i<=3;i++){await worker.runOnce();assert.equal((await row(r.id)).attempt_count,i);if(i<3){assert.equal((await row(r.id)).status,'retry_scheduled');assert.ok(new Date((await row(r.id)).next_at!).getTime()>Date.now()+100000);assert.equal(await worker.runOnce(),false);await owner.query("UPDATE rt_outbound_operations SET next_at=clock_timestamp() WHERE id=$1",[r.id]);await owner.query('UPDATE rt_whatsapp_settings SET not_before=NULL');}}
 assert.equal((await row(r.id)).reason,'exhausted');await deny(mutation({action:'retry',id:r.id}),409);
});
test('timeout remains unknown, then a signed callback resolves it; missing Read does not initiate another send',async()=>{
 const r=await enqueue();fixture.result={type:'unknown',reason:'uncertain'};await worker.runOnce();assert.equal((await row(r.id)).status,'unconfirmed');
 await worker.runOnce();assert.equal(fixture.sends.length,1);const a=await attempt(r.id);
 await callback([statusEvent('wamid.late','sent',a.id)]);assert.equal((await row(r.id)).status,'sent');await worker.runOnce();assert.equal(fixture.sends.length,1);
});
test('signed callback batches deduplicate, handle early evidence and never downgrade Read on later Sent/Failed',async()=>{
 const r=await enqueue();fixture.result={type:'accepted',providerId:'wamid.early'};
 fixture.sendHook=async a=>callback([statusEvent('wamid.early','read',a.attemptId)]);
 await worker.runOnce();assert.equal((await row(r.id)).status,'read');
 const a=await attempt(r.id),batch=[statusEvent('wamid.early','sent',a.id),statusEvent('wamid.early','failed',a.id,{errors:[{code:131026,message:'amount Rs 500 private'}]})];
 await callback(batch);const n=Number((await owner.query('SELECT count(*) n FROM rt_provider_events')).rows[0].n);await callback(batch);assert.equal(Number((await owner.query('SELECT count(*) n FROM rt_provider_events')).rows[0].n),n);assert.equal((await row(r.id)).status,'read');
 assert.ok(!JSON.stringify(await wa.detail(sessions.admin.raw,r.id)).includes('Rs 500'));
});
test('raw signature, scope, optional recipient and correlation checks reject invalid evidence without selecting by shared phone',async()=>{
 const r=await enqueue();await worker.runOnce();const a=await attempt(r.id),body=payload([statusEvent(a.provider_id!,'delivered',a.id)]);
 for(const signature of [undefined,'bad','sha256='+'0'.repeat(64)])await deny(wa.callback(body,signature),403);
 await deny(wa.callback(Buffer.concat([body,Buffer.from(' ')]),sign(body)),403);
 const wrong=payload([statusEvent(a.provider_id!,'delivered',a.id)],'999999');await deny(wa.callback(wrong,sign(wrong)),403);
 await callback([statusEvent(a.provider_id!,'delivered',a.id,{recipient_id:'910000000020'})]);assert.equal((await row(r.id)).status,'accepted');
 await callback([statusEvent(a.provider_id!,'read',a.id)]);assert.equal((await row(r.id)).status,'read');
 assert.throws(()=>parseWaWebhook(config,payload([]),'bad'));
 const challenge=new URLSearchParams({'hub.mode':'subscribe','hub.verify_token':config.verifyToken,'hub.challenge':'001234'});assert.equal(validateWaChallenge(config,challenge),'001234');challenge.set('hub.verify_token','wrong');assert.throws(()=>validateWaChallenge(config,challenge));
});
test('provider-ID-only callback can arrive early, unknown events stay isolated, and unrelated inbound text is not retained or replied to',async()=>{
 const r=await enqueue();fixture.result={type:'accepted',providerId:'wamid.noopaque'};
 fixture.sendHook=async()=>callback([statusEvent('wamid.noopaque','delivered')]);await worker.runOnce();assert.equal((await row(r.id)).status,'delivered');
 await callback([statusEvent('wamid.unrelated','read',randomUUID())]);assert.equal((await row(r.id)).status,'delivered');
 const incoming=Buffer.from(JSON.stringify({object:'whatsapp_business_account',entry:[{id:config.accountId,changes:[{field:'messages',value:{messaging_product:'whatsapp',metadata:{phone_number_id:config.senderId},messages:[{text:{body:'Private Aadhaar 123456789012 amount Rs 900'}}]}}]}]}));
 await wa.callback(incoming,sign(incoming));assert.equal(fixture.sends.length,1);assert.ok(!JSON.stringify((await owner.query('SELECT verified_event FROM rt_provider_events')).rows).includes('Aadhaar'));
});
test('authenticated HTTP callbacks work while dispatch is paused and bot protection is ON or OFF; no browser exceptions cover admin mutations',async()=>{
 const r=await enqueue();await worker.runOnce();const a=await attempt(r.id);await owner.query('UPDATE rt_whatsapp_settings SET paused=true');
 for(const enabled of [true,false]){
  await owner.query('UPDATE rt_bot_settings SET requested=$1',[enabled]);const b=payload([statusEvent(a.provider_id!,enabled?'sent':'delivered',a.id)]);
  const response=await fetch(base+'/api/outbound/callback/whatsapp',{method:'POST',headers:{'Content-Type':'application/json','X-Hub-Signature-256':sign(b)},body:b});assert.equal(response.status,200);
 }
 assert.equal((await row(r.id)).status,'delivered');
 const forged=await fetch(base+'/api/admin/whatsapp/change',{method:'POST',headers:{'Content-Type':'application/json','X-Skip-Bot':'true'},body:JSON.stringify({action:'test',recipientAccountId:ids.admin,operationId:randomUUID()})});assert.equal(forged.status,403);
});
test('repeated retry clicks cannot schedule parallel attempts; old-attempt failure cannot replace delivery from a newer attempt',async()=>{
 const r=await enqueue();fixture.result={type:'failed',reason:'rejected',code:131026};await worker.runOnce();const old=await attempt(r.id);
 const first=await mutation({action:'retry',id:r.id});assert.equal(first.id,r.id);await deny(mutation({action:'retry',id:r.id}),409);
 fixture.result={type:'accepted',providerId:'wamid.second'};await worker.runOnce();const newer=await attempt(r.id);
 await callback([statusEvent('wamid.second','delivered',newer.id)]);await callback([statusEvent('wamid.first','failed',old.id,{errors:[{code:131026}]})]);
 assert.equal((await row(r.id)).status,'delivered');
});
test('history is paginated and filtered; detail retention keeps a minimal deduplication receipt',async()=>{
 for(let i=0;i<23;i++)await enqueue(input({recipientAccountId:i%2?ids.sales:ids.admin}));
 const first=await wa.history(sessions.admin.raw,{});assert.equal(first.items.length,20);assert.ok(first.next);
 const second=await wa.history(sessions.admin.raw,{before:first.next!});assert.equal(second.items.length,3);
 const sales=await wa.history(sessions.admin.raw,{recipient:ids.sales});assert.ok(sales.items.every(r=>r.recipient==='SalesLP'));
 const id=first.items[0].id;await owner.query("UPDATE rt_outbound_operations SET created_at=clock_timestamp()-interval '91 days' WHERE id=$1",[id]);await worker.retain();assert.ok((await row(id)).archived_at);assert.equal((await wa.detail(sessions.admin.raw,id)).delivery.destination,null);
});
test('structured no-amount renderer keeps references and phones while rejecting unrestricted payloads and unsafe origins',async()=>{
 assert.equal(waRender('connection_check','',origin).body,WA_TEST_TEXT);
 const rendered=waRender('request_message','ENQ-0001',origin);assert.ok(rendered.body.includes('ENQ-0001'));assert.ok(rendered.link?.includes('/portal#sales/ENQ-0001'));
 assert.throws(()=>waRender('__proto__' as WaEnqueue['eventType'],'ENQ-0001',origin));assert.throws(()=>waRender('request_message','ENQ-0001','ftp://localhost'));assert.throws(()=>waRender('request_message','Amount Rs 100',origin));assert.throws(()=>waRender('request_message','ENQ-0001','https://secret:password@example.test'));
 await assert.rejects(enqueue({...input(),body:'receipt with amount Rs 50'} as WaEnqueue));
});
test('real adapter contract uses fixed Meta hosts, headers and approved template bodies; 5xx ambiguity is not retryable',async()=>{
 const original=globalThis.fetch,requests:{url:string;method:string;body:string}[]=[];
 globalThis.fetch=async(url,init)=>{
  requests.push({url:String(url),method:init?.method??'GET',body:String(init?.body??'')});
  assert.ok(init?.signal);assert.ok(String((init?.headers as Record<string,string>).Authorization).startsWith('Bearer '));assert.ok(!String(url).includes(config.token));
  const path=new URL(String(url)).pathname;
  let data:unknown={};
  if(path.endsWith('/phone_numbers'))data={data:[{id:config.senderId,display_phone_number:'910000000030'}]};
  if(path.endsWith('/subscribed_apps'))data={data:[{whatsapp_business_api_data:{id:config.appId}}]};
  if(path.endsWith('/subscriptions'))data={data:[{object:'whatsapp_business_account',active:true,callback_url:config.callback,fields:[{name:'messages'}]}]};
  if(path.endsWith('/message_templates')){const kind=new URL(String(url)).searchParams.get('name')==='isolated_check'?'connection_check':'business_update';data={data:[{id:'444444',name:config.templates[kind]!.name,language:'en_US',status:'APPROVED',category:'UTILITY',components:[{type:'BODY',text:WA_BODIES[kind]}]}]};}
  return new Response(JSON.stringify(data),{status:200});
 };
 try{
  const provider=new MetaWhatsApp(),check=await provider.check(config);assert.equal(check.templates.connection_check?.state,'Approved');assert.equal(check.subscription,'Verified');assert.ok(requests.every(r=>r.method==='GET'));
  globalThis.fetch=async(url,init)=>{requests.push({url:String(url),method:init!.method!,body:String(init!.body)});return new Response(JSON.stringify({messages:[{id:'wamid.test'}]}),{status:200});};
  const result=await provider.send(config,{attemptId:randomUUID(),destination:'+910000000010',template:check.templates.connection_check!.template!,variables:[]});assert.equal(result.type,'accepted');
  const sent=JSON.parse(requests.at(-1)!.body);assert.equal(sent.type,'template');assert.equal(sent.to,'910000000010');assert.ok(sent.biz_opaque_callback_data);assert.equal(sent.text,undefined);
  globalThis.fetch=async()=>new Response(JSON.stringify({error:{code:131016,message:'private raw details amount Rs 90'}}),{status:503});
  const uncertain=await provider.send(config,{attemptId:randomUUID(),destination:'+910000000010',template:config.templates.connection_check!,variables:[]});assert.equal(uncertain.type,'unknown');assert.ok(!JSON.stringify(uncertain).includes('Rs 90'));
 }finally{globalThis.fetch=original;}
});

test('consent needs the displayed contact revision; changing a contact never grants permission implicitly',async()=>{
 const r=(await wa.status(sessions.admin.raw)).recipients[0];
 await owner.query('UPDATE rt_accounts SET contact_mobile=$2 WHERE id=$1',[ids.admin,'+910000000088']);
 await deny(mutation({action:'preference',recipientAccountId:ids.admin,contactRevision:r.contactRevision,permitted:true,confirmed:true}),400);
 const updated=(await wa.status(sessions.admin.raw)).recipients[0];assert.equal(updated.eligible,false);
 await mutation({action:'preference',recipientAccountId:ids.admin,contactRevision:updated.contactRevision,permitted:true,confirmed:true});
 assert.equal((await wa.status(sessions.admin.raw)).recipients[0].eligible,true);
 await mutation({action:'preference',recipientAccountId:ids.admin,contactRevision:updated.contactRevision,permitted:false,confirmed:true});
 assert.equal((await wa.status(sessions.admin.raw)).recipients[0].reason,'opt_out');
});
test('a signed POST does not fabricate GET verification for a changed callback scope, and malformed batches are rejected',async()=>{
 await owner.query("UPDATE rt_whatsapp_settings SET webhook_hash='old-scope',webhook_verified_at=clock_timestamp()");
 await callback([]);const s=await wa.status(sessions.admin.raw);assert.equal(s.ready,false);assert.equal(s.webhookVerifiedAt,null);assert.ok(s.authenticatedPostAt);
 for(const b of [Buffer.from('null'),Buffer.from(JSON.stringify({object:'whatsapp_business_account',entry:[null]})),payload([null as unknown as Record<string,unknown>])])await deny(wa.callback(b,sign(b)),400);
 const withoutSendCredential={...config,configured:false,webhookConfigured:true,token:''};assert.deepEqual(parseWaWebhook(withoutSendCredential,payload([]),sign(payload([]))),[]);
});
test('callback acknowledgement waits for durable acceptance and a provider retry can recover after storage failure',async()=>{
 const r=await enqueue();await worker.runOnce();const a=await attempt(r.id),b=payload([statusEvent(a.provider_id!,'delivered',a.id)]);
 await owner.query('REVOKE INSERT ON rt_provider_events FROM radiant_app');
 try{const response=await fetch(base+'/api/outbound/callback/whatsapp',{method:'POST',headers:{'Content-Type':'application/json','X-Hub-Signature-256':sign(b)},body:b});assert.equal(response.status,503);assert.equal((await row(r.id)).status,'accepted');}
 finally{await owner.query('GRANT INSERT ON rt_provider_events TO radiant_app');}
 await wa.callback(b,sign(b));assert.equal((await row(r.id)).status,'delivered');
});
test('reviewed credential rotation can retry a definitive authentication failure without redirecting the attempt',async()=>{
 const r=await enqueue();fixture.result={type:'failed',reason:'authentication',code:190};await worker.runOnce();
 const rotated={...config,token:'another-isolated-token',digest:'rotated-credential-digest'};
 const next=new WhatsAppService(service,origin,rotated,fixture);await next.check(sessions.admin.raw,sessions.admin.csrf);
 await next.mutation(sessions.admin.raw,sessions.admin.csrf,{action:'retry',id:r.id,operationId:randomUUID()});
 fixture.result={type:'accepted',providerId:'wamid.rotated'};await new WhatsAppWorker(next).runOnce();
 assert.equal((await row(r.id)).status,'accepted');assert.equal((await attempt(r.id)).destination,'+910000000010');assert.equal((await attempt(r.id)).configuration_hash,rotated.digest);
});

test('conflicting failure after Sent is retained without scheduling another provider submission',async()=>{
 const r=await enqueue();await worker.runOnce();const a=await attempt(r.id);
 await callback([statusEvent(a.provider_id!,'sent',a.id)]);
 await callback([statusEvent(a.provider_id!,'failed',a.id,{timestamp:String(Math.floor(Date.now()/1000)-60),errors:[{code:130429}]})]);
 assert.equal((await row(r.id)).status,'sent');assert.equal((await row(r.id)).next_at,null);
 await deny(mutation({action:'retry',id:r.id}),409);await worker.runOnce();assert.equal(fixture.sends.length,1);
 assert.ok((await wa.detail(sessions.admin.raw,r.id)).events.some(e=>e.label==='Provider reported failed'));
});


// B3-04: real command integration in this same disposable database/provider boundary.
const activate=async()=>{service.whatsapp=wa;await owner.query("UPDATE rt_whatsapp_settings SET controller_id=$1,sales_id=$2,routing_activated_at=clock_timestamp(),routing_origin=$3,routing_environment=$4,routing_version=1",[ids.admin,ids.sales,origin,config.environment]);};
const businessRows=async()=> (await owner.query("SELECT * FROM rt_outbound_operations WHERE kind='whatsapp' AND payload ? 'source' ORDER BY created_at,id")).rows as WaRow[];
const eventRows=async(op:string)=> (await businessRows()).filter(r=>r.payload.source!.operationId===op);
const guest=(extra:Record<string,unknown>={})=>({operationId:randomUUID(),identity:'guest',name:'Isolated guest',email:'guest@example.test',mobile:'+910000000050',ventureId:'grove',remarks:'Please discuss INR 987654 privately',sourceRoute:'/#contact',...extra});
const visits=new SiteVisitService(service),booking=new BookingRequestService(service),requests=new RequestWorkspaceService(service),salesWork=new SalesWorkspaceService(service),journey=new JourneyService(service),workspace=new WorkspaceService(service);
const state=()=>service.transaction(db=>journey.state(db));
async function newBooking(funding:'own'|'bank'='own'){
 const c=sessions.customer,browse=await new WebsiteViewService(service).browse('grove'),plotId=browse.plots.find(p=>browse.facts[p.id].bookable)!.id;
 const input={operationId:randomUUID(),ventureId:'grove',plotId,contextToken:(await booking.context(c.raw,'grove',plotId)).contextToken,funding,...(funding==='bank'?{bankId:'hdfc'}:{}),language:'en',sourceRoute:'/#explore'};
 return {input,receipt:await booking.submit(c.raw,c.csrf,input,'business-booking')};
}
test('B3-04 prospective boundary: historical enquiry produces no alerts; a new action on it does; owner activation columns are protected',async()=>{
 const input=guest(),r=await visits.submitGeneral(input,'','preactivation');assert.equal((await businessRows()).length,0);
 await activate();assert.deepEqual(await visits.submitGeneral(input,'','preactivation-retry'),r);assert.equal((await businessRows()).length,0);
 const op=randomUUID();await requests.change(sessions.sales.raw,sessions.sales.csrf,{operationId:op,reference:r.reference,action:'message',language:'en',data:{templateId:'sales-contact'}});
 const rows=await eventRows(op);assert.equal(rows.length,2);assert.deepEqual(new Set(rows.map(r=>r.account_id)),new Set([ids.admin,ids.sales]));assert.equal(rows[0].payload.source!.type,'team_reply');
 await assert.rejects(runtime.query('UPDATE rt_whatsapp_settings SET routing_activated_at=clock_timestamp()'),/permission denied/);
 assert.equal(fixture.sends.length,0);
});
test('B3-04 guest entry points, concurrent retry, visit and booking each create one primary event, safe references and no initial-message duplicate',async()=>{
 await activate();
 for(const sourceRoute of ['/#contact','/#projects/river-oaks-phase-ii','/#explore']){
  const i=guest({sourceRoute}),results=await Promise.all([visits.submitGeneral(i,'',sourceRoute),visits.submitGeneral(i,'',sourceRoute+'-retry')]);assert.deepEqual(results[0],results[1]);const rows=await eventRows(i.operationId);assert.equal(rows.length,2);assert.equal(rows[0].payload.source!.type,'enquiry_received');assert.equal(rows[0].payload.reference,results[0].reference);
 }
 const visit=guest();delete (visit as Record<string,unknown>).identity;const vr=await visits.submit(visit,'','visit');assert.equal((await eventRows(visit.operationId))[0].payload.source!.type,'visit_requested');assert.ok(vr.reference);
 const {input,receipt}=await newBooking();assert.equal((await eventRows(input.operationId)).length,2);assert.equal((await eventRows(input.operationId))[0].payload.source!.type,'booking_request_received');
 assert.deepEqual(await booking.submit(sessions.customer.raw,sessions.customer.csrf,input,'retry-booking'),receipt);assert.equal((await eventRows(input.operationId)).length,2);
 const history=await wa.history(sessions.admin.raw,{module:'sales',event:'booking_request_received',reference:receipt.reference});assert.equal(history.items.length,2);assert.equal(history.items[0].event,'Booking request received');
 assert.doesNotMatch(JSON.stringify(await businessRows()),/987654|guest@example|Isolated guest/);
 assert.ok(history.items.every(r=>r.source?.link===origin+'/portal#sales/'+receipt.reference));
});
test('B3-04 distinct customer messages and SalesLP/AdminLP replies remain separate self-authored events; docs request/upload/review is transactional',async()=>{
 await activate();const {receipt}=await newBooking(),ref=receipt.reference;
 for(const actor of ['customer','customer','sales','admin']){
  const op=randomUUID(),session=sessions[actor];await requests.change(session.raw,session.csrf,{operationId:op,reference:ref,action:'message',language:'en',data:{templateId:actor==='customer'?'customer-update':'sales-contact'}});
  assert.equal((await eventRows(op)).length,2);
 }
 const req={operationId:randomUUID(),reference:ref,action:'request-documents',language:'en',data:{types:['supporting'],instruction:'clear'}};
 await requests.change(sessions.sales.raw,sessions.sales.csrf,req);assert.equal((await eventRows(req.operationId)).length,2);
 const noop={...req,operationId:randomUUID()};await requests.change(sessions.sales.raw,sessions.sales.csrf,noop);assert.equal((await eventRows(noop.operationId)).length,0);
 let doc=(await requests.detail(sessions.customer.raw,ref)).documents.find(d=>d.type==='supporting')!;
 const up={operationId:randomUUID(),reference:ref,action:'upload',language:'en',data:{documentId:doc.id,expectedRevision:doc.revision,filename:'private-INR-987654.pdf',mime:'application/pdf',base64:requestPdf().toString('base64')}};
 await requests.change(sessions.customer.raw,sessions.customer.csrf,up);assert.equal((await eventRows(up.operationId)).length,2);
 doc=(await requests.detail(sessions.customer.raw,ref)).documents.find(d=>d.id===doc.id)!;
 const review={operationId:randomUUID(),reference:ref,action:'review',language:'en',data:{documentId:doc.id,versionId:doc.current!.id,expectedRevision:doc.revision,decision:'Under review'}};
 await requests.change(sessions.sales.raw,sessions.sales.csrf,review);assert.equal((await eventRows(review.operationId)).length,2);
 doc=(await requests.detail(sessions.customer.raw,ref)).documents.find(d=>d.id===doc.id)!;
 const again={...review,operationId:randomUUID(),data:{...review.data,expectedRevision:doc.revision}};await requests.change(sessions.sales.raw,sessions.sales.csrf,again);assert.equal((await eventRows(again.operationId)).length,0);
 assert.doesNotMatch(JSON.stringify(await businessRows()),/987654|private-INR|base64|SITE VISIT NOTE/);
});
test('B3-04 second recipient persistence failure rolls back the business write and first recipient; exact retry completes both',async()=>{
 await activate();const before=await state(),i=guest();
 await owner.query("CREATE FUNCTION fail_second_wa() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.kind='whatsapp' AND NEW.recipient_slot='sales' THEN RAISE EXCEPTION 'isolated recipient fault'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_second_wa BEFORE INSERT ON rt_outbound_operations FOR EACH ROW EXECUTE FUNCTION fail_second_wa()");
 try{await assert.rejects(visits.submitGeneral(i,'','atomic-fault'),/isolated recipient fault/);assert.deepEqual(await state(),before);assert.equal((await eventRows(i.operationId)).length,0);assert.equal((await owner.query('SELECT 1 FROM rt_public_enquiry_requests WHERE id=$1',[i.operationId])).rowCount,0);}
 finally{await owner.query('DROP TRIGGER fail_second_wa ON rt_outbound_operations; DROP FUNCTION fail_second_wa()');}
 await visits.submitGeneral(i,'','atomic-retry');assert.equal((await eventRows(i.operationId)).length,2);
});
test('B3-04 missing or opted-out recipient never suppresses the other; template revision never expands a committed event again',async()=>{
 await activate();await owner.query('UPDATE rt_whatsapp_settings SET sales_id=NULL');
 const i=guest();await visits.submitGeneral(i,'','missing-sales');const first=await eventRows(i.operationId);assert.equal(first.length,2);assert.equal(first.find(r=>r.account_id===null)!.reason,'recipient');assert.equal(first.find(r=>r.account_id===ids.admin)!.status,'queued');
 assert.equal((await wa.history(sessions.admin.raw,{})).items.find(r=>r.recipient==='SalesLP')!.source!.outcome,'Not routed');
 await owner.query('UPDATE rt_whatsapp_settings SET sales_id=$1',[ids.sales]);await owner.query("UPDATE rt_communication_preferences SET permitted=false,source='opt_out' WHERE account_id=$1",[ids.admin]);
 const next=guest();await visits.submitGeneral(next,'','admin-optout');const rows=await eventRows(next.operationId);assert.equal(rows.find(r=>r.account_id===ids.sales)!.status,'queued');assert.equal(rows.find(r=>r.account_id===ids.admin)!.reason,'opt_out');
 fixture.state.templates.business_update!.template!.version='2';await wa.check(sessions.admin.raw,sessions.admin.csrf);
 await visits.submitGeneral(next,'','template-retry');assert.equal((await eventRows(next.operationId)).length,2);
});
test('B3-04 post-activation pause/outage holds durable intent; recovery is bounded, expired held work and unknown outcomes are never replayed',async()=>{
 await activate();await owner.query("UPDATE rt_whatsapp_settings SET paused=true,connection='{}',checked_at=NULL");
 const i=guest();await visits.submitGeneral(i,'','outage');assert.equal((await eventRows(i.operationId)).length,2);assert.equal((await eventRows(i.operationId))[0].status,'held');
 await owner.query('UPDATE rt_whatsapp_settings SET paused=false');fixture.result={type:'unknown',reason:'uncertain'};
 await worker.runOnce();assert.equal(fixture.sends.length,1);await worker.runOnce();assert.equal(fixture.sends.length,2);await worker.runOnce();assert.equal(fixture.sends.length,2);
 const old=guest();await owner.query('UPDATE rt_whatsapp_settings SET paused=true');await visits.submitGeneral(old,'','expiry');
 await owner.query("UPDATE rt_outbound_operations SET created_at=clock_timestamp()-interval '25 hours' WHERE source_event_id=$1",['business:'+old.operationId]);await worker.recover();assert.ok((await eventRows(old.operationId)).every(r=>r.status==='expired'));
});
test('B3-04 contact change holds original destination; deliberate replacement preserves source/freshness without new fan-out',async()=>{
 await activate();const i=guest();await visits.submitGeneral(i,'','change-contact');const first=(await eventRows(i.operationId)).find(r=>r.account_id===ids.admin)!;
 await owner.query('UPDATE rt_accounts SET contact_mobile=$2 WHERE id=$1',[ids.admin,'+910000000011']);await worker.runOnce();assert.equal((await row(first.id)).reason,'changed');
 const changed=await mutation({action:'supersede',id:first.id});const replacement=await row(String(changed.id));assert.equal(replacement.payload.source!.sourceEventId,first.payload.source!.sourceEventId);assert.equal(replacement.payload.destination,'+910000000011');assert.equal(replacement.reason,'consent');
 await visits.submitGeneral(i,'','no-replay');assert.equal((await eventRows(i.operationId)).length,3);assert.equal((await row(first.id)).status,'cancelled');
});
test('B3-04 bank draft preparation is silent; follow-up and closure each produce one primary sales event',async()=>{
 await activate();const {receipt}=await newBooking('bank'),ref=receipt.reference;
 const change=async(action:string,data:Record<string,unknown>)=>{const operationId=randomUUID();await salesWork.change(sessions.sales.raw,sessions.sales.csrf,{operationId,reference:ref,action,language:'en',data:{expectedRevision:(await salesWork.detail(sessions.sales.raw,ref)).revision,...data}});return eventRows(operationId);};
 const follow={channel:'Phone call',outcome:'Contacted',contactAt:new Date(Date.now()-3600000).toISOString(),nextAt:new Date(Date.now()+86400000).toISOString(),noteId:null,mode:'record',supersedes:null};
 assert.equal((await change('follow-up',follow)).length,2);
 assert.equal((await change('close',{outcome:'notProceeding',canonicalReference:null,noteId:null,followupDisposition:'retain'})).length,2);
 assert.equal(fixture.sends.length,0);
});

test('B3-04 staff Sales visits, unchanged saves, inventory and business settings use authoritative workspace handlers',async()=>{
 await activate();const {receipt}=await newBooking(),ref=receipt.reference;
 const action=async(command:string,fields:Record<string,unknown>,extra:Record<string,unknown>={})=>{
  const s=await workspace.read(sessions.admin.raw,'sales'),e=s.sales.enquiries.find(e=>e.reference===ref)!,operationId=randomUUID();
  const request={requestId:'REQ-DEMO-'+operationId,generation:s.generation,actorId:ids.admin,contextEpoch:s.workspace.context.epoch,action:command,enquiryId:e.id,expectedRevision:e.revision,fields,...extra};
  const out=await workspace.salesChange(sessions.admin.raw,sessions.admin.csrf,{operationId,request});assert.ok((out.result as {ok:boolean}).ok,JSON.stringify(out.result));return {rows:await eventRows(operationId),state:await state()};
 };
 const planned=await action('visit-plan',{scheduledAt:new Date(Date.now()+86400000).toISOString(),location:'Test meeting point',instructions:'Call us'});assert.equal(planned.rows.length,2);
 let visit=planned.state.sales.visits.find(v=>v.enquiryId===ref)!;
 assert.equal((await action('visit-reschedule',{scheduledAt:visit.scheduledAt,location:visit.location,instructions:visit.instructions},{childId:visit.id,expectedChildRevision:visit.revision})).rows.length,0);
 const rescheduled=await action('visit-reschedule',{scheduledAt:new Date(Date.now()+172800000).toISOString()},{childId:visit.id,expectedChildRevision:visit.revision});assert.equal(rescheduled.rows.length,2);visit=rescheduled.state.sales.visits.find(v=>v.id===visit.id)!;
 assert.equal((await action('visit-cancel',{reason:'Customer requested another day'},{childId:visit.id,expectedChildRevision:visit.revision})).rows.length,2);
 let s=await workspace.read(sessions.admin.raw,'workspace'),p=s.catalog.plots.find(p=>p.id==='RO-012')!;
 const op=randomUUID(),req={requestId:'REQ-DEMO-'+op,generation:s.generation,actorId:ids.admin,contextEpoch:s.workspace.context.epoch,entity:'plot',entityId:p.id,expectedRevision:p.revision??0,changes:{premium:p.premium+100},reason:'Isolated update INR 987654'};
 const out=await workspace.change(sessions.admin.raw,sessions.admin.csrf,{operationId:op,module:'workspace',action:'inventory',request:req});assert.ok((out.result as {ok:boolean}).ok,JSON.stringify(out.result));assert.equal((await eventRows(op)).length,1);assert.equal((await eventRows(op))[0].account_id,ids.admin);
 s=await workspace.read(sessions.admin.raw,'workspace');p=s.catalog.plots.find(x=>x.id===p.id)!;const noop=randomUUID();await workspace.change(sessions.admin.raw,sessions.admin.csrf,{operationId:noop,module:'workspace',action:'inventory',request:{...req,requestId:'REQ-DEMO-'+noop,expectedRevision:p.revision,changes:{premium:p.premium}}});assert.equal((await eventRows(noop)).length,0);
 s=await workspace.read(sessions.admin.raw,'administration');const change=randomUUID(),settings={operationId:'REQ-DEMO-'+change,generation:s.generation,actorId:ids.admin,action:'settings',targetId:'contacts',expectedRevision:s.contactSettings!.revision,values:{supportEmail:'review@example.test',supportPhone:'+91 00000 00000',officeHoursText:'Review hours'}};
 assert.ok((await workspace.change(sessions.admin.raw,sessions.admin.csrf,{operationId:change,module:'administration',action:'administration',request:settings})).result);assert.equal((await eventRows(change)).length,1);
 assert.doesNotMatch(JSON.stringify(await businessRows()),/987654|review@example|Call us/);
});
test('B3-04 actual bank authorisation/send and verified status transitions route once; WhatsApp callbacks never recurse',async()=>{
 await activate();const bank=new LocalOutboundFixture('bank');service.outbound.bank=bank;const integration=new RequestIntegrationService(service),bankWorker=new OutboundWorker(service);
 try{
  const {receipt}=await newBooking('bank'),ref=receipt.reference,prep=randomUUID();
  await salesWork.change(sessions.sales.raw,sessions.sales.csrf,{operationId:prep,reference:ref,action:'prepare-bank',language:'en',data:{expectedRevision:(await salesWork.detail(sessions.sales.raw,ref)).revision,versions:[]}});assert.equal((await eventRows(prep)).length,0);
  const command=async(action:string,as:string,data:Record<string,unknown>)=>{const op=randomUUID(),session=sessions[as];await integration.change(session.raw,session.csrf,{operationId:op,reference:ref,action,language:'en',data:{expectedRevision:(await integration.detail(session.raw,ref)).revision,...data}});return op;};
  let d=await integration.detail(sessions.customer.raw,ref);const auth=await command('authorise','customer',{scope:d.bank!.scope});assert.equal((await eventRows(auth)).length,2);
  d=await integration.detail(sessions.sales.raw,ref);const sent=await command('send-bank','sales',{scope:d.bank!.scope});assert.equal((await eventRows(sent)).length,2);assert.equal(bank.calls.length,0);
  await bankWorker.runOnce();assert.equal(bank.calls.length,1);assert.equal((await businessRows()).filter(r=>r.payload.source!.type==='bank_accepted').length,2);
  const submitted=(await owner.query('SELECT * FROM rt_outbound_operations WHERE id=$1',[sent])).rows[0];
  const e={eventKey:'bank-real-transition',providerId:submitted.provider_id,occurredAt:new Date().toISOString(),status:'failed' as const,sequence:1,privateEvidence:{amount:'INR 987654',customer:'private@example.test'}};
  await bankWorker.receive(bank,e);let rows=await businessRows();assert.equal(rows.filter(r=>r.payload.source!.type==='bank_status').length,2);
  await bankWorker.receive(bank,e);await bankWorker.receive(bank,{...e,eventKey:'same-state-different-callback',sequence:2});assert.equal((await businessRows()).length,rows.length);
  await worker.runOnce();const delivered=(await businessRows()).find(r=>r.attempt_count>0)!;const a=await attempt(delivered.id);await callback([statusEvent(a.provider_id!,'delivered',a.id)]);assert.equal((await businessRows()).length,rows.length);
  rows=await businessRows();assert.doesNotMatch(JSON.stringify(rows),/987654|private@example/);
 }finally{delete service.outbound.bank;}
});

test('B3-04 DocsLP and SupportLP booking-related work goes to both; FinanceLP master plan changes go only to AdminLP',async()=>{
 await activate();const previous=await state(),prepared=JSON.parse(JSON.stringify(bookFixture()).replace(/2030-\d{2}-\d{2}/g,d=>new Date(Date.parse(d)+Date.parse(new Date(Date.now()-86400000).toISOString().slice(0,10))-Date.parse('2030-01-10')).toISOString().slice(0,10))) as ReturnType<typeof bookFixture>;const purchase=prepared.purchases[0],doc=prepared.documents.cases[0];
 let docState=setDemoMode(prepared,'customer');const submitted=applyDocument(docState,{requestId:'REQ-DEMO-'+randomUUID(),generation:docState.generation,actorId:docState.profileId,contextEpoch:docState.workspace.context.epoch,action:'submit',caseId:doc.id,expectedRevision:doc.revision,fields:{itemId:'grove-customer',sampleAssetId:'sample-customer-a'}},new Date().toISOString());assert.ok(submitted.result.ok,JSON.stringify(submitted.result));docState=submitted.state;
 const category=docState.support!.categories[0],supportInput=supportIntent(docState,'request-create',{bookingId:purchase.id,categoryId:category.id},{categoryRevision:category.revision},{subject:'Isolated question',description:'Please discuss INR 987654 privately.'}),support=applySupport(docState,supportInput,new Date().toISOString());assert.ok(support.result.ok,JSON.stringify(support.result));const ticketId=support.result.value.requestId!;
 await owner.query('INSERT INTO rt_demo_journey(id,state) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET state=EXCLUDED.state',[JSON.stringify(support.state)]);
 try{
  for(const role of ['documentation','support']){
   const account=randomUUID();await owner.query('INSERT INTO rt_accounts(id,login,password_hash,role,name,contact_mobile) VALUES($1,$2,$3,$2,$2,$4)',[account,role,await passwordHash(randomBytes(24).toString('hex')),'+910000000020']);
   const raw=await service.transaction(db=>service.session(db,account));sessions[role]={raw,csrf:(await service.me(raw)).csrf};
  }
  let s=await workspace.read(sessions.documentation.raw,'documents'),op=randomUUID();const c=s.documents.cases.find(c=>c.id===doc.id)!;
  const result=await workspace.change(sessions.documentation.raw,sessions.documentation.csrf,{operationId:op,module:'documents',action:'documents',request:{requestId:'REQ-DEMO-'+op,generation:s.generation,actorId:(await service.me(sessions.documentation.raw)).id,contextEpoch:s.workspace.context.epoch,action:'review',caseId:c.id,expectedRevision:c.revision,fields:{itemId:'grove-customer',submissionId:c.currentSubmissions['grove-customer'],decision:'Accepted for demo',correction:'',internalNote:'Private INR 987654 review'}}});
  assert.ok((result.result as {ok:boolean}).ok,JSON.stringify(result.result));assert.equal((await eventRows(op)).length,2);assert.equal((await eventRows(op))[0].payload.source!.type,'document_reviewed');
  s=await workspace.read(sessions.support.raw,'support');readState(JSON.stringify(await state()));op=randomUUID();
  const supportResult=await workspace.change(sessions.support.raw,sessions.support.csrf,{operationId:op,module:'support',action:'support',request:{operationId:'REQ-DEMO-'+op,generation:s.generation,actorId:(await service.me(sessions.support.raw)).id,role:'support',contextEpoch:s.workspace.context.epoch,action:'note',target:{bookingId:purchase.id,requestId:ticketId},expected:{},fields:{body:'Internal INR 987654 note'}}});
  assert.ok((supportResult.result as {ok:boolean}).ok,JSON.stringify(supportResult.result));assert.equal((await eventRows(op)).length,2);assert.equal((await eventRows(op))[0].payload.source!.type,'sales_support');
  s=await workspace.read(sessions.finance.raw,'finance');op=randomUUID();const def=s.finance.defaults.find(d=>d.ventureId==='grove')!;
  const fin=await workspace.change(sessions.finance.raw,sessions.finance.csrf,{operationId:op,module:'finance',action:'finance',request:{requestId:'REQ-DEMO-'+op,generation:s.generation,actorId:ids.finance,contextEpoch:s.workspace.context.epoch,action:'activate',familyId:'plan-whatsapp-fixture',expectedFamilyRevision:null,expectedDefaults:{grove:def.revision},defaults:{grove:'plan-whatsapp-fixture'},changes:{name:'Isolated plan',description:'Fixture only',ventureIds:['grove'],rows:[{id:'completion',name:'Completion',basisPoints:10000,days:30}]}}});
  assert.ok((fin.result as {ok:boolean}).ok,JSON.stringify(fin.result));assert.equal((await eventRows(op)).length,1);assert.equal((await eventRows(op))[0].account_id,ids.admin);
  assert.doesNotMatch(JSON.stringify(await businessRows()),/987654|Internal|Private/);
 }finally{await owner.query('UPDATE rt_demo_journey SET state=$1 WHERE id=1',[JSON.stringify(previous)]);}
});
test('B3-04 chatbot and campaign acquisition are metadata on one enquiry event; Palm Springs uses the same routing',async()=>{
 await activate();const i=guest({requestVersion:2,identity:'guest',callingCode:'+91',language:'en',chatbot:{intent:'question',topicId:null},remarks:'Please explain available options.'});
 await visits.submitGeneral(i,'','chatbot');assert.equal((await eventRows(i.operationId)).length,2);assert.equal((await eventRows(i.operationId))[0].payload.source!.acquisition,'chatbot');
 const s=await state();s.catalog.ventures.push({id:'palm-springs',name:'Palm Springs',location:'Bhogapuram',region:'Andhra Pradesh',kind:'real',inventoryMode:'reference-only',prefix:'PS',rate:0,held:[],booked:[],sold:[],restricted:[]});
 for(const c of s.catalog.marketing!.campaigns)c.status='Paused';
 s.catalog.marketing!.campaigns.push({id:'CAM-WA-FIXTURE',revision:0,title:'Selected plot campaign',message:'Discuss current options.',ventureId:'grove',targetPlotIds:['RO-012'],discountBasisPoints:100,status:'Active',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});
 await owner.query('UPDATE rt_demo_journey SET state=$1 WHERE id=1',[JSON.stringify(s)]);
 const palm=guest({ventureId:'palm-springs',sourceRoute:'/#projects/palm-springs'});await visits.submitGeneral(palm,'','palm');assert.equal((await eventRows(palm.operationId))[0].payload.source!.ventureId,'palm-springs');
 const campaign=guest({campaignId:'CAM-WA-FIXTURE',plotId:'RO-012'});await visits.submitGeneral(campaign,'','campaign');assert.equal((await eventRows(campaign.operationId)).length,2);assert.equal((await eventRows(campaign.operationId))[0].payload.source!.acquisition,'campaign');
});
