import {Icon} from '../components/Icon.tsx';
import {RequestDialog} from './RequestDialog.tsx';
import {SalesTabs} from './SalesTabs.tsx';
import {istDay,salesTimestamp as date} from './salesDates.ts';
import {ventureBrowseLink} from '../domain/ventureRoutes.ts';
import {RequestIntegrations} from './RequestIntegrations.tsx';
import {useEffect,useRef,useState} from 'react';
import {api,HttpError} from './api.ts';
import type {Session} from './api.ts';
import {RequestWorkspace} from './RequestWorkspace.tsx';
import {useRequestAction} from './useRequestAction.ts';
import {usePublicText} from '../components/usePublicText.ts';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {publicDate} from '../domain/publicLocale.ts';
import {istInput,istTimestamp} from '../domain/salesTime.ts';
import {FOLLOWUP_CHANNELS,FOLLOWUP_OUTCOMES,CLOSURE_OUTCOMES} from '../domain/salesWorkspace.ts';
import type {SalesWorkflowDetail,SalesWorkspaceAction,SalesActivity,ClosureOutcome} from '../domain/salesWorkspace.ts';
const errorLabels:Record<string,string>={sales_stale:'This enquiry or its documents changed. Refresh before continuing.',sales_dependency:'Payment verification and final-booking rules are not configured.',sales_time:'Record a past contact and choose a future follow-up.',sales_note:'Choose a current approved note from this enquiry.',sales_outcome:'Choose a supported closure outcome.',sales_documents:'Request the relevant documents before recording this outcome.',sales_closed:'This action is not available for the current enquiry state.',sales_duplicate:'Choose an authorised request for this same customer.',sales_identity:'Recover the original operation before another save.',sales_bank:'This request does not ask for bank assistance.',sales_booking_link:'A linked booking requires its separate booking or cancellation process.'};
type Panel=''|'follow-up'|'correct'|'reschedule'|'close'|'reopen';
type Send=(action:SalesWorkspaceAction,data:Record<string,unknown>)=>Promise<void>|undefined;
export function SalesEnquiryWorkspace({session,reference,onRevoked}:{session:Session;reference:string;onRevoked:()=>void}){
 const t=usePublicText(),[locale]=useHeaderLocale(),[data,setData]=useState<SalesWorkflowDetail|null>(null),[revision,setRevision]=useState(0),[sharedRevision,setSharedRevision]=useState(0),[failed,setFailed]=useState(false),[loading,setLoading]=useState(true),[panel,setPanel]=useState<Panel>(''),[copyStatus,setCopyStatus]=useState('');
 const [bankTarget,setBankTarget]=useState<HTMLDivElement|null>(null);
 const more=useRef<HTMLDetailsElement>(null),title=useRef<HTMLHeadingElement>(null);
 const ready=!!data;
 useEffect(()=>{title.current?.focus();},[reference,ready]);
 const refresh=()=>{setRevision(n=>n+1);setSharedRevision(n=>n+1);};
 const operation=useRequestAction<SalesWorkspaceAction>(session,reference,()=>{refresh();setPanel('');},'sales-workspace');
 useEffect(()=>{let live=true;setLoading(true);setFailed(false);void api<SalesWorkflowDetail>('/sales-workspace/detail?reference='+encodeURIComponent(reference)).then(r=>{if(live)setData(r);}).catch(e=>{if(live){setFailed(true);if(e instanceof HttpError&&[401,403].includes(e.status))onRevoked();}}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[reference,revision,session.id,session.accessRevision,onRevoked]);
 useEffect(()=>{const clear=()=>{setData(null);setPanel('');};window.addEventListener('land-power-auth-epoch',clear);return()=>window.removeEventListener('land-power-auth-epoch',clear);},[]);
 if(!data)return <section className="sw-page"><a href="#sales">{t('Sales enquiries')}</a><p role={failed?'alert':'status'}>{t(failed?'Your requests could not load. Please retry.':'Loading your requests…')}</p>{failed&&<button onClick={refresh}>{t('Retry')}</button>}</section>;
 const r=data.summary,editable=data.canChange&&['New','In progress'].includes(r.progress),disabled=operation.busy||loading||failed;
 const show=(name:Panel)=>{
  if(more.current?.open){more.current.open=false;more.current.querySelector('summary')?.focus();}
  setPanel(name);
 };
 const copy=async()=>{
  try{await navigator.clipboard.writeText(reference);setCopyStatus('Reference copied');}
  catch{setCopyStatus('Copy failed. Select the reference to copy it.');}
 };
 const send:Send=(action,values)=>operation.send(action,{...values,expectedRevision:data.revision});
 const overdue=data.scheduledNext?Date.parse(data.scheduledNext)<Date.now():data.scheduledDate&&data.scheduledDate<istDay(new Date());
 const checks=[
  ['Plot availability',data.plot?.availability??'No plot selected',data.plot?.availability==='Available'],
  ['Booking identity',data.readiness.identity,data.readiness.identity==='Supplied'],
  ['Payment verification',data.readiness.payment,false],
  ['Required formalities',data.readiness.formalities,false],
 ] as const;
 const feedback=<div aria-live="polite">{operation.state.phase==='pending'&&<p role="status">{t('Saving your change…')}</p>}{operation.state.phase==='saved'&&<p role="status">{t('Your change has been saved.')}</p>}{operation.state.phase==='rejected'&&<p role="alert">{t(errorLabels[operation.state.error]??'The change could not be saved. Refresh and try again.')}</p>}{operation.state.phase==='uncertain'&&<p role="alert">{t('The outcome is not yet confirmed. Retry the original change.')} <button onClick={()=>void operation.retry()}>{t('Retry original change')}</button></p>}{operation.recovery&&<button onClick={()=>void operation.recover()}>{t('Recover previous change')}</button>}{operation.recoveryFailed&&<p>{t('Recovery could not finish. Please retry.')}</p>}</div>;
 return <section className="sw-page sw-detail" aria-busy={loading}>
  <nav className="sw-breadcrumb">
   <a href="#sales"><Icon name="chevron"/>{t('Sales enquiries')}</a>
   <span>/</span><span>{reference}</span>
   <button className="text-button" aria-label={t('Copy reference')} onClick={()=>void copy()}><Icon name="copy"/></button>
   <span role="status">{copyStatus&&t(copyStatus)}</span>
  </nav>
  <header className="sw-heading">
   <div className="sw-customer"><h1 ref={title} tabIndex={-1}>{data.contact.name}</h1><span className="rw-pill" data-progress={r.progress}>{t(r.progress)}</span></div>
   <div className="sw-actions">
    <a className="lp-button lp-button-outline" href={'/'+ventureBrowseLink(r.venture.id,r.plot.id)}>{t('View venture')}</a>
    {editable&&<button className="lp-button lp-button-gold" disabled={disabled} onClick={()=>show('follow-up')}>{t('Record follow-up')}</button>}
    <details ref={more} className="sw-more"
     onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false;}}
     onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus();}}}>
     <summary aria-label={t('More actions')}>•••</summary>
     <div className="sw-paper">
      <button disabled={operation.busy||loading} onClick={()=>{show('');refresh();}}>{t('Refresh')}</button>
      {editable&&data.followup&&<>
       <button disabled={disabled} onClick={()=>show('correct')}>{t('Correct contact record')}</button>
       <button disabled={disabled} onClick={()=>show('reschedule')}>{t('Reschedule follow-up')}</button>
      </>}
      {editable&&data.closureChoices.length>0&&<button className="sw-danger" disabled={disabled} onClick={()=>show('close')}>{t('Close enquiry')}</button>}
      {r.progress==='Closed'&&data.canChange&&<button disabled={disabled} onClick={()=>show('reopen')}>{t('Reopen enquiry')}</button>}
     </div>
    </details>
   </div>
  </header>
  {data.closure&&<p className="sw-closure">{t('Closed')} · {t(CLOSURE_OUTCOMES[data.closure.outcome])} · {date(data.closure.at,locale)}</p>}
  {failed&&<p role="alert">{t('Your requests could not load. Please retry.')} <button onClick={refresh}>{t('Retry')}</button></p>}
  {!panel&&feedback}
  {panel&&<RequestDialog className="sw-form-panel" title={t(panel==='close'?'Close enquiry':panel==='reopen'?'Reopen enquiry':panel==='correct'?'Correct contact record':panel==='reschedule'?'Reschedule follow-up':'Record follow-up')}
   closeLabel={t('Cancel')} onClose={()=>{if(operation.state.phase!=='pending')setPanel('');}}>
    {['follow-up','correct','reschedule'].includes(panel)&&<FollowupForm key={panel+data.revision} data={data} mode={panel==='follow-up'?'record':panel as 'correct'|'reschedule'} busy={disabled} send={send}/>}
 {panel==='close'&&<ClosureForm key={data.revision} data={data} busy={disabled} send={send}/>}
 {panel==='reopen'&&<><p>{t('Reopening restores Sales follow-up. It does not restore cancelled visits or alter a booking.')}</p><button className="lp-button lp-button-gold" disabled={disabled} onClick={()=>void send('reopen',{})}>{t('Reopen enquiry')}</button></>}
   {feedback}
  </RequestDialog>}
  <div className="sw-layout">
   <dl className="sw-paper sw-facts">
    <div><Icon name="layers"/><dt>{t('Venture')}</dt><dd>{r.venture.name}</dd></div>
    <div><Icon name="pin"/><dt>{t('Plot')}</dt><dd>{r.plot.number||t('General enquiry')}
     {data.plot&&<small>{[data.plot.area>0?data.plot.area+' '+t('sq yd'):'',data.plot.facing!=='Not recorded'?t(data.plot.facing):'',data.plot.road>0?data.plot.road+' '+t('ft'):'' ].filter(Boolean).join(' · ')}</small>}
    </dd></div>
    <div><Icon name="user"/><dt>{t('Assigned to')}</dt><dd>{t(data.assignment)}</dd></div>
    {r.funding&&<div><Icon name="card"/><dt>{t('Funding preference')}</dt><dd>{t(r.funding==='own'?'Own funds':'Bank assistance')}
     {r.preferredBank&&<small>{t('Preferred bank')} · {r.preferredBank.name}</small>}</dd></div>}
   </dl>
   <section className="sw-paper sw-next">
    <h2><Icon name="calendar"/>{t('Next action')}</h2>
    <strong>{t(data.nextAction)}</strong>
    {r.campaign&&<p className="sw-campaign">{t('Applicable campaign · {percentage}%',{percentage:r.campaign.percentage})}</p>}
    {data.followup?<dl><div><dt>{t('Last contact')}</dt><dd>{t(data.followup.channel)} · {date(data.followup.contactAt,locale)}</dd></div><div><dt>{t('Outcome')}</dt><dd>{t(data.followup.outcome)}</dd></div><div><dt>{t('Recorded by')}</dt><dd>{data.followup.actor} · {date(data.followup.recordedAt,locale)}</dd></div></dl>:<p>{t('No contact has been recorded.')}</p>}<p>{(data.scheduledNext||data.scheduledDate)&&<strong>{t('Next follow-up')}: </strong>}{data.scheduledNext?date(data.scheduledNext,locale):data.scheduledDate?publicDate(locale,data.scheduledDate):t('No follow-up scheduled')}</p>{data.scheduledDate&&data.scheduledNext&&<p>{t('Previously scheduled date (IST)')}: {publicDate(locale,data.scheduledDate)}</p>}{data.scheduledNext&&<p className="rw-note">{t('Scheduled contact is not a completed call. The recording agent remains responsible.')}</p>}
    {overdue&&<strong className="sw-overdue">{t('Overdue')}</strong>}
    <details><summary>{t('Contact details')}</summary>
     <p>{data.contact.mobile}</p>{data.contact.email&&<p>{data.contact.email}</p>}
    </details>
   </section>
   <div className="sw-shared">
    <RequestWorkspace embedded refreshKey={sharedRevision} session={session} reference={reference} onRevoked={onRevoked} onSaved={()=>setRevision(n=>n+1)}
     renderSales={(conversation,documents,activity)=><SalesTabs panels={[
      conversation,documents,
      <><SalesHistory key={revision} reference={reference}/>{activity}</>,
      <RequestIntegrations summary refreshKey={revision} bankTarget={bankTarget} session={session} reference={reference} onRevoked={onRevoked}/>
     ]}/>}/>
   </div>
   <aside className="sw-side">
    <section className="rw-card">
     <h2>{t('Booking readiness')}</h2>
     <dl>{checks.map(([label,value,ok])=><div key={label}>
      <dt data-ready={ok}><Icon name={ok?'checkCircle':'warning'}/>{t(label)}</dt><dd>{t(value)}</dd>
     </div>)}</dl>
     <ul>{data.readiness.reasons.map(reason=><li key={reason}>{t(reason)}</li>)}</ul>
     <button className="lp-button lp-button-outline" disabled={!data.readiness.canConfirm||!editable||disabled} aria-describedby="booking-dependency"
      onClick={()=>void send('confirm-booking',{})}><Icon name="lock"/>{t('Confirm booking')}</button>
     <p id="booking-dependency" className="rw-note">{t('A reservation awaiting payment is not a confirmed booking. Document acceptance does not verify payment.')}</p>
    </section>
    {/* Keep one integration session for the SMS tab and the bank summary. */}
    <div className="sw-bank" ref={setBankTarget}/>
     {(data.visitRequest||data.visits.length>0)&&<section className="rw-card"><h2>{t('Site visit')}</h2>{data.visitRequest&&<><p>{t('Customer preference')}: {data.visitRequest.date?publicDate(locale,data.visitRequest.date):t('Not specified')} · {t(data.visitRequest.time??'Not specified')}</p>{data.visitRequest.pickup&&<p>{t(data.visitRequest.pickup)}</p>}<p className="rw-note">{t('A requested visit is not a scheduled or completed visit.')}</p></>}{data.visits.map(v=><p key={v.id}>{t(v.status)} · {date(v.scheduledAt,locale)}</p>)}</section>}
   </aside>
  </div>
 </section>;
}
function ApprovedNote({data,value,onChange}:{data:SalesWorkflowDetail;value:string;onChange:(v:string)=>void}){const t=usePublicText(),[locale]=useHeaderLocale();return <label>{t('Approved note')}<select value={value} onChange={e=>onChange(e.target.value)}><option value="">{t('No note linked')}</option>{data.approvedNotes.map(n=><option key={n.id} value={n.id}>{t('Approved conversation note')} · {date(n.at,locale)}</option>)}</select></label>;}
function FollowupForm({data,mode,busy,send}:{data:SalesWorkflowDetail;mode:'record'|'correct'|'reschedule';busy:boolean;send:Send}){
 const t=usePublicText(),old=mode==='record'?null:data.followup,[channel,setChannel]=useState<string>(old?.channel??'Phone call'),[outcome,setOutcome]=useState<string>(old?.outcome??'Contacted'),[at,setAt]=useState(istInput(old?.contactAt??new Date().toISOString())),[next,setNext]=useState(data.scheduledNext?istInput(data.scheduledNext):''),[note,setNote]=useState(old?.noteId??''),[error,setError]=useState(false);
 return <form onSubmit={e=>{e.preventDefault();const contactAt=mode==='reschedule'?old!.contactAt:istTimestamp(at),nextAt=next?istTimestamp(next):null;if(!contactAt||next&&!nextAt){setError(true);return;}void send('follow-up',{channel,outcome,contactAt,nextAt,noteId:note||null,mode,supersedes:old?.id??null});}}><p>{t('Record only an interaction that actually happened. This is an agent-recorded event.')}</p><fieldset disabled={busy}><div className="sw-fields"><label>{t('Channel')}<select value={channel} disabled={mode==='reschedule'} onChange={e=>setChannel(e.target.value)}>{FOLLOWUP_CHANNELS.map(v=><option key={v} value={v}>{t(v)}</option>)}</select></label><label>{t('Contact time (IST)')}<input type="datetime-local" required value={at} disabled={mode==='reschedule'} onChange={e=>setAt(e.target.value)}/></label><label>{t('Outcome')}<select value={outcome} disabled={mode==='reschedule'} onChange={e=>setOutcome(e.target.value)}>{FOLLOWUP_OUTCOMES.map(v=><option key={v} value={v}>{t(v)}</option>)}</select></label><label>{t('Next follow-up (IST, optional)')}<input type="datetime-local" value={next} onChange={e=>setNext(e.target.value)}/></label>{mode!=='reschedule'&&<ApprovedNote data={data} value={note} onChange={setNote}/>}</div>{error&&<p role="alert">{t('Choose a valid date and time in IST.')}</p>}<button className="lp-button lp-button-gold">{t('Save follow-up')}</button></fieldset></form>;
}
function ClosureForm({data,busy,send}:{data:SalesWorkflowDetail;busy:boolean;send:Send}){const t=usePublicText(),[outcome,setOutcome]=useState<ClosureOutcome|''>(''),[canonical,setCanonical]=useState(''),[note,setNote]=useState(''),[disposition,setDisposition]=useState('retain'),[confirmed,setConfirmed]=useState(false);return <form onSubmit={e=>{e.preventDefault();if(!outcome||!confirmed)return;void send('close',{outcome,canonicalReference:outcome==='duplicate'?canonical:null,noteId:note||null,followupDisposition:disposition});}}><p>{data.reference} · {data.contact.name}</p><fieldset disabled={busy} onChange={()=>setConfirmed(false)}><div className="sw-fields"><label>{t('Closure outcome')}<select required value={outcome} onChange={e=>setOutcome(e.target.value as ClosureOutcome)}><option value="">{t('Choose an outcome')}</option>{data.closureChoices.map(v=><option key={v} value={v}>{t(CLOSURE_OUTCOMES[v])}</option>)}</select></label>{outcome==='duplicate'&&<label>{t('Canonical request')}<select required value={canonical} onChange={e=>setCanonical(e.target.value)}><option value="">{t('Select a request')}</option>{data.duplicates.map(v=><option key={v.reference} value={v.reference}>{v.reference}{v.plot?' · '+t('Plot {plotNumber}',{plotNumber:v.plot}):''}</option>)}</select></label>}{outcome==='outside'&&<ApprovedNote data={data} value={note} onChange={setNote}/>}<label>{t('Scheduled follow-up')}<select value={disposition} onChange={e=>setDisposition(e.target.value)}><option value="retain">{t('Retain with the recording agent')}</option><option value="cancel">{t('Cancel the scheduled follow-up')}</option></select></label></div><p>{t('Closure does not cancel a booking, refund payment or complete bank or registration tasks.')}</p>{data.visits.some(v=>v.status==='Planned')&&<p>{t('Existing planned site visits will be cancelled under the current closure rule.')}</p>}</fieldset><label className="sw-check"><input type="checkbox" checked={confirmed} disabled={busy} required onChange={e=>setConfirmed(e.target.checked)}/>{t('Confirm closure of this enquiry')}</label><button className="lp-button lp-button-gold sw-close" disabled={busy||!confirmed||!outcome||outcome==='outside'&&!note||outcome==='duplicate'&&!canonical}>{t('Close enquiry')}</button></form>;}
function SalesHistory({reference}:{reference:string}){const t=usePublicText(),[locale]=useHeaderLocale(),[expanded,setExpanded]=useState(false),[data,setData]=useState<SalesActivity|null>(null),[before,setBefore]=useState<number|null>(null),[failed,setFailed]=useState(false),[reload,setReload]=useState(0);useEffect(()=>{if(!expanded)return;let live=true;setFailed(false);void api<SalesActivity>('/sales-workspace/activity?'+new URLSearchParams({reference,...(before!==null?{before:String(before)}:{})})).then(r=>{if(live)setData(old=>before===null?r:{...r,items:[...new Map([...(old?.items??[]),...r.items].map(item=>[item.id,item])).values()]});}).catch(()=>{if(live)setFailed(true);});return()=>{live=false;};},[reference,before,expanded,reload]);const labels:Record<string,string>={'follow-up':'Contact recorded',correct:'Contact record corrected',reschedule:'Follow-up rescheduled','bank-prepared':'Bank preparation saved',closed:'Enquiry closed',reopened:'Enquiry reopened'};return <details className="sw-activity" onToggle={e=>setExpanded(e.currentTarget.open)}><summary>{t('Sales activity')}</summary>{failed&&<p>{t('Records could not load. Please retry.')} <button onClick={()=>setReload(n=>n+1)}>{t('Retry')}</button></p>}{data?.items.map(item=><article key={item.id}><strong>{t(labels[item.kind]??'Request updated')}</strong><p>{item.actor} · {date(item.at,locale)}</p>{item.channel&&<p>{t(item.channel)} · {t(item.outcome??'')}{item.contactAt?' · '+date(item.contactAt,locale):''}</p>}{!item.channel&&item.outcome&&<p>{t(item.outcome)}</p>}{item.nextAt&&<p>{t('Next follow-up')}: {date(item.nextAt,locale)}</p>}{item.nextDate&&<p>{t('Previously scheduled date (IST)')}: {publicDate(locale,item.nextDate)}</p>}{item.supersedes&&<small>{t('The previous contact record is retained in history.')}</small>}</article>)}{data?.next!==null&&data?.next!==undefined&&<button onClick={()=>setBefore(data.next)}>{t('Load earlier')}</button>}</details>;}
