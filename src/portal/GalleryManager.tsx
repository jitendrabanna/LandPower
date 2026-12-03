import { useCallback, useEffect, useRef, useState } from 'react';
import { api, HttpError } from './api.ts';
import type { Session } from './api.ts';
import { GALLERY_CATEGORIES } from '../domain/gallery.ts';
import type { Gallery, GalleryMedia } from '../domain/gallery.ts';

type Upload={id:string;file:File;preview:string;progress:number;error:string;done:boolean;request?:unknown};
function postUpload(body:unknown,csrf:string,onProgress:(n:number)=>void):Promise<{revision:number}>{return new Promise((resolve,reject)=>{
  const xhr=new XMLHttpRequest();xhr.open('POST','/api/gallery-change');xhr.setRequestHeader('Content-Type','application/json');xhr.setRequestHeader('X-CSRF-Token',csrf);
  xhr.upload.onprogress=e=>{if(e.lengthComputable)onProgress(Math.round(e.loaded/e.total*100));};
  xhr.onload=()=>{try{const result=JSON.parse(xhr.responseText);if(xhr.status>=200&&xhr.status<300)resolve(result);else reject(new HttpError(xhr.status,result.message||'Upload failed.'));}catch{reject(new HttpError(503,'Upload result could not be confirmed. Retry this file to recover its result.'));}};
  xhr.onerror=()=>reject(new HttpError(0,'Connection lost. Retry this file to recover its result.'));xhr.send(JSON.stringify(body));
});}
async function encoded(file:File){return new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('File could not be read.'));reader.readAsDataURL(file);});}
export function GalleryManager({session,onRevoked}:{session:Session;onRevoked:()=>void}){
  const [assignments,setAssignments]=useState<{ventureId:string}[]>([]),[venture,setVenture]=useState(''),[gallery,setGallery]=useState<Gallery|null>(null),[uploads,setUploads]=useState<Upload[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  const sequence=useRef(0),current=useRef<Gallery|null>(null),lock=useRef(false),pending=useRef<unknown>(null),urls=useRef<string[]>([]),alive=useRef(true);
  useEffect(()=>{alive.current=true;const previews=urls.current;return()=>{alive.current=false;previews.forEach(URL.revokeObjectURL);};},[]);
  const failure=useCallback((e:unknown)=>{if(!alive.current)return;if(e instanceof HttpError&&e.status===401)onRevoked();setError((e as Error).message);},[onRevoked]);
  const load=useCallback(async()=>{if(!venture)return;const n=++sequence.current;try{const data=await api<Gallery>('/gallery/'+venture+'?manage=1');if(alive.current&&sequence.current===n){current.current=data;setGallery(data);}}catch(e){failure(e);}},[venture,failure]);
  useEffect(()=>{let active=true;void api<{ventureId:string}[]>('/gallery/assignments').then(a=>{if(active){setAssignments(a);setVenture(a[0]?.ventureId??'');}}).catch(failure);return()=>{active=false;};},[failure]);
  useEffect(()=>{current.current=null;setGallery(null);void load();},[load]);
  const change=async(action:string,data:unknown)=>{
    if(lock.current||!current.current)return false;lock.current=true;setBusy(true);setError('');setMessage('');
    const body=pending.current??{ventureId:venture,operationId:crypto.randomUUID(),expectedRevision:current.current.revision,action,data};pending.current=body;
    try{await api('/gallery-change',body,session.csrf);pending.current=null;await load();setMessage('Gallery changes saved. Published photos are available to visitors.');return true;}
    catch(e){if(e instanceof HttpError&&e.status>=400&&e.status<500)pending.current=null;failure(e);return false;}
    finally{lock.current=false;if(alive.current)setBusy(false);}
  };
  const choose=(files:FileList|null)=>{if(!files)return;const rows=Array.from(files).map(file=>{const preview=URL.createObjectURL(file);urls.current.push(preview);return {id:crypto.randomUUID(),file,preview,progress:0,error:file.size>8*1024*1024?'Image exceeds 8 MB. Choose a smaller file.':'',done:false};});setUploads(old=>[...old,...rows]);};
  const upload=async(row:Upload)=>{
    if(lock.current||!current.current||row.done||row.file.size>8*1024*1024)return;lock.current=true;setBusy(true);
    const update=(patch:Partial<Upload>)=>{if(alive.current)setUploads(old=>old.map(r=>r.id===row.id?{...r,...patch}:r));};
    try{const request=row.request??{ventureId:venture,operationId:row.id,expectedRevision:current.current.revision,action:'upload',data:{filename:row.file.name,base64:await encoded(row.file)}};update({request,error:'',progress:0});await postUpload(request,session.csrf,n=>update({progress:n}));update({done:true,progress:100});await load();}
    catch(e){update({error:(e as Error).message,...(e instanceof HttpError&&e.status>=400&&e.status<500?{request:undefined,id:crypto.randomUUID()}: {})});}
    finally{lock.current=false;if(alive.current)setBusy(false);}
  };
  const cover=gallery?.media.find(m=>m.cover);
  return <section className="gallery-manager"><div className="gallery-toolbar"><div><p className="eyebrow">Marketing workspace</p><h1>Venture gallery</h1><p>{session.name} · Assigned media access</p></div><label>Venture / phase<select value={venture} disabled={busy||uploads.some(u=>!u.done)||!!pending.current} onChange={e=>{setVenture(e.target.value);setUploads([]);setError('');}}>{assignments.map(a=><option key={a.ventureId} value={a.ventureId}>{a.ventureId==='grove'?'River Oaks Phase-II':'Radiant Meadows · Fictional demo'}</option>)}</select></label>{cover&&<img className="gallery-cover" src={cover.thumbnail} alt={'Current cover: '+cover.title}/>}</div>
    {!assignments.length&&<p>No venture galleries are assigned to this account.</p>}{venture&&<><p>{gallery?.media.filter(m=>m.state==='published').length??0} published · {gallery?.media.filter(m=>m.state==='draft').length??0} drafts</p><div className="gallery-toolbar"><label>Upload photos<input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy||!gallery} onChange={e=>{choose(e.target.files);e.target.value='';}}/><small>JPEG, PNG or WebP · 8 MB and 20 megapixels per image · Images start as drafts.</small></label><button className="button secondary" disabled={busy} onClick={()=>void load()}>Refresh gallery</button><a href="/#projects/river-oaks-phase-ii?section=gallery" target="_blank" rel="noreferrer">View public gallery</a></div></>}
    {error&&<p role="alert" className="portal-error">{error}</p>}{!!pending.current&&!busy&&<button className="button primary" onClick={()=>void change('',{})}>Recover previous save</button>}{message&&<p role="status">{message}</p>}
    {uploads.map(row=><div className="gallery-upload-row" key={row.id}><img src={row.preview} alt={'Preview of '+row.file.name}/><span>{row.file.name}</span><progress max="100" value={row.progress} aria-label={'Upload progress for '+row.file.name}/>{row.done?<strong>Saved as draft</strong>:<button disabled={busy||!!pending.current||row.file.size>8*1024*1024} className="button secondary" onClick={()=>void upload(row)}>{row.error?'Retry file':'Upload file'}</button>}{row.error&&<p role="alert">{row.error}</p>}<button className="text-button" disabled={busy||!!row.request&&!row.done} onClick={()=>setUploads(old=>old.filter(r=>r.id!==row.id))}>Dismiss</button></div>)}
    <div className="gallery-manager-grid">{gallery?.media.map((m,i)=><GalleryEditor key={m.id+':'+m.revision} media={m} busy={busy||!!pending.current} onSave={change} onMove={delta=>{const ids=gallery.media.map(x=>x.id);[ids[i],ids[i+delta]]=[ids[i+delta],ids[i]];void change('reorder',{ids});}} first={i===0} last={i===gallery.media.length-1}/>)}</div>
  </section>;
}
function GalleryEditor({media:m,busy,onSave,onMove,first,last}:{media:GalleryMedia;busy:boolean;onSave:(a:string,d:unknown)=>Promise<boolean>;onMove:(d:number)=>void;first:boolean;last:boolean}){
  const [draft,setDraft]=useState({title:m.title,caption:m.caption,alt:m.alt,category:m.category,state:m.state}),[error,setError]=useState('');
  return <article className="gallery-edit-card"><img src={m.thumbnail} alt={m.alt||'Unpublished image preview'}/><strong>{m.state==='published'?'Published':'Draft'}{m.cover?' · Cover':''}{m.hero?' · Hero':''}</strong>
    {(['title','caption','alt'] as const).map(key=><label key={key}>{key==='alt'?'Alternative text':key==='caption'?'Caption':'Title'}{key==='caption'?<textarea value={draft[key]} maxLength={600} disabled={busy} onChange={e=>setDraft({...draft,[key]:e.target.value})}/>:<input value={draft[key]} maxLength={key==='title'?120:300} disabled={busy} onChange={e=>setDraft({...draft,[key]:e.target.value})}/>}</label>)}
    <label>Category<select value={draft.category} disabled={busy} onChange={e=>setDraft({...draft,category:e.target.value})}>{GALLERY_CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label><label>Visibility<select value={draft.state} disabled={busy} onChange={e=>setDraft({...draft,state:e.target.value as 'draft'|'published'})}><option value="draft">Draft</option><option value="published">Published</option></select></label>
    <button className="button primary" disabled={busy} onClick={()=>void onSave('edit',{id:m.id,...draft})}>Save details &amp; visibility</button><div className="gallery-edit-actions"><button className="button secondary" disabled={busy||m.state!=='published'||m.cover} onClick={()=>void onSave('cover',{id:m.id})}>Use as cover</button><button className="button secondary" disabled={busy||m.state!=='published'||m.hero} onClick={()=>void onSave('hero',{id:m.id})}>Use as hero</button><button disabled={busy||first} onClick={()=>onMove(-1)}>Move earlier</button><button disabled={busy||last} onClick={()=>onMove(1)}>Move later</button></div>
    <label>Replace image<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f){if(f.size>8*1024*1024){setError('Choose an image smaller than 8 MB.');return;}void encoded(f).then(base64=>onSave('replace',{id:m.id,filename:f.name,base64})).catch(e=>setError(e.message));}e.target.value='';}}/></label>{error&&<p role="alert">{error}</p>}<button className="text-button" disabled={busy} onClick={()=>{if(window.confirm('Archive this image? It will be removed from the public gallery and cannot be restored by rerunning the seed.'))void onSave('archive',{id:m.id});}}>Archive image</button>
  </article>;
}
