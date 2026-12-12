import {HttpError} from '../portal/api.ts';
import type {RequestAction,RequestActionResult} from '../domain/requestWorkspace.ts';
export interface RequestActionState {phase:'idle'|'pending'|'uncertain'|'rejected'|'saved';result:RequestActionResult|null;error:string}
export function createRequestAction<T extends {operationId:string}=RequestAction>(send:(body:T)=>Promise<RequestActionResult>,remember:(id:string|null)=>void){
 let state:RequestActionState={phase:'idle',result:null,error:''},original:T|null=null,generation=0;
 const listeners=new Set<()=>void>(),publish=(next:RequestActionState)=>{state=next;listeners.forEach(fn=>fn());};
 return {get:()=>state,subscribe(fn:()=>void){listeners.add(fn);return()=>{listeners.delete(fn);};},snapshot:()=>original?structuredClone(original):null,
  invalidate(){generation++;original=null;publish({phase:'idle',result:null,error:''});},
  recovered(result:RequestActionResult|null){generation++;original=null;remember(null);publish({phase:result?'saved':'idle',result,error:''});},
  async submit(input?:T){
   if(state.phase==='pending')return;if(!original){if(!input)return;original=structuredClone(input);}
   const wasUncertain=state.phase==='uncertain',ticket=++generation,body=structuredClone(original);remember(body.operationId);publish({phase:'pending',result:null,error:''});
   try{const result=await send(body);if(ticket!==generation)return;original=null;remember(null);publish({phase:'saved',result,error:''});}
   catch(e){if(ticket!==generation)return;const status=e instanceof HttpError?e.status:0,uncertain=status===0||status>=500||[408,425,429].includes(status)||wasUncertain&&[401,403].includes(status);if(!uncertain){original=null;remember(null);}publish({phase:uncertain?'uncertain':'rejected',result:null,error:e instanceof HttpError?e.code??'request_failed':'request_failed'});}
  }
 };
}
