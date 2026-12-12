import {monetaryText} from './websitePresentation.ts';
/** Versioned, structured business notification vocabulary. No customer/staff text. */
export const WA_ROUTING_VERSION=1;
export const WA_BUSINESS_EVENTS={
 enquiry_received:['New enquiry received','sales'],
 booking_request_received:['Booking request received','sales'],
 visit_requested:['Site visit requested','sales'],visit_planned:['Site visit planned','sales'],visit_rescheduled:['Site visit rescheduled','sales'],visit_completed:['Site visit completed','sales'],visit_cancelled:['Site visit cancelled','sales'],
 customer_message:['New customer message','sales'],team_reply:['New team reply','sales'],sales_note:['Sales note recorded','sales'],message_published:['Reviewed message published','sales'],
 followup_recorded:['Sales follow-up recorded','sales'],followup_changed:['Sales follow-up updated','sales'],enquiry_closed:['Enquiry closed','sales'],enquiry_reopened:['Enquiry reopened','sales'],sales_linked:['Sales record linked','sales'],quotation_shared:['Quotation shared','sales'],
 documents_requested:['Documents requested','sales'],document_uploaded:['Document received','sales'],document_reviewed:['Document review updated','sales'],document_replacement:['Document replacement requested','sales'],document_published:['Reviewed document published','sales'],
 bank_authorised:['Bank sharing authorised','sales'],bank_revoked:['Bank sharing authorisation revoked','sales'],bank_requested:['Bank referral requested','sales'],bank_accepted:['Bank submission accepted','sales'],bank_failed:['Bank submission failed','sales'],bank_status:['Bank-assistance status updated','sales'],bank_followup:['Bank follow-up recorded','sales'],
 reservation_received:['Reservation awaiting verification','sales'],booking_progress:['Booking progress updated','sales'],payment_status:['Payment status updated','sales'],registration_progress:['Registration progress updated','sales'],sales_support:['Sales support updated','sales'],
 security_requested:['Security setting requested','administration'],
 customer_registered:['Customer account registered','administration'],customer_created:['Customer record created','administration'],account_updated:['Account access updated','administration'],settings_updated:['Business settings updated','administration'],
 inventory_updated:['Inventory record updated','workspace'],campaign_updated:['Campaign publication updated','campaigns'],website_published:['Website content published','website-content'],gallery_updated:['Gallery updated','campaigns'],
 finance_updated:['Finance plan updated','finance'],documentation_updated:['Documentation requirements updated','documents'],support_updated:['Support record updated','support']
} as const;
export type WaBusinessType=keyof typeof WA_BUSINESS_EVENTS;
export type WaBusinessEntity='enquiry'|'purchase'|'reservation'|'account'|'customer'|'venture'|'plot'|'campaign'|'website'|'gallery'|'finance'|'documentation'|'support'|'settings';
export type WaBusinessInput={operationId:string;type:WaBusinessType;entity:WaBusinessEntity;entityId:string;reference?:string;revision?:number;actorId:string|null;actorType?:'account'|'guest'|'provider';ventureId?:string|null;plotId?:string|null;acquisition?:'website'|'chatbot'|'campaign'|'employee'|'customer'|'provider'};
export type WaBusinessSource=WaBusinessInput&{schema:1;application:'land-power';sourceEventId:string;occurredAt:string;actorRole:string;module:string;routingVersion:number;route:string;reference:string;recipientSlot:'admin'|'sales'};
const id=(s:string)=>/^[A-Za-z0-9][A-Za-z0-9:_-]{0,159}$/.test(s);
export function waBusinessRoute(entity:WaBusinessEntity,entityId:string,reference:string){
 if(!id(entityId))throw Error('Unsupported notification entity identity');
 if(entity==='settings'&&entityId==='security')return '#security';
 if(entity==='enquiry'){if(!/^ENQ-[0-9]{4,12}$/.test(reference))throw Error('Unsupported enquiry reference');return '#sales/'+reference;}
 // These are existing protected module routes. Select a record only where its route supports it.
 const routes:Record<Exclude<WaBusinessEntity,'enquiry'>,string>={purchase:'#sales',reservation:'#server-records',account:'#administration',customer:'#server-records',venture:'#workspace',plot:'#workspace',campaign:'#campaigns',website:'#website-content',gallery:'#gallery',finance:'#finance',documentation:'#documents',support:'#support',settings:'#administration'};
 return routes[entity];
}
export function waBusinessMeaning(input:WaBusinessInput){
 if(!Object.hasOwn(WA_BUSINESS_EVENTS,input.type)||!id(input.operationId)||!id(input.entityId))throw Error('Unsupported business notification');
 const [label,module]=WA_BUSINESS_EVENTS[input.type];let reference=input.entity==='enquiry'?input.reference??input.entityId:input.reference&&/^(RT-RES-[A-F0-9-]{36}|ENQ-[0-9]{4,12})$/.test(input.reference)?input.reference:'LP-'+input.entityId;
 if(monetaryText.test(reference))reference='LP-'+input.operationId;
 const route=waBusinessRoute(input.entity,input.entityId,reference);if(!route)throw Error('Unsupported business notification route');
 return {label,module,reference,route};
}
