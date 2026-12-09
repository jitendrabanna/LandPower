import { WorkspaceHeader } from './Operational.tsx';
import { useCallback, useRef, useState } from 'react';
import { Denied } from './SalesCommon.tsx';
import type { NavigationGuard } from './SalesCommon.tsx';
import type { SupportProps } from './SupportCommon.tsx';
import { SupportRequests } from './SupportRequests.tsx';
import { SupportUpdates } from './SupportUpdates.tsx';
import { SupportCategories } from './SupportCategories.tsx';
import './support.css';
export function SupportWorkspace({state,store,onGuard,onCustomer,onControls}:SupportProps&{onGuard:NavigationGuard;onCustomer:()=>void;onControls:()=>void}){
  const [tab,setTab]=useState<'Requests'|'Project Updates'|'Categories'>('Requests'),guard=useRef<(next?:()=>void)=>boolean>(()=>true);
  const bind=useCallback<NavigationGuard>(g=>{guard.current=g;onGuard(g);},[onGuard]);
  if(state.workspace.context.mode!=='support')return <Denied/>;
  return <main id="main" tabIndex={-1} className="main support-workspace"><WorkspaceHeader eyebrow="Customer Support workspace" title="Customer Support" description="Manage purchase questions, categories and customer-only project updates." actions={<><div className="document-actions">{!store.remote&&<button className="button secondary" onClick={onControls}>Demo Controls</button>}{!store.remote&&<button className="button secondary" onClick={onCustomer}>View customer site</button>}</div></>}/><nav className="account-tabs" aria-label="Customer Support sections">{(['Requests','Project Updates','Categories'] as const).map(t=><button className="button secondary" aria-current={tab===t?'page':undefined} key={t} onClick={()=>{const go=()=>setTab(t);if(guard.current(go))go();}}>{t}</button>)}</nav>{tab==='Requests'?<SupportRequests state={state} store={store} onGuard={bind}/>:tab==='Project Updates'?<SupportUpdates state={state} store={store} onGuard={bind}/>:<SupportCategories state={state} store={store} onGuard={bind}/>}</main>;
}
export function PurchaseSupport({state,store,bookingId,ventureId,onGuard}:SupportProps&{bookingId:string;ventureId:string;onGuard?:NavigationGuard}){
  const [tab,setTab]=useState<'requests'|'updates'>('requests'),guard=useRef<(next?:()=>void)=>boolean>(()=>true);
  const bind=useCallback<NavigationGuard>(g=>{guard.current=g;onGuard?.(g);},[onGuard]);
  if(state.workspace.context.mode!=='customer')return null;
  return <section id="purchase-support" className="purchase-schedule support-purchase-section"><h2>Support &amp; Updates</h2><p>Ask about this purchase at any stage, including after handover. Support does not change your accepted purchase terms.</p><nav className="account-tabs" aria-label="Support & Updates"><button className="button secondary" aria-current={tab==='requests'?'page':undefined} onClick={()=>{const go=()=>setTab('requests');if(guard.current(go))go();}}>Your requests</button><button className="button secondary" aria-current={tab==='updates'?'page':undefined} onClick={()=>{const go=()=>setTab('updates');if(guard.current(go))go();}}>Venture updates</button></nav>{tab==='requests'?<SupportRequests state={state} store={store} bookingId={bookingId} onGuard={bind}/>:<SupportUpdates state={state} store={store} bookingId={bookingId} ventureId={ventureId} onGuard={bind}/>}</section>;
}
