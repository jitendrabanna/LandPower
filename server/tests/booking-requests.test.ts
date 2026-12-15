import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Pool} from 'pg';
import {DatabaseService} from '../service.ts';
import {JourneyService} from '../journey.ts';
import {BookingRequestService} from '../booking-requests.ts';
import {WebsiteViewService,websiteBrowse} from '../website-views.ts';
import {WorkspaceService} from '../workspace.ts';
import {grantRuntime} from '../permissions.ts';
import {ApiError,passwordHash,protection} from '../security.ts';
import {FixtureVerification,registeredCustomer} from './verification-fixture.ts';
import {application} from '../http.ts';
import {readState} from '../../src/persistence/demoStorage.ts';
import type {BookingRequestInput} from '../../src/domain/bookingRequest.ts';
import type {DemoState} from '../../src/domain/types.ts';
const name='radiant_booking_test_'+randomBytes(8).toString('hex'),manager=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL});
const ownerURL=new URL(process.env.MIGRATION_DATABASE_URL!),runtimeURL=new URL(process.env.DATABASE_URL!);ownerURL.pathname=runtimeURL.pathname='/'+name;
const owner=new Pool({connectionString:ownerURL.toString()}),runtime=new Pool({connectionString:runtimeURL.toString()}),secrets=protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex'));
const service=new DatabaseService(runtime,secrets,new FixtureVerification()),journey=new JourneyService(service),booking=new BookingRequestService(service),website=new WebsiteViewService(service),workspace=new WorkspaceService(service);
const password=randomBytes(24).toString('base64url'),origin='http://127.0.0.1';const server=application(service,origin,false);
let customer='',other='',sales='',admin='',csrf='',otherCsrf='',base='',plotId='';
const state=()=>service.transaction(db=>journey.state(db));
const denied=(p:Promise<unknown>,status:number,code?:string)=>assert.rejects(p,e=>e instanceof ApiError&&e.status===status&&(!code||e.code===code));
const business=(s:DemoState)=>({catalog:s.catalog,purchases:s.purchases,attempts:s.attempts,finance:s.finance,collections:s.collections,documents:s.documents,registration:s.registration,bankLoans:s.bankLoans,visits:s.sales.visits,quotations:s.sales.quotations});
const body=async(extra:Partial<BookingRequestInput>={},session=customer):Promise<BookingRequestInput>=>({operationId:randomUUID(),ventureId:'grove',plotId,contextToken:(await booking.context(session,'grove',plotId)).contextToken,funding:'own',language:'en',sourceRoute:'/#explore?plot='+plotId,...extra});
async function replaceState(s:DemoState){await owner.query('INSERT INTO rt_demo_journey(id,state) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET state=EXCLUDED.state',[JSON.stringify(s)]);}
before(async()=>{
 assert.match(name,/^radiant_booking_test_[a-f0-9]{16}$/);await manager.query('CREATE DATABASE "'+name+'"');
 for(const file of ['schema.sql','phase2.sql','customer-verification.sql','site-visits.sql','simplified-signup.sql','account-access.sql','admin-users.sql','gallery-capacity.sql','public-translations.sql','account-contacts.sql','bot-protection.sql','request-workspace.sql','sales-workspace.sql','request-integrations.sql','whatsapp.sql','whatsapp-routing.sql','website-appearance.sql','customer-access.sql'])await owner.query(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
 await owner.query('UPDATE rt_website_settings SET customer_login_enabled=true');
 const db=await owner.connect();try{await grantRuntime(db);}finally{db.release();}
 for(const role of ['sales','admin'])await owner.query('INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,$2,$3,$4,$5)',[randomUUID(),role,await passwordHash(password),role,'Isolated Booking '+role]);
 sales=await service.signIn({login:'sales',password},'sales');admin=await service.signIn({login:'admin',password},'admin');
 customer=await registeredCustomer(service,{customer:{name:'Isolated Request Owner',email:'booking-owner@example.test',mobile:'+91 00000 00000',aadhaar:'200000000046',pan:''},password,acknowledge:true},'owner');
 other=await registeredCustomer(service,{customer:{name:'Isolated Other Owner',email:'booking-other@example.test',mobile:'+91 00000 00001',aadhaar:'300000000050',pan:''},password,acknowledge:true},'other');
 csrf=(await service.me(customer)).csrf;otherCsrf=(await service.me(other)).csrf;
 const browse=await website.browse('grove');plotId=browse.plots.find(p=>browse.facts[p.id].bookable)!.id;
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+(server.address() as {port:number}).port;
});
after(async()=>{await new Promise<void>(resolve=>server.close(()=>resolve()));await runtime.end();await owner.end();assert.match(name,/^radiant_booking_test_[a-f0-9]{16}$/);await manager.query('DROP DATABASE "'+name+'"');await manager.end();});
test('Own funds and HDFC interest persist in canonical Sales, with separate-session readback and no financial effects',async()=>{
 const before=await state(),count=(await owner.query('SELECT count(*) FROM rt_reservations')).rows[0].count;
 const own=await booking.submit(customer,csrf,await body(),'own'),bank=await booking.submit(other,otherCsrf,await body({funding:'bank',bankId:'hdfc',language:'te'},other),'bank');
 const fresh=await service.signIn({login:'sales',password},'separate-sales'),inbox=await workspace.salesInbox(fresh),saved=await state();
 for(const r of [own,bank]){const e=inbox.enquiries.find(e=>e.reference===r.reference)!;assert.ok(e);assert.equal(e.plotId,plotId);assert.equal(e.source.channel,'Customer website');assert.equal(e.bookingRequest?.queue,'Unassigned Sales');assert.equal(e.bookingRequest?.funding,r.funding);assert.equal(e.bookingRequest?.notification.state,'recorded');assert.ok(e.bookingRequest?.notification.body.includes(r.reference));assert.equal(e.linkedPurchaseId,null);}
 assert.equal(own.preferredBank,null);assert.deepEqual(bank.preferredBank,{id:'hdfc',name:'HDFC Bank'});assert.equal(bank.language,'te');
 assert.deepEqual(business(saved),business(before));assert.equal((await owner.query('SELECT count(*) FROM rt_reservations')).rows[0].count,count);assert.doesNotThrow(()=>readState(JSON.stringify(saved)));
 const account=await website.account(customer);assert.ok(account.requests.some(r=>r.reference===own.reference));assert.ok(!account.requests.some(r=>r.reference===bank.reference));
 assert.doesNotMatch(JSON.stringify(account),/"(?:price|rate|premium|paymentPlan|pricePaise)"/);
 assert.ok((await workspace.salesInbox(fresh)).enquiries.some(e=>e.reference===bank.reference));
});
test('double-send, lost response and fresh connection replay the saved receipt before checking later plot changes',async()=>{
 const input=await body(),before=await state();const [one,two]=await Promise.all([booking.submit(customer,csrf,input,'double'),booking.submit(customer,csrf,input,'double')]);assert.deepEqual(one,two);
 const changed=await state();changed.catalog.plots.find(p=>p.id===plotId)!.initialStatus='Restricted';await replaceState(changed);
 try{const freshService=new BookingRequestService(new DatabaseService(runtime,secrets,new FixtureVerification()));assert.deepEqual(await freshService.submit(customer,csrf,input,'lost-ack'),one);assert.equal((await state()).sales.enquiries.length,before.sales.enquiries.length+1);assert.equal((await state()).sales.enquiries.filter(e=>e.bookingRequest?.operationId===input.operationId).length,1);
 await denied(booking.submit(customer,csrf,{...input,language:'hi'},'changed-key'),409,'booking_identity');await denied(booking.submit(other,otherCsrf,input,'cross-owner'),403,'booking_owner');await denied(service.recover(other,otherCsrf,{operationId:input.operationId}),403);await denied(service.outcome(other,input.operationId),404);
 assert.deepEqual((await service.recover(customer,csrf,{operationId:input.operationId})).result,one);
 }finally{const restore=await state();restore.catalog=before.catalog;await replaceState(restore);}
});
test('fresh request rejects stale/restricted and forged fields without side effects; own funds omits bank',async()=>{
 const input=await body(),before=await state();
 for(const extra of [{funding:''},{funding:['own']},{funding:{value:'bank'}},{language:['en']},{language:1},{funding:'bank',bankId:'demo-bank-a'},{funding:'own',bankId:'hdfc'},{customerId:randomUUID()},{acceptedPrice:1},{paymentState:'paid'},{allocationState:'Booked'},{campaign:{percentage:90}}])await denied(booking.submit(customer,csrf,{...input,...extra,operationId:randomUUID()},'invalid-'+randomUUID()),400);
 await denied(booking.submit(customer,'invalid',input,'csrf'),403);await denied(booking.context(sales,'grove',plotId),403);await denied(booking.context(customer,'meadows',plotId),404);
 await denied(booking.submit(customer,csrf,{...input,campaignId:'foreign'},'foreign-source'),400);
 const changed=structuredClone(before);changed.catalog.plots.find(p=>p.id===plotId)!.road++;await replaceState(changed);
 await denied(booking.submit(customer,csrf,input,'changed-context'),409,'booking_context_changed');
 changed.catalog.plots.find(p=>p.id===plotId)!.initialStatus='Restricted';await replaceState(changed);await denied(booking.submit(customer,csrf,input,'restricted'),409,'booking_unavailable');
 await replaceState(before);assert.deepEqual(await state(),before);
 const fresh=await booking.submit(customer,csrf,await body({funding:'own'}),'corrected');assert.equal(fresh.preferredBank,null);
});
test('eligible percentage is server-derived; attribution is distinct and historical campaigns remain unchanged',async()=>{
 const original=await state(),fixture=structuredClone(original),at=new Date().toISOString();
 for(const c of fixture.catalog.marketing!.campaigns)c.status='Paused';
 fixture.catalog.marketing!.campaigns.push({id:'CAM-BOOKING-ISOLATED',revision:0,title:'Isolated verified campaign',message:'On selected eligible plots only.',ventureId:'grove',targetPlotIds:[plotId],discountBasisPoints:250,status:'Active',createdAt:at,updatedAt:at});await replaceState(fixture);
 try{const input=await body(),context=await booking.context(customer,'grove',plotId);assert.equal(context.campaign?.percentage,2.5);const receipt=await booking.submit(customer,csrf,input,'eligible');assert.equal(receipt.campaign?.percentage,2.5);const e=(await state()).sales.enquiries.find(e=>e.reference===receipt.reference)!;assert.equal(e.source.campaign,null);assert.equal(e.bookingRequest?.campaign?.id,'CAM-BOOKING-ISOLATED');
 const stale=await body(),changed=await state();changed.catalog.marketing!.campaigns.find(c=>c.id==='CAM-BOOKING-ISOLATED')!.discountBasisPoints=300;changed.catalog.marketing!.campaigns.find(c=>c.id==='CAM-BOOKING-ISOLATED')!.revision++;await replaceState(changed);await denied(booking.submit(customer,csrf,stale,'stale-campaign'),409,'booking_context_changed');assert.deepEqual(await booking.submit(customer,csrf,input,'campaign-replay'),receipt);
 const rejected=structuredClone(changed);Object.assign(rejected.catalog.marketing!.campaigns.find(c=>c.id==='CAM-BOOKING-ISOLATED')!,{discountType:'fixed',discountAmount:500});assert.equal(websiteBrowse(rejected,'grove').offers[plotId].campaignId,undefined);
 }finally{const saved=await state();saved.catalog=original.catalog;await replaceState(saved);}
});
test('a failed ledger write rolls back enquiry and SMS intent; cancellation prevents delayed submission',async()=>{
 const input=await body(),before=await state();await owner.query("CREATE FUNCTION fail_booking_fixture() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='booking-request' THEN RAISE EXCEPTION 'isolated failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_booking BEFORE INSERT ON rt_operations FOR EACH ROW EXECUTE FUNCTION fail_booking_fixture()");
 try{await assert.rejects(booking.submit(customer,csrf,input,'db-failure'));assert.deepEqual(await state(),before);}finally{await owner.query('DROP TRIGGER fail_booking ON rt_operations; DROP FUNCTION fail_booking_fixture()');}
 const r=await booking.submit(customer,csrf,input,'db-retry');assert.deepEqual(await booking.submit(customer,csrf,input,'db-retry'),r);
 const cancelled=await body();assert.equal((await service.recover(customer,csrf,{operationId:cancelled.operationId})).action,'cancelled');await denied(booking.submit(customer,csrf,cancelled,'late-send'),409,'booking_cancelled');
});
test('four submitted languages produce reference-only recorded SMS intents without a provider send',async()=>{
 for(const language of ['en','te','hi','or'] as const){const r=await booking.submit(customer,csrf,await body({language}),'locale-'+language),e=(await state()).sales.enquiries.find(e=>e.id===r.reference)!;assert.equal(e.bookingRequest?.language,language);assert.equal(e.bookingRequest?.notification.language,language);assert.equal(e.bookingRequest?.notification.state,'recorded');assert.ok(e.bookingRequest?.notification.body.includes(r.reference));}
});
test('HTTP projections, ownership, CSRF and retired customer endpoints retain safe boundaries',async()=>{
 const cookie='radiant_local_session='+customer,headers={Origin:origin,'Content-Type':'application/json',Cookie:cookie,'X-CSRF-Token':csrf};
 const post=(path:string,input:unknown)=>fetch(base+'/api/'+path,{method:'POST',headers,body:JSON.stringify(input)});
 assert.equal((await fetch(base+'/api/booking-request?venture=grove&plot='+plotId)).status,401);
 assert.equal((await post('actions/reserve',{operationId:randomUUID(),data:{}})).status,410);
 assert.equal((await fetch(base+'/api/journey/quote?plot='+plotId,{headers:{Cookie:cookie}})).status,409);
 for(const action of ['book','pay'])assert.equal((await post('journey/change',{operationId:randomUUID(),action,data:{}})).status,409);
 for(const path of ['ventures/grove','catalogue','website/account','journey/account','reservations']){const r=await fetch(base+'/api/'+path,{headers:{Cookie:cookie}});assert.equal(r.status,200,path);assert.doesNotMatch(JSON.stringify(await r.json()),/"(?:price|pricePaise|rate|premium|amount|outstanding|paymentPlan|bankLoans)"/,path);}
 for(const module of ['workspace','campaigns','finance','collections','documents','registration','support','bank-loans','management','website-content']){const r=await fetch(base+'/api/website/workspace?module='+module,{headers:{Cookie:'radiant_local_session='+admin}});assert.equal(r.status,200,module);assert.doesNotMatch(JSON.stringify(await r.json()),/"(?:price|pricePaise|rate|premium|amount|outstanding|paymentPlan)"/,module);}
 const request=await body(),r=await post('booking-request',request);assert.equal(r.status,200);const receipt=await r.json();const recovery=await post('recover',{operationId:request.operationId});assert.deepEqual((await recovery.json() as {result:unknown}).result,receipt);
 assert.equal((await fetch(base+'/api/website/workspace?module=sales',{headers:{Cookie:cookie}})).status,403);
});

test('saved requests restore only for their owner; existing customer and Sales message paths share the same enquiry',async()=>{
 const r=await booking.submit(customer,csrf,await body(),'thread'),before=await state();assert.equal((await website.request(customer,r.reference))!.reference,r.reference);await denied(website.request(other,r.reference),404);
 const own=await website.conversation(customer,r.reference);assert.ok(own);await denied(website.conversation(other,r.reference),404);await denied(website.conversation(sales,r.reference),403);
 await journey.change(customer,csrf,{operationId:randomUUID(),action:'enquiry',data:{action:'message',enquiryId:r.reference,expectedRevision:own!.revision,message:'Please call to discuss the next steps.'}});
 const inbox=await workspace.salesInbox(sales),e=inbox.enquiries.find(e=>e.reference===r.reference)!;assert.equal(e.messages.at(-1)?.text,'Please call to discuss the next steps.');
 const id=randomUUID();const out=await workspace.salesChange(sales,(await service.me(sales)).csrf,{operationId:id,request:{requestId:'REQ-DEMO-'+id,generation:inbox.generation,actorId:inbox.actorId,contextEpoch:inbox.contextEpoch,action:'message',enquiryId:e.id,expectedRevision:e.revision,fields:{message:'We will contact you about your request.'}}});assert.equal((out.result as {ok:boolean}).ok,true);
 assert.equal((await website.conversation(customer,r.reference))!.messages.at(-1)?.text,'We will contact you about your request.');assert.deepEqual(business(await state()),business(before));
});


test('legacy simulated department records retain explicit provenance in direct website responses without changing source history',async()=>{
 const before=await state(),fixture=structuredClone(before);
 // Projection-only historical fixtures: private payloads must remain in storage.
 const branches=[['documents','cases','documents'],['registration','cases','registration'],['support','requests','support'],['bankLoans','referrals','bank-loans']] as const;
 for(const [branch,key] of branches){const source=fixture[branch] as unknown as Record<string,unknown>;source[key]=[{id:'historical-'+branch,reference:'TEST-'+branch,status:'Approved',stage:'Completed',privateAmount:987654,privateNote:'Unreviewed synthetic source'}];}
 await replaceState(fixture);
 try{for(const [branch,,module] of branches){const response=await fetch(base+'/api/website/workspace?module='+module,{headers:{Cookie:'radiant_local_session='+admin}});assert.equal(response.status,200);const view=await response.json() as {records:{id:string;status:string;historical?:boolean}[]};assert.equal(view.records.length,1);assert.equal(view.records[0].id,'historical-'+branch);assert.equal(view.records[0].historical,true,module);assert.equal(view.records[0].status,'Historical test record');assert.doesNotMatch(JSON.stringify(view),/987654|Unreviewed|Approved|Completed/);}
 assert.deepEqual(await state(),fixture);
 }finally{await replaceState(before);}
});

test('selected plot records restore dates while keeping buyer identities staff-only and the public catalogue private',async()=>{
 const before=await state(),p=before.catalog.plots.find(p=>p.id==='RO-004')!;
 assert.ok(p.sourceRecord?.registrationDate);
 const read=async(session:string)=>{const r=await fetch(base+'/api/website/plot-record?venture=grove&plot=RO-004',{headers:session?{Cookie:'radiant_local_session='+session}:{}});return {status:r.status,body:await r.json(),cache:r.headers.get('cache-control')};};
 assert.equal((await read('')).status,401);
 for(const session of [customer,other]){const result=await read(session);assert.equal(result.status,200);assert.equal(result.body.source.registrationDate,p.sourceRecord.registrationDate);assert.equal(result.body.privateDetails,false);assert.equal(result.body.source.customer,undefined);assert.equal(result.body.source.documentNumber,undefined);assert.match(result.cache!,/no-store/);assert.doesNotMatch(JSON.stringify(result.body),/"(?:price|rate|premium|mobile|email|documentNo|customer)"/);}
 const staff=await read(admin);assert.equal(staff.status,200);assert.equal(staff.body.privateDetails,true);assert.ok(staff.body.source.customer);assert.ok(staff.body.source.documentNumber);
 const publicData=await website.browse('grove');assert.equal(publicData.plots.find(p=>p.id==='RO-004')!.sourceRecord!.customer,undefined);assert.equal(publicData.plots.find(p=>p.id==='RO-004')!.sourceRecord!.registrationDate,undefined);
 await denied(website.plotRecord(customer,'palm-springs','RO-004'),404);await denied(website.plotRecord(customer,'grove','PS-NOT-REAL'),404);
 assert.equal((await fetch(base+'/api/website/plot-record?venture=grove&plot=RO-004&privateDetails=true',{headers:{Cookie:'radiant_local_session='+customer}})).status,400);
 assert.equal((await website.plotRecord(customer,'grove','RO-008')).source!.registrationDate,null);
 assert.deepEqual(await state(),before);
});
test('plot status activity shows recorded dates without leaking actor names or unrelated change fields to customers',async()=>{
 const before=await state(),view=await workspace.read(admin,'workspace'),p=view.catalog.plots.find(p=>p.id==='RO-095')!,me=await service.me(admin),op=randomUUID();
 try {
  const out=await workspace.change(admin,me.csrf,{operationId:op,module:'workspace',action:'inventory',request:{requestId:'REQ-DEMO-'+op,generation:view.generation,actorId:me.id,contextEpoch:view.workspace.context.epoch,entity:'plot',entityId:p.id,expectedRevision:p.revision??0,changes:{initialStatus:'Held',premium:p.premium+100},reason:'private reason INR 987654'}});
  assert.ok((out.result as {ok:boolean}).ok);
  const saved=await state(),customerView=await website.plotRecord(customer,'grove',p.id);
  assert.equal(customerView.status,'Held');assert.ok(Number.isFinite(Date.parse(customerView.activity[0].at)));assert.equal(customerView.activity[0].actor,undefined);assert.doesNotMatch(JSON.stringify(customerView),/987654|private reason|"staff"/);
  const staffView=await website.plotRecord(sales,'grove',p.id);assert.equal(staffView.activity[0].actor,me.name);assert.deepEqual(await state(),saved);
 }finally{await replaceState(before);}
});
