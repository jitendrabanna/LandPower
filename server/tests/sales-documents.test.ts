import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {palmFixture} from './palm-fixture.ts';
import {requestPdf} from './request-fixtures.ts';
import {SalesDocumentService} from '../sales-documents.ts';
import {salesFilename} from '../../src/domain/salesDocuments.ts';
import type {SalesDocumentVersion} from '../../src/domain/salesDocuments.ts';

test('private Sales versions, independent numbering, retries, legacy previews and bank selection',async()=>{
 const f=await palmFixture();
 try{
  const {sales,sessions,csrf,booking,requests}=f,files=new SalesDocumentService(sales);
  const {ventureId,id:plotId}=f.plot;
  const reference=(await booking.submit(sessions.customer,csrf.customer,{operationId:randomUUID(),ventureId,plotId,
   contextToken:(await booking.context(sessions.customer,ventureId,plotId)).contextToken,funding:'bank',bankId:'hdfc',language:'en',sourceRoute:'/#explore'},randomUUID())).reference;
  const guest=(await f.visits.submitGeneral({operationId:randomUUID(),requestVersion:2,identity:'guest',name:'Example Guest',
   mobile:'+910000000076',callingCode:'+91',email:'',ventureId,plotId,language:'en',sourceRoute:'/#projects/palm-springs',remarks:'Example'},'',randomUUID())).reference;
  const pdf=requestPdf(['Synthetic sample'],2),source=sharp({create:{width:21,height:16,channels:3,background:'red'}});
  const png=await source.clone().png().toBuffer(),jpg=await source.clone().jpeg().toBuffer();
  const detail=(ref=reference)=>sales.detail(sessions.sales,ref);
  const upload=(type='supporting',ref=reference,ext='png')=>({reference:ref,operationId:randomUUID(),action:'upload',type,
   filename:'private-source.'+ext,remarks:'private remarks',mime:ext==='pdf'?'application/pdf':ext==='png'?'image/png':'image/jpeg',
   base64:(ext==='pdf'?pdf:ext==='png'?png:jpg).toString('base64')});
  const save=(data:unknown,role='sales')=>files.change(sessions[role],csrf[role],data);
  const preview=(v:SalesDocumentVersion,ref=reference,role='sales')=>files.preview(sessions[role],ref,v.documentId,v.id);
  const reject=(promise:Promise<unknown>,status:number)=>assert.rejects(promise,{status});
  const replace=(v:SalesDocumentVersion,ext='jpeg')=>({...upload(v.type,reference,ext),action:'replace',documentId:v.documentId,versionId:v.id});
  const remove=(v:SalesDocumentVersion)=>({reference,operationId:randomUUID(),action:'remove',type:v.type,documentId:v.documentId,versionId:v.id});
  const outbound=async()=>(await f.owner.query('SELECT id,status FROM rt_outbound_operations ORDER BY id')).rows;
  const originalOutbound=await outbound();
  const old=await f.state(),before=await detail(),guestBefore=await detail(guest);
  const input=upload(),[a,b]=await Promise.all([save(input),save(input)]);
  assert.deepEqual(a,b);
  await reject(save({...input,remarks:'different'}),409);
  await save(upload('supporting',reference,'pdf'));
  await save(upload('supporting',guest));
  const [one,two]=(await detail()).documents;
  assert.deepEqual([one,two].map(salesFilename),['Other Supporting Document 1.png','Other Supporting Document 2.pdf']);
  assert.equal((await detail(guest)).documents[0].sequence,1);
  assert.equal(one.uploadedBy,'Isolated sales');assert.equal(two.pages,2);
  assert.deepEqual((await preview(two)).bytes,pdf);
  for(const role of ['customer','marketing','finance','documentation','management']){
   await assert.rejects(save(upload(),role));await assert.rejects(preview(one,reference,role));
   await assert.rejects(sales.detail(sessions[role],reference));
   await assert.rejects(save(remove(one),role));await assert.rejects(save(replace(one),role));
  }
  await assert.rejects(files.preview('',reference,one.documentId,one.id));
  await reject(preview(one,guest),404);await reject(files.preview(sessions.sales,reference,one.documentId,two.id),404);
  await reject(save({...remove(one),reference:guest}),409);
  await reject(save({...replace(one),reference:guest}),409);
  await reject(save({...upload(),uploadedBy:'spoof'}),400);
  await reject(save(upload('receipt')),400);
  for(const [invalid,status] of [[{base64:''},400],[{base64:'AAAA'},422],[{mime:'image/jpeg'},415],
   [{filename:'file'},415],[{filename:'file.exe'},415],[{base64:'A'.repeat(14000000)},413]] as const)
   await reject(save({...upload(),...invalid}),status);
  const deletion=remove(one);await save(deletion);await save(deletion);
  await reject(save(remove(one)),409);
  await reject(preview(one),404);
  assert.equal((await detail()).documents.find(v=>v.id===one.id)?.canDelete,false);
  await Promise.all([save(upload()),save(upload())]);
  await save(upload('aadhaar',reference,'pdf'));await save(upload('pan',reference,'jpg'));
  const current=(await detail()).documents.filter(v=>v.current);
  assert.deepEqual(current.filter(v=>v.type==='supporting').map(v=>v.sequence).sort(),[2,3,4]);
  const pan=current.find(v=>v.type==='pan')!;
  for(const type of ['aadhaar','pan'])await reject(save(upload(type)),409);
  await reject(save(remove(pan)),400);
  await reject(save({...replace(pan),base64:'AAAA'}),422);
  assert.ok((await detail()).documents.some(v=>v.id===pan.id&&v.current));
  assert.deepEqual((await detail()).readiness,before.readiness);
  assert.deepEqual((await detail(guest)).readiness,guestBefore.readiness);
  assert.deepEqual(await f.state(),old);
  const prepare=async(ids:string[])=>sales.change(sessions.sales,csrf.sales,{action:'prepare-bank',operationId:randomUUID(),reference,language:'en',data:{expectedRevision:(await detail()).revision,versions:ids}});
  await prepare([pan.id,two.id]);
  assert.equal((await detail()).documents.find(v=>v.id===two.id)?.canDelete,false);
  await assert.rejects(save(remove(two)),{status:409,code:'document_linked'});
  await save(replace(pan));await save(replace(two,'png'));
  await reject(save(replace(pan)),409);await reject(prepare([pan.id]),409);
  const after=await detail();
  assert.ok(after.bank?.versions.length===2&&after.bank.versions.every(v=>!v.current));
  assert.equal(salesFilename(after.documents.find(v=>v.type==='pan'&&v.current)!),'PAN Document.jpeg');
  assert.equal(salesFilename(after.documents.find(v=>v.documentId===two.documentId&&v.current)!),'Other Supporting Document 2.png');
  assert.deepEqual((await preview(two)).bytes,pdf);
  const events=(await sales.activity(sessions.sales,reference)).items.filter(v=>v.document);
  assert.equal(events.length,9);assert.equal(events.filter(v=>v.kind==='document-removed').length,1);
  assert.equal(events.filter(v=>v.kind==='document-replaced').length,2);
  assert.ok(events.every(v=>v.actor==='Isolated sales'&&Date.parse(v.at)));
  const customer=await f.integrations.detail(sessions.customer,reference);
  assert.equal(customer.bank?.canAuthorise,false);
  assert.deepEqual(customer.bank?.selectedVersions,[]);
  assert.deepEqual((await requests.detail(sessions.customer,reference)).documents,[]);
  assert.doesNotMatch(JSON.stringify([events,customer,(await f.owner.query('SELECT * FROM rt_operations')).rows]),/private-source|private remarks/);
  assert.deepEqual(await outbound(),originalOutbound);
  const request=async(action:string,data:unknown,role='sales')=>requests.change(sessions[role],csrf[role],{operationId:randomUUID(),reference,action,data,language:'en'});
  await request('request-documents',{types:['receipt','supporting'],instruction:'clear'});
  for(const d of (await requests.detail(sessions.customer,reference)).documents)
   await request('upload',{documentId:d.id,expectedRevision:d.revision,filename:'synthetic.png',mime:'image/png',base64:png.toString('base64')},'customer');
  const legacy=(await detail()).documents.filter(d=>!d.privateUpload);
  const receipt=legacy.find(d=>d.type==='receipt')!;
  assert.equal(legacy.find(d=>d.type==='supporting')!.sequence,5);
  await reject(preview(receipt),404);
  const original=await requests.originalForReview(sessions.sales,reference,receipt.id);
  await requests.offsite(sessions.sales,csrf.sales,{operationId:randomUUID(),reference,action:'publish-copy',data:{versionId:receipt.id,sourceChecksum:original.checksum,expectedPublicationRevision:0,filename:'sample.pdf',mime:'application/pdf',base64:pdf.toString('base64'),attestation:'reviewed-amount-free'}});
  assert.deepEqual((await preview(receipt)).bytes,pdf);
  await reject(save(replace(receipt)),400);await reject(save(remove(receipt)),400);
  const supporting=legacy.find(v=>v.type==='supporting')!;
  assert.equal(supporting.canDelete,false);
  await assert.rejects(save(remove(supporting)),{status:409,code:'document_linked'});
  await prepare([supporting.id]);
  const draft=await f.integrations.detail(sessions.customer,reference);
  assert.equal(draft.bank?.canAuthorise,true);
  await f.integrations.change(sessions.customer,csrf.customer,{operationId:randomUUID(),reference,language:'en',action:'authorise',data:{scope:draft.bank!.scope,expectedRevision:draft.revision}});
  await save(replace(supporting));
  const renewed=await f.integrations.detail(sessions.customer,reference);
  assert.equal(renewed.bank?.authorisation?.state,'Needs renewal');
  assert.equal(renewed.bank?.canAuthorise,false);
  assert.equal(renewed.bank?.authorisation?.versions[0].id,supporting.id);
  assert.equal((await detail()).bank?.versions[0].current,false);
  await save(remove((await detail()).documents.find(v=>v.current&&v.documentId===supporting.documentId)!));
  const docs=(await requests.detail(sessions.customer,reference)).documents;
  assert.equal(docs.length,2);
  const d=docs.find(v=>v.type==='supporting')!;
  assert.equal(d.current?.id,supporting.id);
  await request('upload',{documentId:d.id,expectedRevision:d.revision,filename:'another.png',mime:'image/png',base64:png.toString('base64')},'customer');
  assert.ok((await detail()).documents.some(v=>v.current&&v.sequence===6));
  await f.owner.query("UPDATE rt_accounts SET permission_overrides=$1 WHERE login='ps02-sales'",[JSON.stringify({'sales:change':'deny'})]);
  sessions.sales=await f.service.signIn({login:'ps02-sales',password:f.password},'sales-read-only');
  csrf.sales=(await f.service.me(sessions.sales)).csrf;
  assert.equal((await detail()).canChange,false);
  await preview(two);
  await reject(save(upload()),403);await reject(save(remove(two)),403);await reject(save(replace(two)),403);
  await f.owner.query("UPDATE rt_accounts SET access_revision=access_revision+1 WHERE login='ps02-sales'");
  await reject(preview(two),401);
 }finally{await f.close();}
});
