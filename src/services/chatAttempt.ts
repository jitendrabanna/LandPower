import {HttpError} from '../portal/api.ts';
import type {CustomerRequestInput} from '../domain/customerRequest.ts';
import type {SiteVisitReceipt} from '../domain/siteVisitRequest.ts';
export type ChatAttemptState={status:'idle'|'pending'|'uncertain'|'rejected'|'saved';reference:string;error:number;errorCode?:string};
/** In-memory original payload survives panel close. Session invalidation suppresses late UI results, not durable writes. */
export function createChatAttempt(send:(body:CustomerRequestInput)=>Promise<SiteVisitReceipt>){
  let state:ChatAttemptState={status:'idle',reference:'',error:0},original:CustomerRequestInput|null=null,generation=0;
  const listeners=new Set<()=>void>(),publish=(next:ChatAttemptState)=>{state=next;listeners.forEach(fn=>fn());};
  return {
    get:()=>state,subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn);};},
    locked:()=>state.status==='pending'||state.status==='uncertain',
    invalidate(){generation++;original=null;},
    reset(){if(state.status==='pending'||state.status==='uncertain')return false;generation++;original=null;publish({status:'idle',reference:'',error:0});return true;},
    async submit(body?:CustomerRequestInput){
      if(state.status==='pending'||state.status==='saved')return;
      if(!original){if(!body)return;original=structuredClone(body);}
      const ticket=++generation,snapshot=structuredClone(original);
      publish({status:'pending',reference:'',error:0});
      try{const receipt=await send(snapshot);if(ticket!==generation)return;original=null;publish({status:'saved',reference:receipt.reference,error:0});}
      catch(e){if(ticket!==generation)return;const code=e instanceof HttpError?e.status:0,uncertain=code===0||code>=500; if(!uncertain)original=null;publish({status:uncertain?'uncertain':'rejected',reference:'',error:code,...(e instanceof HttpError&&e.code?{errorCode:e.code}:{})});}
    },
  };
}
