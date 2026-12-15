import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {appearanceFixture} from './appearance-fixture.ts';
import {FixtureVerification} from './verification-fixture.ts';
import {CustomerAccessService} from '../customer-access.ts';
import {BookingRequestService} from '../booking-requests.ts';
import {JourneyService} from '../journey.ts';
import {WorkspaceService} from '../workspace.ts';
import {SiteVisitService} from '../site-visits.ts';
import {application} from '../http.ts';
import {ApiError} from '../security.ts';
import {readState} from '../../src/persistence/demoStorage.ts';
import {requestSummary} from '../request-workspace.ts';
let f:Awaited<ReturnType<typeof appearanceFixture>>,access:CustomerAccessService,booking:BookingRequestService,server:ReturnType<typeof application>,base:string,plot:string,customer:string,csrf:string;
const deny=(p:Promise<unknown>,status:number,code?:string)=>assert.rejects(p,e=>e instanceof ApiError&&e.status===status&&(!code||e.code===code));
const toggle=async(enabled:boolean)=>access.change(f.token,f.session.csrf,{operationId:randomUUID(),expectedRevision:(await access.read()).revision,customerLoginEnabled:enabled});
const state=()=>f.service.transaction(db=>new JourneyService(f.service).state(db));
const input=async(funding='own')=>({operationId:randomUUID(),ventureId:'grove',plotId:plot,funding,contextToken:(await booking.guestContext('grove',plot)).contextToken,language:'en',sourceRoute:'#explore?venture=grove&plot='+plot,name:'Synthetic Guest',mobile:'+97400000000',callingCode:'+974',email:''});
const post=(path:string,body:unknown,token='',xsrf='')=>fetch(base+'/api'+path,{method:'POST',headers:{Origin:'http://127.0.0.1','Content-Type':'application/json',Cookie:'radiant_local_session='+token,'X-CSRF-Token':xsrf},body:JSON.stringify(body)});
before(async()=>{f=await appearanceFixture();access=new CustomerAccessService(f.service);booking=new BookingRequestService(f.service);const s=await state();plot=s.catalog.plots.find(p=>p.ventureId==='grove'&&p.initialStatus==='Available'&&!p.sourceMissing)!.id;server=application(f.service,'http://127.0.0.1',false);await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+(server.address() as {port:number}).port;});
after(async()=>{if(server)await new Promise<void>(r=>server.close(()=>r()));if(f)await f.close();});
test('initial OFF once; saved ON survives repeated migrations, new reads and sign-ins; public projection is minimal',async()=>{
 assert.deepEqual(await access.read(),{customerLoginEnabled:false,revision:0});const on=await toggle(true);f.migrate();f.migrate();assert.deepEqual(await new CustomerAccessService(f.service).read(),on);
 customer=await f.service.signIn({login:'AaravLP',password:f.password,entry:'customer'},'customer');csrf=(await f.service.me(customer)).csrf;
 const r=await fetch(base+'/api/public/customer-access');assert.equal(r.status,200);assert.deepEqual(Object.keys(await r.json()).sort(),['customerLoginEnabled','revision']);assert.match(r.headers.get('cache-control')??'',/no-store/);await toggle(false);
});
test('anonymous/non-admin/forged permission changes denied; durable failure restores persisted choice',async()=>{
 const body=()=>({operationId:randomUUID(),expectedRevision:1,customerLoginEnabled:true});await deny(access.change('','',body()),401);
 for(const login of ['SalesLP','MarketingLP','InventoryLP','FinanceLP','DocsLP','SupportLP','ManagementLP']){const token=await f.service.signIn({login,password:f.password},login);await deny(access.change(token,(await f.service.me(token)).csrf,body()),403);}
 assert.equal((await post('/admin/customer-access',body(),f.token,'wrong')).status,403);
 const old=await access.read();await f.owner.query("CREATE FUNCTION reject_access() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated failure'; END $$; CREATE TRIGGER reject_access BEFORE UPDATE ON rt_website_settings FOR EACH ROW EXECUTE FUNCTION reject_access()");try{await assert.rejects(toggle(true));assert.deepEqual(await access.read(),old);}finally{await f.owner.query('DROP TRIGGER reject_access ON rt_website_settings; DROP FUNCTION reject_access()');}
});
test('OFF blocks old customer sessions, spoofed employee entry, direct registration and activation; staff records remain accessible',async()=>{
 await deny(f.service.me(customer),409,'customer_access_off');await deny(booking.context(customer,'grove',plot),409,'customer_access_off');
 for(const entry of ['customer','employee',undefined])await assert.rejects(f.service.signIn({login:'AaravLP',password:f.password,...(entry?{entry}:{})},'disabled-'+entry));
 for(const action of [()=>f.service.signup.request({},'off'),()=>f.service.signup.verify({},'off'),()=>f.service.signup.finish({},'off'),()=>f.service.activation.requestEmail({},'off'),()=>f.service.activation.complete({},'off')])await deny(action(),409,'customer_access_off');
 assert.equal((await fetch(base+'/api/session',{headers:{Cookie:'radiant_local_session='+customer}})).status,409);
 assert.equal((await fetch(base+'/api/registration-options')).status,409);
 assert.equal((await fetch(base+'/api/customers?q=Demo',{headers:{Cookie:'radiant_local_session='+f.token}})).status,200);
 assert.equal((await f.service.me(f.token)).role,'admin');
});
test('both guest funding choices create Booking in existing Sales without accounts, ownership, reservations or bank dispatch',async()=>{
 const original=await state(),accounts=(await f.owner.query('SELECT count(*) n FROM rt_accounts')).rows[0].n;
 const receipts=[];for(const funding of ['own','bank']){const b=await input(funding);if(funding==='bank'){b.email='aarav@example.test';b.mobile='+910000000010';b.callingCode='+91';}const r=await post('/public/booking-request',b,customer);assert.equal(r.status,200,JSON.stringify(await r.clone().json()));receipts.push(await r.json());}
 const inbox=await new WorkspaceService(f.service).salesInbox(f.token),saved=await state();
 for(const r of receipts){const e=inbox.enquiries.find(e=>e.reference===r.reference)!;assert.ok(e);assert.equal(e.bookingRequest?.identity,'guest');assert.equal(e.customerId,null);assert.equal(e.bookingRequest?.accountId,null);assert.equal(e.bookingRequest?.preferredBank,null);assert.equal(requestSummary(e).booking,true);assert.equal(e.plotId,plot);assert.equal(e.bookingRequest?.funding,r.funding);}
 for(const key of ['catalog','purchases','profiles','finance','bankLoans'] as const)assert.deepEqual(saved[key],original[key]);assert.equal((await f.owner.query('SELECT count(*) n FROM rt_accounts')).rows[0].n,accounts);assert.equal((await f.owner.query('SELECT count(*)::int n FROM rt_outbound_operations')).rows[0].n,0);assert.doesNotThrow(()=>readState(JSON.stringify(saved)));
});
test('guest retries serialize and recover accepted receipt even after ON; stale mode creates nothing; cross-mode duplicate blocked',async()=>{
 const b=await input(),before=(await state()).sales.enquiries.length;
 const [one,two]=await Promise.all([booking.submitGuest(b,'parallel'),booking.submitGuest(b,'parallel')]);assert.deepEqual(one,two);assert.equal((await state()).sales.enquiries.length,before+1);
 const unsent=await input();await toggle(true);assert.deepEqual(await booking.submitGuest(b,'recovery'),one);await deny(booking.submitGuest(unsent,'stale'),409,'customer_access_on');
 const c=await booking.context(customer,'grove',plot),account={operationId:randomUUID(),ventureId:'grove',plotId:plot,contextToken:c.contextToken,language:'en',sourceRoute:'#explore',funding:'own'};await booking.submit(customer,csrf,account,'account');
 await deny(booking.submit(customer,csrf,{...account,operationId:b.operationId},'cross-mode'),409,'booking_already_received');
 await toggle(false);await deny(booking.submitGuest({...unsent,operationId:account.operationId},'cross-mode-guest'),409,'booking_already_received');assert.equal((await state()).sales.enquiries.length,before+2);
});
test('guest validation rejects foreign identity, bank selector, invalid phone/funding, stale and unavailable plots without writes',async()=>{
 const b=await input(),before=await state();
 for(const change of [{name:''},{mobile:'123'},{callingCode:'91'},{email:'bad'},{funding:''},{funding:'bank',bankId:'hdfc'},{accountId:randomUUID()},{identity:'customer'},{plotId:'not-a-plot'},{contextToken:'forged'}])await assert.rejects(booking.submitGuest({...b,...change,operationId:randomUUID()},randomUUID()));
 const changed=structuredClone(before);changed.catalog.plots.find(p=>p.id===plot)!.initialStatus='Restricted';await f.owner.query('UPDATE rt_demo_journey SET state=$1 WHERE id=1',[changed]);await deny(booking.submitGuest(b,'restricted'),409,'booking_unavailable');await f.owner.query('UPDATE rt_demo_journey SET state=$1 WHERE id=1',[before]);assert.deepEqual(await state(),before);
});
test('real anti-bot unavailable state blocks public submission without an enquiry; retry identity stays usable',async()=>{
 const b=await input(),before=(await state()).sales.enquiries.length;await f.owner.query('UPDATE rt_bot_settings SET requested=true,revision=revision+1 WHERE id=1');
 try{const r=await post('/public/booking-request',b);assert.equal(r.status,503);assert.match((await r.json()).code,/^bot_/);assert.equal((await state()).sales.enquiries.length,before);}finally{await f.owner.query('UPDATE rt_bot_settings SET requested=false,revision=revision+1 WHERE id=1');}
 assert.equal((await post('/public/booking-request',b)).status,200);
});
test('guest Site Visit and Enquiry retain their categories in both modes, including an old customer cookie when OFF',async()=>{
 const visits=new SiteVisitService(f.service);
 for(const enabled of [false,true]){await toggle(enabled);const contact={requestVersion:2,operationId:randomUUID(),identity:'guest',name:'Synthetic Visitor',mobile:'+910000000010',callingCode:'+91',email:'',ventureId:'grove',plotId:plot,remarks:'Please call',sourceRoute:'#explore',language:'en'};
 const enquiry=await visits.submitGeneral(contact,enabled?'':customer,randomUUID()),visit=await visits.submit({...contact,operationId:randomUUID(),visitMode:'self',preferredTime:'Any time'},enabled?'':customer,randomUUID());const s=await state();assert.equal(s.sales.enquiries.find(e=>e.reference===enquiry.reference)!.publicEnquiry?.type,'General enquiry');assert.equal(s.sales.enquiries.find(e=>e.reference===visit.reference)!.siteVisitRequest?.type,'Site Visit');}
});
test('ON verified account creation and sign-in retain the selected plot confirmation; OFF then blocks that account',async()=>{
 const provider=new FixtureVerification();f.service.signup.provider=provider;
 const attemptId=randomUUID(),flowToken=randomBytes(32).toString('hex'),details={name:'Synthetic Signup',email:'b503-new@example.test',mobile:'+910000000099',location:'Test City'};
 const started=await f.service.signup.request({attemptId,flowToken,operationId:randomUUID(),expectedRevision:0,customer:details,channel:'email'},'signup');await f.service.signup.verify({attemptId,flowToken,revision:started.revision,code:'246810'},'signup');
 const password='Synthetic B503 password 123',token=await f.service.signup.finish({attemptId,flowToken,revision:started.revision,operationId:randomUUID(),password},'signup');
 assert.equal((await booking.context(token,'grove',plot)).plot.id,plot);const signed=await f.service.signIn({login:details.email,password,entry:'customer'},'new-signin');assert.equal((await booking.context(signed,'grove',plot)).customer.name,details.name);assert.equal(provider.deliveries.length,1);await toggle(false);await deny(booking.context(signed,'grove',plot),409,'customer_access_off');
});
test('OFF stale customer cookie can become an authenticated staff session; other account switches stay protected',async()=>{
 await toggle(true);
 const stale=await f.service.signIn({login:'AaravLP',password:f.password,entry:'customer'},'stale-staff');
 await deny(f.service.signIn({login:'SalesLP',password:f.password,entry:'employee'},'enabled-switch',stale),409);
 await toggle(false);
 const r=await post('/signin',{login:'SalesLP',password:f.password,entry:'employee'},stale);
 assert.equal(r.status,200,JSON.stringify(await r.clone().json()));
 const token=/radiant_local_session=([^;]+)/.exec(r.headers.get('set-cookie')??'')?.[1];assert.ok(token);
 assert.equal((await f.service.me(token)).role,'sales');
 await deny(f.service.me(stale),401);
 await deny(f.service.signIn({login:'AdminLP',password:f.password,entry:'employee'},'staff-switch',token),409);
 await deny(f.service.signIn({login:'AaravLP',password:f.password,entry:'customer'},'disabled-customer',token),409,'customer_access_off');
});
