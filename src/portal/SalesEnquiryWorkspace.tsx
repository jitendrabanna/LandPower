import {SalesBookingReadiness} from './SalesBookingReadiness.tsx';
import {SalesDocuments} from './SalesDocuments.tsx';
import {Icon} from '../components/Icon.tsx';
import {RequestDialog} from './RequestDialog.tsx';
import {SalesNextAction} from './SalesNextAction.tsx';
import {SalesOwner,useOwnershipRefresh,notifySalesChange} from './SalesOwner.tsx';
import {SalesTabs} from './SalesTabs.tsx';
import {salesTimestamp as date} from './salesDates.ts';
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
import {CLOSURE_OUTCOMES} from '../domain/salesWorkspace.ts';
import type {SalesWorkflowDetail,SalesWorkspaceAction,ClosureOutcome} from '../domain/salesWorkspace.ts';
const errorLabels:Record<string,string>={sales_completion:'Choose a successful contact to complete a scheduled follow-up.',sales_response:'Select a response',sales_remarks:'Enter valid Sales remarks.',sales_stale:'This enquiry or its documents changed. Refresh before continuing.',sales_dependency:'Payment verification and final-booking rules are not configured.',sales_time:'Record a past contact and choose a future follow-up.',sales_note:'Choose a current approved note from this enquiry.',sales_outcome:'Choose a supported closure outcome.',sales_documents:'Request the relevant documents before recording this outcome.',sales_closed:'This action is not available for the current enquiry state.',sales_duplicate:'Choose an authorised request for this same customer.',sales_identity:'Recover the original operation before another save.',sales_bank:'This request does not ask for bank assistance.',sales_booking_link:'A linked booking requires its separate booking or cancellation process.'};
type Panel=''|'follow-up'|'correct'|'reschedule'|'close'|'reopen';
type Send=(action:SalesWorkspaceAction,data:Record<string,unknown>)=>Promise<void>|undefined;
export function SalesEnquiryWorkspace({session,reference,onRevoked,bankView}:{session:Session;reference:string;onRevoked:()=>void;bankView:boolean}){
 const t=usePublicText(),[locale]=useHeaderLocale(),[data,setData]=useState<SalesWorkflowDetail|null>(null),[revision,setRevision]=useState(0),[sharedRevision,setSharedRevision]=useState(0),[failed,setFailed]=useState(false),[loading,setLoading]=useState(true),[panel,setPanel]=useState<Panel>(''),[copyStatus,setCopyStatus]=useState('');
 const more=useRef<HTMLDetailsElement>(null),title=useRef<HTMLHeadingElement>(null);
 const ready=!!data;
 useEffect(()=>{title.current?.focus();},[reference,ready]);
 const refresh=()=>{setRevision(n=>n+1);setSharedRevision(n=>n+1);};
 const history=useSalesHistory(reference,revision);
 useOwnershipRefresh(reference,()=>setRevision(n=>n+1));
 const [draft,setDraft]=useState(responseDraft),[amendment,setAmendment]=useState(responseDraft);
 const [responseSaved,setResponseSaved]=useState(false),[responseVersion,setResponseVersion]=useState(0);
 const trigger=useRef<HTMLButtonElement>(null),restoreFocus=useRef(false);
 const [conversationKey,setConversationKey]=useState(0);
 const [snapshot,setSnapshot]=useState<{draft:ReturnType<typeof responseDraft>;saved:boolean}|null>(null);
 const [notice,setNotice]=useState(false),[dialogSaved,setDialogSaved]=useState(false);
 useEffect(()=>{
  if(!notice)return;
  const timer=window.setTimeout(()=>setNotice(false),4800);
  return()=>clearTimeout(timer);
 },[notice]);
 const [feedbackTarget,setFeedbackTarget]=useState<'response'|'general'|'dismissed'>('general');
 const operation=useRequestAction<SalesWorkspaceAction>(session,reference,()=>{
  if(feedbackTarget==='response'){
   setDraft(responseDraft());setResponseSaved(true);setResponseVersion(n=>n+1);
   setDialogSaved(panel==='follow-up');
  }
  if(panel==='follow-up'||panel==='correct'||panel==='reschedule'){
   restoreFocus.current=panel==='follow-up';setNotice(true);setSnapshot(null);
  }
  if(feedbackTarget==='response'||panel==='correct'||panel==='reschedule'){
   notifySalesChange(reference);
  }
  refresh();setPanel('');
 },'sales-workspace');
 useEffect(()=>{let live=true;setLoading(true);setFailed(false);void api<SalesWorkflowDetail>('/sales-workspace/detail?reference='+encodeURIComponent(reference)).then(r=>{if(live)setData(r);}).catch(e=>{if(live){setFailed(true);if(e instanceof HttpError&&[401,403].includes(e.status))onRevoked();}}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[reference,revision,session.id,session.accessRevision,onRevoked]);
 useEffect(()=>{const clear=()=>{setData(null);setPanel('');setSnapshot(null);setNotice(false);setDraft(responseDraft());setAmendment(responseDraft());setResponseSaved(false);setFeedbackTarget('general');};window.addEventListener('land-power-auth-epoch',clear);return()=>window.removeEventListener('land-power-auth-epoch',clear);},[]);
 const disabled=operation.busy||loading||failed;
 useEffect(()=>{
  if(restoreFocus.current&&!panel&&!disabled){
   restoreFocus.current=false;trigger.current?.focus({preventScroll:true});
  }
 },[panel,disabled]);
 if(!data)return <section className="sw-page"><a href="#sales">{t('Sales enquiries')}</a><p role={failed?'alert':'status'}>{t(failed?'Your requests could not load. Please retry.':'Loading your requests…')}</p>{failed&&<button onClick={refresh}>{t('Retry')}</button>}</section>;
 const r=data.summary,editable=data.canChange&&['New','In progress'].includes(r.progress);
 const show=(name:Panel)=>{
  if(more.current?.open){more.current.open=false;more.current.querySelector('summary')?.focus();}
  if(name==='follow-up'){
   setSnapshot({draft,saved:responseSaved});
   if(responseSaved||!draft.dirty)setDraft(responseDraft());
   setResponseSaved(false);
  }else if((name==='correct'||name==='reschedule')&&data.followup)setAmendment(responseDraft(data.followup));
  setNotice(false);setFeedbackTarget('dismissed');setPanel(name);
 };
 const copy=async()=>{
  try{await navigator.clipboard.writeText(reference);setCopyStatus('Reference copied');}
  catch{setCopyStatus('Copy failed. Select the reference to copy it.');}
 };
 const send:Send=(action,values)=>{
  setFeedbackTarget(action==='follow-up'&&values.mode==='record'?'response':'general');
  return operation.send(action,{...values,expectedRevision:data.revision});
 };
 const dismiss=()=>{
  if(operation.busy)return;
  if(panel==='follow-up'&&snapshot){
   setDraft(snapshot.draft);setResponseSaved(snapshot.saved);
  }
  setSnapshot(null);setPanel('');setFeedbackTarget('dismissed');
 };
 const checks=[
  ['Plot availability',data.plot?.availability??'No plot selected',data.plot?.availability==='Available'],
  ['Booking identity',data.readiness.identity,data.readiness.identity==='Supplied'],
  ['Payment verification',data.readiness.payment,false],
  ['Required formalities',data.readiness.formalities,false],
 ] as const;
 const feedback=<div aria-live="polite">{operation.state.phase==='pending'&&<p role="status">{t('Saving your change…')}</p>}{operation.state.phase==='saved'&&<p role="status">{t('Your change has been saved.')}</p>}{operation.state.phase==='rejected'&&<p role="alert">{t(errorLabels[operation.state.error]??'The change could not be saved. Refresh and try again.')}</p>}{operation.state.phase==='uncertain'&&<p role="alert">{t('The outcome is not yet confirmed. Retry the original change.')} <button type="button" onClick={()=>void operation.retry()}>{t('Retry original change')}</button></p>}{operation.recovery&&<button onClick={()=>void operation.recover()}>{t('Recover previous change')}</button>}{operation.recoveryFailed&&<p>{t('Recovery could not finish. Please retry.')}</p>}</div>;
 const resetResponse=()=>{setNotice(false);setDraft(responseDraft());setResponseSaved(false);if(!operation.busy)setFeedbackTarget('dismissed');setPanel('');};
 const responseForm=(dialog:boolean)=>{
  const mode=dialog&&(panel==='correct'||panel==='reschedule')?panel:'record';
  const values=mode==='record'?draft:amendment,change=mode==='record'?setDraft:setAmendment;
  return <SalesResponse data={data} dialog={dialog} busy={disabled} saving={operation.state.phase==='pending'} mode={mode} draft={values} change={change}
   cancel={dialog?dismiss:resetResponse}
   resume={dialog&&mode==='record'&&draft.dirty&&snapshot?.draft!==draft?()=>{
    setDraft({...draft,expanded:draft.expanded||draft.schedule!=='keep'});
    setSnapshot(null);setPanel('');setFeedbackTarget('dismissed');
    if(bankView)location.hash='#sales/'+reference;
    setConversationKey(v=>v+1);
   }:undefined} submit={fields=>void send('follow-up',fields)}
   feedback={!dialog&&feedbackTarget==='response'&&operation.state.phase!=='saved'?feedback:null}
   note={mode!=='reschedule'&&(dialog||values.note)&&data.approvedNotes.length>0?
    <ApprovedNote data={data} value={values.note} onChange={note=>change({...values,note,dirty:true})}/>:null}/>;
 };
 const response=editable&&panel!=='follow-up'&&(responseSaved?<div className="sw-saved">
  {!dialogSaved&&<div role="status"><Icon name="checkCircle"/><strong>{t('Response saved')}</strong> {t('Only authorised staff can see this entry.')}</div>}
  <button className="lp-button lp-button-gold" onClick={resetResponse}>{t('Record another response')}</button>
 </div>:responseForm(false));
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
    {editable&&<button ref={trigger} className="lp-button lp-button-gold" disabled={disabled} onClick={()=>show('follow-up')}>{t('Record follow-up')}</button>}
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
  {!panel&&feedbackTarget==='general'&&feedback}
  {panel&&<RequestDialog className={['follow-up','correct','reschedule'].includes(panel)?'sw-form-panel sw-followup-dialog':'sw-form-panel'}
   initialFocus={panel==='reschedule'?'.sw-schedule input':panel==='follow-up'||panel==='correct'?'.sw-response-fields select':undefined} title={t(panel==='close'?'Close enquiry':panel==='reopen'?'Reopen enquiry':panel==='correct'?'Correct contact record':panel==='reschedule'?'Reschedule follow-up':'Record follow-up')}
   closeLabel={t('Close')} onClose={dismiss}>
    {['follow-up','correct','reschedule'].includes(panel)&&<p className="sw-dialog-context">
     {[data.contact.name,r.venture.name,r.plot.number?t('Plot {plotNumber}',{plotNumber:r.plot.number}):'',reference].filter(Boolean).join(' · ')}
    </p>}
    {['follow-up','correct','reschedule'].includes(panel)&&responseForm(true)}
 {panel==='close'&&<ClosureForm key={data.revision} data={data} busy={disabled} send={send}/>}
 {panel==='reopen'&&<><p>{t('Reopening restores Sales follow-up. It does not restore cancelled visits or alter a booking.')}</p><button className="lp-button lp-button-gold" disabled={disabled} onClick={()=>void send('reopen',{})}>{t('Reopen enquiry')}</button></>}
   {operation.state.phase!=='saved'&&feedbackTarget!=='dismissed'&&feedback}
  </RequestDialog>}
  <div className="sw-layout">
   <dl className="sw-paper sw-facts">
    <div><Icon name="layers"/><dt>{t('Venture')}</dt><dd>{r.venture.name}</dd></div>
    <div><Icon name="pin"/><dt>{t('Plot')}</dt><dd>{r.plot.number||t('General enquiry')}
     {data.plot&&<small>{[data.plot.area>0?data.plot.area+' '+t('sq yd'):'',data.plot.facing!=='Not recorded'?t(data.plot.facing):'',data.plot.road>0?data.plot.road+' '+t('ft'):'' ].filter(Boolean).join(' · ')}</small>}
    </dd></div>
    <div className="sw-assigned-to"><Icon name="user"/><dt>{t('Assigned to')}</dt>
     <dd><SalesOwner reference={reference} value={data} session={session} detail disabled={disabled}
      changed={ownership=>{setData(old=>old&&({...old,...ownership}));setRevision(n=>n+1);}}/></dd>
    </div>
    {r.funding&&<div><Icon name="card"/><dt>{t('Funding preference')}</dt><dd>{t(r.funding==='own'?'Own funds':'Bank assistance')}
     {r.preferredBank&&<small>{t('Preferred bank')} · {r.preferredBank.name}</small>}</dd></div>}
   </dl>
   <SalesNextAction data={data}/>
   <div className="sw-shared">
    <RequestWorkspace embedded refreshKey={sharedRevision} session={session} reference={reference} onRevoked={onRevoked} onSaved={()=>setRevision(n=>n+1)}
     renderConversation={(messages,controls,picker)=><SalesConversation history={history} messages={messages}
      controls={controls} picker={picker} resetKey={responseVersion}>{response}</SalesConversation>}
     renderSales={(conversation,activity,requestAuthorisation,blocked)=>
      <SalesTabs conversationKey={conversationKey} session={session} sales={data} onRevoked={onRevoked} refreshKey={revision} bankView={bankView}
       conversation={conversation} documents={<SalesDocuments key={reference} sales={data} session={session}
        disabled={disabled||blocked} onSaved={()=>{refresh();notifySalesChange(reference);}}/>} activity={<><SalesHistory history={history} sales={data}/>{activity}</>}
       disabled={disabled||blocked} prepare={versions=>void send('prepare-bank',{versions})} requestAuthorisation={requestAuthorisation}/>}/>
    {notice&&<div className="sw-followup-notice" role="status">
     <Icon name="checkCircle"/>{t('Follow-up saved')}
     <button type="button" aria-label={t('Close')} onClick={()=>setNotice(false)}>×</button>
    </div>}
   </div>
   <aside className="sw-side">
    {data.approval?<SalesBookingReadiness key={reference} sales={data} session={session} disabled={disabled}
      refresh={refresh}/>:<section className="rw-card">
     <h2>{t('Booking readiness')}</h2>
     <dl>{checks.map(([label,value,ok])=><div key={label}>
      <dt data-ready={ok}><Icon name={ok?'checkCircle':'warning'}/>{t(label)}</dt><dd>{t(value)}</dd>
     </div>)}</dl>
     <ul>{data.readiness.reasons.map(reason=><li key={reason}>{t(reason)}</li>)}</ul>
     <button className="lp-button lp-button-outline" disabled={!data.readiness.canConfirm||!editable||disabled} aria-describedby="booking-dependency"
      onClick={()=>void send('confirm-booking',{})}><Icon name="lock"/>{t('Confirm booking')}</button>
     <p id="booking-dependency" className="rw-note">{t('A reservation awaiting payment is not a confirmed booking. Document acceptance does not verify payment.')}</p>
    </section>}
     {(data.visitRequest||data.visits.length>0)&&<section className="rw-card"><h2>{t('Site visit')}</h2>{data.visitRequest&&<><p>{t('Customer preference')}: {data.visitRequest.date?publicDate(locale,data.visitRequest.date):t('Not specified')} · {t(data.visitRequest.time??'Not specified')}</p>{data.visitRequest.pickup&&<p>{t(data.visitRequest.pickup)}</p>}<p className="rw-note">{t('A requested visit is not a scheduled or completed visit.')}</p></>}{data.visits.map(v=><p key={v.id}>{t(v.status)} · {date(v.scheduledAt,locale)}</p>)}</section>}
   </aside>
  </div>
 </section>;
}
function ApprovedNote({data,value,onChange}:{data:SalesWorkflowDetail;value:string;onChange:(v:string)=>void}){const t=usePublicText(),[locale]=useHeaderLocale();return <label>{t('Approved note')}<select value={value} onChange={e=>onChange(e.target.value)}><option value="">{t('No note linked')}</option>{data.approvedNotes.map(n=><option key={n.id} value={n.id}>{t('Approved conversation note')} · {date(n.at,locale)}</option>)}</select></label>;}
function ClosureForm({data,busy,send}:{data:SalesWorkflowDetail;busy:boolean;send:Send}){const t=usePublicText(),[outcome,setOutcome]=useState<ClosureOutcome|''>(''),[canonical,setCanonical]=useState(''),[note,setNote]=useState(''),[disposition,setDisposition]=useState('retain'),[confirmed,setConfirmed]=useState(false);return <form onSubmit={e=>{e.preventDefault();if(!outcome||!confirmed)return;void send('close',{outcome,canonicalReference:outcome==='duplicate'?canonical:null,noteId:note||null,followupDisposition:disposition});}}><p>{data.reference} · {data.contact.name}</p><fieldset disabled={busy} onChange={()=>setConfirmed(false)}><div className="sw-fields"><label>{t('Closure outcome')}<select required value={outcome} onChange={e=>setOutcome(e.target.value as ClosureOutcome)}><option value="">{t('Choose an outcome')}</option>{data.closureChoices.map(v=><option key={v} value={v}>{t(CLOSURE_OUTCOMES[v])}</option>)}</select></label>{outcome==='duplicate'&&<label>{t('Canonical request')}<select required value={canonical} onChange={e=>setCanonical(e.target.value)}><option value="">{t('Select a request')}</option>{data.duplicates.map(v=><option key={v.reference} value={v.reference}>{v.reference}{v.plot?' · '+t('Plot {plotNumber}',{plotNumber:v.plot}):''}</option>)}</select></label>}{outcome==='outside'&&<ApprovedNote data={data} value={note} onChange={setNote}/>}<label>{t('Scheduled follow-up')}<select value={disposition} onChange={e=>setDisposition(e.target.value)}><option value="retain">{t('Retain with the recording agent')}</option><option value="cancel">{t('Cancel the scheduled follow-up')}</option></select></label></div><p>{t('Closure does not cancel a booking, refund payment or complete bank or registration tasks.')}</p>{data.visits.some(v=>v.status==='Planned')&&<p>{t('Existing planned site visits will be cancelled under the current closure rule.')}</p>}</fieldset><label className="sw-check"><input type="checkbox" checked={confirmed} disabled={busy} required onChange={e=>setConfirmed(e.target.checked)}/>{t('Confirm closure of this enquiry')}</label><button className="lp-button lp-button-gold sw-close" disabled={busy||!confirmed||!outcome||outcome==='outside'&&!note||outcome==='duplicate'&&!canonical}>{t('Close enquiry')}</button></form>;}
