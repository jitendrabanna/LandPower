import {Fragment,useEffect,useRef,useState} from 'react';
import {Icon} from '../components/Icon.tsx';
import {usePublicText} from '../components/usePublicText.ts';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {REQUEST_FILE_LIMIT} from '../domain/requestWorkspace.ts';
import {SALES_DOCUMENT_TYPES,SALES_DOCUMENT_NAMES,SALES_DOCUMENT_REMARKS_LIMIT,SALES_FILE_TYPES,salesExtension,salesFilename} from '../domain/salesDocuments.ts';
import type {SalesDocumentVersion,SalesUploadType} from '../domain/salesDocuments.ts';
import type {SalesWorkflowDetail} from '../domain/salesWorkspace.ts';
import type {Session} from './api.ts';
import {useRequestAction} from './useRequestAction.ts';
import {RequestDialog} from './RequestDialog.tsx';
import {SalesDocumentPreview,documentSize} from './RequestDocumentViewer.tsx';
import {InternalBadge} from './SalesResponse.tsx';
import {salesTimestamp} from './salesDates.ts';
import '../sales-documents.css';

const errors:Record<string,string>={
 document_type:'Choose a PDF, JPEG or PNG document.',document_size:'Choose a document no larger than 10 MiB.',
 document_invalid:'The document could not be read. Choose it again.',document_exists:'This document already exists. Choose Replace.',
 sales_stale:'The document changed. Refresh before continuing.',sales_closed:'This enquiry is no longer editable.',
};
type Props={sales:SalesWorkflowDetail;session:Session;disabled:boolean;onSaved:()=>void};
type Version=SalesDocumentVersion;
export function SalesDocuments({sales,session,disabled,onSaved}:Props){
 const t=usePublicText(),[locale]=useHeaderLocale();
 const {reference,documents}=sales,current=documents.filter(v=>v.current),removed=documents.filter(v=>v.removed);
 const editable=sales.canChange&&['New','In progress'].includes(sales.summary.progress);
 const [type,setType]=useState<SalesUploadType|''>(''),[file,setFile]=useState<File|null>(null),[remarks,setRemarks]=useState('');
 const [replacement,setReplacement]=useState<Version|null>(null),[removal,setRemoval]=useState<Version|null>(null);
 const [history,setHistory]=useState(''),[preview,setPreview]=useState<Version|null>(null);
 const [error,setError]=useState(''),[reading,setReading]=useState(false),[feedback,setFeedback]=useState(false);
 const chooser=useRef<HTMLInputElement>(null),locked=useRef(false),live=useRef(true);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 const reset=()=>{setFile(null);setType('');setRemarks('');setReplacement(null);setFeedback(false);setError('');};
 const action=useRequestAction<'upload'|'replace'|'remove'>(session,reference,()=>{
  if(!removal)reset();
  setRemoval(null);setHistory('');setFeedback(true);onSaved();
 },'sales-documents');
 const {state}=action,busy=disabled||reading||action.busy;
 const existing=type!=='supporting'?current.find(v=>v.type===type):undefined;
 const extension=file&&salesExtension(file.name);
 const sequence=replacement?.sequence??(type==='supporting'?documents.reduce((max,d)=>Math.max(max,d.sequence),0)+1:0);
 const proposed=type&&extension?salesFilename({type,sequence,extension}):'';
 const stale=replacement&&!current.some(v=>v.id===replacement.id);
 const ready=proposed&&!busy&&!stale&&(!existing||replacement);
 function choose(files:FileList|null){
  if(locked.current||action.busy||!files?.length)return;
  setFeedback(false);setFile(null);
  const next=files[0],ext=salesExtension(next.name);
  if(files.length!==1)return setError('Choose one file at a time.');
  if(!ext||next.type&&next.type!==SALES_FILE_TYPES[ext])return setError(errors.document_type);
  if(!next.size)return setError(errors.document_invalid);
  if(next.size>REQUEST_FILE_LIMIT)return setError(errors.document_size);
  setError('');setFile(next);
 }
 function replace(v:Version){
  if(v.type==='receipt')return;
  if(v.type!==type||replacement&&v.id!==replacement.id)reset();
  setType(v.type);setReplacement(v);setFeedback(false);setHistory('');
  chooser.current?.focus();
 }
 async function upload(){
  if(!ready||!extension||!file||locked.current)return;
  locked.current=true;setReading(true);setFeedback(true);setError('');
  try{
   const bytes=new Uint8Array(await file.arrayBuffer());
   if(!live.current)return;
   let binary='';
   for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
   await action.send(replacement?'replace':'upload',{type,remarks,filename:'upload.'+extension,
    mime:SALES_FILE_TYPES[extension],base64:btoa(binary),
    ...(replacement?{documentId:replacement.documentId,versionId:replacement.id}:{})});
  }catch{setError(errors.document_invalid);}
  finally{locked.current=false;if(live.current)setReading(false);}
 }
 const outcome=feedback&&state.result?.filename;
 const status=<>
  {(reading||state.phase==='pending')&&<p role="status">{t(removal?'Saving…':'Uploading document…')}</p>}
  {action.recovery?<button className="lp-button lp-button-outline" onClick={()=>void action.recover()}>{t('Recover previous change')}</button>:
   state.phase==='uncertain'?<p role="alert">{t('The save could not be confirmed.')} <button onClick={()=>void action.retry()}>{t('Retry original change')}</button></p>:
   feedback&&state.phase==='rejected'&&<p role="alert">{t(errors[state.error]??'Could not save. Please retry.')}</p>}
  {action.recoveryFailed&&<p role="alert">{t('Could not save. Please retry.')}</p>}
 </>;
 function versions(id:string){
  return documents.filter(v=>v.documentId===id).reverse().map(v=><div key={v.id} className="sd-version">
   <button type="button" onClick={()=>setPreview(v)}>{salesFilename(v)} · {t('Version {number}',{number:v.number})}</button>
   <small>{v.uploadedBy} · {salesTimestamp(v.createdAt,locale)}</small>
   {v.remarks&&<p>{t('Remarks')} · {v.remarks}</p>}
  </div>);
 }
 return <section className="sd-documents">
  {editable&&<>
   <div className="sd-heading"><h2>{t(replacement?'Replace document':'Upload document')}</h2><InternalBadge/></div>
   <p>{t('Upload a file collected from the customer. Nothing is shared automatically.')}</p>
   <div className="sd-fields">
    <div><label>{t('Document type')}
     <select required value={type} disabled={busy||!!replacement} onChange={e=>{setType(e.target.value as SalesUploadType|'');setFeedback(false);}}>
      <option value="">{t('Select document type')}</option>
      {SALES_DOCUMENT_TYPES.map(k=><option key={k} value={k}>{t(SALES_DOCUMENT_NAMES[k])}</option>)}
     </select></label>
     {existing&&!replacement&&<div className="sd-existing">{salesFilename(existing)} <button disabled={busy} onClick={()=>replace(existing)}>{t('Replace')}</button></div>}
     {replacement&&<div className="sd-existing">{salesFilename(replacement)} <button disabled={busy} onClick={reset}>{t('Cancel')}</button></div>}
     {proposed&&<small>{t('Proposed filename')}<strong className="sd-proposed">{proposed}</strong></small>}
    </div>
    <div><label>{t('Select file')}
     <span className="sd-picker" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy)choose(e.dataTransfer.files);}}>
      <Icon name={file?'receipt':'upload'}/><span>{file?.name??t('Browse files')}</span>
      {file&&<b>{t('Change')}</b>}
      <input ref={chooser} aria-label={t('Select file')} type="file" accept=".pdf,.jpg,.jpeg,.png" required disabled={busy}
       onChange={e=>{choose(e.target.files);e.target.value='';}}/>
     </span></label>
     {file&&<small>{extension?.toUpperCase()} · {documentSize(file.size)}</small>}
     <small>{t('PDF, JPG, JPEG or PNG · up to {limit} MiB',{limit:REQUEST_FILE_LIMIT/1048576})}</small>
    </div>
   </div>
   <div className="sd-submit">
    <label>{t('Remarks (optional)')}<input value={remarks} disabled={busy} maxLength={SALES_DOCUMENT_REMARKS_LIMIT}
     onChange={e=>{setRemarks(e.target.value);setFeedback(false);}}/></label>
    <button className="lp-button lp-button-gold" type="button" onClick={()=>void upload()} disabled={!ready}>
     <Icon name="upload"/>{t(replacement?'Replace document':'Upload document')}
    </button>
   </div>
   {(error||stale)&&<p role="alert">{t(stale?errors.sales_stale:error)}</p>}
  </>}
  {!removal&&status}
  {outcome&&<p role="status" className="sd-success"><Icon name="checkCircle"/>{t(state.result?.removed?'Document removed':'Document saved')} · {outcome}</p>}
  <h3>{t('Uploaded documents')} <span>{current.length}</span></h3>
  {!current.length?<p>{t('No documents uploaded yet.')}</p>:
   <table><thead><tr>{['Document name','Uploaded by','Uploaded on (IST)','Actions'].map(key=><th key={key}>{t(key)}</th>)}</tr></thead>
    <tbody>{current.map(v=>{
     const name=salesFilename(v),[day,time]=salesTimestamp(v.createdAt,locale).split(' · ');
     return <Fragment key={v.id}><tr>
      <td><button type="button" className="sd-name" onClick={()=>setPreview(v)}>
       <Icon name={v.extension==='pdf'?'receipt':'image'} className={v.extension==='pdf'?'sd-pdf':''}/>{name}
      </button></td>
      <td>{v.uploadedBy}</td><td><time dateTime={v.createdAt}>{day}<small>{time}</small></time></td>
      <td><div className="sd-actions">
       <button type="button" onClick={()=>setPreview(v)}><Icon name="eye"/>{t('Preview')}</button>
       <details onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus();}}}
        onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false;}}>
        <summary aria-label={t('Actions')+' · '+name}>•••</summary>
        <div onClick={e=>{e.currentTarget.closest('details')!.open=false;}}>
         {editable&&v.type!=='receipt'&&<button disabled={busy} onClick={()=>replace(v)}>{t('Replace')}</button>}
         <button onClick={()=>setHistory(history===v.documentId?'':v.documentId)}>{t('Version history')}</button>
         {editable&&v.type==='supporting'&&<button disabled={busy} onClick={()=>{setFeedback(false);setRemoval(v);}}>{t('Remove')}</button>}
        </div>
       </details>
      </div>
      </td></tr>
      {history===v.documentId&&<tr><td colSpan={4}><div className="sd-history"><strong>{t('Version history')}</strong>{versions(v.documentId)}</div></td></tr>}</Fragment>;
    })}</tbody>
   </table>}
  {removed.length>0&&<details className="sd-removed"><summary>{t('Removed documents')}</summary>
   {removed.map(v=><div key={v.id}>{versions(v.documentId)}</div>)}
  </details>}
  {preview&&<SalesDocumentPreview sales={sales} version={preview} onClose={()=>setPreview(null)}/>}
  {removal&&<RequestDialog className="sd-remove" title={t('Remove document')} onClose={()=>{if(!action.busy)setRemoval(null);}} closeLabel={t('Close')}>
   <p>{t('Remove {filename} from the list? Its history will be retained.',{filename:salesFilename(removal)})}</p>
   {status}
   <footer><button className="lp-button lp-button-outline" disabled={action.busy} onClick={()=>setRemoval(null)}>{t('Cancel')}</button>
    <button className="lp-button lp-button-gold" disabled={busy} onClick={()=>{setFeedback(true);void action.send('remove',{type:removal.type,versionId:removal.id,documentId:removal.documentId});}}>{t('Remove')}</button></footer>
  </RequestDialog>}
 </section>;
}
