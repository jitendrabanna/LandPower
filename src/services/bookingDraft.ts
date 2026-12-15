import type {RequestFunding} from '../domain/bookingRequest.ts';
export type BookingDraft={ventureId:string;plotId:string;name:string;mobile:string;email:string;callingCode:string;funding:RequestFunding|''};
const key='land-power-booking-draft';
const pendingKey='land-power-booking-transition';
/** Opaque id only; keeps a mode transition tied to the original explicit attempt. */
export function rememberBookingTransition(ventureId:string,plotId:string,id:string|null){try{if(id)sessionStorage.setItem(pendingKey,JSON.stringify({ventureId,plotId,id}));else sessionStorage.removeItem(pendingKey);}catch{/* Existing owner recovery remains available. */}}
export function bookingTransition(ventureId:string,plotId:string):string|null{try{const v=JSON.parse(sessionStorage.getItem(pendingKey)??'null');return v?.ventureId===ventureId&&v.plotId===plotId&&/^[a-f\d-]{36}$/.test(v.id)?v.id:null;}catch{return null;}}
/** One tab, 30 minutes, only unsent form fields. No password, account identity or auth grant. */
export function saveBookingDraft(draft:BookingDraft){try{sessionStorage.setItem(key,JSON.stringify({...draft,expires:Date.now()+30*60*1000}));}catch{/* Current form remains available. */}}
export function clearBookingDraft(){try{sessionStorage.removeItem(key);}catch{/* Storage can be unavailable. */}}
export function readBookingDraft(ventureId:string,plotId:string):BookingDraft|null{
 try{const d=JSON.parse(sessionStorage.getItem(key)??'null');if(!d||d.expires<Date.now()){clearBookingDraft();return null;}if(d.ventureId!==ventureId||d.plotId!==plotId)return null;
  if(!['','own','bank'].includes(d.funding)||!['name','mobile','email','callingCode'].every(k=>typeof d[k]==='string'&&d[k].length<=160))return null;
  return {ventureId,plotId,name:d.name,mobile:d.mobile,email:d.email,callingCode:d.callingCode,funding:d.funding};
 }catch{return null;}
}
