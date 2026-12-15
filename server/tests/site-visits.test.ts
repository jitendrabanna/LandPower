import {publicText} from '../../src/domain/publicLocale.ts';
import {RequestWorkspaceService} from '../request-workspace.ts';
import type {HeaderLocale} from '../../src/domain/headerLocale.ts';
import {WebsiteViewService,websiteBrowse} from '../website-views.ts';
import { CampaignPromotionService } from '../campaign-promotion.ts';
import { before,after,test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes,randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import { DatabaseService } from '../service.ts';
import { SiteVisitService } from '../site-visits.ts';
import { WorkspaceService } from '../workspace.ts';
import { JourneyService } from '../journey.ts';
import { ApiError,passwordHash,protection } from '../security.ts';
import { grantRuntime } from '../permissions.ts';
import { readState } from '../../src/persistence/demoStorage.ts';
import { businessDate } from '../../src/domain/salesTime.ts';
import { FixtureVerification,registeredCustomer } from './verification-fixture.ts';
import { application } from '../http.ts';

const name='radiant_sitevisit_test_'+randomBytes(8).toString('hex');
const manager=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL});
const ownerURL=new URL(process.env.MIGRATION_DATABASE_URL!),runtimeURL=new URL(process.env.DATABASE_URL!);ownerURL.pathname=runtimeURL.pathname='/'+name;
const owner=new Pool({connectionString:ownerURL.toString()}),runtime=new Pool({connectionString:runtimeURL.toString()});
const secrets=protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex'));
const service=new DatabaseService(runtime,secrets,new FixtureVerification()),visits=new SiteVisitService(service),workspace=new WorkspaceService(service),journey=new JourneyService(service);
const password=randomBytes(24).toString('base64url');let sales='',admin='',customer='',marketing='',csrf='',base='';
const server=application(service,'http://site-visit.test',false);
function input<T extends object>(extra:T={} as T){const base={operationId:randomUUID(),name:'Isolated Visit Test',mobile:'+974 5555 0101',email:'',ventureId:'grove'};return {...base,...extra} as Omit<typeof base,keyof T>&T;}
const denied=(p:Promise<unknown>,status:number)=>assert.rejects(p,e=>e instanceof ApiError&&e.status===status);
const state=()=>service.transaction(db=>journey.state(db));
const unrelated=(s:Awaited<ReturnType<typeof state>>)=>{const c=structuredClone(s);delete (c as Partial<typeof c>).sales;delete (c as Partial<typeof c>).revision;return c;};


before(async()=>{
  assert.match(name,/^radiant_sitevisit_test_[a-f0-9]{16}$/);await manager.query(`CREATE DATABASE "${name}"`);
  for(const file of ['schema.sql','phase2.sql','customer-verification.sql','site-visits.sql','simplified-signup.sql','account-access.sql','admin-users.sql','gallery-capacity.sql','public-translations.sql','account-contacts.sql','bot-protection.sql','request-workspace.sql','sales-workspace.sql','request-integrations.sql','whatsapp.sql','whatsapp-routing.sql','website-appearance.sql','customer-access.sql'])await owner.query(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
  await owner.query('UPDATE rt_website_settings SET customer_login_enabled=true WHERE id=1');
  const db=await owner.connect();try{await grantRuntime(db);}finally{db.release();}
  for(const role of ['admin','sales','marketing'])await owner.query('INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,$2,$3,$4,$5)',[randomUUID(),role,await passwordHash(password),role,'Isolated Visit '+role]);
  sales=await service.signIn({login:'sales',password},'sales');admin=await service.signIn({login:'admin',password},'admin');marketing=await service.signIn({login:'marketing',password},'marketing');csrf=(await service.me(sales)).csrf;
  customer=await registeredCustomer(service,{customer:{name:'Isolated Visit Owner',email:'visit-owner@example.test',mobile:'+91 00000 00000',aadhaar:'200000000046',pan:''},password,acknowledge:true},'owner');
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+(server.address() as {port:number}).port;
});
after(async()=>{await new Promise<void>(resolve=>server.close(()=>resolve()));await runtime.end();await owner.end();assert.match(name,/^radiant_sitevisit_test_[a-f0-9]{16}$/);await manager.query(`DROP DATABASE "${name}"`);await manager.end();});
test('public options are side-effect free and expose current venture display fields only',async()=>{
  const before=await state(),options=await visits.options();assert.deepEqual(Object.keys(options).sort(),['today','ventures']);assert.equal(options.today,businessDate());assert.deepEqual(options.ventures.map(v=>v.id),['grove']);assert.deepEqual(await state(),before);assert.equal((await owner.query('SELECT count(*) FROM rt_demo_journey')).rows[0].count,'0');
});
test('minimum guest request persists in canonical Sales with nullable identity, exact venture and narrow receipt',async()=>{
 await denied(visits.submit(input({ventureId:'meadows'}),'','fictional-venture'),400);
  const before=await state(),accounts=(await owner.query('SELECT count(*) FROM rt_accounts')).rows[0].count;
  const request=input(),receipt=await visits.submit(request,'','minimum');assert.deepEqual(Object.keys(receipt),['reference']);assert.match(receipt.reference,/^ENQ-\d+$/);
  const s=await state(),e=s.sales.enquiries.find(e=>e.id===receipt.reference)!;
  assert.equal(e.customerId,null);assert.equal(e.ventureId,'grove');assert.equal(e.source.channel,'Website Site Visit');assert.equal(e.contact.email,'');assert.equal(e.contact.mobile,'+97455550101');assert.equal(e.progress,'New');assert.equal(e.siteVisitRequest?.queue,'Unassigned Sales');assert.equal(e.events.length,1);assert.equal(e.source.campaign,null);
  assert.deepEqual(unrelated(s),unrelated(before));assert.deepEqual(s.sales.visits,before.sales.visits);assert.deepEqual(s.sales.quotations,before.sales.quotations);assert.equal((await owner.query('SELECT count(*) FROM rt_accounts')).rows[0].count,accounts);assert.doesNotThrow(()=>readState(JSON.stringify(s)));
  assert.deepEqual(await visits.submit(request,'','minimum'),receipt);
});
test('preferences, multiline remarks and manual context persist; unsafe route queries are removed',async()=>{
  const preferredDate=businessDate(new Date(Date.now()+86400000*7).toISOString());
  const r=await visits.submit(input({ventureId:'grove',preferredDate,preferredTime:'Afternoon',remarks:'Isolated test requirements\nPlease discuss plot choices.',country:'Qatar',region:'Doha',device:'mobile',browser:'Test Browser',os:'Test OS',sessionReference:randomUUID(),sourceRoute:'/portal?token=SECRET',email:'TEST@EXAMPLE.TEST'}),'','context');
  const e=(await workspace.salesInbox(sales)).enquiries.find(e=>e.id===r.reference)!;
  assert.equal(e.ventureId,'grove');assert.equal(e.siteVisitRequest?.preferredDate,preferredDate);assert.equal(e.siteVisitRequest?.preferredTime,'Afternoon');assert.equal(e.siteVisitRequest?.locationSource,'manual');assert.equal(e.siteVisitRequest?.sourceRoute,'/portal');assert.equal(e.contact.email,'test@example.test');assert.match(e.messages[0].text,/\n/);const saved=await state();assert.doesNotThrow(()=>readState(JSON.stringify(saved)));
});
test('simultaneous and lost-response retries create exactly one enquiry; changed key content is rejected',async()=>{
  const request=input(),before=(await state()).sales.enquiries.length;
  const [a,b]=await Promise.all([visits.submit(request,'','race'),visits.submit(request,'','race')]);assert.deepEqual(a,b);assert.equal((await state()).sales.enquiries.length,before+1);
  await denied(visits.submit({...request,name:'Different'},'','race'),409);
  assert.equal((await state()).sales.enquiries.length,before+1);
  const genuine=await visits.submit({...request,operationId:randomUUID()},'','race');assert.notEqual(genuine.reference,a.reference);
});
test('fresh service/connection and a different Sales login read the same durable enquiry',async()=>{
  const receipt=await visits.submit(input(),'','restart');const pool=new Pool({connectionString:runtimeURL.toString()});
  try{const restarted=new DatabaseService(pool,secrets,new FixtureVerification()),freshSession=await restarted.signIn({login:'sales',password},'different-browser');const inbox=await new WorkspaceService(restarted).salesInbox(freshSession);assert.ok(inbox.enquiries.some(e=>e.id===receipt.reference));assert.equal('purchases' in inbox,false);assert.equal('documents' in inbox,false);assert.equal('profiles' in inbox,false);assert.equal('operations' in inbox,false);}finally{await pool.end();}
});
test('guest, customer and Marketing cannot read or mutate the Sales inbox; missing CSRF is denied',async()=>{
  for(const session of ['',customer,marketing])await denied(workspace.salesInbox(session),session?403:401);
  const inbox=await workspace.salesInbox(sales),e=inbox.enquiries[0];const id=randomUUID(),body={operationId:id,request:{requestId:'REQ-DEMO-'+id,generation:inbox.generation,actorId:inbox.actorId,contextEpoch:inbox.contextEpoch,action:'follow-up',enquiryId:e.id,expectedRevision:e.revision,fields:{note:'Private follow-up',nextAction:'Call',followUpDate:''}}};
  await denied(workspace.salesChange(sales,'wrong',body),403);await denied(workspace.read(sales,'documents'),403);
  const saved=await workspace.salesChange(sales,csrf,body);assert.equal((saved.result as {ok:boolean}).ok,true);assert.deepEqual(Object.keys(saved),['result']);assert.deepEqual(await workspace.salesChange(sales,csrf,body),saved);
  const stored=await state();assert.doesNotThrow(()=>readState(JSON.stringify(stored)));assert.equal(stored.sales.enquiries.find(v=>v.id===e.id)!.notes.at(-1)?.text,'Private follow-up');
  assert.ok((await workspace.read(admin,'sales')).sales.enquiries.some(v=>v.id===e.id));
});
test('session customer association never guesses ownership from contact; no preferences create an appointment',async()=>{
  const receipt=await visits.submit(input({name:'Different Contact',email:'unverified@example.test',ventureId:'grove'}),customer,'association');
  const ownerId=(await service.me(customer)).customer.id,e=(await state()).sales.enquiries.find(e=>e.id===receipt.reference)!;
  assert.equal(e.customerId,'customer-'+ownerId);const own=await journey.account(customer);assert.ok(own.enquiries.some(e=>e.id===receipt.reference));assert.doesNotMatch(JSON.stringify(own.enquiries),/sessionReference|locationSource|queue|Private follow-up/);
  const guest=await visits.submit(input({email:'visit-owner@example.test'}),'','association');assert.equal((await state()).sales.enquiries.find(e=>e.id===guest.reference)?.customerId,null);assert.equal((await state()).sales.visits.length,0);
});
test('invalid/protected payloads, past dates and unknown campaigns create no records',async()=>{
  const before=await state();
  for(const extra of [{name:'  '},{email:'bad'},{mobile:'5555'},{ventureId:'missing'},{status:'Converted'},{customerId:'aarav'},{assignment:'sales-team'},{createdAt:'2020-01-01'},{preferredDate:'2020-01-01'},{preferredDate:'2027-02-30'},{preferredTime:'Evening'},{campaignId:'missing'},{remarks:'<script>test</script>'},{name:'A\u0000B'}])await denied(visits.submit(input(extra),'','invalid'),400);
  assert.deepEqual(await state(),before);
});
test('actual persistence failure rolls back enquiry and receipt; exact retry can then succeed',async()=>{
  const before=await state(),request=input();
  await owner.query("CREATE FUNCTION fail_visit_fixture() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated persistence failure'; END $$; CREATE TRIGGER fail_visit BEFORE INSERT ON rt_site_visit_requests FOR EACH ROW EXECUTE FUNCTION fail_visit_fixture()");
  try{await assert.rejects(visits.submit(request,'','failure'));assert.deepEqual(await state(),before);assert.equal((await owner.query('SELECT count(*) FROM rt_site_visit_requests WHERE id=$1',[request.operationId])).rows[0].count,'0');}finally{await owner.query('DROP TRIGGER fail_visit ON rt_site_visit_requests; DROP FUNCTION fail_visit_fixture()');}
  const receipt=await visits.submit(request,'','failure');assert.deepEqual(await visits.submit(request,'','failure'),receipt);
});
test('HTTP enforces origin/JSON boundaries, receipt-only POST and no guest enquiry reads',async()=>{
  const request=input();const post=(headers:Record<string,string>,body=request)=>fetch(base+'/api/site-visits',{method:'POST',headers,body:JSON.stringify(body)});
  assert.equal((await post({'Content-Type':'application/json',Origin:'https://untrusted.test'})).status,403);
  assert.equal((await post({'Content-Type':'text/plain',Origin:'http://site-visit.test'})).status,415);
  assert.equal((await fetch(base+'/api/site-visits')).status,404);assert.equal((await fetch(base+'/api/sales/enquiries')).status,401);
  const out=await post({'Content-Type':'application/json',Origin:'http://site-visit.test'});assert.equal(out.status,200);assert.deepEqual(Object.keys(await out.json()),['reference']);
});

// Enhancement 02: the same isolated database, canonical campaigns and visit workflow.
const modern=<T extends object>(extra:T={} as T)=>input({requestVersion:2,identity:'guest',callingCode:'+974',language:'en',remarks:'',visitMode:'self',preferredDate:'',preferredTime:'Any time',...extra});

test('I2-14 four approved message languages and Unicode contact facts survive HTTP, database, Sales, and exact retry',async()=>{
 const before=await state();
 for(const [language,name]of [['en','Fictional Locale Customer'],['te','పరీక్ష కస్టమర్'],['hi','परीक्षण ग्राहक'],['or','ପରୀକ୍ଷା ଗ୍ରାହକ']]){const question='Please contact me to discuss project documents.';
  const b=modern({name:name+'\u200d',language,remarks:question,visitMode:'pickup',pickup:{address:'12 '+name+' పరీక్ష వీధి',position:{latitude:0,longitude:0,accuracy:8,capturedAt:new Date().toISOString()}},preferredDate:'2027-01-01',preferredTime:'Afternoon'});
  const send=()=>fetch(base+'/api/site-visits',{method:'POST',headers:{Origin:'http://site-visit.test','Content-Type':'application/json'},body:JSON.stringify(b)});
  const response=await send();assert.equal(response.status,200);const result=await response.json()as {reference:string};assert.deepEqual(await (await send()).json(),result);
  const e=(await workspace.salesInbox(sales)).enquiries.find(e=>e.id===result.reference)!;assert.equal(e.contact.name,b.name);assert.equal(e.messages[0].text,publicText(language as HeaderLocale,question));assert.equal((await new RequestWorkspaceService(service).messages(sales,result.reference)).items[0].body,publicText(language as HeaderLocale,question));assert.equal(e.siteVisitRequest?.language,language);assert.equal(e.siteVisitRequest?.preferredDate,'2027-01-01');assert.deepEqual(e.siteVisitRequest?.pickup?.position,b.pickup.position);
  await denied(visits.submit({...b,language:language==='en'?'te':'en'},'','i207-changed-language'),409);
 }
 const saved=await state();assert.equal(saved.sales.enquiries.length,before.sales.enquiries.length+4);assert.deepEqual(unrelated(saved),unrelated(before));assert.deepEqual(saved.sales.visits,before.sales.visits);
 const invalid=await fetch(base+'/api/site-visits',{method:'POST',headers:{Origin:'http://site-visit.test','Content-Type':'application/json'},body:JSON.stringify(modern({name:''}))});assert.equal(invalid.status,400);assert.deepEqual(await invalid.json(),{message:'Enter your full name as plain text (up to 80 characters).',code:'name',field:'name'});
});

function chat<T extends object>(extra:T={} as T){const base=input({requestVersion:2,identity:'guest',callingCode:'+974',language:'te',ventureId:null,remarks:'Which documents can I review?',sourceRoute:'/#home',chatbot:{intent:'question',topicId:null}});return {...base,...extra} as Omit<typeof base,keyof T>&T;}
test('I2-06 minimal published choices and FAQ source reads are side-effect free and private-data free',async()=>{
 const before=await state(),choices=await visits.choices();assert.deepEqual(choices.ventures.map(v=>v.id),['grove']);
 for(const v of choices.ventures)assert.deepEqual(Object.keys(v).sort(),['href','id','kind','name']);
 const response=await fetch(base+'/api/public/venture-choices');assert.equal(response.status,200);assert.deepEqual(await response.json(),choices);assert.equal((await fetch(base+'/api/public/venture-choices?private=true')).status,400);
 assert.deepEqual(await state(),before);
});
test('I2-06 Others, topic and callback become one canonical enquiry each with truthful intent, optional email and retained context',async()=>{
 const before=await state();
 for(const extra of [{},{ventureId:'grove',plotId:'RO-053',chatbot:{intent:'topic',topicId:'FAQ-09'},remarks:'Please share the phase-specific document details.'},{remarks:'',chatbot:{intent:'callback',topicId:'FAQ-10'}}]){
  const b=chat(extra),r=await visits.submitGeneral(b,'','i206-intents'),e=(await workspace.salesInbox(sales)).enquiries.find(e=>e.id===r.reference)!;
  assert.equal(e.source.channel,'Website chatbot');assert.deepEqual(e.publicEnquiry?.chatbot,b.chatbot);assert.equal(e.publicEnquiry?.language,'te');assert.equal(e.contact.email,'');assert.equal(e.contact.mobile,'+97455550101');assert.equal(e.progress,'New');assert.equal(e.customerId,null);assert.equal(e.siteVisitRequest,undefined);
  assert.equal(e.messages[0].text,b.remarks||'Callback requested. Please call me about my enquiry.');assert.deepEqual(await visits.submitGeneral(b,'','i206-intents'),r);
 }
 const saved=await state();assert.doesNotThrow(()=>readState(JSON.stringify(saved)));assert.equal(saved.sales.enquiries.length,before.sales.enquiries.length+3);assert.deepEqual(unrelated(saved),unrelated(before));assert.deepEqual(saved.sales.visits,before.sales.visits);assert.deepEqual(saved.sales.quotations,before.sales.quotations);
});
test('I2-06 intent-specific validation rejects forged topics, empty Others and markup without writing',async()=>{
 const before=await state();for(const extra of [{remarks:' ',requireQuestion:false},{chatbot:null},{chatbot:{intent:'callback',topicId:'FAQ-01'}},{chatbot:{intent:'topic',topicId:'FAQ-99'}},{chatbot:{intent:'question',topicId:null,permissions:['sales']}},{remarks:'<img src=x onerror=alert(1)>'},{ventureId:'meadows',plotId:'RO-053'},{ventureId:null,plotId:'RO-053'}])await denied(visits.submitGeneral(chat(extra),'','i206-invalid'),400);
 assert.deepEqual(await state(),before);
});
test('I2-06 concurrent send and lost acknowledgement preserve one result; changed topic/context/intent/language cannot replay',async()=>{
 const before=(await state()).sales.enquiries.length,b=chat(),[a,c]=await Promise.all([visits.submitGeneral(b,'','i206-replay'),visits.submitGeneral(b,'','i206-replay')]);assert.deepEqual(a,c);assert.deepEqual(await visits.submitGeneral(b,'','i206-replay'),a);
 for(const extra of [{language:'en'},{ventureId:'grove'},{chatbot:{intent:'callback',topicId:'FAQ-10'}},{chatbot:{intent:'topic',topicId:'FAQ-09'}},{remarks:'Changed'}])await denied(visits.submitGeneral({...b,...extra},'','i206-replay'),409);
 assert.equal((await state()).sales.enquiries.length,before+1);
});
test('I2-06 failed durable receipt write rolls back canonical enquiry; original retry recovers exactly once',async()=>{
 const before=await state(),b=chat();await owner.query("CREATE FUNCTION fail_chat_fixture() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated chat failure'; END $$; CREATE TRIGGER fail_chat BEFORE INSERT ON rt_public_enquiry_requests FOR EACH ROW EXECUTE FUNCTION fail_chat_fixture()");
 try{await assert.rejects(visits.submitGeneral(b,'','i206-failure'));assert.deepEqual(await state(),before);}finally{await owner.query('DROP TRIGGER fail_chat ON rt_public_enquiry_requests; DROP FUNCTION fail_chat_fixture()');}
 const a=await visits.submitGeneral(b,'','i206-failure');assert.deepEqual(await visits.submitGeneral(b,'','i206-failure'),a);assert.equal((await state()).sales.enquiries.length,before.sales.enquiries.length+1);
});
test('I2-06 new authorised Sales session sees persisted chatbot question and private fields stay denied publicly',async()=>{
 const b=chat({ventureId:'grove',plotId:'RO-053',remarks:'Fictional review: family & documents\nPlease discuss Phase-II.'}),r=await visits.submitGeneral(b,'','i206-session');
 const fresh=await service.signIn({login:'sales',password},'i206-new-session'),e=(await workspace.salesInbox(fresh)).enquiries.find(e=>e.id===r.reference)!;assert.equal(e.messages[0].text,b.remarks);assert.equal(e.plotId,'RO-053');assert.equal(e.publicEnquiry?.sourceRoute,'/#home');
 for(const session of ['',customer,marketing])await denied(workspace.salesInbox(session),session?403:401);
 assert.equal((await fetch(base+'/api/enquiries/'+r.reference)).status,404);assert.equal((await fetch(base+'/api/sales/enquiries')).status,401);
});
test('I2-06 selected-customer request ownership and replay never follow guessed contact details',async()=>{
 const before=await service.me(customer),b=chat({identity:'customer',name:'Fictional Contact Override'}),r=await visits.submitGeneral(b,customer,'i206-own');
 assert.equal((await state()).sales.enquiries.find(e=>e.id===r.reference)?.customerId,'customer-'+before.customer.id);assert.deepEqual((await service.me(customer)).customer,before.customer);await denied(visits.submitGeneral(b,'','i206-own'),401);
 await denied(visits.submitGeneral({...b,identity:'guest'},'','i206-own'),409);
});
test('I2-06 visit and pickup handoffs keep the existing visit workflow and origin topic, without scheduling a visit',async()=>{
 const before=await state();for(const pickup of [false,true]){const b=modern({chatbot:{intent:pickup?'pickup':'site-visit',topicId:pickup?'FAQ-08':'FAQ-07'},...(pickup?{visitMode:'pickup',pickup:{address:'Fictional Library west entrance'}}:{})}),r=await visits.submit(b,'','i206-handoff'),e=(await workspace.salesInbox(sales)).enquiries.find(e=>e.id===r.reference)!;assert.equal(e.source.channel,'Website Site Visit');assert.deepEqual(e.siteVisitRequest?.chatbot,b.chatbot);assert.deepEqual(await visits.submit(b,'','i206-handoff'),r);}
 const saved=await state();assert.doesNotThrow(()=>readState(JSON.stringify(saved)));assert.deepEqual(saved.sales.visits,before.sales.visits);assert.deepEqual(unrelated(saved),unrelated(before));
});
test('I2-05 pickup address/link/position/all and self-arrival persist once in existing Sales; no business effects',async()=>{
  const before=await state(),p={latitude:0,longitude:0,accuracy:12,capturedAt:new Date().toISOString()};
  for(const pickup of [undefined,{address:'Fictional Library, west entrance'},{mapsUrl:'https://maps.app.goo.gl/Example123'},{position:p},{address:'Fictional Library, west entrance',mapsUrl:'https://www.google.com/maps/search/?api=1&query=0%2C0',position:p}]){
    const body=modern(pickup?{visitMode:'pickup',pickup}:{}),r=await visits.submit(body,'','i205-methods');
    const saved=(await workspace.salesInbox(sales)).enquiries.find(e=>e.id===r.reference)!;
    assert.equal(saved.siteVisitRequest?.timeZone,'Asia/Kolkata');assert.equal(saved.siteVisitRequest?.language,'en');assert.equal(saved.siteVisitRequest?.callingCode,'+974');assert.equal(saved.siteVisitRequest?.visitMode,pickup?'pickup':'self');assert.equal(saved.siteVisitRequest?.pickup===null,!pickup);assert.deepEqual(await visits.submit(body,'','i205-methods'),r);
    const persisted=await state();assert.doesNotThrow(()=>readState(JSON.stringify(persisted)));
  }
  const after=await state();assert.deepEqual(unrelated(after),unrelated(before));assert.deepEqual(after.sales.visits,before.sales.visits);assert.deepEqual(after.sales.quotations,before.sales.quotations);
});
test('I2-05 invalid pickup/context/types and self-arrival with stale pickup cannot write',async()=>{
  const before=await state();
  for(const extra of [{ventureId:null},{visitMode:'driver'},{pickup:{address:'Fictional Library'}},{visitMode:'pickup',pickup:{}},{visitMode:'pickup',pickup:{address:'Qatar'}},{visitMode:'pickup',pickup:{address:'Fictional Library',mapsUrl:'javascript:alert(1)'}},{visitMode:'pickup',pickup:{position:{latitude:91,longitude:0,accuracy:1,capturedAt:new Date().toISOString()}}},{callingCode:'+1'},{preferredDate:'2020-01-01'},{language:'other'},{quotedPrice:1}])await denied(visits.submit(modern(extra),'','i205-invalid'),400);
  assert.deepEqual(await state(),before);
});
test('I2-05 optional enquiry question, explicit question requirement, and general enquiry retain their contracts',async()=>{
  const base={operationId:randomUUID(),requestVersion:2,identity:'guest',name:'Fictional Question',mobile:'+97455550101',callingCode:'+974',email:'',ventureId:null,language:'te',remarks:'',sourceRoute:'/#contact'};
  const a=await visits.submitGeneral(base,'','i205-question');assert.equal((await state()).sales.enquiries.find(e=>e.id===a.reference)?.publicEnquiry?.language,'te');
  await denied(visits.submitGeneral({...base,operationId:randomUUID(),requireQuestion:true},'','i205-question'),400);
  const question={...base,operationId:randomUUID(),ventureId:'grove',requireQuestion:true,remarks:'Which documents can I review?'};
  const [one,two]=await Promise.all([visits.submitGeneral(question,'','i205-question'),visits.submitGeneral(question,'','i205-question')]);assert.deepEqual(one,two);await denied(visits.submitGeneral({...question,remarks:'Different'},'','i205-question'),409);
  const e=(await workspace.salesInbox(sales)).enquiries.find(e=>e.id===one.reference)!;assert.equal(e.messages[0].text,question.remarks);assert.equal(e.siteVisitRequest,undefined);const saved=await state();assert.doesNotThrow(()=>readState(JSON.stringify(saved)));
});
test('I2-05 edited signed-in request contacts never change customer identity/profile; guest contacts never claim ownership',async()=>{
  const before=await service.me(customer),details={name:'Fictional Alternate Contact',email:'alternate@example.test',mobile:'+97455550101'};
  const r=await visits.submit(modern({identity:'customer',...details,visitMode:'pickup',pickup:{address:'Fictional Library, west entrance'}}),customer,'i205-owner');
  const e=(await state()).sales.enquiries.find(e=>e.id===r.reference)!;assert.equal(e.customerId,'customer-'+before.customer.id);assert.deepEqual(e.contact,details);assert.deepEqual((await service.me(customer)).customer,before.customer);
  const own=await journey.account(customer);assert.doesNotMatch(JSON.stringify(own),/Fictional Library|pickup|capturedAt/);
  await denied(visits.submit(modern({identity:'customer'}),'','i205-no-owner'),401);await denied(visits.submit(modern(),customer,'i205-stale-owner'),401);
});
test('I2-05 date-only/time-only preferences survive a fresh Sales session without scheduling or timezone shifts',async()=>{
  const date=businessDate(new Date(Date.now()+86400000*8).toISOString());
  const a=await visits.submit(modern({preferredDate:date}),'','i205-date'),b=await visits.submit(modern({preferredTime:'Afternoon'}),'','i205-time');
  const fresh=await service.signIn({login:'sales',password},'i205-fresh'),inbox=await workspace.salesInbox(fresh);
  assert.equal(inbox.enquiries.find(e=>e.id===a.reference)?.siteVisitRequest?.preferredDate,date);assert.equal(inbox.enquiries.find(e=>e.id===b.reference)?.siteVisitRequest?.preferredDate,null);assert.equal(inbox.enquiries.find(e=>e.id===b.reference)?.siteVisitRequest?.preferredTime,'Afternoon');
});
test('I2-05 modern save failure rolls back; same-key recovery and concurrent retry create only one pickup request',async()=>{
  const before=await state(),body=modern({visitMode:'pickup',pickup:{address:'Fictional Library, west entrance'}});
  await owner.query("CREATE FUNCTION fail_pickup_fixture() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated pickup failure'; END $$; CREATE TRIGGER fail_pickup BEFORE INSERT ON rt_site_visit_requests FOR EACH ROW EXECUTE FUNCTION fail_pickup_fixture()");
  try{await assert.rejects(visits.submit(body,'','i205-failure'));assert.deepEqual(await state(),before);}finally{await owner.query('DROP TRIGGER fail_pickup ON rt_site_visit_requests; DROP FUNCTION fail_pickup_fixture()');}
  const [a,b]=await Promise.all([visits.submit(body,'','i205-recover'),visits.submit(body,'','i205-recover')]);assert.deepEqual(a,b);assert.equal((await state()).sales.enquiries.length,before.sales.enquiries.length+1);await denied(visits.submit({...body,pickup:{address:'A different fictional landmark'}},'','i205-recover'),409);
});
test('public campaign endpoint is a safe read; arbitrary preview/redirect fields and public mutation fail',async()=>{
  const before=await state(),promotion=new CampaignPromotionService(service);
  const data=await promotion.read();assert.ok(data.promotion);assert.equal(data.promotion.discount!.basisPoints,200);
  assert.doesNotMatch(JSON.stringify(data),/targetPlotIds|privateHistory|password|customerId|staffAccess/);
  assert.deepEqual(await state(),before);
  const response=await fetch(base+'/api/campaign-promotion');assert.equal(response.status,200);assert.deepEqual(await response.json(),await new WebsiteViewService(service).promotion()); // Website policy excludes historical commercial samples; internal read remains intact.
  assert.equal((await fetch(base+'/api/campaign-promotion?preview=true')).status,400);
  assert.equal((await fetch(base+'/api/campaign-promotion?id=missing')).status,200);
  assert.equal((await fetch(base+'/api/campaign-promotion',{method:'POST',headers:{Origin:'http://site-visit.test','Content-Type':'application/json'},body:'{}'})).status,404);
  await workspace.read(marketing,'campaigns'); // Current Marketing role owns campaigns and gallery.
});
test('shared browse snapshot and selected-plot visit remain public-safe, exact-parent checked and persistent',async()=>{
  const original=await state(),v=await journey.venture('grove'),plot=v.plots.find(p=>v.facts[p.id].bookable)!;
  const http=await fetch(base+'/api/ventures/grove');assert.equal(http.status,200);
  const publicData=await http.json() as typeof v;assert.deepEqual(publicData.facts,websiteBrowse(original,'grove').facts);assert.doesNotMatch(JSON.stringify(publicData),/"(?:price|rate|premium|bookingAmount)"/);
  assert.doesNotMatch(JSON.stringify(publicData),/"customer"|"documentNo"|"registrationDate"|"profiles"|"notes"|"purchases"|aadhaar/);
  assert.deepEqual(await state(),original);
  for(const extra of [{ventureId:'meadows',plotId:plot.id},{ventureId:null,plotId:plot.id},{ventureId:'grove',plotId:v.plots.find(p=>p.sourceMissing)!.id},{ventureId:'grove',plotId:'missing'}])await denied(visits.submit(input(extra),'','invalid-selected-plot'),400);
  const body=input({ventureId:'grove',plotId:plot.id,sourceRoute:'/#explore?plot='+plot.id});
  const [a,b]=await Promise.all([visits.submit(body,'','selected-plot'),visits.submit(body,'','selected-plot')]);assert.deepEqual(a,b);
  const reloaded=readState(JSON.stringify(await state())),e=reloaded.sales.enquiries.find(e=>e.id===a.reference)!;
  assert.equal(e.plotId,plot.id);assert.equal(e.ventureId,'grove');assert.equal(e.source.campaign,null);assert.equal(e.siteVisitRequest?.type,'Site Visit');
  assert.equal((await workspace.salesInbox(sales)).enquiries.find(e=>e.id===a.reference)?.plotId,plot.id);
  assert.deepEqual(unrelated(reloaded),unrelated(original));assert.deepEqual(reloaded.sales.visits,original.sales.visits);
});

test('normal authenticated campaign edit persists creative copy; shared visit attribution is atomic and historical replay survives pause',async()=>{
  const original=await state(),originalVisits=original.sales.visits.length,originalPurchases=original.purchases.length;
  const promotions=new CampaignPromotionService(service),id=(await promotions.read()).promotion!.id,adminCsrf=(await service.me(admin)).csrf;
  const act=async(action:string,changes:Record<string,unknown>={})=>{
    const context=await workspace.read(admin,'campaigns'),campaign=context.catalog.marketing!.campaigns.find(c=>c.id===id)!;
    const operationId=randomUUID();const result=await workspace.change(admin,adminCsrf,{operationId,module:'campaigns',action:'marketing',request:{requestId:'REQ-'+operationId,campaignId:id,expectedRevision:campaign.revision,generation:context.generation,actorId:(await service.me(admin)).id,contextEpoch:context.workspace.context.epoch,action,changes}});
    assert.equal((result.result as {ok:boolean}).ok,true,JSON.stringify(result.result));
  };
  try{
    await act('pause');await act('save',{presentation:{eyebrow:'ISOLATED REVIEW',headline:'A place to begin',details:'Fictional review of selected plots.',priority:9}});await act('resume');
    const publicData=await promotions.read(id);assert.equal(publicData.promotion?.headline,'A place to begin');
    const inputValue=input({ventureId:'grove',campaignId:id,sourceRoute:'/#home'});
    const [a,b]=await Promise.all([visits.submit(inputValue,'','campaign-visit'),visits.submit(inputValue,'','campaign-visit')]);assert.deepEqual(a,b);
    const visible=(await workspace.salesInbox(sales)).enquiries.find(e=>e.id===a.reference)!;
    assert.equal(visible.source.campaign?.id,id);assert.equal(visible.source.campaign?.revision,publicData.promotion?.revision);assert.equal(visible.source.channel,'Website Site Visit');assert.equal(visible.siteVisitRequest?.sourceRoute,'/#home');
    await act('pause');assert.equal((await promotions.read(id)).promotion,null);assert.deepEqual(await visits.submit(inputValue,'','campaign-visit'),a);
    const before=await state();await denied(visits.submit(input({ventureId:'grove',campaignId:id}),'','stale-campaign'),409);assert.deepEqual(await state(),before);
    assert.equal(before.sales.visits.length,originalVisits);assert.equal(before.purchases.length,originalPurchases);assert.deepEqual(before.catalog.plots,original.catalog.plots);
  }finally{await owner.query('UPDATE rt_demo_journey SET state=$1 WHERE id=1',[JSON.stringify(original)]);}
});



test('I2-14 public contact endpoints reject arbitrary note bodies while approved choices persist once',async()=>{
 const before=await state(),headers={Origin:'http://site-visit.test','Content-Type':'application/json'};
 for(const path of ['site-visits','enquiries'])for(const remarks of ['Synthetic INR 987654','Please publish this unrestricted note']){
 const body=modern({remarks});const response=await fetch(base+'/api/'+path,{method:'POST',headers,body:JSON.stringify(body)});assert.equal(response.status,400);assert.equal((await response.json() as {code:string}).code,'contactChoice');}
 assert.deepEqual(await state(),before);
 const payload={operationId:randomUUID(),requestVersion:2,identity:'guest',name:'Synthetic contact choice',mobile:'+97455550101',callingCode:'+974',email:'',ventureId:'grove',language:'or',remarks:'Please arrange a callback.',sourceRoute:'/#contact',requireQuestion:true};
 const send=()=>fetch(base+'/api/enquiries',{method:'POST',headers,body:JSON.stringify(payload)});const response=await send();assert.equal(response.status,200);const receipt=await response.json() as {reference:string};assert.deepEqual(await (await send()).json(),receipt);
 const message=(await new RequestWorkspaceService(service).messages(sales,receipt.reference)).items[0];assert.equal(message.state,'Published');assert.equal(message.language,'or');assert.equal(message.body,publicText('or','Please arrange a callback.'));assert.equal((await state()).sales.enquiries.length,before.sales.enquiries.length+1);
});

test('reference venture publishing is permission checked, replay safe and shared with generic request options',async()=>{
 const {VentureContentService}=await import('../venture-content.ts'),content=new VentureContentService(service);
 const s=await state(),before={finance:s.finance,documents:s.documents,plots:s.catalog.plots,campaigns:s.catalog.campaigns,marketing:s.catalog.marketing};
 s.catalog.ventures.push({id:'palm-springs',name:'Palm Springs',location:'Bhogapuram',region:'Andhra Pradesh',kind:'real',inventoryMode:'reference-only',layoutImage:'/assets/palm-springs-layout.png',prefix:'PS',rate:0,held:[],booked:[],sold:[],restricted:[]});
 await owner.query('INSERT INTO rt_demo_journey(id,state) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET state=EXCLUDED.state',[JSON.stringify(s)]);
 await denied(content.authoring(customer,'palm-springs'),403);await denied(content.authoring(sales,'palm-springs'),403);await denied(content.authoring('','palm-springs'),401);
 const a=await content.authoring(marketing,'palm-springs'),m=await service.me(marketing);
 const input=JSON.parse(readFileSync(new URL('../content/palm-springs/content.json',import.meta.url),'utf8'));
 const operationId=randomUUID(),scope={familyId:'venture:palm-springs',kind:'venture',ventureId:'palm-springs'};
 const request={operationId,generation:a.generation,actorId:a.actorId,contextEpoch:a.contextEpoch,action:'save',scope,expected:a.authoring.basis,input};
 const body={operationId,request};
 await denied(content.change(sales,csrf,body),403);
 const saved=await content.change(marketing,m.csrf,body);assert.ok((saved.result as {ok:boolean}).ok);
 assert.deepEqual(await content.change(marketing,m.csrf,body),saved);
 assert.ok(!(await content.listings()).some(v=>v.id==='palm-springs'));
 const reviewed=await content.authoring(marketing,'palm-springs');assert.ok(reviewed.preview);
 const publishId=randomUUID(),published=await content.change(marketing,m.csrf,{operationId:publishId,request:{operationId:publishId,generation:reviewed.generation,actorId:reviewed.actorId,contextEpoch:reviewed.contextEpoch,scope,expected:reviewed.authoring.basis,action:'publish',review:reviewed.preview.review}});
 assert.ok((published.result as {ok:boolean}).ok);
 assert.equal((await content.authoring(admin,'palm-springs')).authoring.status,'Published');
 assert.equal((await content.listings()).find(v=>v.id==='palm-springs')?.route,'#projects/palm-springs');
 const option=(await visits.options()).ventures.find(v=>v.id==='palm-springs');assert.ok(option);assert.equal(option.plots.length,0);
 const view=await new WebsiteViewService(service).browse('palm-springs');assert.equal(view.presentation?.heading,'Palm Springs');assert.equal(view.plots.length,0);
 const after=await state();assert.deepEqual({finance:after.finance,documents:after.documents,plots:after.catalog.plots,campaigns:after.catalog.campaigns,marketing:after.catalog.marketing},before);
});
