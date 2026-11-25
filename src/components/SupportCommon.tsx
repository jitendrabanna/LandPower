import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { DemoState } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import type { MockOptions } from '../services/mockRuntime.ts';
import type { SupportAction, SupportExpected, SupportIntent, SupportInvocation, SupportOutcome, SupportResult, SupportTarget } from '../domain/supportTypes.ts';
import { supportActor } from '../domain/supportState.ts';
import { readSupport, supportMutation, supportRecovery, dismissSupportRecovery, readSupportOutcome, SupportViewGeneration } from '../services/mockSupportService.ts';
import { createRequestId } from '../domain/attempts.ts';
import { dateText, timeText } from '../utils/format.ts';
export const supportTime=(at:string)=>`${dateText(at)} · ${timeText(at)} IST`;
export interface SupportProps {state:DemoState;store:DemoStore}
export function useSupportView(key:string){const view=useMemo(()=>({key,lifetime:new SupportViewGeneration()}),[key]);useLayoutEffect(()=>()=>view.lifetime.invalidate(),[view]);return view;}
export function useSupportRead<T>(key:string,revision:number,reader:(o:MockOptions)=>Promise<SupportResult<T>>){
  const view=useSupportView(key),ref=useRef(reader);ref.current=reader;
  const [saved,setSaved]=useState<{view:typeof view|null;revision:number;value:T|null;error:string}>({view:null,revision:-1,value:null,error:''});const [retry,setRetry]=useState(0),[pending,setPending]=useState(true);
  useLayoutEffect(()=>{const i=view.lifetime.capture();setPending(true);void ref.current({signal:i.signal}).then(r=>{if(i.current()){setSaved(old=>({view,revision,value:r.ok?r.value:old.view===view?old.value:null,error:r.ok?'':r.message}));setPending(false);}}).finally(i.finish);return()=>{i.controller.abort();i.finish();};},[view,revision,retry]);
  return {value:saved.view===view?saved.value:null,error:saved.view===view?saved.error:'',loading:pending||saved.view!==view||saved.revision!==revision,reload:()=>setRetry(n=>n+1)};
}
export function useSupportAction(store:DemoStore,scope:string){
  const s=store.getSnapshot().data,key=s.generation+':'+s.workspace.context.epoch+':'+s.profileId+':'+scope,view=useSupportView(key);
  const pending=useRef<ReturnType<SupportViewGeneration['capture']>|null>(null);
  const [ui,setUI]=useState<{view:typeof view;busy:boolean;error:string;success:string;local:SupportIntent|null}>({view,busy:false,error:'',success:'',local:null});
  const current=ui.view===view?ui:{view,busy:false,error:'',success:'',local:null};
  const patch=(p:Partial<typeof ui>)=>setUI(old=>({...((old.view===view)?old:{view,busy:false,error:'',success:'',local:null}),...p}));
  const recovery=useSupportRead(key,s.revision,o=>readSupport(store,o,d=>supportRecovery(d,scope)));
  const handle=current.local??recovery.value?.[0]?.intent??null;
  useLayoutEffect(()=>()=>{pending.current?.controller.abort();pending.current=null;},[view]);
  const invocation=(intent:SupportIntent):SupportInvocation=>({...intent,contextEpoch:store.getSnapshot().data.workspace.context.epoch});
  async function execute(intent:SupportIntent){
    if(pending.current?.current())return null;const i=view.lifetime.capture(),start=store.getSnapshot().data;pending.current=i;patch({busy:true,error:'',success:'',local:intent});
    const live=()=>{const n=store.getSnapshot().data;return i.current()&&n.generation===start.generation&&n.workspace.context.epoch===start.workspace.context.epoch&&n.profileId===start.profileId;};
    try{const r=await supportMutation(store,invocation(intent),{signal:i.signal});if(!live())return null;
      if(!r.ok&&['uncertain','cancelled'].includes(r.code)){patch({error:r.message});recovery.reload();return null;}
      const released=dismissSupportRecovery(store,invocation(intent),!r.ok&&r.code!=='simulated');if(!released.ok){patch({error:released.message});return null;}
      patch({local:null,error:r.ok?'':r.message,success:r.ok?(r.value.unchanged?'Existing saved information opened.':'Saved in this demo.'):''});recovery.reload();return r.ok?r.value:null;
    }finally{if(live()){pending.current=null;patch({busy:false});}i.finish();}
  }
  const blocked=current.busy||recovery.loading||!!recovery.error||!!handle;
  async function run(action:SupportAction,target:SupportTarget,expected:SupportExpected,fields:Record<string,unknown>={}):Promise<SupportOutcome|null>{
    if(blocked)return null;const n=store.getSnapshot().data,a=supportActor(n);return execute({operationId:createRequestId(),generation:n.generation,actorId:a.id,role:a.role,action,target,expected,fields});
  }
  const [checked,setChecked]=useState<{view:typeof view;id:string;result:SupportResult<SupportOutcome>|null}|null>(null);
  const original=handle&&checked?.view===view&&checked.id===handle.operationId?checked.result:recovery.value?.find(h=>h.intent.operationId===handle?.operationId)?.result??null;
  const known=!!handle&&(checked?.view===view&&checked.id===handle.operationId||!!recovery.value?.some(h=>h.intent.operationId===handle.operationId));
  async function checkOutcome(){if(!handle||current.busy)return;const i=view.lifetime.capture();patch({busy:true});try{const r=await readSupportOutcome(store,handle,{signal:i.signal});if(!i.current())return;if(r.ok){setChecked({view,id:handle.operationId,result:r.value});patch({error:''});}else patch({error:r.message});recovery.reload();}finally{if(i.current())patch({busy:false});i.finish();}}
  function release(){if(!handle||!known||current.busy||recovery.error)return false;const r=dismissSupportRecovery(store,invocation(handle),!original);if(!r.ok){patch({error:r.message});return false;}patch({local:null,error:'',success:original?'Original outcome confirmed. Current information reloaded separately.':'Unsaved action cancelled. Review before starting a fresh action.'});setChecked(null);recovery.reload();return true;}
  return {run,blocked,busy:current.busy,error:current.error,success:current.success,recovery:{visible:!!handle||!!recovery.error,loading:recovery.loading,error:recovery.error,known,result:original,check:checkOutcome,release,resume:()=>handle&&known&&!original?execute(handle):Promise.resolve(null)}};
}
export function SupportFeedback({action,onReload}:{action:ReturnType<typeof useSupportAction>;onReload:()=>void}){
  const r=action.recovery;
  return <>{action.busy&&<p role="status">Saving demo action…</p>}{action.error&&<div className="notice error" role="alert">{action.error}<button className="button secondary" onClick={onReload}>Reload latest · retain text</button></div>}{action.success&&<p className="notice success" role="status">{action.success}</p>}{r.visible&&!action.busy&&<section className="notice warning"><strong>{r.result?'Original action result available':'Result not confirmed — check this action'}</strong><p>Resolve the original action before another save. Current information is loaded separately.</p>{r.error&&<p role="alert">{r.error}</p>}<div className="document-actions"><button className="button secondary" disabled={r.loading} onClick={()=>void r.check()}>Check this action</button>{r.known&&!r.loading&&!r.error&&(r.result?<button className="button secondary" onClick={()=>{if(r.release())onReload();}}>Close resolved action</button>:<><button className="button primary" onClick={()=>void r.resume().then(v=>{if(v)onReload();})}>Resume original action</button><button className="button secondary" onClick={()=>{if(r.release())onReload();}}>Cancel unsaved action</button></>)}</div></section>}</>;
}
export function ReadFeedback({read}:{read:{loading:boolean;error:string;reload:()=>void}}){return <>{read.loading&&<p role="status">Loading saved information…</p>}{read.error&&<div className="notice error" role="alert">{read.error}<button className="button secondary" onClick={read.reload}>Retry loading</button></div>}</>;}
