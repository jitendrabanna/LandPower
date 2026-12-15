import {requireCustomerAccess} from './customer-access.ts';
import {botCheckpoint} from './bot-protection.ts';
import { randomUUID } from 'node:crypto';
import type { DatabaseService } from './service.ts';
import type { VerificationChannel, VerificationProvider } from './customer-providers.ts';
import { channelsFor } from './customer-providers.ts';
import { canonical, customerInput, email, exact, fail, hash, internationalPhone, password, passwordHash, text, uuid } from './security.ts';

function flowSecret(value:unknown) {
  const secret=text(value,'Activation session',64);
  if(!/^[a-f\d]{64}$/.test(secret))fail(400,'Start a new activation session.');
  return secret;
}
function verificationCode(value:unknown) {
  const code=text(value,'Verification code',10);
  if(!/^\d{4,10}$/.test(code))fail(400,'Enter the numeric code you received.');
  return code;
}
const join=`SELECT a.*,c.email,c.mobile FROM rt_customer_activation a JOIN rt_customers c ON c.id=a.customer_id`;

export class CustomerActivation {
  db:DatabaseService; provider:VerificationProvider;
  constructor(db:DatabaseService,provider:VerificationProvider){this.db=db;this.provider=provider;}
  ready(){if(channelsFor(this.provider).length!==2)fail(503,'Email and phone verification are not configured for existing-account activation. Please contact the site administrator.');}
  async register(input:unknown,address:string) {
    await requireCustomerAccess(this.db.pool);
    const b=exact(input,['customer','password','acknowledge','operationId','flowToken']);
    if(b.acknowledge!==true)fail(400,'Confirm the customer information notice.');
    const c=customerInput(b.customer),p=password(b.password),op=uuid(b.operationId),secret=flowSecret(b.flowToken);
    c.mobile=internationalPhone(c.mobile);
    if(!c.location)fail(400,'Enter your city, state and country.');
    this.ready();
    await this.db.limit('signup:'+address,10);
    const fingerprint=this.db.secrets.lookup(canonical({customer:c,password:p})),encrypted=await passwordHash(p);
    const customerId=await this.db.transaction(async db=>{
      await requireCustomerAccess(db,true,true);
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[op]);
      const prior=(await db.query('SELECT * FROM rt_registration_requests WHERE id=$1',[op])).rows[0];
      if(prior){if(prior.fingerprint!==fingerprint||prior.token_hash!==hash(secret))fail(409,'This registration request has different details. Recover the original registration.');return prior.customer_id as string;}
      await botCheckpoint(db,null,op,fingerprint);
      const id=await this.db.insertCustomer(db,c);
      await db.query('INSERT INTO rt_customer_activation(customer_id,token_hash,password_hash) VALUES($1,$2,$3)',[id,hash(secret),encrypted]);
      await db.query('INSERT INTO rt_registration_requests(id,token_hash,fingerprint,customer_id) VALUES($1,$2,$3,$4)',[op,hash(secret),fingerprint,id]);
      return id;
    });
    const delivery=await this.send(customerId,'email',op);
    return {pending:true,delivery,message:'Registration saved. Verify your email and phone to activate your customer account.'};
  }
  async requestEmail(input:unknown,address:string) {
    await requireCustomerAccess(this.db.pool);
    const b=exact(input,['email','operationId']),e=email(b.email),op=uuid(b.operationId);
    this.ready();await this.db.limit('activation-email-ip:'+address,20);await this.db.limit('activation-email:'+e,5);
    const customer=await this.db.transaction(async db=>{
      await requireCustomerAccess(db,true,true);
      const c=(await db.query("SELECT id,mobile FROM rt_customers WHERE email=$1 AND signup_origin='legacy' FOR SHARE",[e])).rows[0];
      const prior=(await db.query('SELECT customer_id,channel FROM rt_verification_delivery WHERE id=$1',[op])).rows[0];
      if(prior){if(!c||prior.customer_id!==c.id||prior.channel!=='email')fail(409,'The delivery request was already used.');return c.id as string;}
      await botCheckpoint(db,null,op);
      if(!c||(await db.query('SELECT id FROM rt_accounts WHERE customer_id=$1',[c.id])).rows.length)return null;
      internationalPhone(c.mobile);
      await db.query('INSERT INTO rt_customer_activation(customer_id) VALUES($1) ON CONFLICT(customer_id) DO NOTHING',[c.id]);
      return c.id as string;
    });
    // Same public wording for unknown/already active accounts. No directory lookup is exposed.
    const delivery=customer?await this.send(customer,'email',op):'Requested';
    return {delivery,message:'If this email belongs to an account awaiting activation, a code has been requested. Existing active accounts can sign in.'};
  }
  async staffEmail(session:string,csrf:string,customerId:string,operationId:string){
    this.ready();
    await this.db.transaction(async db=>{this.db.staff(await this.db.actor(db,session,csrf));if(!(await db.query('SELECT id FROM rt_customers WHERE id=$1',[customerId])).rows.length)fail(404,'Customer not found.');});
    return this.send(customerId,'email',operationId);
  }
  async send(customerId:string,channel:VerificationChannel,operationId:string,secret?:string) {
    this.ready();
    const candidate=await this.db.transaction(async db=>{
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[operationId]);
      const a=(await db.query(join+' WHERE a.customer_id=$1 FOR UPDATE OF a',[customerId])).rows[0];
      if(!a)fail(404,'Activation is unavailable.');
      if(secret&&a.token_hash!==hash(secret))fail(403,'Activation session changed. Start again.');
      const prior=(await db.query('SELECT * FROM rt_verification_delivery WHERE id=$1',[operationId])).rows[0];
      if(prior){if(prior.customer_id!==customerId||prior.channel!==channel)fail(409,'The delivery request was already used.');return {state:prior.state as string};}
      if(a.completed_at||(await db.query('SELECT id FROM rt_accounts WHERE customer_id=$1',[customerId])).rows.length)fail(409,'This account is already active. Sign in instead.');
      if(channel==='sms'&&(!a.email_verified_at||new Date(a.expires_at).getTime()<=Date.now()))fail(400,'Verify your email first.');
      if(channel==='email'&&a.email_verified_at&&new Date(a.expires_at).getTime()>Date.now())return {state:'Already verified'};
      const recent=(await db.query("SELECT count(*)::integer AS total, max(created_at)>clock_timestamp()-interval '60 seconds' AS cooling FROM rt_verification_delivery WHERE customer_id=$1 AND channel=$2 AND created_at>clock_timestamp()-interval '15 minutes'",[customerId,channel])).rows[0];
      if(recent.cooling||recent.total>=3)fail(429,'Wait at least 60 seconds between codes. A maximum of three requests is allowed in 15 minutes.');
      await botCheckpoint(db,null,operationId);
      const destination=channel==='email'?a.email:internationalPhone(a.mobile);
      await db.query("INSERT INTO rt_verification_delivery(id,customer_id,channel,state) VALUES($1,$2,$3,'Sending')",[operationId,customerId,channel]);
      const field=channel==='email'?'email':'phone';
      await db.query(`UPDATE rt_customer_activation SET ${field}_attempt=$2,${field}_sid=NULL,${field}_verified_at=NULL,${field}_expires_at=NULL WHERE customer_id=$1`,[customerId,operationId]);
      if(channel==='email')await db.query('UPDATE rt_customer_activation SET phone_verified_at=NULL,phone_sid=NULL,phone_attempt=NULL,phone_expires_at=NULL WHERE customer_id=$1',[customerId]);
      return {destination:destination as string};
    });
    if('state' in candidate)return candidate.state;
    // The durable send intent precedes the external call. Uncertain calls are never automatically resent.
    let sid:string;
    try{sid=await this.provider.send(channel,candidate.destination!);}catch{
      await this.db.pool.query("UPDATE rt_verification_delivery SET state='Unavailable' WHERE id=$1",[operationId]);
      return 'Unavailable';
    }
    return this.db.transaction(async db=>{
      const field=channel==='email'?'email':'phone';
      const updated=await db.query(`UPDATE rt_customer_activation SET ${field}_sid=$2,${field}_expires_at=clock_timestamp()+interval '10 minutes' WHERE customer_id=$1 AND ${field}_attempt=$3 AND completed_at IS NULL RETURNING customer_id`,[customerId,sid,operationId]);
      if(!updated.rows.length)fail(409,'A newer activation request replaced this code.');
      await db.query("UPDATE rt_verification_delivery SET state='Requested' WHERE id=$1",[operationId]);
      return 'Requested';
    });
  }
  async verifyEmail(input:unknown,address:string) {
    await requireCustomerAccess(this.db.pool);
    const b=exact(input,['email','code','flowToken']),e=email(b.email),code=verificationCode(b.code),secret=flowSecret(b.flowToken);
    this.ready();await this.db.limit('email-check-ip:'+address,30);await this.db.limit('email-check:'+e,5);
    const a=(await this.db.pool.query(join+" WHERE c.email=$1 AND c.signup_origin='legacy'",[e])).rows[0];
    if(!a||a.completed_at)fail(400,'The code is invalid, expired or already used.');
    if(a.token_hash===hash(secret)&&a.email_verified_at&&new Date(a.expires_at).getTime()>Date.now())return this.status({flowToken:secret});
    if(!a.email_sid||new Date(a.email_expires_at).getTime()<=Date.now())fail(400,'The code is invalid or expired. Request another email code.');
    await this.db.transaction(db=>botCheckpoint(db));
    if(!await this.provider.check(a.email_sid,code,e))fail(400,'The email code is incorrect or expired.');
    await this.db.transaction(async db=>{
      await requireCustomerAccess(db,true,true);
      const row=(await db.query('SELECT * FROM rt_customer_activation WHERE customer_id=$1 FOR UPDATE',[a.customer_id])).rows[0];
      if(row.completed_at||row.email_sid!==a.email_sid||row.email_attempt!==a.email_attempt)fail(409,'Activation changed. Use the latest email code.');
      if(row.email_verified_at&&row.token_hash!==hash(secret))fail(409,'This email code was already used. Continue in the original activation session.');
      const saved=await db.query("UPDATE rt_customer_activation SET token_hash=$2,email_verified_at=clock_timestamp(),expires_at=clock_timestamp()+interval '30 minutes' WHERE customer_id=$1 AND email_expires_at>clock_timestamp() RETURNING customer_id",[a.customer_id,hash(secret)]);
      if(!saved.rows.length)fail(400,'The email code expired. Request another email code.');
    });
    return this.status({flowToken:secret});
  }
  async pending(secret:string) {
    const a=(await this.db.pool.query(join+' WHERE a.token_hash=$1 AND a.expires_at>clock_timestamp()',[hash(secret)])).rows[0];
    if(!a)fail(401,'Activation session expired. Request a new email code.');
    return a;
  }
  async status(input:unknown){
    await requireCustomerAccess(this.db.pool);
    const b=exact(input,['flowToken']),a=await this.pending(flowSecret(b.flowToken));
    const originalWithoutPassword=a.completed_at&&a.completion_fingerprint===this.db.secrets.lookup(canonical({operationId:a.completed_request,password:null}));
    return {emailVerified:!!a.email_verified_at,phoneVerified:!!a.phone_verified_at,completed:!!a.completed_at,hasPassword:!!a.password_hash||!!originalWithoutPassword,
      mobileHint:a.email_verified_at?'•••• '+a.mobile.slice(-4):null};
  }
  async sendPhone(input:unknown,address:string){
    await requireCustomerAccess(this.db.pool);
    const b=exact(input,['flowToken','operationId']),secret=flowSecret(b.flowToken),op=uuid(b.operationId);
    await this.db.limit('sms-ip:'+address,10);
    const a=await this.pending(secret);
    if(!a.email_verified_at)fail(403,'Verify your email before requesting a phone code.');
    if(a.phone_verified_at)return {delivery:'Already verified'};
    return {delivery:await this.send(a.customer_id,'sms',op,secret)};
  }
  async verifyPhone(input:unknown,address:string){
    await requireCustomerAccess(this.db.pool);
    const b=exact(input,['flowToken','code']),secret=flowSecret(b.flowToken),code=verificationCode(b.code),a=await this.pending(secret);
    if(!a.email_verified_at||a.completed_at)fail(403,'This activation session is unavailable.');
    await this.db.limit('phone-check:'+a.customer_id,5);await this.db.limit('phone-check-ip:'+address,30);
    if(a.phone_verified_at)return this.status({flowToken:secret});
    this.ready();
    if(!a.phone_sid||new Date(a.phone_expires_at).getTime()<=Date.now())fail(400,'Request a new phone code.');
    await this.db.transaction(db=>botCheckpoint(db));
    if(!await this.provider.check(a.phone_sid,code,internationalPhone(a.mobile)))fail(400,'The phone code is incorrect or expired.');
    await this.db.transaction(async db=>{
      await requireCustomerAccess(db,true,true);
      const r=(await db.query("UPDATE rt_customer_activation SET phone_verified_at=clock_timestamp() WHERE customer_id=$1 AND token_hash=$2 AND phone_sid=$3 AND phone_attempt=$4 AND expires_at>clock_timestamp() AND phone_expires_at>clock_timestamp() AND completed_at IS NULL RETURNING customer_id",[a.customer_id,hash(secret),a.phone_sid,a.phone_attempt])).rows;
      if(!r.length)fail(409,'Activation changed. Review the latest phone code.');
    });
    return this.status({flowToken:secret});
  }
  async complete(input:unknown,address:string){
    await requireCustomerAccess(this.db.pool);
    const b=exact(input,['flowToken','operationId','password']),secret=flowSecret(b.flowToken),op=uuid(b.operationId);
    await this.db.limit('activate:'+address,15);
    const p=b.password===undefined?undefined:password(b.password),encrypted=p?await passwordHash(p):undefined;
    const fingerprint=this.db.secrets.lookup(canonical({operationId:op,password:p??null}));
    return this.db.transaction(async db=>{
      await requireCustomerAccess(db,true,true);
      const a=(await db.query(join+' WHERE a.token_hash=$1 FOR UPDATE OF a,c',[hash(secret)])).rows[0];
      if(!a)fail(401,'Activation session is unavailable.');
      if(a.completed_at){
        if(a.completed_request!==op||a.completion_fingerprint!==fingerprint)fail(409,'Activation is already complete. Sign in with your password.');
        const raw=this.db.secrets.open(a.session_cipher,a.customer_id+':activation-session');
        await this.db.actor(db,raw);return raw;
      }
      if(!a.email_verified_at||!a.phone_verified_at||new Date(a.expires_at).getTime()<=Date.now())fail(400,'Verify both email and phone before activating your account.');
      if(!encrypted&&!a.password_hash)fail(400,'Choose a password of 15–128 characters.');
      await botCheckpoint(db,null,op,fingerprint);
      const id=randomUUID();
      await db.query('UPDATE rt_customers SET email_verified_at=$2,phone_verified_at=$3 WHERE id=$1',[a.customer_id,a.email_verified_at,a.phone_verified_at]);
      await db.query("INSERT INTO rt_accounts(id,login,password_hash,role,name,customer_id) SELECT $1,email,$2,'customer',name,id FROM rt_customers WHERE id=$3",[id,encrypted||a.password_hash,a.customer_id]);

      const raw=await this.db.session(db,id);
      await db.query('UPDATE rt_customer_activation SET completed_at=clock_timestamp(),completed_request=$2,completion_fingerprint=$3,session_cipher=$4,password_hash=NULL WHERE customer_id=$1',[a.customer_id,op,fingerprint,this.db.secrets.seal(raw,a.customer_id+':activation-session')]);
      await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[id,'customer_activated_after_verification',a.customer_id]);
      await this.db.business(db,{operationId:op,type:'customer_registered',entity:'account',entityId:id,actorId:id});
      return raw;
    });
  }
}
