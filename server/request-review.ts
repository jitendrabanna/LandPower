/**
 * Local authenticated operator tool. Never imported by HTTP or the website.
 * Source exports must be held in a private operator directory outside web roots.
 */
import {fileURLToPath} from 'node:url';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,isAbsolute,basename} from 'node:path';
import {randomUUID} from 'node:crypto';
import {config} from './config.ts';
import {DatabaseService} from './service.ts';
import {RequestWorkspaceService} from './request-workspace.ts';
import {ApiError} from './security.ts';
const [command,one,two,three]=process.argv.slice(2);
if(!['export-document','export-message','apply'].includes(command??'')||!one)throw Error('Usage: export-document REFERENCE VERSION PRIVATE_FILE | export-message REFERENCE MESSAGE PRIVATE_FILE | apply PRIVATE_MANIFEST');
const c=config(),service=new DatabaseService(c.pool,c.secrets),workspace=new RequestWorkspaceService(service);
let token='',csrf='';
function privatePath(input:string|undefined){if(!input||!isAbsolute(input))throw Error('Use an absolute private output path outside the application.');const path=resolve(input),root=resolve(fileURLToPath(new URL('..',import.meta.url)));if(path.toLowerCase().startsWith(root.toLowerCase()))throw Error('Private review files must be outside the application directory.');return path;}
try{
 if(!process.env.REVIEW_LOGIN||!process.env.REVIEW_PASSWORD)throw Error('Set REVIEW_LOGIN and REVIEW_PASSWORD for an authorised Sales account.');
 token=await service.signIn({login:process.env.REVIEW_LOGIN,password:process.env.REVIEW_PASSWORD},'local-request-review');csrf=(await service.me(token)).csrf;
 if(command==='export-document'){
  const output=privatePath(three),source=await workspace.originalForReview(token,one,two);
  await writeFile(output,source.bytes,{flag:'wx',mode:0o600});
  await writeFile(output+'.review.json',JSON.stringify({operationId:randomUUID(),reference:one,action:'publish-copy',data:{versionId:two,sourceChecksum:source.checksum,expectedPublicationRevision:source.publicationRevision,preparedFile:'REPLACE_WITH_ABSOLUTE_REVIEWED_COPY_PATH',mime:source.mime,attestation:'REQUIRES_HUMAN_REVIEW'}},null,2),{flag:'wx',mode:0o600});
  console.log('Original exported privately with a review manifest. No preview has been published.');
 }else if(command==='export-message'){
  const output=privatePath(three),source=await workspace.messageForReview(token,one,two);
  await writeFile(output,JSON.stringify(source,null,2),{flag:'wx',mode:0o600});
  console.log('Original message exported privately. No text has been published.');
 }else{
  const manifest=JSON.parse(await readFile(privatePath(one),'utf8')) as {action:string;data:Record<string,unknown>};
  if(manifest.action==='publish-copy'){
   const path=privatePath(String(manifest.data.preparedFile??''));delete manifest.data.preparedFile;
   manifest.data.filename=basename(path);manifest.data.base64=(await readFile(path)).toString('base64');
  }
  const result=await workspace.offsite(token,csrf,manifest);console.log(JSON.stringify(result));
 }
}catch(e){process.exitCode=1;console.error(e instanceof ApiError?e.message:'The review command could not complete. Check credentials, private file paths and the manifest; original content was not printed.');}
finally{if(token&&csrf)try{await service.signOut(token,csrf);}catch{/* Expired sessions cannot be reused. */}await c.pool.end();}
