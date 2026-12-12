/** Off-site only: captures reviewed bank-event evidence; never transmits documents. */
import {readFile} from 'node:fs/promises';
import {resolve,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {config} from './config.ts';
import {DatabaseService} from './service.ts';
import {RequestIntegrationService} from './request-integrations.ts';
const file=process.argv[2],root=resolve(fileURLToPath(new URL('..',import.meta.url)));
if(!file||!isAbsolute(file)||resolve(file).toLowerCase().startsWith(root.toLowerCase()))throw Error('Use an absolute private evidence manifest outside the application.');
const c=config(),service=new DatabaseService(c.pool,c.secrets);let token='',csrf='';
try{
 if(!process.env.REVIEW_LOGIN||!process.env.REVIEW_PASSWORD)throw Error('Authorised operator credentials are required.');
 token=await service.signIn({login:process.env.REVIEW_LOGIN,password:process.env.REVIEW_PASSWORD},'local-bank-review');csrf=(await service.me(token)).csrf;
 console.log(JSON.stringify(await new RequestIntegrationService(service).captureEvidence(token,csrf,JSON.parse(await readFile(file,'utf8')))));
}catch{process.exitCode=1;console.error('Bank evidence could not be recorded. Check permission, source approval and the private manifest. Source details were not printed.');}finally{if(token)await service.signOut(token,csrf).catch(()=>{});await c.pool.end();}
