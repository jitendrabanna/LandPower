import {useEffect,useRef,useState} from 'react';
import {api,HttpError} from './api.ts';
import type {Session} from './api.ts';
import {RequestDialog} from './RequestDialog.tsx';
import {Icon} from '../components/Icon.tsx';
import {usePublicText} from '../components/usePublicText.ts';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import type {SalesAgent,SalesOwnership,SalesWorkflowDetail} from '../domain/salesWorkspace.ts';

const channelName='land-power-sales-workspace';
const source=crypto.randomUUID();

// Only invalidate other views. Every tab fetches the record with its own authority.
export function useOwnershipRefresh(reference:string,refresh:()=>void){
 const callback=useRef(refresh);
 callback.current=refresh;
 useEffect(()=>{
  const update=()=>callback.current();
  const channel=typeof BroadcastChannel==='undefined'?null:new BroadcastChannel(channelName);
  if(channel)channel.onmessage=e=>{if(e.data.source!==source&&(!reference||e.data.inventory||e.data.reference===reference))update();};
  window.addEventListener('focus',update);
  return()=>{channel?.close();window.removeEventListener('focus',update);};
 },[reference]);
}
export function notifySalesChange(reference:string,inventory=false){
 if(typeof BroadcastChannel==='undefined')return;
 const channel=new BroadcastChannel(channelName);
 channel.postMessage({reference,source,inventory});channel.close();
 if(inventory){
  // Public tabs only need an invalidation signal. Never send a private reference.
  const updates=new BroadcastChannel('land-power-public-campaign');
  updates.postMessage('inventory');updates.close();
 }
}

interface OwnerProps {
 reference:string;value:SalesOwnership;session:Session;detail?:boolean;disabled?:boolean;
 changed:(value:SalesOwnership)=>void;
}
type Editor={version:string|null;current:string;agents:SalesAgent[];selected:string};
const accessError=(e:unknown)=>e instanceof HttpError&&[401,403,404,499].includes(e.status);
const failed='Could not assign this enquiry. Please try again.';

export function SalesOwner({reference,value,session,detail,disabled,changed}:OwnerProps){
 const t=usePublicText(),[locale]=useHeaderLocale();
 const [busy,setBusy]=useState(false),[editor,setEditor]=useState<Editor|null>(null);
 const [notice,setNotice]=useState(''),[error,setError]=useState(''),[unconfirmed,setUnconfirmed]=useState(false);
 const inFlight=useRef(false),live=useRef(true),label=useRef<HTMLSpanElement>(null);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 const mine=value.ownerId===session.id;
 const name=value.ownerId?value.assignment:t('Unassigned Sales');
 const begin=()=>{
  if(inFlight.current||disabled)return false;
  inFlight.current=true;setBusy(true);setNotice('');setError('');return true;
 };
 const finish=()=>{inFlight.current=false;if(live.current)setBusy(false);};
 function accessDenied(){
  setError(t('Your access has changed. Refresh to continue.'));
  setUnconfirmed(true);
 }
 async function choose(){
  if(!begin())return;
  try{
   const agents=await api<SalesAgent[]>('/sales-workspace/agents?reference='+encodeURIComponent(reference));
   if(live.current)setEditor({agents,selected:'',version:value.assignmentVersion,current:name});
  }catch(e){if(live.current){if(accessError(e))accessDenied();else setError(t(failed));}}
  finally{finish();}
 }
 function accept(next:SalesOwnership,self:boolean){
  if(!live.current)return;
  changed(next);setUnconfirmed(false);
  setNotice(t(self?'Enquiry assigned to you.':'Assignment saved.'));
  requestAnimationFrame(()=>label.current?.focus({preventScroll:true}));
 }

 // Re-read after any uncertain write. Never enable another claim on an unknown result.
 async function reconcile(cause?:unknown,attempt?:{id:string;self:boolean}){
  try{
   const current=await api<SalesWorkflowDetail>('/sales-workspace/detail?reference='+encodeURIComponent(reference),undefined,undefined,AbortSignal.timeout(12000));
   if(!live.current)return;
   const {ownerId,assignment,assignmentVersion,assignedAt,canAssignSelf,canReassign}=current;
   const next={ownerId,assignment,assignmentVersion,assignedAt,canAssignSelf,canReassign};
   setUnconfirmed(false);
   if(attempt&&assignmentVersion===attempt.id){
    accept(next,attempt.self);notifySalesChange(reference);return;
   }
   changed(next);
   if(!attempt)return;
   if(cause instanceof HttpError&&cause.code==='sales_agent')setError(t('Select an active Sales agent.'));
   else if(ownerId&&ownerId!==session.id)setError(t('This enquiry is already assigned to {owner}.',{owner:assignment}));
   else if(!ownerId&&!canAssignSelf&&!canReassign)setError(t('This enquiry is no longer editable.'));
   else if(ownerId===session.id&&attempt.self)setNotice(t('Enquiry assigned to you.'));
   else setError(t(failed));
  }catch(e){
   if(!live.current)return;
   if(accessError(e))accessDenied();
   else{setUnconfirmed(true);setError(t('Could not confirm the assignment. Refresh to check the owner.'));}
  }
 }
 async function save(edit?:Editor){
  if(!begin())return;
  const id=crypto.randomUUID(),self=!edit;
  const body={reference,operationId:id,language:locale,action:self?'assign-self':'reassign',
   data:edit?{agentId:edit.selected,expectedAssignment:edit.version}:{}};
  try{
   const result=await api<{ownership:SalesOwnership}>('/sales-workspace/change',body,session.csrf,AbortSignal.timeout(12000));
   accept(result.ownership,self);notifySalesChange(reference);
  }catch(e){
   if(accessError(e)){if(live.current)accessDenied();}
   else await reconcile(e,{id,self});
  }finally{if(live.current)setEditor(null);finish();}
 }
 return <div className="sw-owner">
  <span ref={label} tabIndex={-1} className="sw-owner-name">{name}</span>
  {mine&&<span className="sw-owner-mine"><Icon name="checkCircle"/>{t('Assigned to You')}</span>}
  {unconfirmed?<button type="button" className="text-button" disabled={busy} onClick={()=>{if(begin())void reconcile().finally(finish);}}>{t('Refresh')}</button>
   :value.canAssignSelf?<button type="button" className="sw-assign" disabled={busy||disabled} onClick={()=>void save()}>
     <Icon name="userPlus"/>{t(busy?'Assigning…':'Assign to Self')}
    </button>
   :detail&&value.canReassign?<button type="button" className="sw-assign" disabled={busy||disabled} onClick={()=>void choose()}>
     <Icon name="userPlus"/>{t(value.ownerId?'Reassign':'Assign')}
    </button>:null}
  <span className="sr-only" role="status">{notice}</span>
  {error&&<span role="alert">{error}</span>}
  {editor&&<RequestDialog className="sw-form-panel" title={t('Assign enquiry')} closeLabel={t('Cancel')} onClose={()=>{if(!busy)setEditor(null);}}>
   <form className="sw-owner-editor" onSubmit={e=>{e.preventDefault();if(editor.selected)void save(editor);}}>
    <p>{reference} · {t('Assigned to')} · <strong>{editor.current}</strong></p>
    <label>{t('Sales agent')}
     <select required value={editor.selected} disabled={busy} onChange={e=>setEditor({...editor,selected:e.target.value})}>
      <option value="">{t('Select an active Sales agent.')}</option>
      {editor.agents.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
     </select>
    </label>
    {!editor.agents.length&&<p role="status">{t('No other eligible Sales agents.')}</p>}
    <button type="submit" className="lp-button lp-button-gold" disabled={busy||!editor.selected}>{t(busy?'Assigning…':'Save assignment')}</button>
   </form>
  </RequestDialog>}
 </div>;
}
