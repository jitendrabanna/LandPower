import {api,HttpError} from '../portal/api.ts';
import {REQUEST_FILE_LIMIT} from '../domain/requestWorkspace.ts';
import type {RequestActionResult} from '../domain/requestWorkspace.ts';
import {SALES_FILE_TYPES,salesExtension} from '../domain/salesDocuments.ts';
import type {SalesUploadType,SalesExtension} from '../domain/salesDocuments.ts';
import {createRequestAction} from './requestAction.ts';

type Target={type:SalesUploadType;documentId?:string;versionId?:string};
export type DocumentJob={operationId:string;reference:string;language:string;target:Target}&(
 | {action:'remove'}
 | {action:'upload'|'replace';file:File;extension:SalesExtension;remarks:string});
type Outcome={action:string;result:RequestActionResult};
export function validateSalesFile(file:File){
 const extension=salesExtension(file.name);
 if(!file.size)return 'This file is empty. Choose another file.';
 if(!extension||file.type&&file.type!==SALES_FILE_TYPES[extension])return 'Choose a PDF, JPEG or PNG document.';
 if(file.size>REQUEST_FILE_LIMIT)return 'Choose a document no larger than 10 MiB.';
 return '';
}

async function encode(job:DocumentJob){
 if(job.action==='remove')return job.target;
 const bytes=new Uint8Array(await job.file.arrayBuffer());
 let binary='';
 for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
 return {...job.target,remarks:job.remarks,filename:'upload.'+job.extension,
  mime:SALES_FILE_TYPES[job.extension],base64:btoa(binary)};
}

export function documentOutcome(outcome:Outcome,reference:string){
 if(outcome.action!=='sales-documents'||outcome.result.reference!==reference||!outcome.result.id)
  throw new HttpError(409,'Unexpected document result.','sales_stale');
 return outcome.result;
}

// Keep the immutable File in this enquiry only. Only an opaque operation UUID
// survives navigation. Never reuse a filename as the operation identity.
export function salesDocumentAction(csrf:string,remember:(id:string|null)=>void,request=api){
 let previous='',controller=new AbortController();
 const attempt=createRequestAction<DocumentJob>(async job=>{
  const {operationId,reference,language,action}=job,{signal}=controller;
  if(previous===operationId){
   // A lost response may conceal a committed write. An absent outcome can
   // race a late commit, so even then replay the exact same id and payload.
   try{return documentOutcome(await request<Outcome>('/outcomes/'+operationId,undefined,undefined,signal),reference);}
   catch(error){if(!(error instanceof HttpError&&error.status===404))throw error;}
  }
  const data=await encode(job);
  signal.throwIfAborted();
  previous=operationId;
  const result=await request<RequestActionResult>('/sales-documents/change',{operationId,reference,action,language,data},csrf,signal);
  return documentOutcome({action:'sales-documents',result},reference);
 },remember);
 return {...attempt,
  invalidate(){controller.abort();controller=new AbortController();attempt.invalidate();},
  async reconcile(operationId:string,reference:string){
   // /recover serializes with commit and tombstones an absent operation.
   const {signal}=controller;
   const outcome=await request<Outcome>('/recover',{operationId},csrf,signal);
   signal.throwIfAborted();
   attempt.recovered(outcome.action==='cancelled'?null:documentOutcome(outcome,reference));
  }};
}
