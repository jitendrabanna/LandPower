import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import type {Session} from './api.ts';
import {salesDocumentAction} from '../services/salesDocumentAction.ts';
import type {DocumentJob} from '../services/salesDocumentAction.ts';
import type {RequestActionResult} from '../domain/requestWorkspace.ts';

export function useSalesDocuments(session:Session,reference:string,onSaved:(result:RequestActionResult,job:DocumentJob|null)=>void){
 const key='rt-sales-documents:'+session.id+':'+reference;
 const [recovery,setRecovery]=useState(()=>{try{return sessionStorage.getItem(key);}catch{return null;}});
 const [attempt]=useState(()=>salesDocumentAction(session.csrf,id=>{
  try{if(id)sessionStorage.setItem(key,id);else sessionStorage.removeItem(key);}catch{/* Server idempotency still applies. */}
 }));
 const state=useSyncExternalStore(attempt.subscribe,attempt.get);
 const [job,setJob]=useState<DocumentJob|null>(null),[recovering,setRecovering]=useState(false),[failed,setFailed]=useState(false);
 const live=useRef(false),lock=useRef(false),callback=useRef(onSaved);
 callback.current=onSaved;
 useEffect(()=>{
  live.current=true;
  function clear(){live.current=false;attempt.invalidate();setJob(null);}
  window.addEventListener('land-power-auth-epoch',clear);
  return()=>{live.current=false;attempt.invalidate();window.removeEventListener('land-power-auth-epoch',clear);};
 },[attempt]);
 useEffect(()=>{
  if(state.phase==='saved'&&state.result&&live.current){
   callback.current(state.result,job);
   setJob(null);
   attempt.invalidate();
  }
 },[state,attempt,job]);
 const busy=state.phase==='pending'||recovering;
 useEffect(()=>{
  if(!busy&&state.phase!=='uncertain')return;
  const leave=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};
  window.addEventListener('beforeunload',leave);
  return()=>window.removeEventListener('beforeunload',leave);
 },[busy,state.phase]);
 function start(input:DocumentJob){
  if(!live.current||lock.current||recovery||job||attempt.get().phase!=='idle')return;
  setJob(input);setFailed(false);
  void attempt.submit(input);
 }
 async function discard(){
  if(!live.current||lock.current||busy)return;
  const op=recovery??(state.phase==='uncertain'?job?.operationId:null);
  if(!op){attempt.invalidate();setJob(null);setFailed(false);return true;}
  lock.current=true;setRecovering(true);setFailed(false);
  try{
   await attempt.reconcile(op,reference);
   if(live.current){
    setRecovery(null);
    if(attempt.get().phase==='idle')setJob(null);
    return true;
   }
  }catch{if(live.current)setFailed(true);}
  finally{lock.current=false;if(live.current)setRecovering(false);}
 }
 return {start,job,busy,state,recovery,failed,discard,retry:()=>{
  if(job&&!busy&&live.current&&!lock.current){setFailed(false);void attempt.submit(job);}
 }};
}
