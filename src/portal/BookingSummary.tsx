import {useState} from 'react';
import {Icon} from '../components/Icon.tsx';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {usePublicText} from '../components/usePublicText.ts';
import type {BookingRevision,ApprovalAction,BookingDraft} from '../domain/bookingApprovals.ts';
import type {SalesWorkflowDetail} from '../domain/salesWorkspace.ts';
import {salesFilename} from '../domain/salesDocuments.ts';
import {SalesDocumentPreview} from './RequestDocumentViewer.tsx';
import {salesTimestamp} from './salesDates.ts';
import type {useRequestAction} from './useRequestAction.ts';
import '../booking-approvals.css';

export type BookingOperation=ReturnType<typeof useRequestAction<ApprovalAction>>;
const errors:Record<string,string>={
 approval_stale:'This request changed. Refresh and review the latest revision.',
 approval_reason:'Enter a reason for returning or rejecting this request.',
 approval_unavailable:'The plot is no longer available for booking.',
 approval_receipt:'Booking receipt acknowledgement is required.',
 approval_identity:'Check the customer name, mobile number and email.',
 approval_self:'A different administrator must review this submission.',
 approval_access:'Your current access cannot open this workspace. Choose an assigned module.',
};
export function BookingFeedback({operation,refresh}:{operation:BookingOperation;refresh:()=>void}){
 const t=usePublicText(),{state,recovery,recoveryFailed,recover,retry}=operation;
 return <div aria-live="polite">
  {state.phase==='pending'&&<p role="status">{t('Saving your change…')}</p>}
  {state.phase==='rejected'&&<p role="alert">{t(errors[state.error]??'The change could not be saved. Refresh and try again.')}
   {' '}<button type="button" className="text-button" onClick={refresh}>{t('Refresh')}</button></p>}
  {state.phase==='uncertain'&&<p role="alert">{t('The outcome is not yet confirmed. Retry the original change.')}
   <button type="button" onClick={()=>void retry()}>{t('Retry original change')}</button></p>}
  {recovery&&<button type="button" onClick={()=>void recover()}>{t('Recover previous change')}</button>}
  {recoveryFailed&&<p role="alert">{t('Recovery could not finish. Please retry.')}</p>}
 </div>;
}
export function Facts({rows}:{rows:[string,string][]}){
 const t=usePublicText();
 return <dl className="ba-facts">{rows.map(([key,value])=><div key={key}><dt>{t(key)}</dt><dd>{value||'—'}</dd></div>)}</dl>;
}
export function BookingSummary({draft,sales,submitted}:{draft:BookingDraft;sales:SalesWorkflowDetail;submitted?:BookingRevision}){
 const t=usePublicText(),[locale]=useHeaderLocale(),{identity}=draft;
 return <>
  <div className="ba-strip"><Facts rows={[['Venture',submitted?.venture??sales.summary.venture.name],
   ['Plot number',submitted?.plot??sales.summary.plot.number??''],['Current availability',t(sales.approval!.availability)]]}/></div>
  <div className="ba-lines"><Facts rows={[['Enquiry reference',sales.reference],['Customer',identity.name],['Mobile number',identity.mobile],['Email',identity.email],
   ['Funding preference',t((submitted?.funding??sales.summary.funding)==='bank'?'Bank assistance':'Own funds')],
   ['Booking amount received',t(draft.received?'Yes':'No')+' · '+t('Recorded manually')],['Submitted by',submitted?.maker??sales.recorder]]}/></div>
  {submitted&&<p>{submitted.reference} · {t('Revision')} {submitted.revision} · {salesTimestamp(submitted.submittedAt,locale)}</p>}
  <div className="ba-note"><small>{t('Sales remarks')}</small><p>{draft.remarks||'—'}</p></div>
 </>;
}
export function SubmittedDocuments({sales,entry}:{sales:SalesWorkflowDetail;entry:BookingRevision}){
 const t=usePublicText(),[selected,setSelected]=useState('');
 const versions=sales.documents.filter(v=>entry.versions.includes(v.id)),version=versions.find(v=>v.id===selected);
 return <>
  {!entry.versions.length&&<p>{t('No documents uploaded')}</p>}
  {versions.length!==entry.versions.length&&<p role="alert">{t('Some submitted files are unavailable.')}</p>}
  {versions.map(v=><div className="ba-file" key={v.id}>
   <span>{salesFilename(v)}</span><small>{t('Version {number}',{number:v.number})}</small>
   <button type="button" className="text-button" onClick={()=>setSelected(v.id)}><Icon name="eye"/>{t('Preview')}</button>
  </div>)}
  {version&&<SalesDocumentPreview sales={sales} version={version} onClose={()=>setSelected('')}/>}
 </>;
}
export function BookingHistory({sales}:{sales:SalesWorkflowDetail}){
 const t=usePublicText(),[locale]=useHeaderLocale();
 return <div className="ba-history">
  <h2>{t('Approval history')}</h2>
  <p><Icon name="checkCircle"/>{t('Booking request received')} · {salesTimestamp(sales.summary.submittedAt,locale)}</p>
  {sales.approval!.history.slice().reverse().map(r=><div key={r.revision}>
   <details><summary>{t(r.revision===1?'Submitted for approval':'Resubmitted for approval')} · {t('Revision')} {r.revision}</summary>
    <BookingSummary draft={r} submitted={r} sales={sales}/><SubmittedDocuments sales={sales} entry={r}/>
   </details>
   <small>{r.maker} · {salesTimestamp(r.submittedAt,locale)}</small>
   {r.decision&&<div className="ba-note"><strong>{t(r.status)} · {r.decision.checker}</strong>
    <small>{salesTimestamp(r.decision.at,locale)}</small>{r.decision.reason&&<p>{r.decision.reason}</p>}</div>}
  </div>)}
 </div>;
}
