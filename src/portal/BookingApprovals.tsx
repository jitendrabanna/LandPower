import {useEffect,useRef,useState} from 'react';
import {Icon} from '../components/Icon.tsx';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {usePublicText} from '../components/usePublicText.ts';
import {APPROVAL_STATUSES} from '../domain/bookingApprovals.ts';
import type {ApprovalQueue,ApprovalStatus,ApprovalAction} from '../domain/bookingApprovals.ts';
import type {SalesWorkflowDetail} from '../domain/salesWorkspace.ts';
import {OUTBOUND_STATUS} from '../domain/requestIntegrations.ts';
import {api,HttpError} from './api.ts';
import type {Session} from './api.ts';
import {BookingFeedback,BookingHistory,Facts,SubmittedDocuments} from './BookingSummary.tsx';
import {useRequestMessages} from './RequestWorkspace.tsx';
import {RequestDialog} from './RequestDialog.tsx';
import {useIntegration} from './RequestIntegrations.tsx';
import {useRequestAction} from './useRequestAction.ts';
import {SalesConversation,useSalesHistory} from './SalesConversation.tsx';
import {notifySalesChange,useOwnershipRefresh} from './SalesOwner.tsx';
import {salesTimestamp} from './salesDates.ts';

type Props={session:Session;onRevoked:()=>void};
const route=()=>location.hash.split('/')[1]||'';
const initial={status:APPROVAL_STATUSES[0] as ApprovalStatus,search:'',venture:'',page:1};
const icons=['clock','checkCircle','arrowRight','close'] as const;

export function BookingApprovals({session,onRevoked}:Props){
 const t=usePublicText(),[locale]=useHeaderLocale();
 const [ref,setRef]=useState(route),[revision,setRevision]=useState(0);
 const [filter,setFilter]=useState(initial),[search,setSearch]=useState('');
 const [queue,setQueue]=useState<ApprovalQueue>(),[review,setReview]=useState<SalesWorkflowDetail>();
 const [loading,setLoading]=useState(true),[failed,setFailed]=useState(false);
 const refresh=()=>setRevision(n=>n+1);
 useOwnershipRefresh('',refresh);
 useEffect(()=>{
  const change=()=>{setReview(undefined);setLoading(true);setRef(route());};
  const clear=()=>{setReview(undefined);setQueue(undefined);};
  window.addEventListener('hashchange',change);window.addEventListener('land-power-auth-epoch',clear);
  return()=>{window.removeEventListener('hashchange',change);window.removeEventListener('land-power-auth-epoch',clear);};
 },[]);
 useEffect(()=>{
  let live=true;setLoading(true);setFailed(false);
  async function load(){
   if(ref){
    const result=await api<SalesWorkflowDetail>('/sales-approvals/review?reference='+encodeURIComponent(ref));
    if(live)setReview(result);
   }else{
    const result=await api<ApprovalQueue>('/sales-approvals/queue',filter,session.csrf);
    if(live)setQueue(result);
   }
  }
  void load().catch(e=>{
   if(!live)return;
   setFailed(true);setReview(undefined);setQueue(undefined);
   if(e instanceof HttpError&&[401,403].includes(e.status))onRevoked();
  }).finally(()=>{if(live)setLoading(false);});
  return()=>{live=false;};
 },[filter,ref,revision,session.csrf,onRevoked]);
 const view=review?.approval?.history[0],approved=view?.status==='Approved';
 const title=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{title.current?.focus();},[ref,approved]);
 const update=(values:Partial<typeof filter>)=>setFilter({...filter,page:1,...values});
 const columns=['Booking / Enquiry','Customer','Venture / Plot','Submitted by','Submitted (IST)','Status','Action'];
 return <section className="ba ba-page" aria-busy={loading}>
  <nav><a href="#administration">‹ {t('Administration')}</a> / <a href="#booking-approvals">{t('Booking Approvals')}</a>{ref&&' / '+ref}</nav>
  <header className="ba-row">
   <h1 tabIndex={-1} ref={title}>{t(!ref?'Booking Approvals':approved?'Booking confirmed':'Review booking')}</h1>
   {view&&!approved&&<span className="ba-chip" data-status={view.status}>{t(view.status)}</span>}
   {ref&&<a className="lp-button lp-button-outline" href="#booking-approvals">{t('Back to approvals')}</a>}
   <button className="lp-button lp-button-outline" onClick={refresh} disabled={loading}>{t('Refresh')}</button>
  </header>
  {failed&&<p role="alert">{t('Records could not load. Please retry.')} <button onClick={refresh}>{t('Retry')}</button></p>}
  {loading&&<p role="status">{t('Loading…')}</p>}
  {!ref&&queue&&<>
   <div className="ba-counts">{APPROVAL_STATUSES.map((status,i)=>
    <button key={status} aria-pressed={status===filter.status} onClick={()=>update({status})}>
     <Icon name={icons[i]}/><span>{t(status)}<strong>{queue.counts[status]}</strong></span>
    </button>)}</div>
   <div className="ba-card ba-queue">
    <div className="ba-row"><h2>{t(filter.status)}</h2><small>{t('Oldest submissions first')}</small></div>
    <form onSubmit={e=>{e.preventDefault();update({search});}}>
     <input type="search" maxLength={100} placeholder={t('Search by booking, enquiry, customer or plot')} aria-label={t('Search')} value={search} onChange={e=>setSearch(e.target.value)}/>
     <select aria-label={t('Venture')} value={filter.venture} onChange={e=>update({venture:e.target.value})}>
      <option value="">{t('All ventures')}</option>{queue.ventures.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}
     </select>
     <button className="lp-button lp-button-gold">{t('Search')}</button>
     <button type="button" className="text-button" onClick={()=>{setSearch('');setFilter({...initial});}}>{t('Reset')}</button>
    </form>
    <table><thead><tr>{columns.map(label=><th scope="col" key={label}>{t(label)}</th>)}</tr></thead>
     <tbody>{queue.items.map(row=><tr key={row.reference}>
      <td data-label={t(columns[0])}><div><strong>{row.reference}</strong><small>{row.enquiry}</small></div></td>
      <td data-label={t(columns[1])}>{row.customer}</td>
      <td data-label={t(columns[2])}><div>{row.venture}<small>{t('Plot {plotNumber}',{plotNumber:row.plot})}</small></div></td>
      <td data-label={t(columns[3])}>{row.maker}</td>
      <td data-label={t(columns[4])}>{salesTimestamp(row.submittedAt,locale)}</td>
      <td data-label={t(columns[5])}><span className="ba-chip" data-status={row.status}>{t(row.status===initial.status?'Pending':row.status)}</span></td>
      <td><a className="lp-button lp-button-outline" href={'#booking-approvals/'+row.reference}>{t(row.status===initial.status?'Review':'View')}</a></td>
     </tr>)}</tbody>
    </table>
    {!queue.total&&<p>{t('No matching requests.')}</p>}
    <div className="ba-row"><small>{t('Showing {count} of {total}',{count:queue.items.length,total:queue.total})}</small>
     {queue.pages>1&&<><button disabled={queue.page===1} onClick={()=>update({page:queue.page-1})}>{t('Previous page')}</button>
      <span>{queue.page} / {queue.pages}</span><button disabled={queue.page===queue.pages} onClick={()=>update({page:queue.page+1})}>{t('Next page')}</button></>}
    </div>
   </div>
  </>}
  {ref&&view&&review&&<Review key={ref+':'+view.revision} session={session} onRevoked={onRevoked} sales={review} disabled={loading} revision={revision} refresh={refresh}/>}
 </section>;
}

type ReviewProps=Props&{sales:SalesWorkflowDetail;revision:number;refresh:()=>void;disabled:boolean};
function Review({session,onRevoked,sales,revision,refresh,disabled}:ReviewProps){
 const t=usePublicText(),[locale]=useHeaderLocale(),{reference}=sales;
 const approval=sales.approval!,entry=approval.history[0],{identity,decision}=entry;
 const pending=entry.status===initial.status,confirmed=entry.status==='Approved';
 const integration=useIntegration(session,reference,onRevoked,revision),bank=integration.data?.bank,submission=bank?.submissions[0];
 const messages=useRequestMessages(reference,revision),history=useSalesHistory(reference,revision);
 const operation=useRequestAction<ApprovalAction>(session,reference,()=>{refresh();notifySalesChange(reference,true);},'sales-approvals');
 const [remarks,setRemarks]=useState(''),[reasonError,setReasonError]=useState(false);
 const [confirm,setConfirm]=useState<number|null>(null),field=useRef<HTMLTextAreaElement>(null);
 const locked=operation.busy||disabled||!approval.canDecide,available=approval.availability==='Available';
 const decide=(action:'approve'|'return'|'reject')=>{
  if(locked)return;
  if(action!=='approve'&&!remarks.trim()){setReasonError(true);field.current?.focus();return;}
  if(action==='approve'&&(!available||confirm!==approval.plotRevision))return;
  setConfirm(null);
  void operation.send(action,{booking:entry.reference,revision:entry.revision,remarks,plotRevision:approval.plotRevision});
 };
 const target=entry.venture+' · '+t('Plot {plotNumber}',{plotNumber:entry.plot});
 const customer=identity.name;
 return <>
  {confirmed&&decision&&<div role="status" className="ba-notice ba-confirmed" data-status="Approved">
   <strong><Icon name="checkCircle"/>{t('{plot} is booked for {customer}.',{plot:target,customer})}</strong>
   <p>{t('Approved')} · {decision.checker} · {salesTimestamp(decision.at,locale)}</p>
  </div>}
  <div className="ba-card ba-meta"><Facts rows={[['Booking reference',entry.reference],['Enquiry reference',reference],
   ['Submitted by',entry.maker],['Submitted (IST)',salesTimestamp(entry.submittedAt,locale)],['Revision',String(entry.revision).padStart(2,'0')]]}/></div>
  <div className="ba-columns">
   <div>
    <section className="ba-card">
     <div className="ba-row"><h2>{t(confirmed?'Booking details':'Booking identity')}</h2><a href={'#sales/'+reference}>{t('View enquiry')}</a></div>
     <Facts rows={[['Customer',customer],['Mobile number',identity.mobile],['Email',identity.email],['Venture',entry.venture],['Plot number',entry.plot],
      ['Current availability',t(approval.availability)],['Funding preference',t(entry.funding==='bank'?'Bank assistance':'Own funds')],
      ['Preferred bank',entry.preferredBank??t('Not specified')],['Bank submission',t(submission?OUTBOUND_STATUS[submission.status]:integration.failed?'Unavailable':integration.loading?'Loading…':'Not submitted')]]}/>
    </section>
    <section className="ba-card">
     <div className="ba-row"><h2>{t('Submitted documents')}</h2><span className="ba-chip" data-ok>{entry.versions.length}</span></div>
     <SubmittedDocuments sales={sales} entry={entry}/>
     <details><summary><Icon name="chat"/>{t('Conversation and follow-ups')}</summary>
      <SalesConversation history={history} messages={messages.data?.items??[]} controls={messages.controls} picker={null} resetKey={revision}>{null}</SalesConversation>
     </details>
     <details><summary><Icon name="layers"/>{t('Bank assistance details')}</summary>
      {sales.bank?<Facts rows={[['Bank',sales.bank.name],['Status',t(sales.bank.status)],['Customer authorisation',t(sales.bank.authorisation)]]}/>:<p>{t('No bank information recorded.')}</p>}
      {submission?.bankReference&&<p>{t('Bank reference')} · {submission.bankReference}</p>}
     </details>
    </section>
   </div>
   <div>
    <section className="ba-card"><h2>{t('Sales declaration')}</h2>
     <div className="ba-declared"><strong><Icon name={entry.received?'checkCircle':'receipt'}/>{t('Booking amount received')} · {t(entry.received?'Yes':'No')}</strong>
      <small>{t('Recorded manually')} · {entry.maker} · {salesTimestamp(entry.submittedAt,locale)}</small></div>
     <div className="ba-note"><strong>{t('Sales remarks')}</strong><p>{entry.remarks||'—'}</p></div>
    </section>
    {pending&&<section className="ba-card ba-decision">
     <div className="ba-row"><h2>{t('Admin decision')}</h2><span className="ba-chip" data-ok>{sales.recorder}</span></div>
     {!approval.canDecide?<p>{t('A different administrator must review this submission.')}</p>:<>
      <label>{t('Admin remarks')}<textarea ref={field} rows={3} placeholder={t('Required for a return or rejection')} maxLength={1000}
       aria-invalid={reasonError} value={remarks} disabled={locked} onChange={e=>{setRemarks(e.target.value);setReasonError(false);}}/></label>
      {reasonError&&<p role="alert">{t('Enter a reason for returning or rejecting this request.')}</p>}
      {available?<p>{t('Approval will book {plot} for {customer}.',{plot:target,customer})}</p>:
       <p role="alert">{t(approval.availability)} · {t('This plot cannot be booked. Return or reject this request with a reason.')}</p>}
      <button className="lp-button lp-button-gold" disabled={locked||!available} onClick={()=>setConfirm(approval.plotRevision)}>{t('Approve Booking')}</button>
      <div className="ba-pair">
       <button className="lp-button lp-button-outline" disabled={locked} onClick={()=>decide('return')}>{t('Return for Correction')}</button>
       <button className="lp-button lp-button-outline ba-reject" disabled={locked} onClick={()=>decide('reject')}>{t('Reject Booking')}</button>
      </div>
      {confirm!==null&&<RequestDialog title={t('Approve Booking')} className="ba ba-dialog" closeLabel={t('Close')} onClose={()=>setConfirm(null)}>
       <p>{t('Approval will book {plot} for {customer}.',{plot:target,customer})}</p>
       <strong>{entry.reference} · {t('Revision')} {entry.revision}</strong>
       {confirm!==approval.plotRevision&&<p role="alert">{t('This request changed. Refresh and review the latest revision.')}</p>}
       <footer><button className="lp-button lp-button-outline" onClick={()=>setConfirm(null)}>{t('Cancel')}</button>
        <button className="lp-button lp-button-gold" disabled={locked||!available||confirm!==approval.plotRevision} onClick={()=>decide('approve')}>{t('Approve Booking')}</button></footer>
      </RequestDialog>}
     </>}
    </section>}
    <BookingFeedback operation={operation} refresh={refresh}/>
    {(!pending||entry.revision>1)&&<section className="ba-card"><BookingHistory sales={sales}/></section>}
   </div>
  </div>
  {confirmed&&approval.nearby&&<section className="ba-card ba-availability">
   <h2>{t('Plot availability')}</h2>
   <p>{t('The public plot list shows the booking status and keeps customer details private.')}</p>
   <div>{approval.nearby.map(p=><article key={p.id} data-selected={p.selected} data-available={p.status==='Available'}>
    <strong><Icon name={p.selected?'lock':'pin'}/>{t('Plot {plotNumber}',{plotNumber:p.number})}</strong>
    <small>{entry.venture}</small><b>{t(p.status)}</b>
   </article>)}</div>
  </section>}
 </>;
}
