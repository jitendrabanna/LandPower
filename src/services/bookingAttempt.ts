import type {BookingRequestInput,BookingRequestReceipt} from '../domain/bookingRequest.ts';
import {HttpError} from '../portal/api.ts';
export interface BookingAttemptState {status:'idle'|'pending'|'uncertain'|'rejected'|'saved';receipt:BookingRequestReceipt|null;errorCode:string}
/** An immutable request remains in memory through language/render/navigation changes.
 * Only its opaque operation ID is persisted by the owner; personal data never enters storage.
 */
export function createBookingAttempt(send:(body:BookingRequestInput)=>Promise<BookingRequestReceipt>,remember:(id:string|null)=>void){
  let state:BookingAttemptState={status:'idle',receipt:null,errorCode:''},original:BookingRequestInput|null=null,generation=0;
  const listeners=new Set<()=>void>(),publish=(next:BookingAttemptState)=>{state=next;listeners.forEach(fn=>fn());};
  return {
    get:()=>state,snapshot:()=>original?structuredClone(original):null,subscribe(fn:()=>void){listeners.add(fn);return()=>{listeners.delete(fn);};},
    invalidate(){generation++;original=null;publish({status:'idle',receipt:null,errorCode:''});},
    recovered(receipt:BookingRequestReceipt|null){generation++;original=null;remember(null);publish({status:receipt?'saved':'idle',receipt,errorCode:''});},
    async submit(body?:BookingRequestInput){
      if(state.status==='pending'||state.status==='saved')return;
      if(!original){if(!body)return;original=structuredClone(body);}
      const wasUncertain=state.status==='uncertain',ticket=++generation,snapshot=structuredClone(original);remember(snapshot.operationId);
      publish({status:'pending',receipt:null,errorCode:''});
      try{const receipt=await send(snapshot);if(ticket!==generation)return;original=null;remember(null);publish({status:'saved',receipt,errorCode:''});}
      catch(e){if(ticket!==generation)return;const status=e instanceof HttpError?e.status:0,uncertain=!!(e instanceof HttpError&&e.code?.startsWith('bot_'))||status===0||status>=500||[408,425,429].includes(status)||wasUncertain&&[401,403].includes(status);
        if(!uncertain){original=null;remember(null);}publish({status:uncertain?'uncertain':'rejected',receipt:null,errorCode:e instanceof HttpError?e.code??'booking_error':'booking_connection'});}
    },
  };
}
