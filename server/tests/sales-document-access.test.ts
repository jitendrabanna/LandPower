import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {SalesDocumentService} from '../sales-documents.ts';
import {BookingApprovalService} from '../booking-approvals.ts';
import {delegationFixture} from './sales-delegation-fixture.ts';
import {REQUEST_FILE_LIMIT} from '../../src/domain/requestWorkspace.ts';
import type {SalesDocumentVersion} from '../../src/domain/salesDocuments.ts';

test('Sales document access, transaction recovery and private Activity',async t=>{
 const f=await delegationFixture();
 try{
  const {owner,sales,sessions,csrf,detail}=f,files=new SalesDocumentService(sales);
  const ref='ENQ-0123',other='ENQ-0122';
  const png=await sharp({create:{width:16,height:24,channels:3,background:'#29836a'}}).png().toBuffer();
  const upload=(reference=ref)=>({operationId:randomUUID(),reference,action:'upload',type:'supporting',
   filename:'same-private-source.png',mime:'image/png',base64:png.toString('base64'),remarks:'internal only sample'});
  const remove=(v:SalesDocumentVersion,reference=ref)=>({operationId:randomUUID(),reference,action:'remove',
   type:v.type,documentId:v.documentId,versionId:v.id});
  const save=(input:unknown,key='a')=>files.change(sessions[key],csrf[key],input);
  const preview=(v:SalesDocumentVersion,key='a',reference=ref)=>files.preview(sessions[key],reference,v.documentId,v.id);
  const events=async(key='a',reference=ref)=>(await sales.activity(sessions[key],reference)).items.filter(i=>i.document);
  const state=await f.state(),notifications=async()=>(await owner.query('SELECT id,status FROM rt_outbound_operations ORDER BY id')).rows;
  const initial=await notifications();
  await t.test('Audit failure rolls back bytes, operation and timeline together, allowing an exact retry',async()=>{
   await owner.query(`CREATE FUNCTION fail_test_doc() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'synthetic failure'; END $$;
    CREATE TRIGGER rollback_document BEFORE INSERT ON rt_audit FOR EACH ROW
     WHEN (NEW.action IN ('sales_document_upload','sales_document_remove')) EXECUTE FUNCTION fail_test_doc()`);
   const job=upload();
   await assert.rejects(save(job),/synthetic failure/);
   assert.deepEqual(await events(),[]);
   assert.equal((await owner.query('SELECT id FROM rt_sales_document_versions WHERE enquiry_ref=$1',[ref])).rowCount,0);
   assert.equal((await owner.query('SELECT id FROM rt_operations WHERE id=$1',[job.operationId])).rowCount,0);
   await owner.query('ALTER TABLE rt_audit DISABLE TRIGGER rollback_document');
   const saved=await save(job);
   assert.deepEqual((await f.service.outcome(sessions.a,job.operationId)).result,saved);
   assert.deepEqual(await save(job),saved);
   await owner.query('ALTER TABLE rt_audit ENABLE TRIGGER rollback_document');
   await assert.rejects(save(remove((await detail(ref)).documents[0])),/synthetic failure/);
   assert.equal((await events()).length,1);
   assert.ok((await detail(ref)).documents[0].current);
   await owner.query('ALTER TABLE rt_audit DISABLE TRIGGER rollback_document');
  });
  await t.test('Concurrent deletes retire only the selected ID. A retry cannot duplicate the event',async()=>{
   await save(upload());
   const [a,b]=(await detail(ref)).documents;
   assert.notEqual(a.documentId,b.documentId);
   assert.ok(a.canDelete&&b.canDelete);
   await assert.rejects(save(remove(b,other)),{status:409});
   await assert.rejects(preview(b,'a',other),{status:404});
   for(const key of ['z','b','x','reader']){
    const d=await detail(ref,key);
    assert.deepEqual(d.documents,[]);assert.equal(d.canViewDocuments,false);
    assert.deepEqual(await events(key),[]);
    await assert.rejects(preview(b,key),{status:403});
    await assert.rejects(save(upload(),key),{status:403});
    await assert.rejects(save(remove(b),key),{status:403});
   }
   const jobs=[remove(b),remove(b)];
   const results=await Promise.allSettled([save(jobs[0]),save(jobs[1],'admin')]);
   const idx=results.findIndex(r=>r.status==='fulfilled');
   assert.ok(idx>=0);assert.equal(results[1-idx].status,'rejected');
   await save(jobs[idx],idx?'admin':'a');
   const rows=(await detail(ref)).documents;
   assert.deepEqual(rows.filter(d=>d.current).map(v=>v.id),[a.id]);
   await preview(a);await assert.rejects(preview(b),{status:404});await assert.rejects(preview(b,'admin'),{status:404});
   const history=(await events()).filter(i=>i.document?.documentId===b.documentId);
   assert.deepEqual(history.map(i=>i.kind),['document-removed','document-uploaded']);
   assert.ok(history.every(i=>i.document?.reference===ref&&i.document.type==='supporting'&&Date.parse(i.at)));
   assert.ok(history.every(i=>i.actor));
   assert.doesNotMatch(JSON.stringify(history),/source.png|internal only|base64|https?:/);
   assert.deepEqual(await events('a',other),[]);
   assert.deepEqual(await f.state(),state);
   assert.deepEqual(await notifications(),initial);
  });
  await t.test('The inclusive size ceiling and MIME checks run on the server',async()=>{
   const original=(await events('a',other)).length;
   const padded=Buffer.alloc(REQUEST_FILE_LIMIT+1);png.copy(padded);
   await assert.rejects(save({...upload(other),base64:padded.toString('base64')}),{status:413});
   await assert.rejects(save({...upload(other),mime:'image/jpeg',filename:'synthetic.jpg'}),{status:422});
   await assert.rejects(save({...upload(other),type:''}),{status:400});
   assert.equal((await events('a',other)).length,original);
   await save({...upload(other),base64:padded.subarray(0,REQUEST_FILE_LIMIT).toString('base64')});
   const v=(await detail(other)).documents[0];
   assert.equal(v.size,REQUEST_FILE_LIMIT);await preview(v,'a',other);
   assert.equal((await detail(other,'reader')).documents[0].canDelete,false);
   await assert.rejects(save(remove(v,other),'reader'),{status:403});
   await save(remove(v,other));await assert.rejects(preview(v,'a',other),{status:404});
  });
  await t.test('Owner and direct lead access change with delegation. The uploader stays in history',async()=>{
   const d=await detail(ref),file=d.documents.find(v=>v.current)!;
   const delayed=remove(file);
   await f.change('a',ref,'x',d.assignmentVersion);
   await preview(file,'a');await preview(file,'x');
   for(const key of ['a','x']){
    assert.equal((await detail(ref,key)).documents.find(v=>v.id===file.id)?.canDelete,false);
    await assert.rejects(save(delayed,key),{status:403});
   }
   assert.equal((await detail(ref,'admin')).documents.find(v=>v.id===file.id)?.canDelete,true);
   await save(remove(file),'admin');
   const h=(await events('x')).filter(i=>i.document?.documentId===file.documentId);
   assert.equal(h[1].actor,'Aditi Sample');assert.notEqual(h[0].actor,h[1].actor);
   await save(upload(),'x');
   const own=(await detail(ref,'x')).documents.find(v=>v.current)!;
   assert.ok(own.canDelete);
   await f.remap('x','b');
   assert.equal((await detail(ref)).canViewDocuments,false);
   await assert.rejects(preview(own),{status:403});
   await preview(own,'b');
   assert.equal((await detail(ref,'b')).canUploadDocuments,false);
  });
  await t.test('Closed enquiries and approval snapshots retain their documents',async()=>{
   const reference='ENQ-0120';
   await save(upload(reference));
   const d=await detail(reference),v=d.documents[0],approval=d.approval!;
   assert.ok(v.canDelete&&approval.canSubmit);
   const submit={reference,action:'submit',operationId:randomUUID(),language:'en',data:{
    expectedRevision:d.revision,revision:0,booking:null,plotRevision:approval.plotRevision,received:true,
    identity:{name:d.contact.name},remarks:''}};
   await new BookingApprovalService(sales).change(sessions.a,csrf.a,submit);
   assert.equal((await detail(reference)).documents[0].canDelete,false);
   await assert.rejects(save(remove(v,reference),'admin'),{status:409,code:'document_linked'});
   await preview(v,'admin',reference);
   const closed='ENQ-0118';
   await save(upload(closed));
   const data=await detail(closed);
   await sales.change(sessions.a,csrf.a,{reference:closed,operationId:randomUUID(),language:'en',action:'close',
    data:{expectedRevision:data.revision,outcome:'notProceeding',canonicalReference:null,noteId:null,followupDisposition:'cancel'}});
   assert.equal((await detail(closed)).documents[0].canDelete,false);
   await assert.rejects(save(remove(data.documents[0],closed)),{status:409,code:'sales_closed'});
   await assert.rejects(save(upload(closed)),{status:409,code:'sales_closed'});
  });
 }finally{await f.close();}
});
