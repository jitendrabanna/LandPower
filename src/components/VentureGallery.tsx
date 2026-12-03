import { useEffect, useState } from 'react';
import type { Gallery, GalleryMedia } from '../domain/gallery.ts';
import { api } from '../portal/api.ts';
import { Modal } from './shared.tsx';

export function useGallery(venture='grove'){
  const [gallery,setGallery]=useState<Gallery|null>(null),[error,setError]=useState('');
  useEffect(()=>{
    let alive=true;const read=()=>void api<Gallery>('/gallery/'+venture).then(g=>{if(alive){setGallery(g);setError('');}}).catch(e=>{if(alive)setError(e.message);});
    read();const focus=()=>{if(document.visibilityState==='visible')read();};
    document.addEventListener('visibilitychange',focus);window.addEventListener('focus',read);
    const timer=window.setInterval(focus,30000);
    return()=>{alive=false;clearInterval(timer);document.removeEventListener('visibilitychange',focus);window.removeEventListener('focus',read);};
  },[venture]);return {gallery,error};
}
export function GalleryImage({media,eager=false,className=''}:{media:GalleryMedia;eager?:boolean;className?:string}){
  return <img className={className} src={media.url} srcSet={`${media.thumbnail} 480w, ${media.url} ${media.width}w`} sizes="(max-width: 600px) 92vw, (max-width: 900px) 45vw, 550px" alt={media.alt} width={media.width} height={media.height} loading={eager?'eager':'lazy'} decoding="async"/>;
}
export function VentureGallery({gallery,error}:{gallery:Gallery|null;error:string}){
  const [category,setCategory]=useState('All photos'),[selected,setSelected]=useState<string|null>(null),[all,setAll]=useState(false);
  const media=gallery?.media??[],categories=['All photos',...new Set(media.map(m=>m.category))];
  const filtered=media.filter(m=>category==='All photos'||m.category===category),index=media.findIndex(m=>m.id===selected),photo=media[index];
  const change=(offset:number)=>setSelected(media[(index+offset+media.length)%media.length].id);
  return <section id="venture-gallery" className="phase-section" aria-labelledby="gallery-title"><div className="lp-section-heading"><div><p className="lp-eyebrow">A closer look</p><h2 id="gallery-title">Life on the ground</h2><p>Site photographs supplied for River Oaks Phase-II.</p></div><span>{media.length} published photos</span></div>
    {error&&<p role="alert">The gallery could not load. Refresh to try again.</p>}{!gallery&&!error&&<p role="status">Loading site photographs…</p>}
    <div className="phase-tabs" aria-label="Photo categories">{categories.map(c=><button key={c} aria-pressed={c===category} onClick={()=>{setCategory(c);setAll(false);}}>{c} ({c==='All photos'?media.length:media.filter(m=>m.category===c).length})</button>)}</div>
    <div className="phase-gallery-grid">{(all?filtered:filtered.slice(0,6)).map(m=><button className="phase-photo" key={m.id} onClick={()=>setSelected(m.id)}><GalleryImage media={m}/><span>{m.title}</span></button>)}</div>
    {!all&&filtered.length>6&&<button className="lp-button lp-button-outline" onClick={()=>setAll(true)}>View all {filtered.length} photos</button>}
    {gallery&&!media.length&&<p>Site photographs will appear here when published.</p>}
    {photo&&<Modal type="phase-lightbox" labelId="gallery-dialog-title" onClose={()=>setSelected(null)}><div className="phase-lightbox" onKeyDown={e=>{if(e.key==='ArrowLeft'){e.preventDefault();change(-1);}if(e.key==='ArrowRight'){e.preventDefault();change(1);}}}><header><h2 id="gallery-dialog-title">{photo.title}</h2><button className="button secondary" onClick={()=>setSelected(null)}>Close</button></header><img src={photo.original} alt={photo.alt}/><p>{photo.caption}</p><footer><button className="button secondary" onClick={()=>change(-1)}>Previous photo</button><span aria-live="polite">{index+1} / {media.length}</span><button className="button secondary" onClick={()=>change(1)}>Next photo</button></footer></div></Modal>}
  </section>;
}
