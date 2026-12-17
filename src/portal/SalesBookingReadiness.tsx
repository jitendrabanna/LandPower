import {useState} from 'react';
import {validContactName} from '../domain/salesWorkspace.ts';
import {Icon} from '../components/Icon.tsx';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {usePublicText} from '../components/usePublicText.ts';
import type {ApprovalAction,BookingDraft} from '../domain/bookingApprovals.ts';
import type {SalesWorkflowDetail} from '../domain/salesWorkspace.ts';
import type {Session} from './api.ts';
import {BookingSummary,BookingFeedback,BookingHistory,Facts} from './BookingSummary.tsx';
import type {BookingOperation} from './BookingSummary.tsx';
import {RequestDialog} from './RequestDialog.tsx';
import {notifySalesChange} from './SalesOwner.tsx';
import {salesTimestamp} from './salesDates.ts';
import {useRequestAction} from './useRequestAction.ts';

interface Props {sales:SalesWorkflowDetail;session:Session;disabled:boolean;refresh:()=>void}
interface Submission extends BookingDraft {expectedRevision:string;plotRevision:number;booking:string|null;revision:number}

export function SalesBookingReadiness({sales,session,disabled,refresh}:Props){
 const t=usePublicText(),[locale]=useHeaderLocale(),[view,setView]=useState(false);
 const {history,canSubmit,availability}=sales.approval!,entry=history[0];
 const operation=useRequestAction<ApprovalAction>(session,sales.reference,()=>{
  refresh();notifySalesChange(sales.reference);
 },'sales-approvals');
 const pending=entry?.status==='Pending Admin Approval',available=availability==='Available';
 const edit=session.role==='sales'&&(!entry||entry.status==='Returned for Correction');
 return <details open={sales.type==='booking-request'} className="rw-card ba-ready ba sd-fold">
  <summary><span>{t('Booking Readiness')}</span>
   <span className="ba-chip" data-ok={available}>{t(available?pending?'Plot still available':'Plot available':availability)}</span><Icon name="chevron"/></summary>
  {entry&&<div role="status" className="ba-notice" data-status={entry.status}>
   <strong><Icon name={pending?'clock':entry.status==='Approved'?'checkCircle':'warning'}/>{t(entry.status)}</strong>
   <p>{entry.reference} {pending?t('submitted for Admin approval'):'· '+t('Revision')+' '+entry.revision}</p>
   <small>{entry.maker} · {salesTimestamp(entry.submittedAt,locale)}</small>
   {entry.decision&&<div className="ba-note"><small>{entry.decision.checker} · {salesTimestamp(entry.decision.at,locale)}</small>
    {entry.decision.reason&&<p>{entry.decision.reason}</p>}</div>}
  </div>}
  {edit?<BookingForm key={entry?.revision??0} sales={sales} disabled={disabled||!canSubmit} operation={operation} refresh={refresh}/>
   :entry?<><div className="ba-lines"><Facts rows={[['Customer',entry.identity.name],['Venture / Plot',entry.venture+' · '+entry.plot],
    ['Funding preference',t(entry.funding==='bank'?'Bank assistance':'Own funds')],
    ['Booking amount received',t(entry.received?'Yes':'No')+' · '+t('Recorded manually')]]}/></div>
    <div className="ba-note"><strong>{t('Sales remarks')}</strong><p>{entry.remarks||'—'}</p></div>
   </>:<p>{t('Only Sales can submit a booking for approval.')}</p>}
  {entry&&<button className="lp-button lp-button-outline" onClick={()=>setView(true)}>{t('View submitted request')}</button>}
  {view&&entry&&<RequestDialog title={entry.reference+' · '+t(entry.status)} className="ba ba-dialog" closeLabel={t('Close')} onClose={()=>setView(false)}>
   <BookingSummary sales={sales} draft={entry} submitted={entry}/><BookingHistory sales={sales}/>
  </RequestDialog>}
  {pending&&available&&<p className="ba-help">{t('The plot stays available until Admin approves this request.')}</p>}
  {(pending||edit)&&!available&&<p role="alert">{t('The plot is no longer available for booking.')}</p>}
  {edit&&!canSubmit&&available&&<p>{t('This action is not available for the current enquiry state.')}</p>}
  {!edit&&<BookingFeedback operation={operation} refresh={refresh}/>}
 </details>;
}

function BookingForm({sales,disabled,refresh,operation}:Omit<Props,'session'>&{operation:BookingOperation}){
 const t=usePublicText(),approval=sales.approval!,prior=approval.history[0];
 const [editedName,setName]=useState<string|null>(prior?.identity.name??null),[remarks,setRemarks]=useState(prior?.remarks??'');
 const identity={...sales.contact,name:editedName??sales.contact.name};
 const [received,setReceived]=useState(prior?.received??false),[summary,setSummary]=useState<Submission|null>(null);
 const resubmit=!!prior,locked=operation.busy||disabled||!received;
 const changed=summary&&(summary.expectedRevision!==sales.revision||summary.plotRevision!==approval.plotRevision);
 const feedback=<BookingFeedback operation={operation} refresh={()=>{setSummary(null);refresh();}}/>;
 return <>
  <form onSubmit={e=>{
   e.preventDefault();if(locked)return;
   if(!validContactName(identity.name))return;
   setSummary({identity:{name:identity.name.trim(),mobile:identity.mobile.replace(/[ ()-]/g,''),email:identity.email.trim()},received,remarks:remarks.trim(),
    expectedRevision:sales.revision,plotRevision:approval.plotRevision,booking:prior?.reference??null,revision:prior?.revision??0});
  }}>
   <label className="ba-declaration"><input required type="checkbox" checked={received} disabled={disabled||operation.busy}
    onChange={e=>setReceived(e.target.checked)}/><span>{t('Booking amount received')} *</span></label>
   <p className="ba-help">{t('Admin approval is required to book this plot.')}</p>
   <label>{t('Customer name')}<input required disabled={locked} maxLength={80} value={identity.name}
    aria-invalid={!locked&&!validContactName(identity.name)} onChange={e=>setName(e.target.value)}/></label>
   {!locked&&!validContactName(identity.name)&&<p role="alert">{t('Enter a valid customer name.')}</p>}
   <div className="ba-pair">
    <label>{t('Mobile number')}<input disabled type="tel" value={identity.mobile}/></label>
    <label>{t('Email')} ({t('optional')})<input disabled type="email" value={identity.email}/></label>
   </div>
   <label>{t('Sales remarks')} ({t('optional')})<textarea disabled={locked} rows={2} maxLength={1000} value={remarks} onChange={e=>setRemarks(e.target.value)}/></label>
   <button className="lp-button lp-button-gold" disabled={locked||!validContactName(identity.name)}>{t(resubmit?'Resubmit for Approval':'Confirm Booking')}</button>
  </form>
  {summary?<RequestDialog title={t('Submit booking for approval?')} className="ba ba-dialog" closeLabel={t('Close')}
   onClose={()=>{if(operation.state.phase!=='pending')setSummary(null);}}>
   <p>{t('Review the details before sending this request to Admin.')}</p>
   <BookingSummary draft={summary} sales={sales}/>
   {changed||!approval.canSubmit?<p role="alert">{t('This request changed. Refresh and review the latest revision.')}</p>:
    <div className="ba-notice"><strong><Icon name="clock"/>{t('The plot stays available until Admin approves this request.')}</strong>
     <p>{t('Submission does not reserve the plot.')}</p></div>}
   {feedback}
   <footer><button className="lp-button lp-button-outline" disabled={operation.state.phase==='pending'} onClick={()=>setSummary(null)}>{t('Cancel')}</button>
    <button className="lp-button lp-button-gold" disabled={locked||!!changed} onClick={()=>void operation.send('submit',{...summary,identity:{name:summary.identity.name}})}>{t('Submit for Approval')}</button></footer>
  </RequestDialog>:feedback}
 </>;
}
