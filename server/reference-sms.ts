import type {PoolClient} from 'pg';
import type {DatabaseService,Actor} from './service.ts';
import type {Enquiry} from '../src/domain/salesTypes.ts';
import {hash,canonical,internationalPhone} from './security.ts';
import {publicText} from '../src/domain/publicLocale.ts';
import {SMS_TEMPLATE_VERSION,SMS_TEXT,SMS_GENERAL_TEXT} from '../src/domain/requestIntegrations.ts';
export function recipientVersion(customer:{id:string;mobile:string;phone_verified_at:unknown},account:string){return hash(canonical({id:customer.id,mobile:customer.mobile,verified:customer.phone_verified_at,account}));}
export async function recordReferenceSms(db:PoolClient,service:DatabaseService,e:Enquiry,actor:Actor){
 const b=e.bookingRequest;if(!b?.accountId||!b.customerId)return;
 const c=(await db.query('SELECT id,mobile,phone_verified_at FROM rt_current_customer_contacts WHERE id=$1',[b.customerId])).rows[0];
 let recipient:string|null=null;try{if(c?.mobile)recipient=internationalPhone(c.mobile);}catch{/* An unavailable mobile holds only the notification. */}
 const adapter=service.outbound.sms,template=adapter?.smsTemplates?.[b.language];
 const reason=!recipient||!c.phone_verified_at?'contact':!adapter?.configured?'configuration':!template||template.version!==SMS_TEMPLATE_VERSION?'language':null;
 const payload={event:'initial-request',customerId:b.customerId,accountId:b.accountId,recipient,recipientVersion:recipientVersion(c,b.accountId),template:SMS_TEMPLATE_VERSION,language:b.language,templateId:template?.providerTemplateId??null,
  body:publicText(b.language,e.context.plot?SMS_TEXT:SMS_GENERAL_TEXT,{venture:e.context.venture,plotNumber:e.context.plot??'',reference:e.reference})};
 await db.query(`INSERT INTO rt_outbound_operations(id,kind,event_key,enquiry_ref,actor_id,actor_revision,customer_id,account_id,provider,environment,provider_account,test_only,payload,status,reason,next_at)
 VALUES($1,'sms',$2,$3,$4,$5,$6,$4,$7,$8,$9,$10,$11,$12,$13,CASE WHEN $13::text IS NULL THEN clock_timestamp() END)`,[b.operationId,b.notification.id,e.reference,actor.id,actor.access_revision,b.customerId,adapter?.id??'unconfigured',adapter?.environment??'unconfigured',adapter?.account??'unconfigured',!!adapter?.testOnly,JSON.stringify(payload),reason?'held':'queued',reason]);
 await db.query("INSERT INTO rt_outbound_events(operation_id,enquiry_ref,kind,label,source,actor_id,occurred_at) VALUES($1,$2,'sms','Reference notification recorded','Application',$3,clock_timestamp())",[b.operationId,e.reference,actor.id]);
}
