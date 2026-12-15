import {requireCustomerAccess} from './customer-access.ts';
import {botCheckpoint} from './bot-protection.ts';
import { randomUUID } from 'node:crypto';
import type { DatabaseService } from './service.ts';
import type { VerificationProvider, VerificationChannel } from './customer-providers.ts';
import { channelsFor } from './customer-providers.ts';
import { canonical, email, exact, fail, hash, internationalPhone, password, passwordHash, text, uuid } from './security.ts';

export const SIGNUP_POLICY={codeSeconds:600,grantSeconds:900,attemptSeconds:1800,resendSeconds:60,maxSends:3,maxChecks:5,windowSeconds:900,passwordMin:15,passwordMax:128};
export const ACTIVATION_POLICY={codeSeconds:600,sessionSeconds:1800,resendSeconds:60,invitationHours:24};
function secret(value:unknown){const s=text(value,'Registration session',64);if(!/^[a-f\d]{64}$/.test(s))fail(400,'Start a new registration.');return s;}
function details(value:unknown){const c=exact(value,['name','email','mobile','location']);return {name:text(c.name,'Full name',100),email:email(c.email),mobile:internationalPhone(c.mobile),location:text(c.location??'','Location',240,false)};}
const expired=(v:unknown)=>!v||new Date(v as string).getTime()<=Date.now();
const missing=()=>fail(401,'Registration session is unavailable. Start again.');

/** Purpose-bound pending verification. No active account/profile exists until finish commits. */
export class CustomerSignup {
  db:DatabaseService;provider:VerificationProvider;
  constructor(db:DatabaseService,provider:VerificationProvider){this.db=db;this.provider=provider;}
  async request(input:unknown,address:string){
    await requireCustomerAccess(this.db.pool);
    const b=exact(input,['attemptId','flowToken','operationId','expectedRevision','customer','channel']);
    const id=uuid(b.attemptId),op=uuid(b.operationId),key=secret(b.flowToken),c=details(b.customer);
    if(!['email','sms'].includes(String(b.channel))||!Number.isSafeInteger(b.expectedRevision)||Number(b.expectedRevision)<0)fail(400,'Review your contact choice.');
    const channel=b.channel as VerificationChannel,destination=channel==='email'?c.email:c.mobile;
    if(!channelsFor(this.provider).includes(channel))fail(503,'This verification channel is not configured. Choose an available channel or try later.');
    const fingerprint=this.db.secrets.lookup(canonical({id,op,expectedRevision:b.expectedRevision,customer:c,channel}));
    await this.db.limit('registration-ip:'+address,20);
    const result=await this.db.transaction(async db=>{
      await requireCustomerAccess(db,true,true);
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['signup:'+id]);
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['signup-destination:'+destination]);
      const a=(await db.query('SELECT * FROM rt_signup_attempts WHERE id=$1 FOR UPDATE',[id])).rows[0];
      if(a&&a.token_hash!==hash(key))missing();
      const prior=(await db.query('SELECT * FROM rt_signup_deliveries WHERE id=$1',[op])).rows[0];
      if(prior){if(!a||prior.attempt_id!==id||prior.fingerprint!==fingerprint)fail(409,'This request was used with different details. Recover the original request.');return {replayed:true,cancel:[] as string[]};}
      if(a&&(a.completed_at||expired(a.expires_at)))fail(409,'Start a new registration or sign in if your account was created.');
      if((a?.revision??0)!==b.expectedRevision)fail(409,'Registration changed. Reload the current step before continuing.');
      // If a provider response was lost, its unknown SID cannot be cancelled. Wait out
      // the configured provider validity before allowing a replacement challenge.
      if((await db.query("SELECT 1 FROM rt_signup_deliveries WHERE (destination=$1 OR attempt_id=$2) AND sid IS NULL AND created_at>clock_timestamp()-interval '10 minutes'",[destination,id])).rows.length)fail(429,'Delivery is uncertain. Wait 10 minutes from that request before replacing the code.');
      const recent=(await db.query("SELECT count(*)::int AS n,max(created_at)>clock_timestamp()-interval '60 seconds' AS cooling FROM rt_signup_deliveries WHERE (destination=$1 OR attempt_id=$2) AND created_at>clock_timestamp()-interval '15 minutes'",[destination,id])).rows[0];
      if(recent.cooling||recent.n>=SIGNUP_POLICY.maxSends)fail(429,'Wait 60 seconds between requests; at most three codes may be requested in 15 minutes.');
      const cancel=(await db.query("SELECT sid FROM rt_signup_deliveries WHERE (destination=$1 OR attempt_id=$2) AND sid IS NOT NULL AND expires_at>clock_timestamp()",[destination,id])).rows.map(r=>String(r.sid));
      // A shared Verify service may reuse a live code across purposes. Replace any
      // known legacy activation challenge before binding a registration challenge.
      const field=channel==='email'?'email':'phone',contact=channel==='email'?'email':'mobile';
      const legacy=(await db.query(`SELECT a.${field}_sid AS sid,a.${field}_expires_at AS expiry,d.state,d.created_at
        FROM rt_customer_activation a JOIN rt_customers c ON c.id=a.customer_id
        LEFT JOIN rt_verification_delivery d ON d.id=a.${field}_attempt WHERE c.${contact}=$1`,[destination])).rows;
      for(const challenge of legacy){
        if(!challenge.sid&&challenge.created_at&&Date.now()-new Date(challenge.created_at).getTime()<600000)fail(429,'An earlier activation delivery is uncertain. Wait 10 minutes before requesting a new code.');
        if(challenge.sid&&!expired(challenge.expiry))cancel.push(challenge.sid);
      }
      await botCheckpoint(db,null,op,fingerprint);
      const revision=(a?.revision??0)+1;
      // Another attempt cannot reuse a previously issued proof for this destination.
      await db.query('UPDATE rt_signup_attempts SET verified_at=NULL,grant_expires_at=NULL,revision=revision+1,current_delivery=NULL WHERE destination=$1 AND id<>$2 AND completed_at IS NULL',[destination,id]);
      if(a)await db.query('UPDATE rt_signup_attempts SET details=$2,channel=$3,destination=$4,revision=$5,current_delivery=$6,verified_at=NULL,grant_expires_at=NULL WHERE id=$1',[id,c,channel,destination,revision,op]);
      else await db.query('INSERT INTO rt_signup_attempts(id,token_hash,details,channel,destination,revision,current_delivery) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,hash(key),c,channel,destination,revision,op]);
      await db.query("INSERT INTO rt_signup_deliveries(id,attempt_id,fingerprint,revision,channel,destination,state) VALUES($1,$2,$3,$4,$5,$6,'Sending')",[op,id,fingerprint,revision,channel,destination]);
      return {replayed:false,cancel};
    });
    if(!result.replayed){
      let sid:string;
      try{
        for(const old of new Set(result.cancel)){if(!this.provider.cancel)throw Error('Safe challenge replacement unavailable');await this.provider.cancel(old);}
        sid=await this.provider.send(channel,destination);
      }catch{
        await this.db.pool.query("UPDATE rt_signup_deliveries SET state='Unavailable' WHERE id=$1",[op]);
        return this.status({attemptId:id,flowToken:key});
      }
      await this.db.transaction(async db=>{
        const a=(await db.query('SELECT * FROM rt_signup_attempts WHERE id=$1 FOR UPDATE',[id])).rows[0];
        if(a.current_delivery!==op||a.completed_at)fail(409,'A newer contact request replaced this delivery. Reload the current step.');
        // Provider-managed SID is unique, so reused provider challenges cannot bind to another attempt.
        await db.query("UPDATE rt_signup_deliveries SET sid=$2,state='Requested',expires_at=clock_timestamp()+interval '10 minutes' WHERE id=$1",[op,sid]);
      });
    }
    return this.status({attemptId:id,flowToken:key});
  }
  async status(input:unknown){
    await requireCustomerAccess(this.db.pool);
    const b=exact(input,['attemptId','flowToken']),id=uuid(b.attemptId),key=secret(b.flowToken);
    const a=(await this.db.pool.query(`SELECT a.*,d.state AS delivery,d.expires_at AS code_expires_at,
      (SELECT max(created_at+CASE WHEN sid IS NULL THEN interval '10 minutes' ELSE interval '60 seconds' END) FROM rt_signup_deliveries WHERE attempt_id=a.id OR destination=a.destination) AS resend_at
      FROM rt_signup_attempts a LEFT JOIN rt_signup_deliveries d ON d.id=a.current_delivery WHERE a.id=$1 AND a.token_hash=$2`,[id,hash(key)])).rows[0];
    if(!a)missing();
    return {attemptId:id,revision:a.revision,customer:a.details,channel:a.channel,destinationHint:a.channel==='email'?a.destination.replace(/^(.{1,2}).*(@.*)$/,'$1•••$2'):'•••• '+a.destination.slice(-4),
      delivery:a.delivery??'Unavailable',verified:!!a.verified_at&&!expired(a.grant_expires_at)&&!expired(a.expires_at),completed:!!a.completed_at,
      expired:expired(a.expires_at),resendAt:a.resend_at,codeExpiresAt:a.code_expires_at,grantExpiresAt:a.grant_expires_at,serverNow:new Date().toISOString()};
  }
  async verify(input:unknown,address:string){
    await requireCustomerAccess(this.db.pool);
    const b=exact(input,['attemptId','flowToken','revision','code']),id=uuid(b.attemptId),key=secret(b.flowToken),code=text(b.code,'Verification code',10);
    if(!/^\d{4,10}$/.test(code))fail(400,'Enter the numeric code you received.');
    await this.db.limit('registration-check-ip:'+address,30);
    const a=(await this.db.pool.query('SELECT * FROM rt_signup_attempts WHERE id=$1 AND token_hash=$2',[id,hash(key)])).rows[0];
    if(!a)missing();
    if(a.revision!==b.revision||a.completed_at||expired(a.expires_at))fail(409,'This registration changed or expired. Review the current step.');
    if(a.verified_at&&!expired(a.grant_expires_at))return this.status({attemptId:id,flowToken:key});
    await this.db.limit('registration-check:'+id,SIGNUP_POLICY.maxChecks);
    await this.db.limit('registration-check-destination:'+a.destination,SIGNUP_POLICY.maxChecks);
    const d=(await this.db.pool.query('SELECT * FROM rt_signup_deliveries WHERE id=$1 AND attempt_id=$2 AND revision=$3',[a.current_delivery,id,a.revision])).rows[0];
    if(!d||d.state!=='Requested'||!d.sid||expired(d.expires_at))fail(400,'This code is unavailable or expired. Request another code.');
    await this.db.transaction(db=>botCheckpoint(db));
    if(!await this.provider.check(d.sid,code,a.destination))fail(400,'The code is incorrect or expired.');
    await this.db.transaction(async db=>{
      await requireCustomerAccess(db,true,true);
      const r=await db.query(`UPDATE rt_signup_attempts SET verified_at=clock_timestamp(),grant_expires_at=clock_timestamp()+interval '15 minutes'
        WHERE id=$1 AND token_hash=$2 AND revision=$3 AND current_delivery=$4 AND completed_at IS NULL AND expires_at>clock_timestamp()
        AND EXISTS(SELECT 1 FROM rt_signup_deliveries WHERE id=$4 AND expires_at>clock_timestamp() AND state='Requested') RETURNING id`,[id,hash(key),a.revision,d.id]);
      if(!r.rows.length)fail(409,'This verification changed or expired. Review the current step.');
    });
    return this.status({attemptId:id,flowToken:key});
  }
  async finish(input:unknown,address:string){
    await requireCustomerAccess(this.db.pool);
    const b=exact(input,['attemptId','flowToken','operationId','revision','password']),id=uuid(b.attemptId),key=secret(b.flowToken),op=uuid(b.operationId),p=password(b.password);
    await this.db.limit('registration-finish:'+address,15);
    const fingerprint=this.db.secrets.lookup(canonical({id,op,revision:b.revision,password:p})),verifier=await passwordHash(p);
    return this.db.transaction(async db=>{
      await requireCustomerAccess(db,true,true);
      const a=(await db.query('SELECT * FROM rt_signup_attempts WHERE id=$1 AND token_hash=$2 FOR UPDATE',[id,hash(key)])).rows[0];
      if(!a)missing();
      if(a.completed_at){
        if(a.completed_operation!==op||a.completion_fingerprint!==fingerprint)fail(409,'Account creation is already complete. Sign in with your password.');
        const raw=this.db.secrets.open(a.session_cipher,id+':signup-session');await this.db.actor(db,raw);return raw;
      }
      if(a.revision!==b.revision||!a.verified_at||expired(a.grant_expires_at)||expired(a.expires_at))fail(400,'Verify your chosen contact before creating an account.');
      const c=details(a.details),login=a.channel==='email'?c.email:c.mobile;
      if(login!==a.destination)fail(409,'The verified contact does not match this registration.');
      // No contact-based linking, claiming or overwriting of an earlier staff-created profile.
      if((await db.query(`SELECT id FROM rt_customers WHERE signup_origin='legacy' AND ${a.channel==='email'?'email':'mobile'}=$1`,[login])).rows.length)fail(409,'Unable to create this account. Sign in or use your existing activation process.');
      await botCheckpoint(db,null,op,fingerprint);
      const customerId=randomUUID(),accountId=randomUUID();
      await db.query(`INSERT INTO rt_customers(id,name,email,mobile,location,signup_origin,email_verified_at,phone_verified_at)
        VALUES($1,$2,$3,$4,$5,'self',$6,$7)`,[customerId,c.name,c.email,c.mobile,c.location||null,a.channel==='email'?a.verified_at:null,a.channel==='sms'?a.verified_at:null]);
      await db.query("INSERT INTO rt_accounts(id,login,password_hash,role,name,customer_id) VALUES($1,$2,$3,'customer',$4,$5)",[accountId,login,verifier,c.name,customerId]);
      const raw=await this.db.session(db,accountId);
      await db.query('UPDATE rt_signup_attempts SET completed_at=clock_timestamp(),completed_operation=$2,completion_fingerprint=$3,account_id=$4,session_cipher=$5 WHERE id=$1',[id,op,fingerprint,accountId,this.db.secrets.seal(raw,id+':signup-session')]);
      await db.query("INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,'customer_registered_selected_contact',$2)",[accountId,customerId]);await this.db.business(db,{operationId:op,type:'customer_registered',entity:'account',entityId:accountId,actorId:accountId});
      return raw;
    });
  }
}
