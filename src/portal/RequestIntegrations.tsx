import {SalesDocumentPreview} from './RequestDocumentViewer.tsx';
import {salesFilename} from '../domain/salesDocuments.ts';
import type {SalesDocumentVersion} from '../domain/salesDocuments.ts';
import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import {api,HttpError} from './api.ts';
import type {Session} from './api.ts';
import {useRequestAction} from './useRequestAction.ts';
import {usePublicText} from '../components/usePublicText.ts';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {BANK_AUTHORISATION_TEXT,OUTBOUND_STATUS,OUTBOUND_REASONS,MANUAL_BANK_OUTCOMES} from '../domain/requestIntegrations.ts';
import type {IntegrationAction,IntegrationDetail,IntegrationActivity,OutboundSummary} from '../domain/requestIntegrations.ts';
import {DOCUMENT_TYPES} from '../domain/requestWorkspace.ts';
import type {RequestDocumentVersion,DocumentType} from '../domain/requestWorkspace.ts';
import type {SalesWorkflowDetail} from '../domain/salesWorkspace.ts';
import type {HeaderLocale} from '../domain/headerLocale.ts';
import '../request-integrations.css';
const Viewer=lazy(()=>import('./RequestDocumentViewer.tsx').then(m=>({default:m.RequestDocumentViewer})));
const when=(v:string,l:HeaderLocale)=>new Intl.DateTimeFormat({en:'en-IN',te:'te-IN',hi:'hi-IN',or:'or-IN'}[l],{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(v))+' IST';
const errors:Record<string,string>={integration_stale:'This request or its sharing details changed. Refresh before continuing.',integration_scope:'Save a current selection before authorising sharing.',integration_authority:'Current customer authorisation is required.',integration_configuration:'The provider connection is not configured.',integration_pending:'Review the existing operation before another submission.',integration_contact:'The saved mobile changed or is not verified. Contact the customer through the agreed channel.',integration_language:'An approved language template is unavailable',integration_evidence:'Choose a current reviewed bank evidence record.',integration_limit:'Please wait before requesting another notification.',integration_identity:'Recover the original operation before another save.'};
export function useIntegration(session:Session,reference:string,onRevoked:()=>void,refreshKey=0,enabled=true){
 const [data,setData]=useState<IntegrationDetail|null>(null),[revision,setRevision]=useState(0),[failed,setFailed]=useState(false),[loading,setLoading]=useState(true);
 const [denied,setDenied]=useState(false);
 const refresh=()=>setRevision(n=>n+1);const operation=useRequestAction<IntegrationAction>(session,reference,refresh,'request-integrations');
 useEffect(()=>{if(!enabled||denied)return;let live=true;setLoading(true);setFailed(false);void api<IntegrationDetail>('/request-integrations/detail?reference='+encodeURIComponent(reference)).then(r=>{if(live)setData(r);}).catch(e=>{if(live){setFailed(true);setData(null);setDenied(e instanceof HttpError&&e.status===403);if(e instanceof HttpError&&e.status===401)onRevoked();}}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[session.id,session.accessRevision,reference,revision,refreshKey,onRevoked,enabled,denied]);
 useEffect(()=>{const clear=()=>setData(null);window.addEventListener('land-power-auth-epoch',clear);return()=>window.removeEventListener('land-power-auth-epoch',clear);},[]);
 return {data,revision,refresh,operation,failed,loading,denied};
}
function Feedback({operation}:{operation:Pick<ReturnType<typeof useRequestAction<string>>,'state'|'recovery'|'recoveryFailed'|'retry'|'recover'>}){const t=usePublicText();return <div aria-live="polite">{operation.state.phase==='pending'&&<p role="status">{t('Saving your change…')}</p>}{operation.state.phase==='saved'&&<p role="status">{t('Your change has been saved.')}</p>}{operation.state.phase==='rejected'&&<p role="alert">{t(errors[operation.state.error]??'The change could not be saved. Refresh and try again.')}</p>}{operation.state.phase==='uncertain'&&<p role="alert">{t('The outcome is not yet confirmed. Retry the original change.')} <button onClick={()=>void operation.retry()}>{t('Retry original change')}</button></p>}{operation.recovery&&<button onClick={()=>void operation.recover()}>{t('Recover previous change')}</button>}{operation.recoveryFailed&&<p>{t('Recovery could not finish. Please retry.')}</p>}</div>;}
function Status({item}:{item:OutboundSummary}){const t=usePublicText(),[locale]=useHeaderLocale();return <article className="ri-status"><span className="rw-pill">{t(OUTBOUND_STATUS[item.status])}</span>{item.testOnly&&<strong>{t('Local test only')}</strong>}<small>{when(item.updatedAt,locale)}{item.recipient?' · '+item.recipient:''}</small>{item.reason&&<p>{t(OUTBOUND_REASONS[item.reason])}</p>}{item.bankReference&&<p>{t('Bank reference')}: {item.bankReference}</p>}</article>;}
function History({reference,kind}:{reference:string;kind:'sms'|'bank'}){const t=usePublicText(),[locale]=useHeaderLocale(),[expanded,setExpanded]=useState(false),[data,setData]=useState<IntegrationActivity|null>(null),[before,setBefore]=useState<number|null>(null),[error,setError]=useState(false),[reload,setReload]=useState(0);useEffect(()=>{if(!expanded)return;let live=true;setError(false);void api<IntegrationActivity>('/request-integrations/history?'+new URLSearchParams({reference,kind,...(before?{before:String(before)}:{})})).then(r=>{if(live)setData(old=>before?{...r,items:[...new Map([...(old?.items??[]),...r.items].map(i=>[i.id,i])).values()]}:r);}).catch(()=>{if(live)setError(true);});return()=>{live=false;};},[expanded,reference,kind,before,reload]);return <details className="ri-history" onToggle={e=>setExpanded(e.currentTarget.open)}><summary>{t(kind==='sms'?'SMS history':'Bank history')}</summary>{error&&<p>{t('Records could not load. Please retry.')} <button onClick={()=>setReload(n=>n+1)}>{t('Retry')}</button></p>}{data?.items.map(i=><p key={i.id}><strong>{t(i.label)}</strong><br/>{t(i.source)}{i.actor?' · '+i.actor:''} · {when(i.occurredAt,locale)}</p>)}{data?.next&&<button onClick={()=>setBefore(data.next)}>{t('Load earlier')}</button>}</details>;}
export function RequestIntegrations({session,reference,onRevoked,summary=false,smsOnly=false}:{session:Session;reference:string;onRevoked:()=>void;summary?:boolean;smsOnly?:boolean}){
 const integration=useIntegration(session,reference,onRevoked);
 return <IntegrationView reference={reference} integration={integration} summary={summary} smsOnly={smsOnly}/>;
}

type Integration=ReturnType<typeof useIntegration>;
export function IntegrationView({reference,integration,summary=false,smsOnly=false,refreshKey=0}:{
 reference:string;integration:Integration;summary?:boolean;smsOnly?:boolean;refreshKey?:number;
}){
 const t=usePublicText(),[locale]=useHeaderLocale(),{data,revision,refresh,operation,failed,loading}=integration,[preview,setPreview]=useState<{type:DocumentType;version:RequestDocumentVersion}|null>(null);
 if(integration.denied)return <p role="alert">{t('You do not have access to these enquiry details.')}</p>;
 if(!data)return <section className="rw-card ri-card"><p role={failed?'alert':'status'}>{t(failed?'Integration status could not load.':'Loading request status…')}</p>{failed&&<button onClick={refresh}>{t('Retry')}</button>}</section>;
 const bank=data.bank,send=(action:IntegrationAction,values:Record<string,unknown>)=>operation.send(action,{...values,expectedRevision:data.revision});
 const bankCard=bank&&!smsOnly&&<section className="rw-card ri-card"><h2>{t('Bank assistance')}</h2><strong>{bank.name}</strong><p>{t('Customer authorisation')}: {t(bank.authorisation?.state??'Not recorded')}</p>{bank.submissions[0]?<Status item={bank.submissions[0]}/>:<p className="rw-pill">{t('Website submission')}: {t('Not submitted')}</p>}<p>{t('Details to share')}: {t('Customer contact details')} · {t('Venture and plot details')}</p><div className="ri-documents">{bank.documents.filter(d=>d.current&&bank.selectedVersions.includes(d.current.id)).map(d=><div key={d.id}><span>{t(DOCUMENT_TYPES[d.type])} · {t('Version {number}',{number:d.current!.number})}</span>{d.current!.preview?<button className="lp-button lp-button-outline" onClick={()=>setPreview({type:d.type,version:d.current!})}>{t('View copy')}</button>:<small>{t('Document received. Preview unavailable.')}</small>}</div>)}</div>{!bank.selectedVersions.length&&<p>{t('No source documents selected.')}</p>}{bank.authorisation&&<details><summary>{t('View authorisation')}</summary><p>{when(bank.authorisation.at,locale)}</p><p>{t(BANK_AUTHORISATION_TEXT,{bank:bank.authorisation.bankName})}</p>{bank.authorisation.versions.map(v=><p key={v.id}>{t(DOCUMENT_TYPES[v.type])} · {t('Version {number}',{number:v.number})}</p>)}</details>}{bank.canAuthorise&&<div className="ri-consent"><p>{t(BANK_AUTHORISATION_TEXT,{bank:bank.name})}</p><button className="lp-button lp-button-gold" disabled={operation.busy||loading} onClick={()=>void send('authorise',{scope:bank.scope})}>{t('Authorise sharing with {bank}',{bank:bank.name})}</button></div>}{bank.canRevoke&&<details><summary>{t('Stop future sharing')}</summary><p>{t('Revocation stops unsent work. It cannot retract information already transmitted; contact our team about bank withdrawal.')}</p><button className="lp-button lp-button-outline" disabled={operation.busy||loading} onClick={()=>void send('revoke',{grantId:bank.authorisation!.id})}>{t('Revoke authorisation')}</button></details>}{!bank.preparationCurrent&&<p>{t('Our Sales team is preparing the selection for your review.')}</p>}{bank.manual.map(m=><p key={m.id}>{t(MANUAL_BANK_OUTCOMES[m.outcome])} · {when(m.at,locale)}</p>)}<History key={'bank'+revision} reference={reference} kind="bank"/></section>;
 return <div className={'ri-area '+(summary?'ri-summary':'')} aria-busy={loading}><section className="rw-card ri-card">{failed&&<p role="alert">{t('Integration status could not load.')}</p>}<header><h2>{t('Reference SMS')}</h2><button className="text-button" disabled={loading||operation.busy} onClick={refresh}>{t('Refresh')}</button></header>{!data.sms.length?<p>{t('No reference SMS has been sent.')}</p>:data.sms.slice(0,summary?1:3).map(item=><div key={item.id}><Status item={item}/>{item.canRelease&&<button className="lp-button lp-button-outline" disabled={operation.busy||loading} onClick={()=>void send('release-sms',{notificationId:item.id})}>{t('Release held SMS')}</button>}{item.canResend&&<button className="lp-button lp-button-outline" disabled={operation.busy||loading} onClick={()=>void send('resend-sms',{notificationId:item.id})}>{t('Send reference again')}</button>}</div>)}<p className="rw-note">{t('Your reference remains available. You do not need to submit another request.')}</p><History key={'sms'+(revision+refreshKey)} reference={reference} kind="sms"/></section>
 {bankCard}
 <Feedback operation={operation}/>{preview&&<Suspense fallback={<p>{t('Loading preview…')}</p>}><Viewer reference={reference} type={preview.type} version={preview.version} onClose={()=>setPreview(null)}/></Suspense>}</div>;
}

interface BankProps {
 sales:SalesWorkflowDetail; integration:Integration; plotNumber:string; disabled:boolean;
 prepare:(versions:string[])=>void; requestAuthorisation:()=>void;
}

export function BankAssistance(props:BankProps){
 const t=usePublicText(),{data,failed,refresh}=props.integration;
 if(props.integration.denied)return <p role="alert">{t('You do not have access to these enquiry details.')}</p>;
 if(!data||failed)return <section className="ri-bank">
  <p role={failed?'alert':'status'}>{t(failed?'Integration status could not load.':'Loading request status…')}</p>
  {failed&&<button onClick={refresh}>{t('Retry')}</button>}
 </section>;
 return <BankDetails key={data.revision} {...props} data={data}/>;
}

function BankDetails({sales,integration,plotNumber,disabled,prepare,requestAuthorisation,data}:BankProps & {data:IntegrationDetail}){
 const t=usePublicText(),[locale]=useHeaderLocale();
 const {operation,loading,revision}=integration,{bank}=data,{reference,summary}=sales;
 const documents=sales.documents.filter(d=>d.current);
 const saved=sales.bank?.versions??[];
 const [chosen,setSelection]=useState<string[]>(()=>saved.filter(v=>v.current).map(v=>v.id));
 const selection=chosen.filter(id=>documents.some(v=>v.id===id));
 const [preview,setPreview]=useState<SalesDocumentVersion|null>(null);
 const [confirm,setConfirm]=useState(false),[manual,setManual]=useState(false),[evidence,setEvidence]=useState('');
 const origin=useRef<HTMLButtonElement|null>(null);
 const busy=disabled||operation.busy||loading,open=['New','In progress'].includes(data.summary.progress);
 const changed=bank&&(selection.length!==bank.selectedVersions.length||selection.some(id=>!bank.selectedVersions.includes(id)));
 const submission=bank?.submissions[0];
 const send=(action:IntegrationAction,values:Record<string,unknown>)=>operation.send(action,{...values,expectedRevision:data.revision});
 return <section className="ri-bank" aria-busy={loading}>
  <h2>{t('Prepare bank request')}</h2>
  <dl className="ri-bank-facts">
   <div><dt>{t('Preferred bank')}</dt><dd>{bank?.name||summary.preferredBank?.name||t('No bank selected')}</dd></div>
   <div><dt>{t('Website submission')}</dt><dd><span className={submission?'rw-pill':'rw-pill ri-unsubmitted'}>{t(submission?OUTBOUND_STATUS[submission.status]:'Not submitted')}</span></dd></div>
   <div><dt>{t('Bank reference')}</dt><dd>{submission?.bankReference||t('Not yet assigned')}</dd></div>
  </dl>
  <dl className="ri-bank-facts">
   <div><dt>{t('Customer')}</dt><dd>{sales.contact.name}</dd></div>
   <div><dt>{t('Venture')}</dt><dd>{summary.venture.name}</dd></div>
   <div><dt>{t('Plot')}</dt><dd>{plotNumber}</dd></div>
  </dl>
  <h3>{t('Selected documents')}</h3>
  {saved.some(v=>!v.current)&&<p role="status">{t('The saved selection includes an earlier version. Review before saving.')}</p>}
  {documents.length?<fieldset disabled={busy||!sales.canPrepareBank||!open||!sales.bank} className="ri-documents" aria-label={t('Selected documents')}>
   {documents.map(d=><div key={d.id}>
    <label><input type="checkbox" checked={selection.includes(d.id)} disabled={selection.length>=4&&!selection.includes(d.id)}
     onChange={e=>setSelection(old=>e.target.checked?[...old,d.id]:old.filter(id=>id!==d.id))}/>
     {salesFilename(d)} · {t('Version {number}',{number:d.number})}</label>
    <button type="button" className="lp-button lp-button-outline" onClick={()=>setPreview(d)}>{t('View copy')}</button>
   </div>)}
  </fieldset>:<p>{t('No documents uploaded')}</p>}
  {selection.some(id=>documents.some(v=>v.id===id&&v.privateUpload))&&<p className="rw-note">{t('Staff uploads stay internal. This selection is for preparation only.')}</p>}
  {!bank&&sales.bank&&sales.canPrepareBank&&open&&<button className="lp-button lp-button-outline" disabled={busy} onClick={()=>prepare(selection)}>{t('Save preparation')}</button>}
  <p className="ri-authorisation"><strong>{t('Customer authorisation')}</strong> {t(bank?.authorisation?.state??'Not recorded')}</p>
  {bank&&<>
   {bank.authorisation&&<details><summary>{t('View authorisation')}</summary><p>{when(bank.authorisation.at,locale)} · {t('Loan assistance')}</p><p>{t(BANK_AUTHORISATION_TEXT,{bank:bank.authorisation.bankName})}</p>{bank.authorisation.versions.map(v=><p key={v.id}>{t(DOCUMENT_TYPES[v.type])} · {t('Version {number}',{number:v.number})}</p>)}</details>}
   <p className="rw-note">{t('Only the authorised details and document versions may be shared.')}</p>
   {bank.blocker&&<p className="rw-note">{t(bank.blocker)}</p>}
   {changed&&<p>{t('Save your selection before requesting authorisation or sending.')}</p>}
   <div className="sw-actions">
    {sales.canPrepareBank&&open&&<button className="lp-button lp-button-outline" disabled={busy} onClick={()=>prepare(selection)}>{t('Save preparation')}</button>}
    <button className="lp-button lp-button-gold" disabled={busy||!bank.canSend||!!changed} onClick={e=>{origin.current=e.currentTarget;setConfirm(true);}}>{t('Send to {bank}',{bank:bank.name})}</button>
    {sales.canChange&&open&&bank.authorisation?.state!=='Current'&&<button className="text-button" disabled={busy||!!changed||!bank.preparationCurrent} onClick={requestAuthorisation}>{t('Request customer authorisation')}</button>}
   </div>
   {confirm&&<div className="sw-form-panel" onKeyDown={e=>{if(e.key==='Escape'&&!busy){setConfirm(false);origin.current?.focus();}}}><h3>{t('Review bank submission')}</h3><p>{reference} · {bank.name}</p><p>{t('This sends the saved authorised selection. Bank acknowledgement is separate from a lending decision.')}</p><button className="lp-button lp-button-gold" disabled={busy||!bank.canSend||!!changed} onClick={()=>void send('send-bank',{scope:bank.scope})}>{t('Confirm send')}</button><button disabled={busy} onClick={()=>{setConfirm(false);origin.current?.focus();}}>{t('Cancel')}</button></div>}
   {bank.submissions.length>0&&<details><summary>{t('Website submission status')}</summary>{bank.submissions.map(item=><Status key={item.id} item={item}/>)}</details>}
   <section className="ri-manual">
    <button className="lp-button lp-button-outline" aria-expanded={manual} disabled={busy||!sales.canPrepareBank} onClick={e=>{origin.current=e.currentTarget;setManual(v=>!v);}}>{t('Record manual update')}</button>
    {manual&&<form onSubmit={e=>{e.preventDefault();if(evidence)void send('manual-bank',{evidenceId:evidence});}} onKeyDown={e=>{if(e.key==='Escape'&&!busy){setManual(false);origin.current?.focus();}}}><p className="rw-note">{t('Record a reviewed bank event under this reference. This does not change API delivery history.')}</p>
     <label>{t('Reviewed bank evidence')}<select required value={evidence} disabled={busy} onChange={e=>setEvidence(e.target.value)}><option value="">{t('Choose an evidence record')}</option>{bank.evidence.map(v=><option key={v.id} value={v.id}>{t(MANUAL_BANK_OUTCOMES[v.outcome])} · {when(v.at,locale)} · {t(v.channel)}</option>)}</select></label>
     {!bank.evidence.length&&<p>{t('No reviewed bank evidence is available. Use the authorised off-site review process first.')}</p>}
     <button className="lp-button lp-button-gold" disabled={busy||!evidence}>{t('Save manual update')}</button>
    </form>}
    {bank.manual.map(m=><p key={m.id}><strong>{t(MANUAL_BANK_OUTCOMES[m.outcome])}</strong><br/>{when(m.at,locale)} · {m.actor}{m.bankReference?' · '+m.bankReference:''}</p>)}
   </section>
  </>}
  <History key={revision} reference={reference} kind="bank"/>
  <Feedback operation={operation}/>
  {preview&&documents.some(v=>v.id===preview.id)&&<SalesDocumentPreview sales={sales} version={preview} onClose={()=>setPreview(null)}/>}
 </section>;
}
