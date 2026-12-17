import assert from 'node:assert/strict';
import test from 'node:test';
import {api,HttpError} from '../src/portal/api.ts';
import {salesDocumentAction,validateSalesFile} from '../src/services/salesDocumentAction.ts';
import type {DocumentJob} from '../src/services/salesDocumentAction.ts';
import {REQUEST_FILE_LIMIT} from '../src/domain/requestWorkspace.ts';

const file=new File(['example'],'private-name.pdf',{type:'application/pdf'});
const job=():DocumentJob=>({operationId:crypto.randomUUID(),reference:'ENQ-0021',target:{type:'supporting'},
 action:'upload',file,extension:'pdf',language:'en',remarks:'Private test'});
const mock=(fn:(path:string,body?:unknown)=>unknown)=> (async(path,body)=>fn(path,body)) as typeof api;
const result={reference:'ENQ-0021',id:'saved'};

test('Sales picker accepts supported extensions up to the inclusive limit and rejects mismatches and empty files',()=>{
 for(const suffix of ['PDF','JPG','JPEG','PNG'])assert.equal(validateSalesFile(new File(['sample'],'నమూనా.'+suffix)),'');
 assert.match(validateSalesFile(new File([],'empty.png')),/empty/);
 assert.match(validateSalesFile(new File(['sample'],'wrong.png',{type:'image/jpeg'})),/PDF/);
 assert.match(validateSalesFile(new File(['sample'],'file.exe')),/PDF/);
 const bytes=new Uint8Array(REQUEST_FILE_LIMIT+1);
 assert.equal(validateSalesFile(new File([bytes.subarray(1)],'file.pdf')),'');
 assert.match(validateSalesFile(new File([bytes],'file.pdf')),/10 MiB/);
});

test('A lost upload response is reconciled without a second transfer and without persisting private input',async()=>{
 const input=job(),storage:(string|null)[]=[],calls:string[]=[];
 const action=salesDocumentAction('test',id=>storage.push(id),mock((path,body)=>{
  calls.push(path);
  if(path.startsWith('/outcomes/'))return {action:'sales-documents',result};
  assert.doesNotMatch(JSON.stringify(body),/private-name/);
  throw new HttpError(0,'offline');
 }));
 const pending=action.submit(input);
 assert.equal(action.get().phase,'pending');
 await action.submit(job());
 await pending;assert.equal(action.get().phase,'uncertain');
 await action.submit();
 assert.deepEqual(action.get().result,result);
 assert.deepEqual(calls,['/sales-documents/change','/outcomes/'+input.operationId]);
 assert.deepEqual(storage,[input.operationId,input.operationId,null]);
 assert.equal(action.snapshot(),null);
});

test('An absent outcome replays exactly the original target and file. Invalidation prevents a late completion',async()=>{
 const writes:unknown[]=[];
 const action=salesDocumentAction('test',()=>{},mock((path,body)=>{
  if(path.startsWith('/outcomes/'))throw new HttpError(404,'absent');
  writes.push(body);
  if(writes.length===1)throw new HttpError(503,'interrupted');
  return result;
 }));
 const input=job();await action.submit(input);
 input.reference='ENQ-0003';input.target.type='pan';
 await action.submit();
 assert.equal(writes.length,2);assert.deepEqual(writes[0],writes[1]);
 assert.equal(action.get().phase,'saved');
 const pending=action.submit(job());action.invalidate();await pending;
 assert.equal(action.get().phase,'idle');assert.equal(writes.length,2);
});

test('Discarding an uncertain deletion resolves the locked operation and never retries a different enquiry',async()=>{
 const data:DocumentJob={operationId:crypto.randomUUID(),reference:result.reference,language:'en',action:'remove',
  target:{type:'supporting',documentId:crypto.randomUUID(),versionId:crypto.randomUUID()}};
 for(const committed of [true,false]){
  const action=salesDocumentAction('test',()=>{},mock((path,body)=>{
   if(path!=='/recover')throw new HttpError(503,'lost');
   assert.deepEqual(body,{operationId:data.operationId});
   return committed?{action:'sales-documents',result}:{action:'cancelled',result:{cancelled:true}};
  }));
  await action.submit(data);
  await action.reconcile(data.operationId,data.reference);
  assert.equal(action.get().phase,committed?'saved':'idle');
  assert.equal(action.snapshot(),null);
 }
});
