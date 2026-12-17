import {SalesContactCorrection} from './SalesContactCorrection.tsx';
import type {ScheduleDraft} from './SalesNextAction.tsx';
import {SalesBookingReadiness} from './SalesBookingReadiness.tsx';
import {SalesDocuments} from './SalesDocuments.tsx';
import {Icon} from '../components/Icon.tsx';
import {RequestDialog} from './RequestDialog.tsx';
import {SalesNextAction,ContactDetails} from './SalesNextAction.tsx';
import {SalesOwner,useOwnershipRefresh,notifySalesChange} from './SalesOwner.tsx';
import {SalesTabs} from './SalesTabs.tsx';
import {salesTimestamp as date} from './salesDates.ts';
import {ViewOnly,SalesDenied,salesEditor} from './SalesAccess.tsx';
import {salesLanding,salesStaff} from '../domain/accountAccess.ts';
import {ventureBrowseLink} from '../domain/ventureRoutes.ts';
import {useEffect,useRef,useState} from 'react';
import {api,HttpError} from './api.ts';
import type {Session} from './api.ts';
import {RequestWorkspace} from './RequestWorkspace.tsx';
import {useRequestAction} from './useRequestAction.ts';
import {usePublicText} from '../components/usePublicText.ts';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {publicDate} from '../domain/publicLocale.ts';
import {SalesResponse,responseDraft} from './SalesResponse.tsx';
import {SalesConversation,SalesHistory,useSalesHistory} from './SalesConversation.tsx';
import {CLOSURE_OUTCOMES,SALES_TYPES} from '../domain/salesWorkspace.ts';
import type {SalesWorkflowDetail,SalesWorkspaceAction,ClosureOutcome} from '../domain/salesWorkspace.ts';
const errorLabels:Record<string,string>={sales_name:'Enter a valid customer name.',sales_conflict:'That contact is already in use.',sales_unchanged:'Only changed fields can be saved.',sales_access:'Contact correction is unavailable.',sales_contact:'Check the name, mobile with country code and email.',sales_email:'Enter a valid email address.',sales_completion:'Choose a successful contact to complete a scheduled follow-up.',sales_response:'Select a response',sales_remarks:'Enter valid Sales remarks.',sales_stale:'This enquiry or its documents changed. Refresh before continuing.',sales_dependency:'Payment verification and final-booking rules are not configured.',sales_time:'Record a past contact and choose a future follow-up.',sales_note:'Choose a current approved note from this enquiry.',sales_outcome:'Choose a supported closure outcome.',sales_documents:'Request the relevant documents before recording this outcome.',sales_closed:'This action is not available for the current enquiry state.',sales_duplicate:'Choose an authorised request for this same customer.',sales_identity:'Recover the original operation before another save.',sales_bank:'This request does not ask for bank assistance.',sales_booking_link:'A linked booking requires its separate booking or cancellation process.'};
type Panel=''|'contact'|'correct'|'close'|'reopen';
type Send=(action:SalesWorkspaceAction,data:Record<string,unknown>)=>Promise<void>|undefined;
export function SalesEnquiryWorkspace({session,reference,onRevoked,bankView}:{session:Session;reference:string;onRevoked:()=>void;bankView:boolean}){
 const t=usePublicText(),[locale]=useHeaderLocale(),[data,setData]=useState<SalesWorkflowDetail|null>(null),[revision,setRevision]=useState(0),[sharedRevision,setSharedRevision]=useState(0),[failed,setFailed]=useState(false),[loading,setLoading]=useState(true),[panel,setPanel]=useState<Panel>(''),[copyStatus,setCopyStatus]=useState('');
 const [denied,setDenied]=useState(false);
 const more=useRef<HTMLDetailsElement>(null);
 const refresh=()=>{setRevision(n=>n+1);setSharedRevision(n=>n+1);};
 const history=useSalesHistory(reference,revision,!!data&&!denied);
 useOwnershipRefresh(reference,()=>{if(!denied)setRevision(n=>n+1);});
 const [draft,setDraft]=useState(responseDraft),[amendment,setAmendment]=useState(responseDraft);
 const [schedule,setSchedule]=useState<ScheduleDraft|null>(null);
 const [editing,setEditing]=useState<SalesWorkflowDetail|null>(null);
 const [feedbackTarget,setFeedbackTarget]=useState<'response'|'schedule'|'general'|'dismissed'>('general');
 const dirty=draft.dirty||!!schedule||!!panel;
 const warning=t('Discard unsaved changes?');
 useEffect(()=>{
  if(!dirty)return;
  const leave=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};
  const navigate=(e:HashChangeEvent)=>{
   if(['#sales/'+reference,'#sales/'+reference+'/bank'].includes(location.hash))return;
   if(!window.confirm(warning)){e.stopImmediatePropagation();window.history.replaceState(null,'',e.oldURL);}
  };
  window.addEventListener('beforeunload',leave);
  window.addEventListener('hashchange',navigate,true);
  return ()=>{window.removeEventListener('beforeunload',leave);window.removeEventListener('hashchange',navigate,true);};
 },[dirty,reference,warning]);
 const reset=()=>{setDraft(responseDraft());setSchedule(null);setPanel('');setEditing(null);setFeedbackTarget('dismissed');};
 const operation=useRequestAction<SalesWorkspaceAction>(session,reference,()=>{
  if(feedbackTarget==='response')setDraft(responseDraft());
  if(feedbackTarget==='schedule')setSchedule(null);
  if(panel==='close')reset();
  setPanel('');setEditing(null);refresh();notifySalesChange(reference);
 },'sales-workspace');
 useEffect(()=>{let live=true;setLoading(true);setFailed(false);void api<SalesWorkflowDetail>('/sales-workspace/detail?reference='+encodeURIComponent(reference)).then(r=>{if(live)setData(r);}).catch(e=>{if(live){setData(null);setFailed(true);setDenied(e instanceof HttpError&&e.status===403);}}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[reference,revision,session.id,session.accessRevision]);
 useEffect(()=>{const clear=()=>{setData(null);reset();};window.addEventListener('land-power-auth-epoch',clear);return()=>window.removeEventListener('land-power-auth-epoch',clear);},[]);
 if(denied)return <section className="sw-page"><a href="#sales">{t('Sales enquiries')}</a><SalesDenied session={session}/></section>;
 const disabled=operation.busy||loading||failed;
 if(!data)return <section className="sw-page"><a href="#sales">{t('Sales enquiries')}</a><p role={failed?'alert':'status'}>{t(failed?'Your requests could not load. Please retry.':'Loading your requests…')}</p>{failed&&<button onClick={refresh}>{t('Retry')}</button>}</section>;
 const readOnly=!data.canChange||!salesEditor(session);
 const r=data.summary,editable=!readOnly&&['New','In progress'].includes(r.progress);
 // Unpublished ventures normally fall back to Explore, which would return Sales to the inbox.
 const ventureLink=ventureBrowseLink(r.venture.id,r.plot.id);
 const show=(name:Panel)=>{
  if(more.current?.open){more.current.open=false;more.current.querySelector('summary')?.focus();}
  if(name==='correct'&&data.followup){setEditing(data);setAmendment(responseDraft(data.followup));}
  if(name==='close'&&dirty&&!window.confirm(warning))return;
  setFeedbackTarget('dismissed');setPanel(name);
 };
 const copy=async()=>{
  try{await navigator.clipboard.writeText(reference);setCopyStatus('Reference copied');}
  catch{setCopyStatus('Copy failed. Select the reference to copy it.');}
 };
 const send:Send=(action,values)=>{
  setFeedbackTarget(action==='follow-up'&&values.mode==='record'?'response':action==='schedule'?'schedule':'general');
  return operation.send(action,{expectedRevision:data.revision,...values});
 };
 const dismiss=()=>{if(!operation.busy){setEditing(null);setPanel('');setFeedbackTarget('dismissed');}};
 const checks=[
  ['Plot availability',data.plot?.availability??'No plot selected',data.plot?.availability==='Available'],
  ['Booking identity',data.readiness.identity,data.readiness.identity==='Supplied'],
  ['Payment verification',data.readiness.payment,false],
  ['Required formalities',data.readiness.formalities,false],
 ] as const;
 const feedback=<div aria-live="polite">{operation.state.phase==='pending'&&<p role="status">{t('Saving your change…')}</p>}{operation.state.phase==='saved'&&<p role="status">{t('Your change has been saved.')}</p>}{operation.state.phase==='rejected'&&<p role="alert">{t(feedbackTarget==='schedule'&&operation.state.error==='sales_time'?'Choose a future follow-up time.':errorLabels[operation.state.error]??'The change could not be saved. Refresh and try again.')}</p>}{operation.state.phase==='uncertain'&&<p role="alert">{t('The outcome is not yet confirmed. Retry the original change.')} <button type="button" onClick={()=>void operation.retry()}>{t('Retry original change')}</button></p>}{operation.recovery&&<button onClick={()=>void operation.recover()}>{t('Recover previous change')}</button>}{operation.recoveryFailed&&<p>{t('Recovery could not finish. Please retry.')}</p>}</div>;
 const response=editable&&<SalesResponse busy={disabled} draft={draft} change={v=>{setDraft(v);if(!operation.busy)setFeedbackTarget('dismissed');}}
  cancel={()=>{setDraft(responseDraft());setFeedbackTarget('dismissed');}} submit={fields=>void send('follow-up',fields)}
  feedback={feedbackTarget==='response'?feedback:null}/>;
 return <section className="sw-page sw-detail" aria-busy={loading}>
  <nav className="sw-breadcrumb">
   <a href="#sales" onClick={e=>{if(dirty&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){if(!window.confirm(warning))e.preventDefault();else reset();}}}><Icon name="chevron"/>{t('Sales enquiries')}</a>
   <span>/</span><span>{reference}</span>
   <button className="text-button" aria-label={t('Copy reference')} onClick={()=>void copy()}><Icon name="copy"/></button>
   <span role="status">{copyStatus&&t(copyStatus)}</span>
  </nav>
  <header className="sw-heading">
   <div className="sw-customer"><h1>{data.contact.name}</h1><span className="rw-pill" data-progress={r.progress}>{t(r.progress)}</span>{readOnly&&<ViewOnly/>}</div>
   <div className="sw-actions">
    {r.venture.id&&<a className="lp-button lp-button-outline" href={salesLanding(session,ventureLink)?'/#projects':'/'+ventureLink}>{t('View venture')}</a>}
    {readOnly?<button className="lp-button lp-button-outline" disabled={loading} onClick={refresh}><Icon name="reset"/>{t('Refresh')}</button>:<details ref={more} className="sw-more"
     onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false;}}
     onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus();}}}>
     <summary aria-label={t('More actions')}>•••</summary>
     <div className="sw-paper">
      <button disabled={operation.busy||loading} onClick={()=>{show('');if(!dirty||window.confirm(warning)){reset();refresh();}}}>{t('Refresh')}</button>
      {editable&&data.canCorrectContact&&<button disabled={disabled} onClick={()=>show('contact')}>{t('Correct Contact Record')}</button>}
      {editable&&data.closureChoices.length>0&&<button className="sw-danger" disabled={disabled} onClick={()=>show('close')}>{t('Close Enquiry')}</button>}
     </div>
    </details>}
   </div>
  </header>
      {r.progress==='Closed'&&!readOnly&&<button disabled={disabled} onClick={()=>show('reopen')}>{t('Reopen enquiry')}</button>}
  {data.closure&&<p className="sw-closure">{t('Closed')} · {t(CLOSURE_OUTCOMES[data.closure.outcome])} · {date(data.closure.at,locale)}</p>}
  {failed&&<p role="alert">{t('Your requests could not load. Please retry.')} <button onClick={refresh}>{t('Retry')}</button></p>}
  {!readOnly&&!panel&&feedbackTarget==='general'&&feedback}
  {!readOnly&&panel&&<RequestDialog className="sw-form-panel sd-dialog" title={t(panel==='close'?'Close Enquiry':panel==='reopen'?'Reopen enquiry':panel==='correct'?'Amend interaction':'Correct Contact Record')}
   closeLabel={t('Close')} onClose={dismiss}>
   {panel==='contact'&&<SalesContactCorrection key={reference} reference={reference} busy={disabled} cancel={dismiss}
    submit={(changes,expectedRevision)=>void send('correct-contact',{changes,expectedRevision})}/>}
   {panel==='correct'&&editing?.followup&&<SalesResponse old={editing.followup} busy={disabled} draft={amendment} change={setAmendment}
    cancel={dismiss} submit={fields=>void send('follow-up',{...fields,expectedRevision:editing.revision})}
    note={editing.approvedNotes.length>0?<ApprovedNote data={editing} value={amendment.note} onChange={note=>setAmendment({...amendment,note,dirty:true})}/>:null}/>}
 {panel==='close'&&<ClosureForm key={data.revision} data={data} busy={disabled} send={send} cancel={dismiss}/>}
 {panel==='reopen'&&<><p>{t('Reopening restores Sales follow-up. It does not restore cancelled visits or alter a booking.')}</p><button className="lp-button lp-button-gold" disabled={disabled} onClick={()=>void send('reopen',{})}>{t('Reopen enquiry')}</button></>}
   {operation.state.phase!=='saved'&&feedbackTarget!=='dismissed'&&feedback}
  </RequestDialog>}
  <div className="sw-layout">
   <dl className="sw-paper sw-facts">
    <div><Icon name="layers"/><dt>{t('Venture')}</dt><dd>{r.venture.id?r.venture.name:'—'}</dd></div>
    <div><Icon name="pin"/><dt>{t('Plot')}</dt><dd>{r.plot.number||'—'}
     {readOnly&&data.plot&&<small>{t(data.plot.availability)}</small>}
     {data.plot&&<small>{[data.plot.area>0?data.plot.area+' '+t('sq yd'):'',data.plot.facing!=='Not recorded'?t(data.plot.facing):'',data.plot.road>0?data.plot.road+' '+t('ft'):'' ].filter(Boolean).join(' · ')}</small>}
    </dd></div>
    <div className="sw-assigned-to"><Icon name="user"/><dt>{t('Assigned to')}</dt>
     <dd><SalesOwner reference={reference} value={data} session={session} detail disabled={disabled}
      changed={ownership=>{setData(old=>old&&({...old,...ownership}));setRevision(n=>n+1);}}/></dd>
    </div>
    <div><Icon name="chat"/><dt>{t('Enquiry Type')}</dt><dd>{data.type==='booking-request'?<span className="sd-priority">{t('Plot Book')} · {t('High Priority')}</span>:data.type?t(SALES_TYPES[data.type]):'—'}</dd></div>
    <div><Icon name="card"/><dt>{t('Funding preference')}</dt><dd>{!r.funding?'—':t(r.funding==='own'?'Own funds':'Bank assistance')}
     {r.preferredBank&&<small>{t('Preferred bank')} · {r.preferredBank.name}</small>}</dd></div>
   </dl>
   <div className="sw-shared">
    {!salesStaff(session.role)?<section className="sw-paper sw-tabs sw-view-history">
     <h2>{t('Activity')}</h2>
     <SalesHistory history={history} sales={data}/>
    </section>:<RequestWorkspace embedded refreshKey={sharedRevision} session={session} reference={reference} onRevoked={onRevoked} onSaved={()=>setRevision(n=>n+1)}
     renderConversation={(messages,controls,picker)=><SalesConversation history={history} messages={messages}
      controls={controls} picker={picker} amendId={editable?data.followup?.interactionId:undefined} amend={()=>show('correct')} busy={disabled}>{response}</SalesConversation>}
     renderSales={(conversation,activity,requestAuthorisation,blocked)=>
      <SalesTabs session={session} sales={data} onRevoked={onRevoked} refreshKey={revision} bankView={bankView}
       conversation={conversation} documents={onActivity=><SalesDocuments onActivity={onActivity} key={session.id+':'+session.accessRevision+':'+reference} sales={data} session={session}
        disabled={operation.busy||failed||blocked} onSaved={()=>{refresh();notifySalesChange(reference);}}/>} activity={<><SalesHistory history={history} sales={data}/>{activity}</>}
       disabled={disabled||blocked} prepare={versions=>void send('prepare-bank',{versions})} requestAuthorisation={requestAuthorisation}/>}/>}
   </div>
   <aside className="sw-side">
    <SalesNextAction data={data} editable={editable} busy={disabled} draft={schedule}
     change={d=>{setSchedule(d);setFeedbackTarget('dismissed');}} save={(nextAt,expectedRevision)=>void send('schedule',{nextAt,expectedRevision})}
     feedback={feedbackTarget==='schedule'?feedback:null}/>
    <ContactDetails contact={data.contact}/>
    {!readOnly&&(data.approval?<SalesBookingReadiness key={reference} sales={data} session={session} disabled={disabled}
      refresh={refresh}/>:<details open={data.type==='booking-request'} className="rw-card sd-fold">
     <summary><span>{t('Booking Readiness')}</span><Icon name="chevron"/></summary>
     <dl>{checks.map(([label,value,ok])=><div key={label}>
      <dt data-ready={ok}><Icon name={ok?'checkCircle':'warning'}/>{t(label)}</dt><dd>{value?t(value):'—'}</dd>
     </div>)}</dl>
     <ul>{data.readiness.reasons.map(reason=><li key={reason}>{t(reason)}</li>)}</ul>
     <button className="lp-button lp-button-outline" disabled={!data.readiness.canConfirm||!editable||disabled} aria-describedby="booking-dependency"
      onClick={()=>void send('confirm-booking',{})}><Icon name="lock"/>{t('Confirm booking')}</button>
     <p id="booking-dependency" className="rw-note">{t('A reservation awaiting payment is not a confirmed booking. Document acceptance does not verify payment.')}</p>
    </details>)}
     {(data.visitRequest||data.visits.length>0)&&<section className="rw-card"><h2>{t('Site visit')}</h2>{data.visitRequest&&<><p>{t('Customer preference')}: {data.visitRequest.date?publicDate(locale,data.visitRequest.date):t('Not specified')} · {t(data.visitRequest.time??'Not specified')}</p>{data.visitRequest.pickup&&<p>{t(data.visitRequest.pickup)}</p>}<p className="rw-note">{t('A requested visit is not a scheduled or completed visit.')}</p></>}{data.visits.map(v=><p key={v.id}>{t(v.status)} · {date(v.scheduledAt,locale)}</p>)}</section>}
   </aside>
  </div>
 </section>;
}
function ApprovedNote({data,value,onChange}:{data:SalesWorkflowDetail;value:string;onChange:(v:string)=>void}){const t=usePublicText(),[locale]=useHeaderLocale();return <label>{t('Approved note')}<select value={value} onChange={e=>onChange(e.target.value)}><option value="">{t('No note linked')}</option>{data.approvedNotes.map(n=><option key={n.id} value={n.id}>{t('Approved conversation note')} · {date(n.at,locale)}</option>)}</select></label>;}
function ClosureForm({data,busy,send,cancel}:{cancel:()=>void;data:SalesWorkflowDetail;busy:boolean;send:Send}){const t=usePublicText(),[outcome,setOutcome]=useState<ClosureOutcome|''>(''),[canonical,setCanonical]=useState(''),[note,setNote]=useState(''),[disposition,setDisposition]=useState('retain'),[confirmed,setConfirmed]=useState(false);return <form onSubmit={e=>{e.preventDefault();if(!outcome||!confirmed)return;void send('close',{outcome,canonicalReference:outcome==='duplicate'?canonical:null,noteId:note||null,followupDisposition:disposition});}}><p>{data.reference} · {data.contact.name}</p><fieldset disabled={busy} onChange={()=>setConfirmed(false)}><div className="sw-fields"><label>{t('Closure outcome')}<select required value={outcome} onChange={e=>setOutcome(e.target.value as ClosureOutcome)}><option value="">{t('Choose an outcome')}</option>{data.closureChoices.map(v=><option key={v} value={v}>{t(CLOSURE_OUTCOMES[v])}</option>)}</select></label>{outcome==='duplicate'&&<label>{t('Canonical request')}<select required value={canonical} onChange={e=>setCanonical(e.target.value)}><option value="">{t('Select a request')}</option>{data.duplicates.map(v=><option key={v.reference} value={v.reference}>{v.reference}{v.plot?' · '+t('Plot {plotNumber}',{plotNumber:v.plot}):''}</option>)}</select></label>}{outcome==='outside'&&<ApprovedNote data={data} value={note} onChange={setNote}/>}<label>{t('Scheduled follow-up')}<select value={disposition} onChange={e=>setDisposition(e.target.value)}><option value="retain">{t('Retain with the recording agent')}</option><option value="cancel">{t('Cancel the scheduled follow-up')}</option></select></label></div><p>{t('Closure does not cancel a booking, refund payment or complete bank or registration tasks.')}</p>{data.visits.some(v=>v.status==='Planned')&&<p>{t('Existing planned site visits will be cancelled under the current closure rule.')}</p>}</fieldset><label className="sw-check"><input type="checkbox" checked={confirmed} disabled={busy} required onChange={e=>setConfirmed(e.target.checked)}/>{t('Confirm closure of this enquiry')}</label><button className="text-button" type="button" disabled={busy} onClick={cancel}>{t('Cancel')}</button><button className="lp-button lp-button-gold sw-close" disabled={busy||!confirmed||!outcome||outcome==='outside'&&!note||outcome==='duplicate'&&!canonical}>{t('Close enquiry')}</button></form>;}
