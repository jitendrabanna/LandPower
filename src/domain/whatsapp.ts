import {WA_BUSINESS_EVENTS,waBusinessMeaning} from './whatsappBusiness.ts';
import type {WaBusinessSource} from './whatsappBusiness.ts';
import {monetaryText} from './websitePresentation.ts';
export const WA_PROVIDER='meta_whatsapp';
export const WA_API_VERSION='v25.0';
export const WA_TEST_TEXT='Land Power — WhatsApp connection check. No action is required.';
export const WA_EVENT_LABELS={business_update:'Business update',connection_check:'Connection check',enquiry_created:'New enquiry',request_message:'New customer message',department_update:'Department update'} as const;
export type WaEvent=keyof typeof WA_EVENT_LABELS;
export const WA_BODIES={connection_check:WA_TEST_TEXT,business_update:'Land Power — {{1}}. Reference: {{2}}. View securely: {{3}}'} as const;
export type WaTemplateKind=keyof typeof WA_BODIES;
export const WA_STATUS:Record<string,string>={held:'Blocked',queued:'Queued',checking:'Preparing',dispatching:'Sending',accepted:'Accepted',sent:'Sent',delivered:'Delivered',read:'Read',failed:'Failed',unconfirmed:'Outcome unknown',cancelled:'Cancelled',retry_scheduled:'Retry scheduled',expired:'Expired'};
export const WA_REASONS:Record<string,string>={
 configuration:'Business sender and credentials need configuration.',connection:'Check the connection and template before sending.',webhook:'The public callback and subscription are not verified.',paused:'Outbound delivery is paused.',
 recipient:'The canonical recipient is missing or inactive.',contact:'The recipient has no valid notification destination.',changed:'The contact changed. Review this item; its destination will not be redirected.',
 consent:'Permission to receive Land Power communications is not recorded for this destination.',opt_out:'The recipient has opted out.',template:'A matching approved template is unavailable.',
 expired:'The notification is outside its delivery window.',routing:'This event is outside the activated business-routing scope.',uncertain:'The provider may have accepted this attempt. Review callback evidence before any further action.',
 authentication:'Provider authentication needs attention.',permission:'Required provider access could not be verified.',rate_limit:'Provider rate limit reached. Delivery will wait.',
 rejected:'The provider rejected this attempt. Review configuration or recipient eligibility.',unavailable:'The connection check could not complete.',exhausted:'The maximum number of attempts has been reached.',
 scope:'The configured sender or environment changed. Review this notification.',conflict:'Conflicting provider evidence requires review.',cancelled:'This unsent notification was cancelled.'
};
export function waReason(code:string|null|undefined){return WA_REASONS[code??'']??'Review this delivery in its authorised workspace.';}
export function waRender(event:WaEvent,reference:string,origin:string,source?:WaBusinessSource){
 if(!(Object.hasOwn(WA_EVENT_LABELS,event)))throw Error('Unsupported notification event');
 if(event==='connection_check')return {kind:'connection_check' as const,body:WA_TEST_TEXT,variables:[] as string[],link:null};
 if(event!=='business_update'&&!/^ENQ-[0-9]{4,12}$/.test(reference)||monetaryText.test(reference))throw Error('Unsupported business reference');
 const base=new URL(origin);
 if(base.username||base.password||base.search||base.hash||base.pathname!=='/'||base.protocol!=='https:'&&!(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)))throw Error('Invalid canonical origin');
 const meaning=event==='business_update'&&source?waBusinessMeaning(source):null;
 if(event==='business_update'&&(!meaning||source!.reference!==meaning.reference||source!.route!==meaning.route))throw Error('Missing approved business context');
 const link=base.origin+'/portal'+(meaning?.route??'#sales/'+encodeURIComponent(reference));
 const variables=[meaning?WA_BUSINESS_EVENTS[source!.type][0]:WA_EVENT_LABELS[event],reference,link];
 const body=WA_BODIES.business_update.replace('{{1}}',variables[0]).replace('{{2}}',reference).replace('{{3}}',link);
 if(monetaryText.test(body))throw Error('Unsafe notification content');
 return {kind:'business_update' as const,body,variables,link};
}
export type WaTemplate={name:string;language:string;version:string;id?:string;digest?:string};
export type WaRecipient={accountId:string|null;label:string;mobile:string|null;contactRevision:number|null;eligible:boolean;reason:string|null;permitted:boolean};
export type WaConnection={credentials:string;sender:string;subscription:string;templates:Partial<Record<WaTemplateKind,{state:string;template?:WaTemplate}>>;senderNumber?:string};
export type WaSettings={routing?:{active:boolean;activatedAt:string|null;environment:string|null;version:number|null;businessTemplateReady:boolean};scope:string;provider:string;apiVersion:string;configured:boolean;missing:string[];paused:boolean;revision:number;workerEnabled:boolean;ready:boolean;connection:WaConnection|null;checkedAt:string|null;webhookVerifiedAt:string|null;authenticatedPostAt:string|null;deliveredAt:string|null;recipients:WaRecipient[];preview:string;templateReady:boolean};
export type WaDelivery={source?:{event:string;reference:string;module:string;link:string;occurredAt:string;entity:string;entityId:string;revision?:number;routingVersion:number;outcome:string};id:string;reference:string;recipient:string;destination:string|null;event:string;status:string;reason:string|null;createdAt:string;updatedAt:string;nextAt:string|null;attemptCount:number;canRetry:boolean;canCancel:boolean;canSupersede:boolean;archived:boolean};
export type WaDetail={delivery:WaDelivery;body:string;environment:string;attempts:{id:string;number:number;destination:string;senderId:string;status:string;reason:string|null;createdAt:string;startedAt:string|null;responseAt:string|null}[];events:{id:string;label:string;occurredAt:string;receivedAt:string}[]};
