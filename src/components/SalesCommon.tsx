import { staffIdentity } from '../domain/staffAccess.ts';
import { useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRequestId } from '../domain/attempts.ts';
import { salesFingerprint } from '../domain/sales.ts';
import { salesMutation } from '../services/mockSalesService.ts';
import type { SalesAction, SalesOutcome, SalesRequest } from '../domain/salesTypes.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import type { DemoState } from '../domain/types.ts';
import { Modal } from './shared.tsx';
import { Icon } from './Icon.tsx';

export function useSalesAction(store:DemoStore) {
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[success,setSuccess]=useState('');
  const pending=useRef<AbortController|null>(null),attempt=useRef<SalesRequest|null>(null);
  useEffect(()=>()=>pending.current?.abort(),[]);
  async function run(action:SalesAction,fields:Record<string,unknown>,context:{enquiryId?:string;expectedRevision?:number;childId?:string;expectedChildRevision?:number}={}):Promise<SalesOutcome|null>{
    if(pending.current)return null;
    const state=store.getSnapshot().data;
    const request:SalesRequest={requestId:'',generation:state.generation,actorId:state.workspace.context.mode==='sales'?staffIdentity(state).id:state.profileId,contextEpoch:state.workspace.context.epoch,action,fields,...context};
    if(!attempt.current||salesFingerprint({...attempt.current,requestId:''})!==salesFingerprint(request))attempt.current={...request,requestId:createRequestId()};
    const controller=new AbortController();pending.current=controller;setBusy(true);setError('');setSuccess('');
    try {
      const result=await salesMutation(store,attempt.current,{signal:controller.signal});
      const current=store.getSnapshot().data;
      if(controller.signal.aborted||current.generation!==state.generation||current.workspace.context.epoch!==state.workspace.context.epoch||current.profileId!==state.profileId)return null;
      if(!result.ok){setError(result.message);return null;}
      attempt.current=null;setSuccess(result.value.duplicate?'Existing open enquiry found. Your message is retained below.':result.value.unchanged?'No change was needed.':store.remote?'Saved to the server.':'Saved in this demo.');return result.value;
    } finally {pending.current=null;setBusy(false);}
  }
  return {run,busy,error,success,setError,setSuccess};
}
export type NavigationGuard = (guard:(proceed?:()=>void)=>boolean)=>void;
export function useDirtyGuard(dirty:boolean,onGuard?:NavigationGuard) {
  const [proceed,setProceed]=useState<(()=>void)|null>(null);
  const approved=useRef(false),current=useRef(dirty);current.current=dirty;
  const guard=(next?:()=>void)=>{if(!current.current||approved.current)return true;setProceed(()=>next??(()=>{}));return false;};
  const guardRef=useRef(guard);guardRef.current=guard;
  useEffect(()=>{if(!dirty)approved.current=false;},[dirty]);
  useEffect(()=>{
    onGuard?.(next=>guardRef.current(next));
    const before=(e:BeforeUnloadEvent)=>{if(current.current){e.preventDefault();}};
    window.addEventListener('beforeunload',before);
    return()=>{onGuard?.(()=>true);window.removeEventListener('beforeunload',before);};
  },[onGuard]);
  const prompt=proceed&&<Modal type="discard" labelId="sales-discard-title" onClose={()=>setProceed(null)}><div className="modal-header"><h2 id="sales-discard-title">Discard unsaved edits?</h2></div><div className="modal-body"><p>Your saved records will remain unchanged. Keep editing to review or save your text.</p></div><footer className="modal-footer"><button className="button secondary" autoFocus onClick={()=>setProceed(null)}>Keep editing</button><button className="button primary" onClick={()=>{const go=proceed;approved.current=true;flushSync(()=>setProceed(null));go();}}>Discard changes</button></footer></Modal>;
  return {guard,prompt};
}
export function SalesFeedback({busy,error,success}:{busy:boolean;error:string;success:string}) {
  return <>{busy&&<p role="status"><span className="spinner"/>Saving…</p>}{error&&<div className="notice error" role="alert">{error}</div>}{success&&<div className="notice success" role="status">{success}</div>}</>;
}
export function SalesModal({title,onClose,children,context='DEMO / SIMULATED',kind='detail',footer,status}:{title:string;onClose:()=>void;children:React.ReactNode;context?:string;kind?:'detail'|'capture';footer?:React.ReactNode;status?:React.ReactNode}) {
  const titleId=useId();
  return <Modal type="sales" onClose={onClose} labelId={titleId}><div className={'sales-dialog-layout '+kind}><div className="modal-header"><div><span className="eyebrow">{context}</span><h2 id={titleId}>{title}</h2>{status}</div><button className="icon-button" aria-label="Close panel" onClick={onClose}><Icon name="close"/></button></div><div className="modal-body">{children}</div>{footer&&<footer className="modal-footer">{footer}</footer>}</div></Modal>;
}
export function AccountTabs({enquiries=false}:{enquiries?:boolean}) {
  return <nav className="account-tabs" aria-label="My Account sections"><a href="#account" aria-current={!enquiries?'page':undefined}>My Purchase</a><a href="#enquiries" aria-current={enquiries?'page':undefined}>My Enquiries</a></nav>;
}
export function Denied(){return <main id="main" className="main"><h1>Workspace access</h1><p>This view requires its assigned account role. Return to your permitted workspace or sign in again.</p></main>;}
export function enquiryContext(state:DemoState,id:string){const e=state.sales.enquiries.find(e=>e.id===id);return e?{enquiryId:e.id,expectedRevision:e.revision}:{};}
