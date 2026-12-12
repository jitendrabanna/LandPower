import type {DatabaseService} from './service.ts';
import {canonical,email,fail,internationalPhone,uuid} from './security.ts';
export const CONTACT_BATCH='B3-01';
export const SCREENSHOT_LOGINS=['adminlp','aaravlp','meeralp','inventorylp','marketinglp','saleslp','financelp','docslp','supportlp','managementlp'];
export type ContactScope={id:string;login:string;role:string;active:boolean;customer_id:string|null;source_profile_id:string|null};
type ContactRow=ContactScope&{contact_email:string|null;contact_mobile:string|null;contact_email_verified_at:string|null;contact_mobile_verified_at:string|null;contact_revision:number};
const select='id,login,role,active,customer_id,source_profile_id,contact_email,contact_mobile,contact_email_verified_at,contact_mobile_verified_at,contact_revision';
const contact=(r:ContactRow)=>({contact_email:r.contact_email,contact_mobile:r.contact_mobile,contact_email_verified_at:r.contact_email_verified_at?new Date(r.contact_email_verified_at).toISOString():null,contact_mobile_verified_at:r.contact_mobile_verified_at?new Date(r.contact_mobile_verified_at).toISOString():null,contact_revision:r.contact_revision});
const same=(a:ContactRow,b:ContactRow)=>canonical(contact(a))===canonical(contact(b));
export const requestedContact=(login:string)=>{const prefix=login==='adminlp'?'CONTACT_BATCH_ADMIN_':'CONTACT_BATCH_SHARED_';const address=process.env[prefix+'EMAIL'],mobile=process.env[prefix+'MOBILE'];if(!address||!mobile)throw Error('Supply the reviewed contact batch email/mobile through a private environment file.');return {email:email(address),mobile:internationalPhone(mobile)};};
/** Privileged, one-time administrative operation; not exposed as an HTTP action/startup seed. */
export class ContactBatch {
 readonly service:DatabaseService;
 constructor(service:DatabaseService){this.service=service;}
 async run(session:string,csrf:string,scope:ContactScope[],metadata:Record<string,string>,rollback=false){
  return this.service.transaction(async db=>{
   // Same ordering as booking, bank consent, user administration and outbound dispatch.
   await db.query('SELECT pg_advisory_xact_lock(735104316)');
   const actor=await this.service.actor(db,session,csrf);this.service.admin(actor);
   const prior=(await db.query('SELECT * FROM rt_contact_batches WHERE id=$1 FOR UPDATE',[CONTACT_BATCH])).rows[0];
   if(prior){
    const targets=prior.targets as ContactRow[],ids=targets.map(t=>t.id);
    const rows=(await db.query('SELECT '+select+' FROM rt_accounts WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[ids])).rows as ContactRow[];
    const missing=ids.filter(id=>!rows.some(r=>r.id===id));
    const later=targets.filter(t=>{const row=rows.find(r=>r.id===t.id);return row&&!same(row,t);}).map(t=>t.id);
    if(!rollback||prior.state==='rolled-back')return {batch:CONTACT_BATCH,state:prior.state,targeted:targets.length,updated:0,alreadyCorrect:rows.filter(r=>same(r,targets.find(t=>t.id===r.id)!)).length,missing:missing.length,failed:0,skippedLaterEdits:later.length,unchanged:true,original:prior.result,rows:rows.map(r=>({id:r.id,username:r.login,email:r.contact_email,mobile:r.contact_mobile}))};
    const before=JSON.parse(this.service.secrets.open(prior.before_cipher,CONTACT_BATCH+':contacts')) as ContactRow[];
    // Only this batch's changed records participate in rollback, and later edits stop the whole transaction.
    if(before.some(b=>missing.includes(b.id)||later.includes(b.id)))fail(409,'Rollback stopped: a changed account is missing or its contacts were edited later. No contacts restored.');
    for(const b of before){
     await db.query('UPDATE rt_accounts SET contact_email=$2,contact_mobile=$3 WHERE id=$1',[b.id,b.contact_email,b.contact_mobile]);
     // Values are back to their exact original bindings before restoring their protected verification evidence.
     await db.query('UPDATE rt_accounts SET contact_email_verified_at=$2,contact_mobile_verified_at=$3 WHERE id=$1',[b.id,b.contact_email_verified_at,b.contact_mobile_verified_at]);
     await db.query("INSERT INTO rt_audit(actor_id,action,target_id,changes) VALUES($1,'contacts:B3-01:rollback',$2,$3)",[actor.id,b.id,JSON.stringify({batch:CONTACT_BATCH,fields:['contact_email','contact_mobile'],execution:metadata})]);
    }
    await db.query("UPDATE rt_contact_batches SET state='rolled-back',rolled_back_at=clock_timestamp() WHERE id=$1",[CONTACT_BATCH]);
    return {batch:CONTACT_BATCH,state:'rolled-back',targeted:targets.length,restored:before.length,updated:0,missing:0,failed:0};
   }
   if(rollback)fail(404,'No B3-01 contact batch exists.');
   if(!scope.length||new Set(scope.map(r=>uuid(r.id))).size!==scope.length)fail(400,'A fixed, nonempty account-ID scope is required.');
   const ids=scope.map(r=>r.id),rows=(await db.query('SELECT '+select+' FROM rt_accounts WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[ids])).rows as ContactRow[];
   if(rows.length!==scope.length)fail(409,'A captured account is missing. No contacts updated.');
   for(const r of rows){const expected=scope.find(s=>s.id===r.id)!;for(const key of ['login','role','active','customer_id','source_profile_id'] as const)if(r[key]!==expected[key])fail(409,'Captured identity or access changed. Review the original scope before applying.');}
   const before:ContactRow[]=[],targets:ContactRow[]=[];
   for(const r of rows){const desired=requestedContact(r.login),changed=r.contact_email!==desired.email||r.contact_mobile!==desired.mobile;
    if(changed){before.push(r);const saved=(await db.query('UPDATE rt_accounts SET contact_email=$2,contact_mobile=$3 WHERE id=$1 AND contact_revision=$4 RETURNING '+select,[r.id,desired.email,desired.mobile,r.contact_revision])).rows[0];if(!saved)fail(409,'Contacts changed. No updates committed.');targets.push(saved);
     await db.query("INSERT INTO rt_audit(actor_id,action,target_id,changes) VALUES($1,'contacts:B3-01',$2,$3)",[actor.id,r.id,JSON.stringify({batch:CONTACT_BATCH,fields:['contact_email','contact_mobile'],contactRevision:saved.contact_revision})]);
    }else targets.push(r);
   }
   const result={batch:CONTACT_BATCH,state:'applied',targeted:rows.length,updated:before.length,alreadyCorrect:rows.length-before.length,missing:0,failed:0,missingScreenshot:SCREENSHOT_LOGINS.filter(login=>!rows.some(r=>r.login===login))};
   // Encrypt only changed contact fields, never passwords or unrelated profile/business data.
   const savedBefore=before.map(r=>({id:r.id,...contact(r)}));
   await db.query("INSERT INTO rt_contact_batches(id,actor_id,state,metadata,before_cipher,targets,result) VALUES($1,$2,'applied',$3,$4,$5,$6)",[CONTACT_BATCH,actor.id,JSON.stringify(metadata),this.service.secrets.seal(JSON.stringify(savedBefore),CONTACT_BATCH+':contacts'),JSON.stringify(targets.map(r=>({id:r.id,login:r.login,...contact(r)}))),JSON.stringify(result)]);
   return {...result,rows:targets.map(r=>({id:r.id,username:r.login,email:r.contact_email,mobile:r.contact_mobile}))};
  });
 }
}
