import type {SalesDocumentVersion} from '../domain/salesDocuments.ts';
import {salesFilename} from '../domain/salesDocuments.ts';
import type {SalesWorkflowDetail} from '../domain/salesWorkspace.ts';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {salesTimestamp} from './salesDates.ts';
import {InternalBadge} from './SalesResponse.tsx';
import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import {apiBytes} from './api.ts';
import type {RequestDocumentVersion,DocumentType} from '../domain/requestWorkspace.ts';
import {DOCUMENT_TYPES} from '../domain/requestWorkspace.ts';
import {usePublicText} from '../components/usePublicText.ts';
import {RequestDialog} from './RequestDialog.tsx';
const Pdf=lazy(()=>import('./RequestPdf.tsx').then(m=>({default:m.RequestPdf})));

export function documentSize(size:number){
 return size>=1048576?(size/1048576).toFixed(1)+' MB':Math.ceil(size/1024)+' KB';
}

function usePrivatePreview(path:string|null){
 const [blob,setBlob]=useState<Blob|null>(null),[url,setUrl]=useState(''),[error,setError]=useState(false),[reload,setReload]=useState(0);
 useEffect(()=>{
  let active=true,object='';
  const abort=new AbortController();
  setBlob(null);setUrl('');setError(false);
  if(path)void apiBytes(path,abort.signal).then(b=>{
   if(!active)return;
   object=URL.createObjectURL(b);setUrl(object);setBlob(b);
  }).catch(()=>{if(active)setError(true);});
  const clear=()=>{active=false;abort.abort();if(object)URL.revokeObjectURL(object);setBlob(null);setUrl('');};
  window.addEventListener('land-power-auth-epoch',clear);
  return()=>{clear();window.removeEventListener('land-power-auth-epoch',clear);};
 },[path,reload]);
 return {blob,url,error,setError,setReload};
}

export function SalesDocumentPreview({sales,version,onClose}:{sales:SalesWorkflowDetail;version:SalesDocumentVersion;onClose:()=>void}){
 const t=usePublicText(),[locale]=useHeaderLocale(),[page,setPage]=useState(1),[zoom,setZoom]=useState(1);
 const {reference,summary,contact}=sales,name=salesFilename(version);
 const path='/sales-workspace/preview?'+new URLSearchParams({reference,document:version.documentId,version:version.id});
 const {blob,url,error,setError,setReload}=usePrivatePreview(path);
 const stage=useRef<HTMLDivElement>(null);
 const fit=()=>{setZoom(1);stage.current?.scrollTo(0,0);};
 return <RequestDialog title={name} className="sd-preview" onClose={onClose}>
  <p>{reference} · {contact.name} · {summary.venture.name}{summary.plot.number?' · '+t('Plot {plotNumber}',{plotNumber:summary.plot.number}):''}</p>
  <div className="rw-preview-toolbar">
   {blob?.type==='application/pdf'&&<div>
    <button disabled={page===1} onClick={()=>setPage(n=>n-1)} aria-label={t('Previous page')}>‹</button>
    <span aria-live="polite">{t('Page {page} of {pages}',{page,pages:version.pages})}</span>
    <button disabled={page>=version.pages} onClick={()=>setPage(n=>n+1)} aria-label={t('Next page')}>›</button>
   </div>}
   <div>
    <button disabled={!blob||zoom<=.5} onClick={()=>setZoom(n=>n-.25)} aria-label={t('Zoom out')}>−</button>
    <span>{Math.round(zoom*100)}%</span>
    <button disabled={!blob||zoom>=2} onClick={()=>setZoom(n=>n+.25)} aria-label={t('Zoom in')}>+</button>
    <button disabled={!blob} onClick={fit}>{t('Fit page')}</button>
   </div>
   <InternalBadge/>
  </div>
  <div ref={stage} className="rw-preview-stage" tabIndex={0}>
   {error?<p role="alert">{t('Document received. Preview unavailable.')} <button onClick={()=>setReload(n=>n+1)}>{t('Retry')}</button></p>:
    !blob?<p role="status">{t('Loading preview…')}</p>:blob.type==='application/pdf'?
    <Suspense fallback={<p>{t('Loading preview…')}</p>}><Pdf blob={blob} page={page} zoom={zoom} privatePreview/></Suspense>:
    <img src={url} alt={name} onError={()=>setError(true)} style={{width:zoom*100+'%',height:zoom*100+'%'}}/>}
  </div>
  <footer><div><strong>{t('Uploaded by')} {version.uploadedBy}</strong>
   <small>{salesTimestamp(version.createdAt,locale)} · {version.extension.toUpperCase()} · {documentSize(version.size)} · {t('Version {number}',{number:version.number})}</small>
  </div><button className="lp-button lp-button-gold" onClick={onClose}>{t('Close')}</button></footer>
 </RequestDialog>;
}

export function RequestDocumentViewer({reference,type,version,onClose}:{reference:string;type:DocumentType;version:RequestDocumentVersion;onClose:()=>void}){
 const t=usePublicText(),[page,setPage]=useState(1),[zoom,setZoom]=useState(1);
 const live=useRef(true);useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 const path=version.preview?'/request-workspace/copies/'+version.preview.id+'?reference='+encodeURIComponent(reference):null;
 const {blob,url,error,setError,setReload}=usePrivatePreview(path);
 async function download(){if(!path)return;try{const b=await apiBytes(path);if(!live.current)return;const u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download='Land-Power-'+reference+'-preview-v'+version.number+(b.type==='application/pdf'?'.pdf':'.png');a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}catch{if(live.current)setError(true);}}
 return <RequestDialog title={t('Document preview')} onClose={onClose}><p>{reference} · {t(DOCUMENT_TYPES[type])} · {t('Version {number}',{number:version.number})}</p><div className="rw-preview-toolbar"><span className="rw-pill">{t('Preview copy')}</span><button disabled={!blob||zoom<=.5} onClick={()=>setZoom(n=>Math.max(.5,n-.25))} aria-label={t('Zoom out')}>−</button><span>{Math.round(zoom*100)}%</span><button disabled={!blob||zoom>=2} onClick={()=>setZoom(n=>Math.min(2,n+.25))} aria-label={t('Zoom in')}>+</button><button onClick={()=>setZoom(1)}>{t('Fit page')}</button>{version.preview?.mime==='application/pdf'&&<><button disabled={page===1} onClick={()=>setPage(n=>n-1)}>{t('Previous page')}</button><span>{t('Page {page} of {pages}',{page,pages:version.preview.pages})}</span><button disabled={page>=version.preview.pages} onClick={()=>setPage(n=>n+1)}>{t('Next page')}</button></>}</div><div className="rw-preview-stage">{!path?<p>{t('Document received. Preview unavailable.')}</p>:error?<p role="alert">{t('Preview could not load. Please retry.')} <button onClick={()=>setReload(n=>n+1)}>{t('Retry')}</button></p>:!blob?<p role="status">{t('Loading preview…')}</p>:blob.type==='application/pdf'?<Suspense fallback={<p>{t('Loading preview…')}</p>}><Pdf blob={blob} page={page} zoom={zoom}/></Suspense>:<img src={url} alt={t('Approved document display copy')} style={{width:Math.round(zoom*100)+'%',height:Math.round(zoom*100)+'%'}}/>}</div><p className="rw-next">{t(version.review)} · {t('This document is linked to your request.')}</p><footer><button className="lp-button lp-button-gold" onClick={onClose}>{t('Close preview')}</button><button className="lp-button lp-button-outline" disabled={!blob} onClick={()=>void download()}>{t('Download copy')}</button></footer></RequestDialog>;
}
