import sharp from 'sharp';
import {Worker} from 'node:worker_threads';
import {createHash} from 'node:crypto';
import {fail,text} from './security.ts';
import {REQUEST_FILE_LIMIT,REQUEST_IMAGE_PIXELS} from '../src/domain/requestWorkspace.ts';
export const bytesHash=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
export interface PreparedRequestFile {bytes:Buffer;filename:string;mime:string;size:number;pages:number;checksum:string}
function inspectPdf(bytes:Buffer):Promise<number>{return new Promise((resolve,reject)=>{
 const worker=new Worker(new URL('./request-pdf-worker.ts',import.meta.url),{workerData:new Uint8Array(bytes),resourceLimits:{maxOldGenerationSizeMb:192},stdout:true,stderr:true});
 let settled=false;const finish=(pages?:number)=>{if(settled)return;settled=true;clearTimeout(timer);void worker.terminate();if(pages)resolve(pages);else reject(Error('unsupported'));};
 const timer=setTimeout(()=>finish(),10000);worker.on('message',r=>finish(r.ok?r.pages:undefined));worker.on('error',()=>finish());worker.on('exit',()=>finish());
});}
export async function prepareRequestFile(filename:unknown,base64:unknown,mime:unknown):Promise<PreparedRequestFile>{
 const name=text(filename,'Document',240),extension=name.split('.').at(-1)?.toLowerCase(),expected=extension==='pdf'?'application/pdf':extension==='png'?'image/png':['jpg','jpeg'].includes(extension??'')?'image/jpeg':null;
 if(!expected||mime!==expected)fail(415,'Choose a PDF, JPEG or PNG document.','document_type');
 if(typeof base64!=='string'||base64.length>Math.ceil(REQUEST_FILE_LIMIT/3)*4)fail(413,'Choose a document no larger than 10 MiB.','document_size');
 const encoded=base64 as string;
 if(!encoded||encoded.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded))fail(400,'The document could not be read. Choose it again.','document_invalid');
 const bytes=Buffer.from(encoded,'base64');if(!bytes.length||bytes.length>REQUEST_FILE_LIMIT)fail(413,'Choose a document no larger than 10 MiB.','document_size');
 let pages=1;
 try{if(expected==='application/pdf'){
   if(!bytes.subarray(0,8).toString('ascii').startsWith('%PDF-'))throw Error('signature');pages=await inspectPdf(bytes);
 }else{
   const options={limitInputPixels:REQUEST_IMAGE_PIXELS,failOn:'warning' as const},meta=await sharp(bytes,options).metadata();
   if('image/'+meta.format!==expected||(meta.pages??1)>1)throw Error('signature');await sharp(bytes,options).raw().toBuffer();
 }}catch{fail(422,'This document is corrupt, protected or unsupported. Use a plain PDF of up to 20 pages or a single JPEG/PNG image.','document_invalid');}
 return {bytes,filename:name,mime:expected!,size:bytes.length,pages,checksum:bytesHash(bytes)};
}
/** Approval is separate from content validation. Decoded images lose metadata in the website representation. */
export async function displayFile(file:PreparedRequestFile):Promise<PreparedRequestFile>{
 if(file.mime==='application/pdf')return file;
 const bytes=await sharp(file.bytes,{limitInputPixels:REQUEST_IMAGE_PIXELS,failOn:'warning'}).rotate().png().toBuffer();
 if(bytes.length>REQUEST_FILE_LIMIT)fail(413,'Choose a document no larger than 10 MiB.','document_size');
 return {...file,bytes,filename:'preview.png',mime:'image/png',size:bytes.length,checksum:bytesHash(bytes)};
}
