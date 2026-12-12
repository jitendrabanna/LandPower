import { REQUEST_ERRORS } from './requestErrors.ts';
import type { RequestErrorCode } from './requestErrors.ts';
import { validBusinessDate } from './salesTime.ts';
import {validChatOrigin} from './chatbot.ts';
import type {ChatOrigin} from './chatbot.ts';

export type RequestKind = 'enquiry' | 'visit';
export type RequestLanguage = 'en' | 'te' | 'hi' | 'or';
export type VisitMode = 'self' | 'pickup';
export interface SharedPosition { latitude:number; longitude:number; accuracy:number|null; capturedAt:string }
export interface PickupDetails { address:string; mapsUrl:string; position:SharedPosition|null }
export interface RequestDetailsV2 { requestVersion:2; language:RequestLanguage; callingCode:string; chatbot?:ChatOrigin }
export interface VisitDetailsV2 extends RequestDetailsV2 { timeZone:'Asia/Kolkata'; visitMode:VisitMode; pickup:PickupDetails|null }
export interface CustomerRequestInput {
  requestVersion:2; operationId:string; identity:'guest'|'customer'; name:string; mobile:string; callingCode:string; email:string;
  ventureId:string|null; plotId?:string; campaignId?:string; remarks:string; sourceRoute:string; language:RequestLanguage;
  preferredDate?:string; preferredTime?:string; visitMode?:VisitMode; pickup?:PickupDetails; requireQuestion?:boolean;
  chatbot?:ChatOrigin;
}
export class RequestFieldError extends Error {
  field:string;
  code:RequestErrorCode;
  constructor(field:string,code:RequestErrorCode){super(REQUEST_ERRORS[code]);this.field=field;this.code=code;}
}
function invalid(field:string,code:RequestErrorCode):never{throw new RequestFieldError(field,code);}
const controls=(value:string,multiline=false)=>[...value].some(c=>(c.charCodeAt(0)<32&&(!multiline||!['\n','\r','\t'].includes(c)))||c.charCodeAt(0)===127||c==='<'||c==='>');
const plain=(value:unknown,max:number)=>typeof value==='string'&&value.length<=max&&!controls(value);
// A format check, not geocoding: ask for a specific point rather than a region.
const countryNames=new Set<string>();
const regionNames=new Intl.DisplayNames(['en'],{type:'region'});
for(let a=65;a<=90;a++)for(let b=65;b<=90;b++){const code=String.fromCharCode(a,b),name=regionNames.of(code);if(name&&name!==code)countryNames.add(name.toLowerCase());}
const broadRegions=new Set(['andhra pradesh','arunachal pradesh','assam','bihar','chhattisgarh','goa','gujarat','haryana','himachal pradesh','jharkhand','karnataka','kerala','madhya pradesh','maharashtra','manipur','meghalaya','mizoram','nagaland','odisha','punjab','rajasthan','sikkim','tamil nadu','telangana','tripura','uttar pradesh','uttarakhand','west bengal','jammu and kashmir','delhi','ladakh','puducherry','andaman and nicobar islands','chandigarh','lakshadweep','dadra and nagar haveli and daman and diu']);
function specificAddress(address:string){
  const parts=address.toLowerCase().split(',').map(p=>p.trim()).filter(Boolean);
  return address.length>=10&&( /\d/u.test(address)||address.split(/\s+/u).length>=3 )&&!parts.every(p=>countryNames.has(p)||broadRegions.has(p));
}
export function pickupMapUrl(value:unknown):string|null {
  if(typeof value!=='string'||value.length>2048||/\s/.test(value.trim())||controls(value.trim()))return null;
  try {
    const u=new URL(value.trim());
    if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
    const host=u.hostname.toLowerCase(),path=u.pathname;
    if(host==='maps.app.goo.gl'&&/^\/[A-Za-z0-9_-]+\/?$/.test(path))return u.href;
    if(host==='goo.gl'&&/^\/maps\/[A-Za-z0-9_-]+\/?$/.test(path))return u.href;
    if(!/^(?:www\.|maps\.)?google\.(?:com|co\.in|co\.uk|com\.au|ca|de|fr|co\.jp|com\.qa)$/.test(host))return null;
    if(!/^\/maps(?:\/|$)/.test(path)&&!(host.startsWith('maps.')&&path==='/'))return null;
    if(['url','redirect','continue'].some(key=>u.searchParams.has(key)))return null;
    return /\/maps\/(?:place|search|dir|@)[^?]*\S/.test(path)||['q','query','ll','destination'].some(key=>!!u.searchParams.get(key)?.trim())?u.href:null;
  }catch{return null;}
}
export function validSharedPosition(value:unknown):value is SharedPosition {
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const v=value as Record<string,unknown>;
  return Object.keys(v).length===4&&['latitude','longitude','accuracy','capturedAt'].every(k=>Object.hasOwn(v,k))
    &&typeof v.latitude==='number'&&Number.isFinite(v.latitude)&&Math.abs(v.latitude)<=90
    &&typeof v.longitude==='number'&&Number.isFinite(v.longitude)&&Math.abs(v.longitude)<=180
    &&(v.accuracy===null||typeof v.accuracy==='number'&&Number.isFinite(v.accuracy)&&v.accuracy>=0)
    &&typeof v.capturedAt==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v.capturedAt)&&Number.isFinite(Date.parse(v.capturedAt));
}
export function positionMapUrl(position:SharedPosition):string {
  return 'https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query:position.latitude+','+position.longitude});
}
export function validatePickup(value:unknown):PickupDetails {
  if(!value||typeof value!=='object'||Array.isArray(value))invalid('pickupAddress','pickupRequired');
  const p=value as Record<string,unknown>;
  if(Object.keys(p).some(k=>!['address','mapsUrl','position'].includes(k)))invalid('pickupAddress','pickupFields');
  if(!plain(p.address??'',400))invalid('pickupAddress','pickupAddress');
  const address=String(p.address??'').trim();
  if(address&&!specificAddress(address))invalid('pickupAddress','pickupSpecific');
  const raw=p.mapsUrl??'';
  if(typeof raw!=='string')invalid('pickupMaps','mapsType');
  const mapsUrl=raw.trim()?pickupMapUrl(raw):'';
  if(mapsUrl===null)invalid('pickupMaps','mapsUrl');
  const position=p.position??null;
  if(position!==null&&!validSharedPosition(position))invalid('pickupPosition','position');
  if(!address&&!mapsUrl&&!position)invalid('pickupAddress','pickupRequired');
  return {address,mapsUrl,position:position as SharedPosition|null};
}
/** Same contact/location rules in the browser and server; no inference of an appointment. */
export function validateCustomerRequest(b:Record<string,unknown>,kind:RequestKind,today:string) {
  if(b.requestVersion!==2)invalid('name','version');
  if(!['guest','customer'].includes(String(b.identity)))invalid('name','identity');
  if(!plain(b.name,80)||!String(b.name).trim())invalid('name','name');
  if(typeof b.callingCode!=='string'||!/^\+[1-9]\d{0,3}$/.test(b.callingCode))invalid('callingCode','callingCode');
  if(typeof b.mobile!=='string'||b.mobile.length>24||!/^\+[1-9]\d{7,14}$/.test(b.mobile.replace(/[ ()-]/g,''))||!b.mobile.startsWith(b.callingCode))invalid('mobile','mobile');
  if(!plain(b.email??'',120)||(b.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(b.email).trim())))invalid('email','email');
  if(b.ventureId!==null&&(typeof b.ventureId!=='string'||!b.ventureId))invalid('ventureId','venture');
  if(kind==='visit'&&!b.ventureId)invalid('ventureId','visitVenture');
  if(typeof b.remarks!=='string'||b.remarks.length>1000||controls(b.remarks,true))invalid('remarks','remarks');
  if(!['en','te','hi','or'].includes(String(b.language)))invalid('name','language');
  if(b.chatbot!==undefined&&!validChatOrigin(b.chatbot,kind))invalid('remarks','topic');
  if(b.chatbot!==undefined&&validChatOrigin(b.chatbot,kind)&&b.chatbot.intent==='question'&&!b.remarks.trim())invalid('remarks','question');
  if(kind==='enquiry') {
    if(b.requireQuestion!==undefined&&typeof b.requireQuestion!=='boolean')invalid('remarks','questionRule');
    if(b.requireQuestion&&!b.remarks.trim())invalid('remarks','question');
    return null;
  }
  if(b.preferredDate&&(typeof b.preferredDate!=='string'||!validBusinessDate(b.preferredDate)||b.preferredDate<today))invalid('preferredDate','date');
  if(!['Any time','Morning','Afternoon'].includes(String(b.preferredTime??'Any time')))invalid('preferredTime','time');
  if(!['self','pickup'].includes(String(b.visitMode)))invalid('visitMode','travel');
  if(b.visitMode==='self'){if(b.pickup!==undefined&&b.pickup!==null)invalid('visitMode','selfPickup');return null;}
  return validatePickup(b.pickup);
}

/** Invalidation is independent of permission callbacks; no shared-storage location cache. */
export function createLocationLookup() {
  let sequence=0;
  let timer:ReturnType<typeof setTimeout>|undefined;
  const invalidate=()=>{sequence++;clearTimeout(timer);timer=undefined;};
  return {invalidate,start(geo:Pick<Geolocation,'getCurrentPosition'>,done:(position:SharedPosition)=>void,error:(message:string)=>void){
    invalidate();
    const ticket=++sequence;
    const failed=(code:number)=>{if(ticket!==sequence)return;invalidate();error(code===1?'Location permission was denied. Enter an address or Maps link instead.':code===3?'Location lookup timed out. Enter an address or Maps link, or try again.':'Location is unavailable. Enter an address or Maps link instead.');};
    // Some browsers leave a permission prompt pending beyond their API timeout.
    timer=setTimeout(()=>failed(3),10000);
    try{geo.getCurrentPosition(p=>{if(ticket!==sequence)return;const date=new Date(p.timestamp);if(!Number.isFinite(date.getTime())){failed(2);return;}const position={latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:Number.isFinite(p.coords.accuracy)?p.coords.accuracy:null,capturedAt:date.toISOString()};if(validSharedPosition(position)){invalidate();done(position);}else failed(2);},e=>failed(e.code),{timeout:10000,maximumAge:0,enableHighAccuracy:true});}catch{failed(2);}
  }};
}
