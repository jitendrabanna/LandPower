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
 for(const file of ['schema.sql','phase2.sql','customer-verification.sql','site-visits.sql','simplified-signup.sql','account-access.sql','admin-users.sql','gallery-capacity.sql','public-translations.sql','account-contacts.sql','bot-protection.sql','request-workspace.sql','sales-workspace.sql','request-integrations.sql','whatsapp.sql','whatsapp-routing.sql','website-appearance.sql','customer-access.sql'])await owner.query(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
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
 await sales.change(agent,aCsrf,await act('follow-up',contact(),legacyRef));d=await sales.detail(agent,legacyRef);assert.equal(d.scheduledDate,null);assert.ok(d.scheduledNext);
 await sales.change(agent,aCsrf,await act('close',close({followupDisposition:'cancel'}),legacyRef));d=await sales.detail(agent,legacyRef);assert.equal(d.scheduledNext,null);assert.equal(d.scheduledDate,null);
});
test('paginated queue/activity and legacy endpoints preserve strict scope and no financial state transitions',async()=>{
 for(let i=0;i<22;i++){await owner.query("UPDATE rt_login_limits SET window_start=clock_timestamp()-interval '1 hour'");await request(customer,cCsrf);}
 const first=await sales.queue(agent,{});assert.equal(first.items.length,20);assert.ok(first.next);await request(customer,cCsrf);const earlier=await sales.queue(agent,{before:first.next});assert.ok(earlier.items.length);assert.ok(earlier.items.every(v=>!first.items.some(x=>x.summary.reference===v.summary.reference)));
 assert.equal((await sales.queue(agent,{q:otherRef})).items.length,1);
 for(const action of ['close','reopen','link','follow-up','quote-generate'])assert.equal((await post('sales/enquiries/change',{operationId:randomUUID(),request:{action}})).status,410);
 await denied(sales.change(agent,'invalid',await act('follow-up',contact())),403);
 const id=(await service.me(second)).id;await owner.query('UPDATE rt_accounts SET permission_overrides=$2 WHERE id=$1',[id,JSON.stringify({'sales:change':'deny'})]);second=await service.signIn({login:'second',password},'read-only');sCsrf=(await service.me(second)).csrf;assert.equal((await sales.detail(second,ref)).canChange,false);await denied(sales.change(second,sCsrf,await act('close',close(),ref,second)),403);
 await owner.query("UPDATE rt_accounts SET role='marketing',permission_overrides='{}' WHERE id=$1",[id]);second=await service.signIn({login:'second',password},'marketing');await denied(sales.detail(second,ref),403);
 await owner.query('UPDATE rt_accounts SET access_revision=access_revision+1 WHERE id=$1',[(await service.me(agent)).id]);await denied(sales.detail(agent,ref),401);
});
