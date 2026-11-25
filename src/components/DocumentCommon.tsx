import { staffIdentity } from '../domain/staffAccess.ts';
import { useEffect, useRef, useState } from 'react';
import { createRequestId } from '../domain/attempts.ts';
import { documentFingerprint } from '../domain/documents.ts';
import type { DocumentAction, DocumentOutcome, DocumentRequest, DocumentResult } from '../domain/documentTypes.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { documentMutation } from '../services/mockDocumentService.ts';
import type { MockOptions } from '../services/mockRuntime.ts';

export function useDocumentAction(store:DemoStore){
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[success,setSuccess]=useState('');
  const attempt=useRef<DocumentRequest|null>(null),pending=useRef<AbortController|null>(null);
  useEffect(()=>()=>pending.current?.abort(),[]);
  async function run(action:DocumentAction,fields:Record<string,unknown>,context:Partial<Pick<DocumentRequest,'caseId'|'versionId'|'expectedRevision'|'expectedVersionRevision'>>={}):Promise<DocumentOutcome|null>{
    if(pending.current)return null;const s=store.getSnapshot().data;
    const r:DocumentRequest={requestId:'',generation:s.generation,actorId:s.workspace.context.mode==='documents'?staffIdentity(s).id:s.profileId,contextEpoch:s.workspace.context.epoch,action,fields,...context};
    if(!attempt.current||documentFingerprint({...attempt.current,requestId:''})!==documentFingerprint(r))attempt.current={...r,requestId:createRequestId()};
    const controller=new AbortController();pending.current=controller;setBusy(true);setError('');setSuccess('');
    try{const result=await documentMutation(store,attempt.current,{signal:controller.signal});const current=store.getSnapshot().data;if(controller.signal.aborted||current.generation!==s.generation||current.workspace.context.epoch!==s.workspace.context.epoch)return null;if(!result.ok){setError(result.message);return null;}attempt.current=null;setSuccess(result.replayed?'Original outcome found. Current saved state is displayed.':result.value.unchanged?'Existing record opened; no new action was created.':'Saved in this demo.');return result.value;}
    finally{pending.current=null;setBusy(false);}
  }
  return {run,busy,error,success,setError,setSuccess};
}
/** Every key includes actor context; stale results are cancelled and never cross profiles. */
export function useDocumentRead<T>(key:string,revision:number,reader:(options:MockOptions)=>Promise<DocumentResult<T>>){
  const [value,setValue]=useState<T|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[retry,setRetry]=useState(0);
  const read=useRef(reader);read.current=reader;
  useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');void read.current({signal:controller.signal}).then(r=>{if(controller.signal.aborted)return;if(r.ok)setValue(r.value);else {setError(r.message);setValue(null);}setLoading(false);});return()=>controller.abort();},[key,revision,retry]);
  return {value,error,loading,reload:()=>setRetry(n=>n+1)};
}
