import {useEffect,useRef,useState} from 'react';
import {Icon} from '../components/Icon.tsx';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {usePublicText} from '../components/usePublicText.ts';
import {validReason} from '../domain/plotInventory.ts';
import type {Decision,InventoryPlot,RequestReview} from '../domain/plotInventory.ts';
import {ventureBrowseLink,ventureRoute} from '../domain/ventureRoutes.ts';
import {api,HttpError} from './api.ts';
import type {Session} from './api.ts';
import {Comparison,PlotContext,CurrentDetails} from './InventoryComparison.tsx';
import {InventoryEditor,Status} from './InventoryEditor.tsx';
import {announceChange} from './inventoryUpdates.ts';
import {RequestDialog} from './RequestDialog.tsx';
import {salesTimestamp} from './salesDates.ts';

const actions={approve:'Approve Changes',return:'Return for Correction',reject:'Reject Changes'};
const events={approve:'Approved',return:'Returned for Correction',reject:'Rejected',submit:'Submitted for approval',resubmit:'Resubmitted for approval',publish:'Live plot updated directly'};
type Props={session:Session;reference:string;admin?:boolean;peers?:InventoryPlot[];onRevoked:()=>void;reload:()=>void};

export function InventoryRequestPage({session,reference,admin,peers,onRevoked,reload}:Props){
 const t=usePublicText(),[locale]=useHeaderLocale(),[data,setData]=useState<RequestReview>();
 const [refresh,setRefresh]=useState(0),[failed,setFailed]=useState(false),[editing,setEditing]=useState(false);
 const [notice,setNotice]=useState('');
 const back=admin?'#inventory-approvals':'#workspace';
 const update=(message:string)=>{
  setEditing(false);setNotice(message);setData(undefined);setRefresh(i=>i+1);reload();
 };
 useEffect(()=>{
  const controller=new AbortController(),{signal}=controller;
  setFailed(false);
  api<RequestReview>('/inventory/request?reference='+encodeURIComponent(reference),undefined,undefined,signal)
   .then(r=>{if(!signal.aborted)setData(r);})
   .catch(e=>{
    if(signal.aborted)return;
    if(e instanceof HttpError&&[401,403,499].includes(e.status))onRevoked();
    else setFailed(true);
   });
  return()=>controller.abort();
 },[reference,refresh,onRevoked]);
 useEffect(()=>{
  if(data){window.scrollTo(0,0);document.getElementById('ia-heading')?.focus({preventScroll:true});}
 },[data]);
 const crumb=<div className="ia-nav"><a className="ia-back" href={back}>‹ {t(admin?'Inventory Approvals':'Plot inventory')}</a> / {reference}</div>;
 if(!data)return <section className="iv-page">{crumb}{failed?<p role="alert">{t('Inventory could not load.')} <button className="iv-link" onClick={()=>setRefresh(n=>n+1)}>{t('Retry')}</button></p>:<p role="status">{t('Loading…')}</p>}</section>;
 const {request:r,activity,plot,canDecide,canCorrect}=data;
 const pending=r.status==='Pending Admin Approval',approved=r.status==='Approved',returned=r.status==='Returned for Correction';
 const stale=r.reviewRequired||returned&&r.version!==plot.version;
 const decision=activity.find(e=>e.revision===r.revision&&['return','reject','approve'].includes(e.action));
 const tone=r.reviewRequired?'Review required':r.status;
 const facts=[['Request',r.reference],['Venture',r.venture],['Plot number',plot.number],['Availability',t(plot.initialStatus)],['Submitted by',r.actor],['Submitted (IST)',salesTimestamp(r.at,locale)]];
 return <section className="iv-page ia-review">
  {crumb}
  <div className="iv-top">
   <h1 id="ia-heading" tabIndex={-1}>{t(admin&&pending?'Review inventory changes':'Inventory request')}</h1>
   <Status value={tone}/>
   <a className="iv-btn" href={back}>‹ {t(admin?'Back to approvals':'Back to inventory')}</a>
  </div>
  {notice&&<p className={notice===r.status||notice===events.resubmit?'sr-only':'iv-notice ia-warning'} role="status">{t(notice)}</p>}
  <dl className="iv-panel ia-summary">{facts.map(([label,value])=><div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>)}</dl>
  <div className="ia-banner" data-color={tone}>
   <Icon name={stale?'warning':pending?'clock':approved?'checkCircle':returned?'reset':'restricted'}/>
   <div><strong>{t(r.reviewRequired?'The live plot changed after submission.':pending?events.submit:r.status)} · {t('Revision')} {r.revision}</strong>
    {pending&&<p>{t(stale?'Return for a fresh comparison or reject the request.':'The current plot details stay live until Admin approves your changes.')}</p>}
    {decision&&<p>{decision.actor} · {salesTimestamp(decision.at,locale)}</p>}
    {decision?.remarks&&<p className="ia-notes">{decision.remarks}</p>}
    {returned&&stale&&<p>{t('This plot changed. Compare your edits with the latest approved values before continuing.')}</p>}
   </div>
   {canCorrect&&<button className="iv-btn gold" onClick={()=>setEditing(true)}>{t('Correct and resubmit')}</button>}
  </div>
  <div className="ia-columns">
   <article className="iv-panel">
    <div className="ia-head"><h2>{t(stale?'Compare live values':approved?'Approved changes':'Proposed changes')}</h2>
     <span>{t('Revision')} {r.revision}</span></div>
    <Comparison changes={r.changes} live={stale?plot:undefined} approved={approved}/>
    <p className="ia-notes"><b>{t('Inventory remarks')}</b>{r.remarks||t('Not recorded')}</p>
    {ventureRoute(plot.ventureId)?<a href={'/'+ventureBrowseLink(plot.ventureId,plot.id)} className="iv-link" target="_blank" rel="noreferrer">
     <Icon name="layers"/>{t('View live plot')}<Icon name="external"/></a>:
     <details><summary className="iv-link">{t('View live plot')}</summary><CurrentDetails plot={plot}/></details>}
   </article>
   <aside className="iv-panel">
    {canDecide&&<DecisionPanel session={session} data={data} update={update} onRevoked={onRevoked}/>}
    {admin&&pending&&!canDecide&&<p>{t('Another administrator must review this submission.')}</p>}
    <h2>{t('Request history')}</h2>
    <ol className="ia-history">{activity.map(e=><li key={e.action+e.reference+e.revision} data-color={e.status}>
     <details>
      <summary><strong>{t(events[e.action])}</strong> · {e.action==='publish'?e.reference:t('Revision')+' '+e.revision}
       <small>{e.actor} · {salesTimestamp(e.at,locale)}</small></summary>
      {e.remarks&&<p className="ia-notes">{e.remarks}</p>}
      <Comparison changes={e.changes} approved={e.action==='publish'||e.action==='approve'}/>
     </details>
    </li>)}</ol>
    {!canDecide&&!!ventureRoute(plot.ventureId)&&<CurrentDetails plot={plot} changes={r.changes}/>}
   </aside>
  </div>
  {editing&&<InventoryEditor session={session} initial={plot} peers={peers??[]} ventureName={r.venture} history={false}
   correction={r} onSaved={()=>update('Resubmitted for approval')} onRevoked={onRevoked} onClose={()=>setEditing(false)}/>}
 </section>;
}

type Choice={action:Decision;operationId:string};
function DecisionPanel({session,data,update,onRevoked}:{session:Session;data:RequestReview;update:(note:string)=>void;onRevoked:()=>void}){
 const t=usePublicText(),[remarks,setRemarks]=useState(''),[error,setError]=useState('');
 const [choice,setChoice]=useState<Choice>(),[busy,setBusy]=useState(false),[retry,setRetry]=useState(false);
 const lock=useRef(false),reason=useRef<HTMLTextAreaElement>(null);
 const {request:r,plot}=data;
 const choose=(action:Decision)=>{
  if(action!=='approve'&&!validReason(remarks)){
   setError('Give a reason of at least five characters.');reason.current?.focus();return;
  }
  setError('');setChoice({action,operationId:crypto.randomUUID()});
 };
 const cancel=()=>{if(!lock.current){setChoice(undefined);setError('');setRetry(false);}};
 const commit=async()=>{
  if(!choice||lock.current)return;
  lock.current=true;setBusy(true);setError('');
  try{
   await api('/inventory/change',{...choice,ventureId:r.ventureId,plotId:r.plotId,version:plot.version,
    reference:r.reference,revision:r.revision,remarks},session.csrf);
   announceChange(choice.action==='approve');update(events[choice.action]);
  }catch(e){
   if(e instanceof HttpError){
    if(e.status===409){update('The plot or request changed. Review the latest values.');return;}
    if(e.status===403&&e.code==='inventory_self'){update('Another administrator must review this submission.');return;}
    if([401,403,499].includes(e.status)){onRevoked();return;}
    if(e.status&&e.status<500){setError(e.message);setChoice(undefined);return;}
   }
   setRetry(true);setError('Save could not be confirmed. Retry the same request.');
  }finally{lock.current=false;setBusy(false);}
 };
 return <div className="ia-decision">
  <div className="ia-head"><h2>{t('Admin decision')}</h2><b>{session.name}</b></div>
  <label>{t('Admin remarks')}<small>{t('Required for a return or rejection.')}</small>
   <textarea ref={reason} maxLength={1000} rows={4} value={remarks} onChange={e=>{setRemarks(e.target.value);setError('');}}/>
  </label>
  {!choice&&error&&<p role="alert">{t(error)}</p>}
  <div className="ia-actions">{(Object.keys(actions) as Decision[]).map(a=>
   <button key={a} className={'iv-btn '+(a==='approve'?'gold':a)} disabled={busy||a==='approve'&&r.reviewRequired} onClick={()=>choose(a)}>
    {a==='approve'&&r.reviewRequired&&<Icon name="lock"/>}{t(actions[a])}
   </button>)}</div>
  {choice&&<RequestDialog title={t(actions[choice.action])} closeLabel={t('Close')} className="iv-drawer ia-confirm" onClose={cancel}>
   <div className="iv-body">
    <p>{r.reference} · {t('Revision')} {r.revision}</p>
    <PlotContext venture={r.venture} plot={plot}/>
    <Comparison changes={r.changes} live={r.reviewRequired?plot:undefined}/>
    {remarks&&<p className="ia-notes"><b>{t('Admin remarks')}</b>{remarks}</p>}
    {choice.action==='approve'&&<p className="iv-tip">{t('Saving updates the approved plot immediately.')}</p>}
    {error&&<p role="alert">{t(error)}</p>}
   </div>
   <div className="iv-editor-footer">
    <button className="iv-btn" disabled={busy} onClick={cancel}>{t('Cancel')}</button>
    <button className="iv-btn gold" disabled={busy} onClick={commit}>{t(busy?'Saving…':retry?'Retry':actions[choice.action])}</button>
   </div>
  </RequestDialog>}
 </div>;
}
