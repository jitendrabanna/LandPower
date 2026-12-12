import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {api} from './api.ts';
import type {Session} from './api.ts';
import type {RequestAction,RequestActionResult} from '../domain/requestWorkspace.ts';
import {createRequestAction} from '../services/requestAction.ts';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
export function useRequestAction<Action extends string=RequestAction['action']>(session:Session,reference:string,onSaved:()=>void,scope='request-workspace'){
 const [locale]=useHeaderLocale(),key='rt-'+scope+':'+session.id+':'+reference,callback=useRef(onSaved);callback.current=onSaved;
 const [recovery,setRecovery]=useState(()=>{try{return sessionStorage.getItem(key);}catch{return null;}}),[recovering,setRecovering]=useState(false),[recoveryFailed,setRecoveryFailed]=useState(false),live=useRef(true);
 const [attempt]=useState(()=>createRequestAction<Omit<RequestAction,'action'>&{action:Action}>(body=>api<RequestActionResult>('/'+scope+'/change',body,session.csrf),id=>{try{if(id)sessionStorage.setItem(key,id);else sessionStorage.removeItem(key);}catch{/* Server durability does not depend on browser storage. */}}));
 const state=useSyncExternalStore(attempt.subscribe,attempt.get);
 useEffect(()=>{live.current=true;const clear=()=>attempt.invalidate();window.addEventListener('land-power-auth-epoch',clear);return()=>{live.current=false;attempt.invalidate();window.removeEventListener('land-power-auth-epoch',clear);};},[attempt]);
 useEffect(()=>{if(state.phase==='saved'){setRecovery(null);callback.current();}},[state.phase,state.result]);
 const busy=state.phase==='pending'||state.phase==='uncertain'||recovering||!!recovery;
 useEffect(()=>{const stop=(event:BeforeUnloadEvent)=>{if(busy){event.preventDefault();event.returnValue='';}};window.addEventListener('beforeunload',stop);return()=>window.removeEventListener('beforeunload',stop);},[busy]);
 const send=(action:Action,data:Record<string,unknown>)=>{if(busy)return;return attempt.submit({operationId:crypto.randomUUID(),reference,action,data,language:locale});};
 async function recover(){if(!recovery||recovering)return;setRecovering(true);setRecoveryFailed(false);try{const result=await api<{action:string;result:RequestActionResult}>('/recover',{operationId:recovery},session.csrf);if(!live.current)return;attempt.recovered(result.action===scope?result.result:null);setRecovery(null);callback.current();}catch{if(live.current)setRecoveryFailed(true);}finally{if(live.current)setRecovering(false);}}
 return {state,busy,recovery,recoveryFailed,send,retry:()=>attempt.submit(),recover};
}
