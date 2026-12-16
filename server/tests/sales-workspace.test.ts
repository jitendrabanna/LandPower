import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Pool} from 'pg';
import sharp from 'sharp';
import {SalesWorkspaceService} from '../sales-workspace.ts';
import {RequestWorkspaceService} from '../request-workspace.ts';
import {BookingRequestService} from '../booking-requests.ts';
import {WebsiteViewService} from '../website-views.ts';
import {JourneyService} from '../journey.ts';
import {DatabaseService} from '../service.ts';
import {grantRuntime} from '../permissions.ts';
import {ApiError,passwordHash,protection} from '../security.ts';
import {FixtureVerification,registeredCustomer} from './verification-fixture.ts';
import {application} from '../http.ts';
import type {SalesWorkspaceAction} from '../../src/domain/salesWorkspace.ts';
import type {DemoState} from '../../src/domain/types.ts';
const name='radiant_sales_test_'+randomBytes(8).toString('hex'),manager=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL}),ownerURL=new URL(process.env.MIGRATION_DATABASE_URL!),runtimeURL=new URL(process.env.DATABASE_URL!);ownerURL.pathname=runtimeURL.pathname='/'+name;
const owner=new Pool({connectionString:ownerURL.toString()}),runtime=new Pool({connectionString:runtimeURL.toString()}),service=new DatabaseService(runtime,protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex')),new FixtureVerification()),sales=new SalesWorkspaceService(service),requests=new RequestWorkspaceService(service),booking=new BookingRequestService(service),website=new WebsiteViewService(service),journey=new JourneyService(service);
const password=randomBytes(24).toString('base64url'),origin='http://127.0.0.1',http=application(service,origin,false);let base='',agent='',second='',customer='',other='',aCsrf='',sCsrf='',cCsrf='',oCsrf='',ref='',bankRef='',otherRef='',plotId='';
const state=()=>service.transaction(db=>journey.state(db));
const unchanged=(s:DemoState)=>({catalog:s.catalog,purchases:s.purchases,finance:s.finance,collections:s.collections,documents:s.documents,registration:s.registration,bankLoans:s.bankLoans,attempts:s.attempts});
const denied=(p:Promise<unknown>,status:number,code?:string)=>assert.rejects(p,e=>e instanceof ApiError&&e.status===status&&(!code||e.code===code));
const tomorrow=()=>new Date(Date.now()+86400000).toISOString();const yesterday=()=>new Date(Date.now()-86400000).toISOString();
async function request(token:string,csrf:string,funding:'own'|'bank'='own'){const context=await booking.context(token,'grove',plotId);return (await booking.submit(token,csrf,{operationId:randomUUID(),ventureId:'grove',plotId,contextToken:context.contextToken,funding,...(funding==='bank'?{bankId:'hdfc'}:{}),language:'en',sourceRoute:'/#explore'},'sales-workspace-test')).reference;}
async function act(action:SalesWorkspaceAction,data:Record<string,unknown>={},reference=ref,token=agent){return {operationId:randomUUID(),reference,action,language:'en',data:{expectedRevision:(await sales.detail(token,reference)).revision,...data}};}
const contact=(extra:Record<string,unknown>={})=>({channel:'Phone call',outcome:'Contacted',contactAt:yesterday(),nextAt:tomorrow(),noteId:null,mode:'record',supersedes:null,...extra});
const close=(extra:Record<string,unknown>={})=>({outcome:'notProceeding',canonicalReference:null,noteId:null,followupDisposition:'retain',...extra});
const get=(path:string,token=agent)=>fetch(base+'/api/'+path,{headers:{Cookie:'radiant_local_session='+token}});
const post=(path:string,input:unknown,token=agent,csrf=aCsrf)=>fetch(base+'/api/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:'radiant_local_session='+token,'X-CSRF-Token':csrf},body:JSON.stringify(input)});
before(async()=>{
 assert.match(name,/^radiant_sales_test_[a-f0-9]{16}$/);await manager.query('CREATE DATABASE "'+name+'"');
 for(const file of ['schema.sql','phase2.sql','customer-verification.sql','site-visits.sql','simplified-signup.sql','account-access.sql','admin-users.sql','gallery-capacity.sql','public-translations.sql','account-contacts.sql','bot-protection.sql','request-workspace.sql','sales-workspace.sql','sales-documents.sql','booking-approvals.sql','sales-responses.sql','request-integrations.sql','whatsapp.sql','whatsapp-routing.sql','website-appearance.sql','customer-access.sql'])await owner.query(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
 // These tests exercise signed-in customers in a disposable database.
 await owner.query('UPDATE rt_website_settings SET customer_login_enabled=true');
 const db=await owner.connect();try{await grantRuntime(db);}finally{db.release();}
 for(const login of ['sales','second'])await owner.query('INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,$2,$3,$4,$5)',[randomUUID(),login,await passwordHash(password),'sales','Isolated '+login]);
 agent=await service.signIn({login:'sales',password},'a');second=await service.signIn({login:'second',password},'b');aCsrf=(await service.me(agent)).csrf;sCsrf=(await service.me(second)).csrf;
 customer=await registeredCustomer(service,{customer:{name:'Sales Request Owner',email:'sales-owner@example.test',mobile:'+91 00000 00000',aadhaar:'200000000046',pan:''},password,acknowledge:true},'customer');other=await registeredCustomer(service,{customer:{name:'Other Request Owner',email:'sales-other@example.test',mobile:'+91 00000 00001',aadhaar:'300000000050',pan:''},password,acknowledge:true},'other');cCsrf=(await service.me(customer)).csrf;oCsrf=(await service.me(other)).csrf;
 const browse=await website.browse('grove');plotId=browse.plots.find(p=>browse.facts[p.id].bookable)!.id;
 ref=await request(customer,cCsrf);bankRef=await request(customer,cCsrf,'bank');otherRef=await request(other,oCsrf);
 await new Promise<void>(r=>http.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+(http.address() as {port:number}).port;
});
after(async()=>{await new Promise<void>(r=>http.close(()=>r()));await runtime.end();await owner.end();assert.match(name,/^radiant_sales_test_[a-f0-9]{16}$/);await manager.query('DROP DATABASE "'+name+'"');await manager.end();});
test('same reference and explicit current roles; own funds have no bank prerequisite, final booking stays unavailable',async()=>{
 const d=await sales.detail(agent,ref);assert.equal(d.reference,ref);assert.equal(d.assignment,'Unassigned Sales');assert.equal(d.bank,null);assert.equal(d.readiness.canConfirm,false);assert.equal((await requests.detail(customer,ref)).summary.reference,ref);
 assert.equal((await sales.detail(agent,bankRef)).bank!.status,'Preference recorded');assert.equal((await sales.queue(agent,{})).items.length,3);
 await denied(sales.detail(customer,ref),403);await denied(sales.detail(other,ref),404);
 const input=await act('confirm-booking'),before=unchanged(await state());await denied(sales.change(agent,aCsrf,input),409,'sales_dependency');await denied(sales.change(agent,aCsrf,await act('verify')),409,'sales_dependency');await denied(sales.change(agent,aCsrf,{...input,data:{...input.data,verified:true}}),400);assert.deepEqual(unchanged(await state()),before);
});
test('follow-up persists actual actor/time/channel, retry is idempotent and original payload identity is enforced',async()=>{
 const before=unchanged(await state()),input=await act('follow-up',contact()),[a,b]=await Promise.all([sales.change(agent,aCsrf,input),sales.change(agent,aCsrf,input)]);assert.deepEqual(a,b);
 const d=await sales.detail(agent,ref);assert.equal(d.followup!.id,input.operationId);assert.equal(d.followup!.channel,'Phone call');assert.equal(d.summary.progress,'In progress');assert.equal(d.scheduledNext,(input.data as Record<string,unknown>).nextAt);assert.equal((await requests.detail(customer,ref)).summary.progress,'In progress');
 await denied(sales.change(agent,aCsrf,{...input,data:{...input.data,outcome:'No answer'}}),409,'sales_identity');await denied(sales.change(second,sCsrf,input),403,'sales_access');assert.equal((await service.recover(agent,aCsrf,{operationId:input.operationId})).result.id,input.operationId);
 assert.equal((await owner.query('SELECT count(*) FROM rt_sales_followups WHERE id=$1',[input.operationId])).rows[0].count,'1');assert.deepEqual(unchanged(await state()),before);
});
test('correction and rescheduling append history without rewriting a completed contact',async()=>{
 let d=await sales.detail(agent,ref);const original=d.followup!;
 await sales.change(agent,aCsrf,await act('follow-up',contact({channel:original.channel,outcome:original.outcome,contactAt:original.contactAt,noteId:original.noteId,supersedes:original.id,mode:'reschedule',nextAt:new Date(Date.now()+172800000).toISOString()})));
 d=await sales.detail(agent,ref);assert.equal(d.followup!.supersedes,original.id);assert.equal(d.followup!.contactAt,original.contactAt);
 await denied(sales.change(agent,aCsrf,await act('follow-up',contact({supersedes:d.followup!.id,mode:'reschedule',outcome:'No answer'}))),400);
 await sales.change(agent,aCsrf,await act('follow-up',contact({supersedes:d.followup!.id,mode:'correct',outcome:'No answer'})));
 assert.equal((await sales.activity(agent,ref)).items.length,3);assert.equal((await owner.query('SELECT outcome FROM rt_sales_followups WHERE id=$1',[original.id])).rows[0].outcome,original.outcome);
 await denied(sales.change(agent,aCsrf,await act('follow-up',contact({contactAt:tomorrow()}))),400);await denied(sales.change(agent,aCsrf,await act('follow-up',contact({outcome:'Documents requested'}))),409);
});
test('shared approved-note boundary and bank preparation retain exact versions without consent or submission',async()=>{
 await requests.change(agent,aCsrf,{operationId:randomUUID(),reference:bankRef,action:'request-documents',language:'en',data:{types:['receipt'],instruction:'receipt'}});
 let doc=(await requests.detail(customer,bankRef)).documents[0];const png=await sharp({create:{width:20,height:20,channels:3,background:'white'}}).png().toBuffer();
 const upload={operationId:randomUUID(),reference:bankRef,action:'upload',language:'en',data:{documentId:doc.id,expectedRevision:doc.revision,filename:'private-INR-987654.png',mime:'image/png',base64:png.toString('base64')}};await requests.change(customer,cCsrf,upload);
 doc=(await requests.detail(customer,bankRef)).documents[0];const sourceId=doc.current!.id,input=await act('prepare-bank',{versions:[sourceId]},bankRef);await sales.change(agent,aCsrf,input);assert.deepEqual(await sales.change(agent,aCsrf,input),{reference:bankRef,id:input.operationId});
 let d=await sales.detail(agent,bankRef);assert.equal(d.bank!.authorisation,'Not recorded');assert.equal(d.bank!.status,'Preparation in progress');assert.equal(d.readiness.canConfirm,false);assert.doesNotMatch(JSON.stringify(d),/987654|original|base64|private-/);
 await requests.change(customer,cCsrf,{...upload,operationId:randomUUID(),data:{...upload.data,expectedRevision:doc.revision}});d=await sales.detail(agent,bankRef);assert.equal(d.bank!.versions[0].current,false);await denied(sales.change(agent,aCsrf,await act('prepare-bank',{versions:[sourceId]},bankRef)),409);
 await denied(sales.change(agent,aCsrf,await act('prepare-bank',{versions:[]})),409,'sales_bank');
 const captured=await requests.offsite(agent,aCsrf,{operationId:randomUUID(),reference:ref,action:'capture-note',data:{body:'Customer called about INR 987654 and asked for a callback.',language:'en',channel:'Telephone'}});const raw=await requests.messageForReview(agent,ref,captured.id);
 assert.equal((await sales.detail(agent,ref)).approvedNotes.length,0);
 await requests.offsite(agent,aCsrf,{operationId:randomUUID(),reference:ref,action:'publish-text',data:{messageId:captured.id,sourceChecksum:raw.sourceChecksum,expectedPublicationRevision:0,body:'Customer asked for a callback.',language:'en',attestation:'reviewed-amount-free'}});
 const note=(await sales.detail(agent,ref)).approvedNotes[0];assert.ok(note);await sales.change(agent,aCsrf,await act('follow-up',contact({noteId:note.id})));
 for(const path of ['sales-workspace/detail?reference='+ref,'sales-workspace/activity?reference='+ref,'sales/enquiries'])assert.doesNotMatch(await (await get(path)).text(),/987654|Customer called about|private-/);
 assert.equal((await requests.messageForReview(agent,ref,captured.id)).message.text,raw.message.text);
});
test('controlled closure retains reference/history and scheduled responsibility; reopening does not restore visits or allocate',async()=>{
 const before=unchanged(await state()),d=await sales.detail(agent,ref),input=await act('close',close());await sales.change(agent,aCsrf,input);assert.deepEqual(await sales.change(agent,aCsrf,input),{reference:ref,id:input.operationId});
 assert.equal((await sales.detail(agent,ref)).scheduledNext,d.scheduledNext);const customerView=await requests.detail(customer,ref);assert.equal(customerView.summary.closure!.outcome,'notProceeding');assert.equal(customerView.canWrite,false);assert.ok((await requests.messages(customer,ref)).items.length);
 await denied(sales.change(agent,aCsrf,await act('follow-up',contact())),409);await sales.change(agent,aCsrf,await act('reopen'));assert.equal((await sales.detail(agent,ref)).summary.progress,'In progress');assert.equal((await requests.detail(customer,ref)).summary.closure,undefined);assert.deepEqual(unchanged(await state()),before);
});
test('outcome prerequisites and duplicate ownership cannot be bypassed with IDs or success labels',async()=>{
 await denied(sales.change(agent,aCsrf,await act('close',close({outcome:'bookingConfirmed'}))),400);await denied(sales.change(agent,aCsrf,await act('close',close({outcome:'unavailable'}))),409);await denied(sales.change(agent,aCsrf,await act('close',close({outcome:'outside'}))),409);
 await denied(sales.change(agent,aCsrf,await act('close',close({outcome:'duplicate',canonicalReference:otherRef}))),404);
 const input=await act('close',close({outcome:'duplicate',canonicalReference:bankRef,followupDisposition:'cancel'}));await sales.change(agent,aCsrf,input);assert.equal((await sales.detail(agent,ref)).scheduledNext,null);assert.equal((await sales.detail(agent,ref)).closure!.canonicalReference,bankRef);assert.equal((await sales.detail(agent,bankRef)).summary.progress,'New');await sales.change(agent,aCsrf,await act('reopen'));assert.equal((await sales.detail(agent,ref)).scheduledNext,null);
});
test('concurrent follow-up and closure serialize; stale documents invalidate preparation; rollback cannot leave half an action',async()=>{
 const one=await act('follow-up',contact()),two=await act('close',close()),results=await Promise.allSettled([sales.change(agent,aCsrf,one),sales.change(second,sCsrf,two)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);const d=await sales.detail(agent,ref);if(d.summary.progress==='Closed')await sales.change(agent,aCsrf,await act('reopen'));
 const before=await state(),input=await act('follow-up',contact()),rows=(await owner.query('SELECT count(*) FROM rt_sales_followups')).rows[0].count;
 await owner.query("CREATE FUNCTION fail_sales_fixture() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='sales-workspace' THEN RAISE EXCEPTION 'isolated failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_sales BEFORE INSERT ON rt_operations FOR EACH ROW EXECUTE FUNCTION fail_sales_fixture()");
 try{await assert.rejects(sales.change(agent,aCsrf,input));assert.deepEqual(await state(),before);assert.equal((await owner.query('SELECT count(*) FROM rt_sales_followups')).rows[0].count,rows);}finally{await owner.query('DROP TRIGGER fail_sales ON rt_operations; DROP FUNCTION fail_sales_fixture()');}
 const cancelled=await act('follow-up',contact());await service.recover(agent,aCsrf,{operationId:cancelled.operationId});await denied(sales.change(agent,aCsrf,cancelled),409);
});
test('legacy date-only follow-ups stay due and retained on closure; planned visits follow the existing cancellation rule',async()=>{
 const legacyRef=await request(customer,cCsrf),dueDate='2026-01-01',visitTime=tomorrow();
 await service.transaction(async db=>{const s=await journey.state(db),e=s.sales.enquiries.find(x=>x.reference===legacyRef)!;e.followUpDate=dueDate;e.nextAction='Private prior discussion INR 987654';e.revision++;s.sales.visits.push({id:'visit-'+randomUUID(),enquiryId:e.id,customerId:e.customerId!,ventureId:e.ventureId!,plotId:e.plotId,revision:0,scheduledAt:visitTime,location:'Isolated review site',instructions:'Neutral visit fixture',status:'Planned',history:[{at:new Date().toISOString(),action:'Planned',scheduledAt:visitTime,location:'Isolated review site',instructions:'Neutral visit fixture',reason:''}]});await requests.storeState(db,s);});
 assert.equal((await sales.detail(agent,legacyRef)).scheduledDate,dueDate);assert.ok((await sales.queue(agent,{due:'true'})).items.some(x=>x.summary.reference===legacyRef&&x.nextDate===dueDate));
 await sales.change(agent,aCsrf,await act('close',close(),legacyRef));let d=await sales.detail(agent,legacyRef);assert.equal(d.scheduledDate,dueDate);assert.equal(d.visits[0].status,'Cancelled');assert.doesNotMatch(JSON.stringify(d),/987654|Private prior/);
 const persisted=(await state()).sales.enquiries.find(x=>x.reference===legacyRef)!;assert.equal(persisted.followUpDate,'');assert.equal(persisted.privateHistory.at(-1)!.previousAction,'Private prior discussion INR 987654');
 await sales.change(agent,aCsrf,await act('reopen',{},legacyRef));d=await sales.detail(agent,legacyRef);assert.equal(d.visits[0].status,'Cancelled');assert.equal(d.scheduledDate,dueDate);
 await sales.change(agent,aCsrf,await act('follow-up',{mode:'record',supersedes:null,channel:'Phone call',responseCode:'other',contactAt:yesterday(),schedule:'keep'},legacyRef));
 assert.equal((await sales.detail(agent,legacyRef)).scheduledDate,dueDate);
 await sales.change(agent,aCsrf,await act('follow-up',contact(),legacyRef));d=await sales.detail(agent,legacyRef);assert.equal(d.scheduledDate,null);assert.ok(d.scheduledNext);
 await sales.change(agent,aCsrf,await act('close',close({followupDisposition:'cancel'}),legacyRef));d=await sales.detail(agent,legacyRef);assert.equal(d.scheduledNext,null);assert.equal(d.scheduledDate,null);
});
test('internal responses validate staff, contact and schedule, append once, and never enter shared data or delivery',async()=>{
 const id=await request(customer,cCsrf,'bank'),contactAt=yesterday(),nextAt=tomorrow();
 const remarks='Private-test-462\n<em>Literal markup</em>';
 const draft={mode:'record',supersedes:null,noteId:null,channel:'Phone call',contactAt,responseCode:'willing-to-book',remarks,schedule:'keep',nextAt:null};
 const input=(extra:Record<string,unknown>={})=>act('follow-up',{...draft,...extra},id);
 const record=async(extra:Record<string,unknown>={})=>sales.change(agent,aCsrf,await input(extra));
 const deliveries=async()=> (await owner.query(`SELECT (SELECT count(*) FROM rt_outbound_operations) outbound,
  (SELECT count(*) FROM rt_bank_authorisations) bank,(SELECT count(*) FROM rt_outbound_events) events`)).rows[0];
 const before=await state(),original=await sales.detail(agent,id),messages=await requests.messages(customer,id),sent=await deliveries();
 await denied(sales.change(customer,cCsrf,await input()),403);
 await denied(sales.activity(customer,id),403);await denied(sales.detail(customer,id),403);
 await denied(sales.activity(other,id),404);
 for(const invalid of [{responseCode:'constructor'},{responseCode:''},{channel:'unlisted'},{actor:'sales'},
  {outcome:'No answer'},{remarks:123},{remarks:'x'.repeat(1001)},{remarks:'a\u0000b'},
  {contactAt:tomorrow()},{contactAt:'2026-02-30T10:00:00.000Z'},{schedule:'set'},{nextAt},{schedule:'set',nextAt:yesterday()}]){
  await denied(record(invalid),400);
 }
 assert.equal((await sales.activity(agent,id)).items.length,0);
 for(const responseCode of ['unreachable','no-answer','wrong-number','other','other']){
  await record({responseCode,remarks:responseCode==='other'&&!(await sales.detail(agent,id)).followup?.remarks?remarks:''});
  const d=await sales.detail(agent,id);
  assert.equal(d.followup?.outcome,responseCode==='other'?'Other':'No answer');assert.equal(d.summary.progress,'New');
 }
 const call=await input({schedule:'set',nextAt});
 const results=await Promise.all([sales.change(agent,aCsrf,call),sales.change(agent,aCsrf,call)]);
 assert.deepEqual(results[0],results[1]);assert.deepEqual(await sales.change(agent,aCsrf,call),results[0]);
 const events=(await sales.activity(agent,id)).items;
 assert.equal(events.length,6);assert.equal(events[0].actor,'Isolated sales');assert.equal(events[0].contactAt,contactAt);
 assert.ok(Date.parse(events[0].at)>Date.parse(contactAt));assert.equal(events[0].remarks,remarks);
 assert.equal(events[0].responseCode,'willing-to-book');assert.equal(events[0].channel,'Phone call');
 assert.equal(events[1].remarks,undefined);assert.equal(events[2].remarks,remarks);
 await record();await record();
 assert.equal((await sales.activity(agent,id)).items.length,8);
 const d=await sales.detail(agent,id);assert.equal(d.summary.progress,'In progress');assert.equal(d.scheduledNext,nextAt);
 assert.equal(d.followup?.remarks,remarks);
 const reschedule=contact({mode:'reschedule',supersedes:d.followup!.id,contactAt,nextAt:null,schedule:'clear'});
 await sales.change(second,sCsrf,await act('follow-up',reschedule,id,second));
 const cleared=await sales.detail(agent,id);assert.equal(cleared.scheduledNext,null);assert.equal(cleared.followup?.responseCode,'willing-to-book');
 assert.equal(cleared.followup?.actor,d.followup?.actor);assert.equal(cleared.followup?.recordedAt,d.followup?.recordedAt);
 assert.equal(cleared.followup?.remarks,remarks);
 const event=(await sales.activity(agent,id)).items[0];
 assert.equal(event.actor,'Isolated second');assert.equal(event.kind,'reschedule');assert.equal(event.remarks,undefined);
 await record({mode:'correct',supersedes:cleared.followup!.id,responseCode:'callback'});
 for(const responseCode of ['site-visit','bank-assistance','own-funds','submit-documents','ready-to-book','not-interested'])await record({responseCode});
 const latest=await sales.detail(agent,id),after=await state();
 assert.equal(latest.summary.progress,'In progress');assert.equal(latest.assignment,original.assignment);assert.equal(latest.summary.funding,original.summary.funding);
 assert.deepEqual(latest.bank,original.bank);assert.deepEqual(unchanged(after),unchanged(before));assert.deepEqual(after.sales.visits,before.sales.visits);
 assert.deepEqual(await deliveries(),sent);assert.deepEqual(await requests.messages(customer,id),messages);
 const views=[await requests.detail(customer,id),await requests.activity(customer,id),await requests.acknowledgement(customer,id),
  await sales.detail(agent,otherRef),await sales.activity(agent,otherRef),after,await website.browse('grove'),
  (await owner.query('SELECT * FROM rt_audit')).rows,(await owner.query('SELECT * FROM rt_operations')).rows];
 assert.doesNotMatch(JSON.stringify(views),/Private-test-462|willing-to-book|responseCode/);
});

test('callback lifecycle, actual contact order, corrections and independent recorder',async()=>{
 const id=await request(customer,cCsrf);
 const read=()=>sales.detail(agent,id);
 const row=async()=>(await sales.queue(agent,{q:id})).items[0];
 const at=(minutes:number)=>new Date(Date.now()+minutes*60000).toISOString();
 const record=(fields:Record<string,unknown>)=>act('follow-up',{mode:'record',supersedes:null,channel:'Phone call',
  contactAt:at(-10),responseCode:'interested',...fields},id);
 await sales.change(agent,aCsrf,{reference:id,operationId:randomUUID(),action:'assign-self',language:'en',data:{}});
 await denied(sales.change(agent,aCsrf,await record({schedule:'complete'})),400,'sales_completion');
 const when=at(120),callAt=at(-6);
 const attempt=await record({responseCode:'no-answer',schedule:'set',nextAt:when});
 await sales.change(agent,aCsrf,attempt);
 assert.equal((await read()).summary.progress,'New');
 assert.equal((await read()).lastContact,null);
 await denied(sales.change(agent,aCsrf,await record({responseCode:'no-answer',schedule:'complete'})),400);
 await sales.change(second,sCsrf,await record({contactAt:callAt,channel:'Email',remarks:'One\nTwo'}));
 const missed=await record({contactAt:at(-5),responseCode:'unreachable',remarks:'Missed'});
 await sales.change(agent,aCsrf,missed);
 await sales.change(agent,aCsrf,await record({contactAt:at(-30),remarks:'Later entry for earlier call'}));
 const d=await read();
 assert.equal(d.scheduledNext,when);assert.equal((await row()).nextAt,when);
 assert.equal(d.lastInteraction?.remarks,'Missed');assert.equal(d.lastInteraction?.actor,d.recorder);
 assert.equal(d.lastContact?.actor,'Isolated second');assert.equal(d.lastContact?.channel,'Email');
 assert.equal(d.lastContact?.contactAt,callAt);assert.equal(d.lastContact?.remarks,'One\nTwo');
 const done=await record({schedule:'complete',contactAt:at(-4)});
 await sales.change(second,sCsrf,done);await sales.change(second,sCsrf,done);
 const saved=await read();
 assert.equal(saved.summary.progress,'In progress');assert.equal(saved.scheduledNext,null);
 assert.equal(saved.ownerId,(await service.me(agent)).id);assert.equal(saved.lastInteraction?.actor,'Isolated second');
 assert.equal(saved.completed,true);assert.equal((await row()).completed,true);
 assert.equal((await sales.activity(agent,id)).items.filter(e=>e.schedule==='complete').length,1);
 await sales.change(agent,aCsrf,await record({schedule:'set',nextAt:tomorrow(),contactAt:at(-3)}));
 const scheduled=await read();assert.equal(scheduled.completed,false);
 await sales.change(agent,aCsrf,await record({mode:'correct',supersedes:scheduled.followup!.id,contactAt:at(-3),responseCode:'wrong-number',schedule:'clear'}));
 const cleared=await read();
 assert.equal(cleared.lastContact?.contactAt,saved.lastInteraction?.contactAt);
 assert.equal(cleared.lastInteraction?.responseCode,'wrong-number');
 assert.equal(cleared.completed,false);assert.equal(cleared.scheduledNext,null);
 assert.equal((await row()).completed,false);assert.equal((await row()).nextAt,null);
});

test('self-assignment is atomic, staff-only and independent of enquiry progress and contact attribution',async()=>{
 const a=await service.me(agent),b=await service.me(second);
 const adminId=randomUUID(),readerId=randomUUID(),inactiveId=randomUUID();
 for(const [id,user,role] of [[adminId,'lead','admin'],[readerId,'observer','sales'],[inactiveId,'past','sales']]){
  await owner.query('INSERT INTO rt_accounts(id,login,password_hash,role,name,active,permission_overrides) VALUES($1,$2,$3,$4,$5,$6,$7)',
   [id,user,await passwordHash(password),role,'Team '+user,id!==inactiveId,JSON.stringify(id===readerId?{'sales:change':'deny'}:{})]);
 }
 const admin=await service.signIn({login:'lead',password},'lead'),reader=await service.signIn({login:'observer',password},'observer');
 const adminCsrf=(await service.me(admin)).csrf,readerCsrf=(await service.me(reader)).csrf;
 const reference=await request(customer,cCsrf,'bank'),samePlot=await request(other,oCsrf);
 const claim=(ref=reference)=>({operationId:randomUUID(),reference:ref,action:'assign-self',language:'en',data:{}});
 const reassign=(agentId:string,expectedAssignment:string|null)=>({...claim(),action:'reassign',data:{agentId,expectedAssignment}});
 const before=await sales.detail(agent,reference),publicBefore=await requests.detail(customer,reference),original=await state();
 assert.ok(before.canAssignSelf);assert.equal(before.ownerId,null);
 assert.equal((await sales.detail(reader,reference)).canAssignSelf,false);
 await denied(sales.change(reader,readerCsrf,claim()),403);await denied(sales.change(customer,cCsrf,claim()),403);
 await denied(sales.change(admin,adminCsrf,claim()),403);await denied(sales.change(agent,'bad',claim()),403);
 await denied(sales.agents(agent,reference),403);
 assert.deepEqual((await sales.agents(admin,reference)).map(v=>v.id).sort(),[a.id,b.id].sort());
 await denied(sales.change(agent,aCsrf,reassign(b.id,null)),403);
 for(const data of [{agentId:b.id},{ownerId:b.id},{assignment:'sales'},{actor:a.id}]){
  assert.equal((await post('sales-workspace/change',{...claim(),data})).status,400);
 }
 await denied(sales.change(agent,aCsrf,await act('follow-up',{...contact(),ownerId:b.id},reference)),400);
 await denied(sales.change(agent,aCsrf,{...claim(),action:'release'}),400);
 await owner.query("CREATE FUNCTION fail_assignment_fixture() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test failure'; END $$; CREATE TRIGGER fail_assignment BEFORE INSERT ON rt_operations FOR EACH ROW EXECUTE FUNCTION fail_assignment_fixture()");
 try{await assert.rejects(sales.change(agent,aCsrf,claim()));assert.deepEqual(await state(),original);}
 finally{await owner.query('DROP TRIGGER fail_assignment ON rt_operations; DROP FUNCTION fail_assignment_fixture()');}
 const first=claim(),secondInput=claim();
 const race=await Promise.allSettled([sales.change(agent,aCsrf,first),sales.change(second,sCsrf,secondInput)]);
 assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
 const lost=race.find(r=>r.status==='rejected');assert.ok(lost&&lost.reason instanceof ApiError&&lost.reason.status===409&&lost.reason.code==='sales_assigned');
 const winner=race[0].status==='fulfilled',winnerId=winner?a.id:b.id,loserId=winner?b.id:a.id;
 const token=winner?agent:second,csrf=winner?aCsrf:sCsrf;
 const claimed=await sales.detail(agent,reference);
 assert.equal(claimed.ownerId,winnerId);assert.equal(claimed.canAssignSelf,false);assert.equal(claimed.summary.progress,'New');
 assert.equal(claimed.assignmentVersion,winner?first.operationId:secondInput.operationId);
 assert.equal((await sales.detail(second,reference)).ownerId,winnerId);
 assert.equal((await sales.queue(agent,{q:reference})).items[0].ownerId,winnerId);
 assert.equal((await sales.detail(agent,samePlot)).ownerId,null);
 await Promise.all([sales.change(token,csrf,winner?first:secondInput),sales.change(token,csrf,claim())]);
 const current=await sales.detail(agent,reference);assert.equal(current.assignedAt,claimed.assignedAt);
 assert.equal((await sales.activity(agent,reference)).items.length,1);
 assert.deepEqual(await requests.detail(customer,reference),publicBefore);
 assert.doesNotMatch(JSON.stringify([await requests.activity(customer,reference),await requests.messages(customer,reference)]),/assign-self|Isolated sales|Isolated second/);
 assert.deepEqual(unchanged(await state()),unchanged(original));assert.deepEqual(claimed.bank,before.bank);
 for(const id of [readerId,inactiveId,adminId,(await service.me(customer)).id,winnerId])
  await denied(sales.change(admin,adminCsrf,reassign(id,claimed.assignmentVersion)),409);
 await denied(sales.change(admin,adminCsrf,reassign(loserId,null)),409,'sales_assignment_stale');
 const move=reassign(loserId,claimed.assignmentVersion);
 await sales.change(admin,adminCsrf,move);await sales.change(admin,adminCsrf,move);
 await denied(sales.change(admin,adminCsrf,reassign(winnerId,claimed.assignmentVersion)),409,'sales_assignment_stale');
 await denied(sales.change(token,csrf,claim()),409,'sales_assigned');
 const history=(await sales.activity(agent,reference)).items;
 assert.equal(history.length,2);assert.equal(history[1].ownership?.previous,null);assert.equal(history[1].ownership?.owner.id,winnerId);
 assert.equal(history[0].ownership?.actor.id,adminId);assert.equal(history[0].ownership?.previous?.id,winnerId);
 assert.equal(history[0].ownership?.owner.id,loserId);assert.equal(history[0].ownership?.enquiryId,reference);
 assert.equal((await sales.detail(agent,reference)).ownerId,loserId);
 const call=await act('follow-up',contact(),samePlot,second);await sales.change(second,sCsrf,call);
 const prior=await sales.detail(agent,samePlot);assert.equal(prior.ownerId,null);
 const pending=await act('follow-up',contact(),samePlot,second);
 await sales.change(agent,aCsrf,claim(samePlot));const after=await sales.detail(agent,samePlot);
 assert.deepEqual(after.followup,prior.followup);assert.equal(after.scheduledNext,prior.scheduledNext);
 assert.equal(after.revision,prior.revision);assert.equal(after.summary.progress,'In progress');
 await sales.change(second,sCsrf,pending);
 assert.equal((await sales.detail(second,samePlot)).ownerId,a.id);
 assert.equal((await sales.activity(agent,samePlot)).items.filter(i=>i.ownership).length,1);
 await sales.change(agent,aCsrf,await act('close',close(),samePlot));
 const locked=await sales.detail(agent,samePlot);assert.equal(locked.canAssignSelf,false);
 await denied(sales.change(agent,aCsrf,claim(samePlot)),409,'sales_closed');
 await denied(sales.change(admin,adminCsrf,{...reassign(b.id,locked.assignmentVersion),reference:samePlot}),409,'sales_closed');
});

test('paginated queue/activity and legacy endpoints preserve strict scope and no financial state transitions',async()=>{
 for(let i=0;i<22;i++){await owner.query("UPDATE rt_login_limits SET window_start=clock_timestamp()-interval '1 hour'");await request(customer,cCsrf);}
 const first=await sales.queue(agent,{});assert.equal(first.items.length,20);assert.ok(first.next);await request(customer,cCsrf);const earlier=await sales.queue(agent,{before:first.next});assert.ok(earlier.items.length);assert.ok(earlier.items.every(v=>!first.items.some(x=>x.summary.reference===v.summary.reference)));
 assert.equal((await sales.queue(agent,{q:otherRef})).items.length,1);
 for(const action of ['close','reopen','link','follow-up','quote-generate'])assert.equal((await post('sales/enquiries/change',{operationId:randomUUID(),request:{action}})).status,410);
 await denied(sales.change(agent,'invalid',await act('follow-up',contact())),403);
 const id=(await service.me(second)).id;await owner.query('UPDATE rt_accounts SET permission_overrides=$2 WHERE id=$1',[id,JSON.stringify({'sales:change':'deny'})]);second=await service.signIn({login:'second',password},'read-only');sCsrf=(await service.me(second)).csrf;assert.equal((await sales.detail(second,ref)).canChange,false);
 const restricted=await act('follow-up',{mode:'record',supersedes:null,channel:'Phone call',contactAt:yesterday(),responseCode:'interested',schedule:'set',nextAt:tomorrow()},ref,second);
 await denied(sales.change(second,sCsrf,restricted),403);
 await denied(sales.change(second,sCsrf,await act('close',close(),ref,second)),403);
 await owner.query("UPDATE rt_accounts SET role='marketing',permission_overrides='{}' WHERE id=$1",[id]);second=await service.signIn({login:'second',password},'marketing');await denied(sales.detail(second,ref),403);
 await owner.query('UPDATE rt_accounts SET access_revision=access_revision+1 WHERE id=$1',[(await service.me(agent)).id]);await denied(sales.detail(agent,ref),401);
});
