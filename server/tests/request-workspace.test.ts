import sharp from 'sharp';
import {RequestWorkspaceService} from '../request-workspace.ts';
import {requestPdf} from './request-fixtures.ts';
import {prepareRequestFile} from '../request-files.ts';
import {publicText} from '../../src/domain/publicLocale.ts';
import {REQUEST_MESSAGE_TEMPLATES} from '../../src/domain/requestWorkspace.ts';
import type {RequestAction} from '../../src/domain/requestWorkspace.ts';
import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFileSync,mkdtempSync,writeFileSync,rmSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Pool} from 'pg';
import {DatabaseService} from '../service.ts';
import {JourneyService} from '../journey.ts';
import {BookingRequestService} from '../booking-requests.ts';
import {WebsiteViewService} from '../website-views.ts';
import {WorkspaceService} from '../workspace.ts';
import {grantRuntime} from '../permissions.ts';
import {ApiError,passwordHash,protection} from '../security.ts';
import {FixtureVerification,registeredCustomer} from './verification-fixture.ts';
import {application} from '../http.ts';

import type {BookingRequestInput} from '../../src/domain/bookingRequest.ts';
import type {DemoState} from '../../src/domain/types.ts';
const name='radiant_request_test_'+randomBytes(8).toString('hex'),manager=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL});
const ownerURL=new URL(process.env.MIGRATION_DATABASE_URL!),runtimeURL=new URL(process.env.DATABASE_URL!);ownerURL.pathname=runtimeURL.pathname='/'+name;
const owner=new Pool({connectionString:ownerURL.toString()}),runtime=new Pool({connectionString:runtimeURL.toString()}),secrets=protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex'));
const service=new DatabaseService(runtime,secrets,new FixtureVerification()),journey=new JourneyService(service),booking=new BookingRequestService(service),website=new WebsiteViewService(service),workspace=new WorkspaceService(service),requests=new RequestWorkspaceService(service);
const password=randomBytes(24).toString('base64url'),origin='http://127.0.0.1';const server=application(service,origin,false);
let customer='',other='',sales='',csrf='',otherCsrf='',salesCsrf='',base='',plotId='',ref='',otherRef='';
const state=()=>service.transaction(db=>journey.state(db));
const denied=(p:Promise<unknown>,status:number,code?:string)=>assert.rejects(p,e=>e instanceof ApiError&&e.status===status&&(!code||e.code===code));
const business=(s:DemoState)=>({catalog:s.catalog,purchases:s.purchases,attempts:s.attempts,finance:s.finance,collections:s.collections,documents:s.documents,registration:s.registration,bankLoans:s.bankLoans,visits:s.sales.visits,quotations:s.sales.quotations});
const body=async(extra:Partial<BookingRequestInput>={},session=customer):Promise<BookingRequestInput>=>({operationId:randomUUID(),ventureId:'grove',plotId,contextToken:(await booking.context(session,'grove',plotId)).contextToken,funding:'own',language:'en',sourceRoute:'/#explore?plot='+plotId,...extra});
async function replaceState(s:DemoState){await owner.query('INSERT INTO rt_demo_journey(id,state) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET state=EXCLUDED.state',[JSON.stringify(s)]);}
before(async()=>{
 assert.match(name,/^radiant_request_test_[a-f0-9]{16}$/);await manager.query('CREATE DATABASE "'+name+'"');
 for(const file of ['schema.sql','phase2.sql','customer-verification.sql','site-visits.sql','simplified-signup.sql','account-access.sql','admin-users.sql','gallery-capacity.sql','public-translations.sql','account-contacts.sql','bot-protection.sql','request-workspace.sql','sales-workspace.sql','request-integrations.sql','whatsapp.sql','whatsapp-routing.sql','website-appearance.sql','customer-access.sql'])await owner.query(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
 // These tests exercise signed-in customers in a disposable database.
 await owner.query('UPDATE rt_website_settings SET customer_login_enabled=true');
 const db=await owner.connect();try{await grantRuntime(db);}finally{db.release();}
 for(const role of ['sales','admin'])await owner.query('INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,$2,$3,$4,$5)',[randomUUID(),role,await passwordHash(password),role,'Isolated Booking '+role]);
 sales=await service.signIn({login:'sales',password},'sales');await service.signIn({login:'admin',password},'admin');
 customer=await registeredCustomer(service,{customer:{name:'Isolated Request Owner',email:'booking-owner@example.test',mobile:'+91 00000 00000',aadhaar:'200000000046',pan:''},password,acknowledge:true},'owner');
 other=await registeredCustomer(service,{customer:{name:'Isolated Other Owner',email:'booking-other@example.test',mobile:'+91 00000 00001',aadhaar:'300000000050',pan:''},password,acknowledge:true},'other');
 salesCsrf=(await service.me(sales)).csrf;csrf=(await service.me(customer)).csrf;otherCsrf=(await service.me(other)).csrf;
 const browse=await website.browse('grove');plotId=browse.plots.find(p=>browse.facts[p.id].bookable)!.id;
 ref=(await booking.submit(customer,csrf,await body(),'request-owner')).reference;otherRef=(await booking.submit(other,otherCsrf,await body({},other),'request-other')).reference;
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+(server.address() as {port:number}).port;
});
after(async()=>{await new Promise<void>(resolve=>server.close(()=>resolve()));await runtime.end();await owner.end();assert.match(name,/^radiant_request_test_[a-f0-9]{16}$/);await manager.query('DROP DATABASE "'+name+'"');await manager.end();});

const act=(action:RequestAction['action'],data:Record<string,unknown>,reference=ref,language:RequestAction['language']='en'):RequestAction=>({operationId:randomUUID(),reference,action,data,language});
const png=()=>sharp({create:{width:24,height:24,channels:3,background:'#ffffff'}}).png().toBuffer();
const upload=(doc:{id:string;revision:number},bytes:Buffer,filename='private-INR-987654.png',mime='image/png')=>act('upload',{documentId:doc.id,expectedRevision:doc.revision,filename,mime,base64:bytes.toString('base64')});
const get=(path:string,token=customer)=>fetch(base+'/api/'+path,{headers:{Cookie:'radiant_local_session='+token}});
const post=(path:string,input:unknown,token=customer,xcsrf=csrf)=>fetch(base+'/api/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:'radiant_local_session='+token,'X-CSRF-Token':xcsrf},body:JSON.stringify(input)});
test('same canonical parent, permissions, duplicate requirements and original submission acknowledgement',async()=>{
 const before=await state(),ack=await requests.acknowledgement(customer,ref),b=before.sales.enquiries.find(e=>e.id===ref)!;
 assert.equal(ack.submittedAt,b.createdAt);assert.equal(ack.reference,ref);assert.equal(ack.funding,'own');
 assert.ok((await requests.list(customer)).items.some(e=>e.reference===ref));assert.ok(!(await requests.list(other)).items.some(e=>e.reference===ref));
 await Promise.all([requests.detail(other,ref),requests.messages(other,ref),requests.activity(other,ref),requests.acknowledgement(other,ref)].map(read=>denied(read,404)));
 await denied(requests.change(customer,csrf,act('request-documents',{types:['supporting'],instruction:'clear'})),403);
 const input=act('request-documents',{types:['supporting','pan'],instruction:'clear'}),[one,two]=await Promise.all([requests.change(sales,salesCsrf,input),requests.change(sales,salesCsrf,input)]);assert.deepEqual(one,two);
 assert.equal((await requests.detail(customer,ref)).documents.length,2);
 assert.equal((await requests.change(sales,salesCsrf,{...input,operationId:randomUUID()})).unchanged,true);
 assert.deepEqual(await requests.acknowledgement(customer,ref),ack);assert.equal((await state()).sales.enquiries.length,before.sales.enquiries.length);assert.deepEqual(business(await state()),business(before));
});
test('private upload is atomic, idempotent and never appears in HTTP metadata or original file routes',async()=>{
 const doc=(await requests.detail(customer,ref)).documents.find(d=>d.type==='supporting')!,bytes=await png(),input=upload(doc,bytes),before=await state();
 const [one,two]=await Promise.all([requests.change(customer,csrf,input),requests.change(customer,csrf,input)]);assert.deepEqual(one,two);
 const current=(await requests.detail(customer,ref)).documents.find(d=>d.id===doc.id)!;assert.equal(current.current?.id,one.id);assert.equal(current.current?.preview,null);assert.equal(current.state,'Received');assert.equal(current.versionCount,1);
 const raw=(await owner.query('SELECT original,private_filename FROM rt_request_document_versions WHERE id=$1',[one.id])).rows[0];assert.deepEqual(raw.original,bytes);assert.equal(raw.private_filename,'private-INR-987654.png');
 for(const path of ['detail','messages','activity','versions?document='+doc.id]){const r=await get('request-workspace/'+path+(path.includes('?')?'&':'?')+'reference='+ref);assert.equal(r.status,200);assert.doesNotMatch(await r.text(),/987654|private_filename|original|base64|pricePaise/);}
 for(const path of ['originals/','files/','copies/'])assert.equal((await get('request-workspace/'+path+one.id+'?reference='+ref)).status,404);
 await denied(requests.originalForReview(customer,ref,one.id),403);await denied(requests.change(other,otherCsrf,{...input,operationId:randomUUID()}),404);
 await denied(requests.change(customer,csrf,{...input,operationId:randomUUID(),reference:otherRef}),404);
 await denied(requests.change(customer,csrf,{...input,operationId:randomUUID(),data:{...input.data,approved:true}}),400);
 await assert.rejects(runtime.query('UPDATE rt_request_document_versions SET original=$1 WHERE id=$2',[Buffer.from('overwrite'),one.id]),/permission denied/);
 assert.deepEqual(business(await state()),business(before));
});
test('only approved exact-source display copies reach both roles; replacements cannot inherit review or preview',async()=>{
 let doc=(await requests.detail(customer,ref)).documents.find(d=>d.type==='supporting')!;const original=await requests.originalForReview(sales,ref,doc.current!.id),safe=requestPdf(),input={operationId:randomUUID(),reference:ref,action:'publish-copy',data:{versionId:doc.current!.id,sourceChecksum:original.checksum,expectedPublicationRevision:0,filename:'site-visit-note.pdf',mime:'application/pdf',base64:safe.toString('base64'),attestation:'reviewed-amount-free'}};
 await denied(requests.offsite(customer,csrf,input),403);await denied(requests.offsite(sales,salesCsrf,{...input,data:{...input.data,sourceChecksum:'0'.repeat(64)}}),409);
 const published=await requests.offsite(sales,salesCsrf,input);assert.deepEqual(await requests.offsite(sales,salesCsrf,input),published);
 for(const token of [customer,sales]){const response=await get('request-workspace/copies/'+published.id+'?reference='+ref,token);assert.equal(response.status,200);assert.match(response.headers.get('cache-control')! ,/no-store/);assert.deepEqual(Buffer.from(await response.arrayBuffer()),safe);assert.doesNotMatch(response.headers.get('content-disposition')!,/private|987654/);}
 assert.equal((await get('request-workspace/copies/'+published.id+'?reference='+ref,other)).status,404);
 assert.equal((await get('request-workspace/copies/'+published.id+'?reference='+otherRef)).status,404);
 const exactVersion=doc.current!.id,review=act('review',{documentId:doc.id,versionId:exactVersion,expectedRevision:doc.revision,decision:'Under review'});await requests.change(sales,salesCsrf,review);
 doc=(await requests.detail(customer,ref)).documents.find(d=>d.id===doc.id)!;await requests.change(customer,csrf,upload(doc,await png(),'replacement.png'));
 const replacement=(await requests.detail(customer,ref)).documents.find(d=>d.id===doc.id)!;assert.equal(replacement.current!.number,2);assert.equal(replacement.current!.preview,null);assert.equal(replacement.current!.review,'Received');assert.equal(replacement.state,'Received');
 await denied(requests.change(sales,salesCsrf,{...review,operationId:randomUUID(),data:{...review.data,expectedRevision:replacement.revision}}),409);
 await denied(requests.offsite(sales,salesCsrf,{...input,operationId:randomUUID(),data:{...input.data,expectedPublicationRevision:1}}),409);
 const history=await requests.history(customer,ref,doc.id);assert.equal(history.items.length,2);assert.equal(history.items[1].preview!.id,published.id);assert.deepEqual((await requests.originalForReview(sales,ref,exactVersion)).bytes,original.bytes);
});
test('publication corrections retain immutable originals, require the latest publication revision, and retire older copy URLs',async()=>{
 const doc=(await requests.detail(customer,ref)).documents.find(d=>d.type==='supporting')!,source=await requests.originalForReview(sales,ref,doc.current!.id);
 const input={operationId:randomUUID(),reference:ref,action:'publish-copy',data:{versionId:doc.current!.id,sourceChecksum:source.checksum,expectedPublicationRevision:0,filename:'note.png',mime:'image/png',base64:(await png()).toString('base64'),attestation:'reviewed-amount-free'}};
 const first=await requests.offsite(sales,salesCsrf,input);await denied(requests.offsite(sales,salesCsrf,{...input,operationId:randomUUID()}),409);
 const second=await requests.offsite(sales,salesCsrf,{...input,operationId:randomUUID(),data:{...input.data,expectedPublicationRevision:1}});
 await denied(requests.copy(customer,ref,first.id),404);assert.equal((await requests.copy(customer,ref,second.id)).mime,'image/png');
 assert.equal((await owner.query('SELECT count(*) FROM rt_request_display_copies WHERE source_version=$1',[doc.current!.id])).rows[0].count,'2');
});
test('templates preserve writer language and callback intent without changing business state or fabricating events',async()=>{
 const before=await state(),count=before.sales.enquiries.length,input=act('message',{templateId:'customer-callback'},ref,'te'),one=await requests.change(customer,csrf,input);assert.deepEqual(await requests.change(customer,csrf,input),one);
 const message=(await requests.messages(sales,ref)).items.find(m=>m.id===one.id)!;assert.equal(message.author,'customer');assert.equal(message.language,'te');assert.equal(message.body,publicText('te',REQUEST_MESSAGE_TEMPLATES['customer-callback'].text));assert.equal(message.state,'Published');
 await requests.change(sales,salesCsrf,act('message',{templateId:'sales-upload'},ref,'hi'));
 await denied(requests.change(customer,csrf,act('message',{templateId:'sales-contact'})),400);await denied(requests.change(customer,csrf,act('message',{templateId:'customer-update',body:'INR 987654'})),400);
 assert.equal((await requests.activity(customer,ref)).items.filter(e=>e.kind==='callback-requested').length,1);
 assert.equal((await state()).sales.enquiries.length,count);assert.equal((await state()).sales.enquiries.find(e=>e.id===ref)!.progress,before.sales.enquiries.find(e=>e.id===ref)!.progress);assert.deepEqual(business(await state()),business(before));
});
test('custom original text is private until exact-source human approval; correction history and source channel remain truthful',async()=>{
 const raw='Please call me. The budget discussed was INR 987654.',capture={operationId:randomUUID(),reference:ref,action:'capture-note',data:{body:raw,language:'en',channel:'Telephone'}};
 const saved=await requests.offsite(sales,salesCsrf,capture),pending=(await requests.messages(customer,ref)).items.find(m=>m.id===saved.id)!;assert.equal(pending.body,null);assert.equal(pending.state,'Received for review');assert.equal(pending.author,'sales-recorded');assert.equal(pending.source,'Telephone');
 const source=await requests.messageForReview(sales,ref,saved.id);assert.equal(source.message.text,raw);
 const input={operationId:randomUUID(),reference:ref,action:'publish-text',data:{messageId:saved.id,sourceChecksum:source.sourceChecksum,expectedPublicationRevision:0,body:'Please call me to discuss my request.',language:'en',attestation:'reviewed-amount-free'}};
 await denied(requests.offsite(sales,salesCsrf,{...input,data:{...input.data,sourceChecksum:'0'.repeat(64)}}),409);
 await denied(requests.offsite(sales,salesCsrf,{...input,data:{...input.data,body:raw}}),400);
 await requests.offsite(sales,salesCsrf,input);const display=(await requests.messages(customer,ref)).items.find(m=>m.id===saved.id)!;assert.equal(display.body,input.data.body);assert.equal(display.approvalRevision,1);assert.equal((await requests.messageForReview(sales,ref,saved.id)).message.text,raw);
 await requests.offsite(sales,salesCsrf,{...input,operationId:randomUUID(),data:{...input.data,expectedPublicationRevision:1,body:'Please contact me to discuss my request.'}});
 assert.equal((await requests.messages(customer,ref)).items.find(m=>m.id===saved.id)!.approvalRevision,2);
 const inbox=await get('sales/enquiries',sales);assert.equal(inbox.status,200);assert.doesNotMatch(await inbox.text(),/987654|budget discussed/);assert.ok((await workspace.salesInbox(sales)).enquiries.find(e=>e.id===ref)!.messages.some(m=>m.text===raw));
 for(const path of ['detail','messages','activity'])assert.doesNotMatch(await (await get('request-workspace/'+path+'?reference='+ref)).text(),/987654|budget discussed/);
 assert.equal((await post('request-workspace/publish',input,sales,salesCsrf)).status,404);
 assert.equal((await post('journey/change',{operationId:randomUUID(),action:'enquiry',data:{action:'message',enquiryId:ref,message:raw}})).status,410);
});
test('an operation-ledger failure rolls back document bytes, association, review and messages; recovery seals an unsent action',async()=>{
 const doc=(await requests.detail(customer,ref)).documents.find(d=>d.type==='pan')!,input=upload(doc,await png()),before=await requests.detail(customer,ref),message=act('message',{templateId:'customer-update'}),original=await state();
 await owner.query("CREATE FUNCTION fail_request_fixture() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='request-workspace' THEN RAISE EXCEPTION 'isolated failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_request BEFORE INSERT ON rt_operations FOR EACH ROW EXECUTE FUNCTION fail_request_fixture()");
 try{await assert.rejects(requests.change(customer,csrf,input));await assert.rejects(requests.change(customer,csrf,message));assert.deepEqual(await requests.detail(customer,ref),before);assert.deepEqual(await state(),original);assert.equal((await owner.query('SELECT count(*) FROM rt_request_document_versions WHERE document_id=$1',[doc.id])).rows[0].count,'0');}finally{await owner.query('DROP TRIGGER fail_request ON rt_operations; DROP FUNCTION fail_request_fixture()');}
 const committed=await requests.change(customer,csrf,input);assert.deepEqual((await service.recover(customer,csrf,{operationId:input.operationId})).result,committed);
 const cancel=act('message',{templateId:'customer-update'});assert.equal((await service.recover(customer,csrf,{operationId:cancel.operationId})).action,'cancelled');await denied(requests.change(customer,csrf,cancel),409);
 await denied(requests.change(customer,'invalid',act('message',{templateId:'customer-update'})),403);
});
test('PDF/image validation rejects active, corrupt, oversized and unsupported files without exposing original diagnostics',async()=>{
 assert.equal((await prepareRequestFile('neutral.pdf',requestPdf(undefined,2).toString('base64'),'application/pdf')).pages,2);
 for(const [name,bytes,mime] of [['script.pdf',requestPdf(undefined,1,true),'application/pdf'],['too-many.pdf',requestPdf(undefined,21),'application/pdf'],['broken.pdf',Buffer.from('%PDF-1.4 broken'),'application/pdf'],['broken.png',Buffer.from('not a png'),'image/png']] as const)await denied(prepareRequestFile(name,bytes.toString('base64'),mime),422,'document_invalid');
 await denied(prepareRequestFile('unsafe.svg',Buffer.from('<svg/>').toString('base64'),'image/svg+xml'),415);
 await denied(prepareRequestFile('large.pdf','A'.repeat(Math.ceil(10*1024*1024/3)*4+4),'application/pdf'),413);
 await denied(prepareRequestFile('mismatch.png',(await png()).toString('base64'),'application/pdf'),415);
});
test('a synthetic financial PDF text layer and amount-bearing filename remain private until a separate neutral copy is approved',async()=>{
 await requests.change(sales,salesCsrf,act('request-documents',{types:['receipt'],instruction:'receipt'},otherRef));
 const doc=(await requests.detail(other,otherRef)).documents[0],bytes=requestPdf(['SYNTHETIC TEST PAYMENT PROOF - NOT A REAL RECEIPT','INR 987654 - TEST FIGURE ONLY','No money was received.'],2);
 const input={...upload(doc,bytes,'test-INR-987654.pdf','application/pdf'),reference:otherRef},result=await requests.change(other,otherCsrf,input);
 const original=await requests.originalForReview(sales,otherRef,result.id);assert.deepEqual(original.bytes,bytes);
 for(const token of [other,sales]){const r=await get('request-workspace/detail?reference='+otherRef,token);const text=await r.text();assert.doesNotMatch(text,/987654|INR|TEST FIGURE|base64|original/);assert.equal(JSON.parse(text).documents[0].current.preview,null);}
 const copy=requestPdf(['SYNTHETIC TEST PAYMENT PROOF - NOT A REAL RECEIPT','No money was received.'],2);
 const publication=await requests.offsite(sales,salesCsrf,{operationId:randomUUID(),reference:otherRef,action:'publish-copy',data:{versionId:result.id,sourceChecksum:original.checksum,expectedPublicationRevision:0,filename:'site-visit-note.pdf',mime:'application/pdf',base64:copy.toString('base64'),attestation:'reviewed-amount-free'}});
 assert.deepEqual((await requests.copy(other,otherRef,publication.id)).bytes,copy);assert.notDeepEqual(copy,bytes);assert.deepEqual((await requests.originalForReview(sales,otherRef,result.id)).bytes,bytes);
 for(const method of [()=>requests.history(customer,otherRef,doc.id),()=>requests.copy(customer,otherRef,publication.id),()=>requests.acknowledgement(customer,otherRef)])await denied(method(),404);
});
test('acceptance is version-specific, locks replacement until Sales requests it, and confirms no payment or allocation',async()=>{
 const before=await state();let doc=(await requests.detail(customer,ref)).documents.find(d=>d.type==='supporting')!;
 await denied(requests.change(customer,csrf,act('review',{documentId:doc.id,versionId:doc.current!.id,expectedRevision:doc.revision,decision:'Accepted for this request'})),403);
 await requests.change(sales,salesCsrf,act('review',{documentId:doc.id,versionId:doc.current!.id,expectedRevision:doc.revision,decision:'Accepted for this request'}));
 doc=(await requests.detail(customer,ref)).documents.find(d=>d.id===doc.id)!;assert.equal(doc.canUpload,false);assert.equal(doc.current!.review,'Accepted for this request');
 await denied(requests.change(customer,csrf,upload(doc,await png())),409,'document_accepted');
 await requests.change(sales,salesCsrf,act('review',{documentId:doc.id,versionId:doc.current!.id,expectedRevision:doc.revision,decision:'Replacement requested'}));
 assert.equal((await requests.detail(customer,ref)).documents.find(d=>d.id===doc.id)!.canUpload,true);assert.deepEqual(business(await state()),business(before));
});
test('a local module worker is delivered as JavaScript with compression and nosniff preserved',async()=>{
 const directory=mkdtempSync(join(tmpdir(),'radiant-request-worker-')),worker='export const fixture = true;'.repeat(100),http=application(service,origin,false,directory);
 writeFileSync(join(directory,'worker.mjs'),worker);
 await new Promise<void>(r=>http.listen(0,'127.0.0.1',r));
 try{const response=await fetch('http://127.0.0.1:'+(http.address() as {port:number}).port+'/worker.mjs',{headers:{'Accept-Encoding':'gzip'}});assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'text/javascript');assert.equal(response.headers.get('x-content-type-options'),'nosniff');assert.equal(response.headers.get('content-encoding'),'gzip');assert.equal(await response.text(),worker);}finally{await new Promise<void>(r=>http.close(()=>r()));rmSync(join(directory,'worker.mjs'));rmdirSync(directory);}
});
test('stable pagination, closed history and read-only/revoked/non-Sales permissions hold across every shared action',async()=>{
 for(let i=0;i<23;i++)await requests.change(customer,csrf,act('message',{templateId:'customer-update'}));
 const latest=await requests.messages(customer,ref);assert.equal(latest.items.length,20);assert.ok(latest.next);
 await requests.change(customer,csrf,act('message',{templateId:'customer-update'}));const earlier=await requests.messages(customer,ref,latest.next);assert.ok(earlier.items.length);assert.ok(earlier.items.every(m=>!latest.items.some(v=>v.id===m.id)));
 const original=await state(),closed=structuredClone(original),e=closed.sales.enquiries.find(e=>e.id===ref)!;e.progress='Closed';e.nextAction='';e.followUpDate='';await replaceState(closed);
 try{const detail=await requests.detail(customer,ref);assert.equal(detail.canWrite,false);assert.ok(detail.documents.every(d=>!d.canUpload));await denied(requests.change(customer,csrf,act('message',{templateId:'customer-update'})),409);assert.ok((await requests.messages(customer,ref)).items.length);}finally{await replaceState(original);}
 const account=(await service.me(sales)).id;
 await owner.query("UPDATE rt_accounts SET permission_overrides=$2 WHERE id=$1",[account,JSON.stringify({'sales:change':'deny'})]);
 sales=await service.signIn({login:'sales',password},'readonly');salesCsrf=(await service.me(sales)).csrf;
 try{assert.equal((await requests.detail(sales,ref)).canManage,false);await denied(requests.change(sales,salesCsrf,act('message',{templateId:'sales-contact'})),403);}finally{await owner.query('UPDATE rt_accounts SET permission_overrides=$2 WHERE id=$1',[account,'{}']);}
 await owner.query("UPDATE rt_accounts SET role='marketing' WHERE id=$1",[account]);
 sales=await service.signIn({login:'sales',password},'marketing');
 try{await denied(requests.detail(sales,ref),403);}finally{await owner.query("UPDATE rt_accounts SET role='sales' WHERE id=$1",[account]);}
 sales=await service.signIn({login:'sales',password},'revoke');
 await owner.query('UPDATE rt_accounts SET access_revision=access_revision+1 WHERE id=$1',[account]);await denied(requests.detail(sales,ref),401);
});

test('upgrade existing customer versions and receipts without copying originals or changing links',async()=>{
 const snapshot=async()=>(await owner.query(`SELECT d.id AS document_id,d.enquiry_ref,d.kind,d.current_version,
  v.id,v.number,v.checksum,md5(v.original) AS content,c.id AS copy_id
  FROM rt_request_document_versions v JOIN rt_request_documents d ON d.id=v.document_id
  LEFT JOIN rt_request_display_copies c ON c.source_version=v.id ORDER BY v.id,c.id`)).rows;
 const before=await snapshot();
 assert.ok(before.some(v=>v.kind==='receipt'&&v.copy_id));
 assert.ok(before.some(v=>v.number>1));
 const db=await owner.connect();
 try{
  await db.query('BEGIN');
  await db.query(readFileSync(new URL('../sales-documents.sql',import.meta.url),'utf8'));
  await grantRuntime(db);
  await db.query('COMMIT');
 }finally{db.release();}
 assert.deepEqual(await snapshot(),before);
 const rows=(await runtime.query('SELECT * FROM rt_sales_document_index')).rows;
 assert.equal(rows.length,new Set(before.map(v=>v.id)).size);
 for(const row of rows){
  const source=before.find(v=>v.id===row.request_version);
  assert.equal(row.document_id,source.document_id);
  assert.equal(row.current_version,source.current_version);
  assert.equal(row.number,source.number);
  assert.equal(row.sequence,source.kind==='supporting'?1:0);
 }
 assert.equal((await runtime.query('SELECT 1 FROM rt_sales_document_versions WHERE original IS NOT NULL')).rowCount,0);
});
