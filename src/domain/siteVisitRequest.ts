import type { Enquiry, SiteVisitRequestContext } from './salesTypes.ts';
import { validBusinessDate } from './salesTime.ts';
import { validateCustomerRequest } from './customerRequest.ts';

export const SITE_VISIT_TIMES = ['Any time','Morning','Afternoon'] as const;
export interface SiteVisitReceipt { reference:string }
export interface SiteVisitOptions { today:string; ventures:{id:string;name:string;location:string;image:string|null;plots?:{id:string;label:string}[]}[] }
export function safeSourceRoute(value:unknown):string {
  if(typeof value!=='string')return '/';
  const route=value.slice(0,500).split('?')[0];
  return /^(?:\/(?:portal)?(?:#(?:home|projects(?:\/(?:river-oaks-phase-ii|palm-springs))?|explore|about|contact|gallery|developments\/(?:ongoing|upcoming|completed)|services\/(?:open-plots|luxury-villas|residential|commercial)|company(?:\/leadership)?|reviews|testimonials|privacy-policy|terms-and-conditions))?|\/portal|\/)$/.test(route)?route:'/';
}
const plain=(value:unknown,max:number,required=false):value is string=>typeof value==='string'&&value.length<=max&&(!required||!!value.trim())&&![...value].some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127||c==='<'||c==='>');
export function validPublicEnquiry(e:Enquiry):boolean {
  const c=e.publicEnquiry;
  return !!c&&!e.siteVisitRequest&&c.type==='General enquiry'&&c.queue==='Unassigned Sales'&&(c.requestVersion===2?Object.keys(c).length===(c.chatbot?7:6)&&validV2(e,'enquiry'):Object.keys(c).length===3)&&c.sourceRoute===safeSourceRoute(c.sourceRoute)&&e.source.channel===(c.chatbot?'Website chatbot':'Website enquiry')&&plain(e.contact.name,80,true)&&plain(e.contact.email,120)&&(!e.contact.email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.contact.email))&&/^\+[1-9]\d{7,14}$/.test(e.contact.mobile);
}
function validV2(e:Enquiry,kind:'enquiry'|'visit'){
  const c=kind==='visit'?e.siteVisitRequest:e.publicEnquiry;
  if(!c)return false;
  try{validateCustomerRequest({...c,...e.contact,identity:e.customerId?'customer':'guest',ventureId:e.ventureId,remarks:e.messages[0]?.text??''},kind,'0000-01-01');return kind==='enquiry'||e.siteVisitRequest?.timeZone==='Asia/Kolkata';}catch{return false;}
}
export const validWebsiteRequest=(e:Enquiry)=>validSiteVisitRequest(e)||validPublicEnquiry(e);
/** Persisted guest evidence is explicit; legacy enquiries keep their original strict validator. */
export function validSiteVisitRequest(e:Enquiry):boolean {
  const c=e.siteVisitRequest;
  if(!c||e.source.channel!=='Website Site Visit'||c.type!=='Site Visit'||c.queue!=='Unassigned Sales'||(e.plotId!==null&&!plain(e.plotId,140,true)))return false;
  const keys: (keyof SiteVisitRequestContext)[]=['type','queue','preferredDate','preferredTime','country','region','locationSource','device','browser','os','sessionReference','sourceRoute'];
  if(c.requestVersion===2){keys.push('requestVersion','language','callingCode','timeZone','visitMode','pickup');if(!validV2(e,'visit'))return false;}
  if(c.requestVersion===2&&c.chatbot)keys.push('chatbot');
  if(Object.keys(c).some(k=>!keys.includes(k as keyof SiteVisitRequestContext))||keys.some(k=>!Object.hasOwn(c,k)))return false;
  return plain(e.contact.name,80,true)&&plain(e.contact.email,120)&&(!e.contact.email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.contact.email))&&/^\+[1-9]\d{7,14}$/.test(e.contact.mobile)
    &&(c.preferredDate===null||validBusinessDate(c.preferredDate))&&SITE_VISIT_TIMES.includes(c.preferredTime)
    &&[c.country,c.region].every(v=>v===null||plain(v,80,true))&&c.locationSource===(c.country||c.region?'manual':'unavailable')
    &&['mobile','tablet','desktop','unknown'].includes(c.device)&&[c.browser,c.os].every(v=>v===null||plain(v,80,true))
    &&(c.sessionReference===null||/^[a-f\d-]{36}$/i.test(c.sessionReference))&&c.sourceRoute===safeSourceRoute(c.sourceRoute);
}
