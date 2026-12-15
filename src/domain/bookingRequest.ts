import type { HeaderLocale } from './headerLocale.ts';
import type { Plot, VentureId } from './types.ts';

/** Website contracts deliberately contain no quotation, payment or allocation fields. */
export type DisplayPlot = Omit<Plot, 'rate'|'premium'|'mortgageBank'>;
export type RequestFunding = 'own'|'bank';
export interface RequestCampaign {id:string;revision:number;percentage:number}
export interface BookingRequestContext {
  venture:{id:VentureId;name:string;location?:string};plot:DisplayPlot;status:string;eligible:boolean;
  customer:{name:string;email:string;mobile:string};missingContact:'mobile'|null;
  banks:{id:string;name:string}[];campaign:RequestCampaign|null;contextToken:string;
}
export interface BookingRequestInput {
  operationId:string;ventureId:string;plotId:string;funding:RequestFunding;bankId?:string;
  contextToken:string;language:HeaderLocale;sourceRoute:string;campaignId?:string;
  contact?:{mobile:string};
}
export interface GuestBookingRequestInput extends Omit<BookingRequestInput,'contact'|'bankId'> {
 name:string;mobile:string;email:string;callingCode:string;
}
export interface SavedBookingRequest {
  version:1;intent:'booking-request';funding:RequestFunding;preferredBank:{id:string;name:string}|null;
  campaign:RequestCampaign|null;language:HeaderLocale;sourceRoute:string;operationId:string;
  identity?:'guest';accountId:string|null;customerId:string|null;queue:'Unassigned Sales';
  notification:{id:string;channel:'sms';state:'recorded';template:'booking-request-v1';language:HeaderLocale;body:string};
}
export interface BookingRequestReceipt {
  reference:string;status:'New';submittedAt:string;venture:{id:VentureId;name:string};
  plot:{id:string;number:string};funding:RequestFunding;preferredBank:{id:string;name:string}|null;
  campaign:RequestCampaign|null;language:HeaderLocale;
}
export function validSavedBookingRequest(value:unknown):value is SavedBookingRequest {
  const b=value as SavedBookingRequest;
  return !!b&&b.version===1&&b.intent==='booking-request'&&['own','bank'].includes(b.funding)
    &&(b.funding==='own'||b.identity==='guest'?b.preferredBank===null:b.preferredBank?.id==='hdfc'&&b.preferredBank.name==='HDFC Bank')
    &&['en','te','hi','or'].includes(b.language)&&typeof b.sourceRoute==='string'&&b.sourceRoute.length<=1200
    &&/^[a-f0-9-]{36}$/i.test(b.operationId)&&(b.identity==='guest'?b.accountId===null&&b.customerId===null:b.identity===undefined&&typeof b.accountId==='string'&&typeof b.customerId==='string'&&/^[a-f0-9-]{36}$/i.test(b.accountId)&&/^[a-f0-9-]{36}$/i.test(b.customerId))
    &&b.queue==='Unassigned Sales'&&(b.campaign===null||typeof b.campaign?.id==='string'&&Number.isSafeInteger(b.campaign.revision)
      &&Number.isFinite(b.campaign.percentage)&&b.campaign.percentage>0&&b.campaign.percentage<=100)
    &&b.notification?.id==='booking-request:'+b.operationId&&b.notification.channel==='sms'&&b.notification.state==='recorded'
    &&b.notification.template==='booking-request-v1'&&b.notification.language===b.language&&typeof b.notification.body==='string';
}
