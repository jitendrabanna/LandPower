import type {PoolClient} from 'pg';
import type {DatabaseService} from './service.ts';
import {exact,fail,uuid} from './security.ts';
import {validCustomerAccess} from '../src/domain/customerAccess.ts';
import type {CustomerAccessSetting} from '../src/domain/customerAccess.ts';
type Connection=PoolClient|DatabaseService['pool'];
export async function customerAccess(db:Connection,lock=false):Promise<CustomerAccessSetting>{
 const row=(await db.query('SELECT customer_login_enabled AS "customerLoginEnabled",revision FROM rt_website_settings WHERE id=1'+(lock?' FOR SHARE':''))).rows[0];
 if(!validCustomerAccess(row))fail(503,'Customer access settings could not load. Please retry.','customer_access_unavailable');
 return row;
}
export async function requireCustomerAccess(db:Connection,enabled=true,lock=false){
 if((await customerAccess(db,lock)).customerLoginEnabled!==enabled)fail(409,enabled?'Customer Login is currently unavailable. Continue with a guest booking request.':'Customer Login is now enabled. Sign in to confirm this booking request.',enabled?'customer_access_off':'customer_access_on');
}
export class CustomerAccessService {
 readonly service:DatabaseService;
 constructor(service:DatabaseService){this.service=service;}
 async read(){return customerAccess(this.service.pool);}
 async adminRead(session:string){return this.service.transaction(async db=>{const actor=await this.service.actor(db,session);this.service.admin(actor);this.service.moduleAccess(actor,'administration');return customerAccess(db);});}
 async change(session:string,csrf:string,input:unknown){return this.service.transaction(async db=>{
  const actor=await this.service.actor(db,session,csrf);this.service.admin(actor);this.service.moduleAccess(actor,'administration','change');
  const b=exact(input,['customerLoginEnabled','expectedRevision','operationId']),op=uuid(b.operationId);
  if(typeof b.customerLoginEnabled!=='boolean'||!Number.isSafeInteger(b.expectedRevision)||(b.expectedRevision as number)<0)fail(400,'Choose On or Off with the current settings revision.');
  const fingerprint=this.service.secrets.lookup(JSON.stringify([b.customerLoginEnabled,b.expectedRevision]));
  await db.query('SELECT id FROM rt_website_settings WHERE id=1 FOR UPDATE');
  const current=await customerAccess(db),prior=(await db.query('SELECT * FROM rt_operations WHERE id=$1',[op])).rows[0];
  if(prior){if(prior.actor_id!==actor.id||prior.action!=='customer-access'||prior.fingerprint!==fingerprint)fail(409,'Operation identity already belongs to different input.');return prior.result as CustomerAccessSetting;}
  if(current.revision!==b.expectedRevision)fail(409,'Website settings changed. Reload before trying again.');
  if(current.customerLoginEnabled!==b.customerLoginEnabled)await db.query('UPDATE rt_website_settings SET customer_login_enabled=$1,revision=revision+1 WHERE id=1',[b.customerLoginEnabled]);
  const result=await customerAccess(db);
  await db.query("INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,'customer-access',$3,$4)",[op,actor.id,fingerprint,result]);
  await db.query("INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,'customer-access',$2)",[actor.id,op]);
  return result;
 });}
}
