import {Fragment,useEffect,useId,useRef,useState} from 'react';
import {Icon} from '../components/Icon.tsx';
import {usePublicText} from '../components/usePublicText.ts';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {REQUEST_FILE_LIMIT} from '../domain/requestWorkspace.ts';
import {SALES_DOCUMENT_TYPES,SALES_DOCUMENT_NAMES,SALES_DOCUMENT_REMARKS_LIMIT,salesDocumentRef,salesExtension,salesFilename} from '../domain/salesDocuments.ts';
import type {SalesDocumentVersion,SalesUploadType} from '../domain/salesDocuments.ts';
import type {SalesWorkflowDetail} from '../domain/salesWorkspace.ts';
import type {Session} from './api.ts';
import {useSalesDocuments} from './useSalesDocuments.ts';
import {validateSalesFile} from '../services/salesDocumentAction.ts';
import {RequestDialog} from './RequestDialog.tsx';
import {SalesDocumentPreview,documentSize} from './RequestDocumentViewer.tsx';
import {InternalBadge} from './SalesResponse.tsx';
import {salesTimestamp} from './salesDates.ts';
import '../sales-documents.css';
const errors:Record<string,string>={
 document_type:'Choose a PDF, JPEG or PNG document.',document_size:'Choose a document no larger than 10 MiB.',
 document_invalid:'The document could not be read. Choose it again.',document_exists:'This document already exists. Choose Replace.',
 sales_stale:'The document changed. Refresh before continuing.',sales_closed:'This enquiry is no longer editable.',
 document_access:'Document access is unavailable.',document_linked:'This document is linked to a request, booking or bank preparation.',
};
type Props={sales:SalesWorkflowDetail;session:Session;disabled:boolean;onSaved:()=>void;onActivity:()=>void};
type Version=SalesDocumentVersion;
export function SalesDocuments({sales,session,disabled,onSaved,onActivity}:Props){
 const t=usePublicText(),[locale]=useHeaderLocale(),hint=useId();
 const {reference,documents,canUploadDocuments:editable}=sales;
 const [type,setType]=useState<SalesUploadType|''>(''),[remarks,setRemarks]=useState('');
 const [replacement,setReplacement]=useState<Version|null>(null),[removal,setRemoval]=useState<Version|null>(null);
 const [history,setHistory]=useState(''),[preview,setPreview]=useState<Version|null>(null);
 const [error,setError]=useState(''),[success,setSuccess]=useState<{id:string;deleted:boolean;name?:string}|null>(null);
 const chooser=useRef<HTMLInputElement>(null),heading=useRef<HTMLHeadingElement>(null);
 const reset=()=>{setType('');setRemarks('');setReplacement(null);setSuccess(null);setError('');};
 const action=useSalesDocuments(session,reference,(result,job)=>{
  const deleted=job?.action==='remove'||!!result.removed;
  if(!deleted)reset();
  setRemoval(null);setHistory('');setError('');
  setSuccess({id:result.id,deleted,name:result.filename});
  onSaved();
 });
 const {job,state,busy}=action;
 const locked=disabled||!!job||busy||!!action.recovery;
 const current=documents.filter(v=>v.current&&!(success?.deleted&&success.id===v.id)).reverse();
 const existing=type!=='supporting'?current.find(v=>v.type===type):undefined;
 const stale=replacement&&!current.some(v=>v.id===replacement.id);
 const ready=!!type&&!locked&&!stale&&(!existing||!!replacement);
 const failed=state.phase==='uncertain'||state.phase==='rejected';
 const conflict=state.phase==='rejected'&&['sales_stale','document_access','document_linked','sales_closed','document_exists'].includes(state.error);
 const refresh=useRef(onSaved);refresh.current=onSaved;
 useEffect(()=>{
  if(conflict)refresh.current();
 },[conflict]);
 useEffect(()=>{
  if(success?.deleted)heading.current?.focus();
 },[success]);
 useEffect(()=>{
  if(preview&&!documents.some(v=>v.documentId===preview.documentId&&v.current))setPreview(null);
 },[documents,preview]);
 function choose(files:FileList|null){
  if(!ready||!type||!files?.length)return;
  const file=files[0],problem=files.length===1?validateSalesFile(file):'Choose one file at a time.';
  setSuccess(null);setError(problem);
  if(problem)return;
  action.start({action:replacement?'replace':'upload',operationId:crypto.randomUUID(),reference,language:locale,
   target:{type,...(replacement?{documentId:replacement.documentId,versionId:replacement.id}:{})},
   file,extension:salesExtension(file.name)!,remarks:remarks.trim()});
 }
 function replace(v:Version){
  if(v.type==='receipt'||locked)return;
  if(v.type!==type||replacement&&v.id!==replacement.id)reset();
  setType(v.type);setReplacement(v);setHistory('');setSuccess(null);setError('');
  requestAnimationFrame(()=>chooser.current?.focus());
 }
 function remove(v:Version){
  if(!v.canDelete||locked)return;
  action.start({action:'remove',operationId:crypto.randomUUID(),reference,language:locale,
   target:{type:'supporting',documentId:v.documentId,versionId:v.id}});
 }
 async function close(){
  if(busy)return;
  if(job&&!await action.discard())return;
  setRemoval(null);
 }
 const pendingName=job&&job.action!=='remove'?salesFilename({type:job.target.type,extension:job.extension,
  sequence:replacement?.sequence??(job.target.type==='supporting'?documents.reduce((max,d)=>Math.max(max,d.sequence),0)+1:0)}):'';
 const saved=success&&documents.find(v=>v.id===success.id);
 const feedback=action.failed?'The save could not be confirmed.':errors[state.error]??(state.phase==='uncertain'?'The save could not be confirmed.':'Could not save. Please retry.');
 const retry=failed&&!conflict&&!busy;
 const status=<>{busy&&<div className="sd-progress" role="status">
  <strong>{t(removal||action.recovery?'Saving…':'Uploading document…')} {pendingName}</strong>
  <progress aria-label={t('Saving…')}/>
 </div>}
 {action.recovery&&!busy&&<button type="button" className="lp-button lp-button-outline" onClick={()=>void action.discard()}>{t('Recover previous change')}</button>}
 {!busy&&(failed||action.failed)&&<div role="alert" className="sd-failure">
  <span>{t(feedback)} {pendingName}</span>
  {!removal&&job&&<>
   {retry&&<button type="button" disabled={disabled} onClick={action.retry}>{t('Retry')}</button>}
   <button type="button" onClick={()=>void action.discard()}>{t('Discard')}</button>
  </>}
 </div>}</>;
 function versions(id:string){
  return documents.filter(v=>v.documentId===id).reverse().map(v=><div key={v.id} className="sd-version">
   <button type="button" onClick={()=>setPreview(v)}>{salesFilename(v)} · {t('Version {number}',{number:v.number})}</button>
   <small>{v.uploadedBy} · {salesTimestamp(v.createdAt,locale)}</small>
   {v.remarks&&<p>{t('Remarks')} · {v.remarks}</p>}
  </div>);
 }
 return <section className="sd-documents">
  {editable&&<>
   <div className="sd-heading"><h2>{t(replacement?'Replace document':'Add a document')}</h2><InternalBadge/></div>
   <p>{t('Choose a document type and add any remarks before selecting a file. Nothing is shared automatically.')}</p>
   <div className="sd-fields">
    <div><label>{t('Document type')}
     <select required value={type} disabled={locked||!!replacement} onChange={e=>{setType(e.target.value as SalesUploadType|'');setSuccess(null);setError('');}}>
      <option value="">{t('Select document type')}</option>
      {SALES_DOCUMENT_TYPES.map(k=><option key={k} value={k}>{t(SALES_DOCUMENT_NAMES[k])}</option>)}
     </select></label>
     {existing&&!replacement&&<div className="sd-existing">{salesFilename(existing)} <button disabled={locked} onClick={()=>replace(existing)}>{t('Replace')}</button></div>}
     {replacement&&<div className="sd-existing">{salesFilename(replacement)} <button disabled={locked} onClick={reset}>{t('Cancel')}</button></div>}
    </div>
    <label>{t('Remarks (optional)')}<input value={remarks} disabled={locked} maxLength={SALES_DOCUMENT_REMARKS_LIMIT}
     placeholder={t('Add a short internal note')} onChange={e=>{setRemarks(e.target.value);setSuccess(null);}}/></label>
   </div>
   <label className="sd-picker" aria-disabled={!ready} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();choose(e.dataTransfer.files);}}>
    <Icon name="upload"/><span><strong>{t('Browse files')}</strong>
     <small>{t('PDF, JPG, JPEG or PNG · up to {limit} MiB',{limit:REQUEST_FILE_LIMIT/1048576})}</small>
    </span>
    <b id={hint}>{t(!type?'Select a document type first':existing&&!replacement?errors.document_exists:job&&job.action!=='remove'?'File selected':'Uploads on selection')}</b>
    <input aria-label={t('Browse files')} aria-describedby={hint} ref={chooser} type="file" accept=".pdf,.jpg,.jpeg,.png" disabled={!ready}
     onChange={e=>{choose(e.currentTarget.files);e.currentTarget.value='';}}/>
   </label>
   {(error||stale)&&<p role="alert">{t(stale?errors.sales_stale:error)}</p>}
  </>}
  {!removal&&status}
  {success&&<div role="status" className="sd-success"><Icon name="checkCircle"/>
   <span>{t(success.deleted||saved?.removed?'Document deleted':'Document saved')}{success.name||saved?' · '+(success.name??salesFilename(saved!)):''}</span>
   <button type="button" onClick={onActivity}>{t('View Activity')}</button></div>}
  {sales.canViewDocuments?<>
  <h3 tabIndex={-1} ref={heading}>{t('Uploaded documents')} <span>{current.length}</span></h3>
  {!current.length?<p>{t('No documents uploaded yet.')}</p>:
   <table><thead><tr>{['Document name','Uploaded by','Uploaded on (IST)','Actions'].map(key=><th key={key}>{t(key)}</th>)}</tr></thead>
    <tbody>{current.map(v=>{
     const name=salesFilename(v),[day,time]=salesTimestamp(v.createdAt,locale).split(' · ');
     return <Fragment key={v.id}><tr>
      <td><button type="button" className="sd-name" onClick={()=>setPreview(v)}>
       <Icon name={v.extension==='pdf'?'receipt':'image'} className={v.extension==='pdf'?'sd-pdf':''}/>
       <span>{name}<small>{t(SALES_DOCUMENT_NAMES[v.type])}{v.size?' · '+documentSize(v.size):''}</small></span>
      </button></td>
      <td><span className="sd-mobile">{t('Uploaded by')}</span>{v.uploadedBy}</td>
      <td><span className="sd-mobile">{t('Uploaded on (IST)')}</span><time dateTime={v.createdAt}>{day}<small>{time}</small></time></td>
      <td><div className="sd-file-actions">
       <button type="button" aria-label={t('Preview')+' · '+name} onClick={()=>setPreview(v)}><Icon name="eye"/>{t('Preview')}</button>
       <details onToggle={e=>{
         const el=e.currentTarget;
         if(el.open){
          const top=el.getBoundingClientRect().top;
          el.classList.toggle('sd-below',top<el.lastElementChild!.clientHeight+90);
         }
        }} onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus();}}}
        onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false;}}>
        <summary aria-label={t('Actions')+' · '+name+' · '+salesDocumentRef(v.documentId)}>•••</summary>
        <div onClick={e=>{
         const menu=e.currentTarget.closest('details')!;
         menu.open=false;menu.querySelector('summary')?.focus();
        }}>
         {editable&&v.type!=='receipt'&&<button disabled={locked} onClick={()=>replace(v)}>{t('Replace')}</button>}
         <button onClick={()=>setHistory(history===v.documentId?'':v.documentId)}>{t('Version history')}</button>
         {editable&&v.canDelete&&<button className="sd-delete" disabled={locked} onClick={()=>{setError('');setRemoval(v);}}><Icon name="trash"/>{t('Delete Document')}</button>}
        </div>
       </details>
      </div></td></tr>
      {history===v.documentId&&<tr><td colSpan={4}><div className="sd-history"><strong>{t('Version history')}</strong>{versions(v.documentId)}</div></td></tr>}</Fragment>;
    })}</tbody>
   </table>}
  </>:<p>{t('Document access is unavailable.')}</p>}
  {preview&&current.some(v=>v.documentId===preview.documentId)&&<SalesDocumentPreview sales={sales} version={preview} onClose={()=>setPreview(null)}/>}
  {removal&&<RequestDialog className="sd-remove" title={t('Delete document?')} onClose={()=>void close()} closeLabel={t('Close')} initialFocus=".sd-cancel">
   <div className="sd-identify"><strong>{salesFilename(removal)}</strong>
    <small>{t(SALES_DOCUMENT_NAMES[removal.type])} · <span title={removal.documentId}>{salesDocumentRef(removal.documentId)}</span> · {reference}</small></div>
   <p>{t('This file will be removed from the enquiry. The deletion will remain in Activity.')}</p>
   {status}
   <footer><button type="button" className="lp-button lp-button-outline sd-cancel" disabled={busy} onClick={()=>void close()}>{t('Cancel')}</button>
    {!conflict&&<button type="button" className="lp-button lp-button-outline sd-confirm-delete" disabled={busy||disabled} onClick={()=>retry?action.retry():remove(removal)}><Icon name="trash"/>{t(retry?'Retry':'Delete Document')}</button>}</footer>
  </RequestDialog>}
 </section>;
}
