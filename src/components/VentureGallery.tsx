import {TranslatedContent,useTranslatedContent} from './TranslatedContent.tsx';
import {usePublicText} from './usePublicText.ts';
import {useEffect,useState} from 'react';
import type {PublicGallery,PublicGalleryMedia} from '../domain/gallery.ts';
import {GalleryImage,useGallery} from './GalleryMedia.tsx';
import {Modal} from './shared.tsx';
import '../venture-gallery.css';
export function LoadedGallery({ventureId='grove'}:{ventureId?:string}){const read=useGallery(ventureId);return <VentureGallery gallery={read.gallery} error={read.error} onRetry={read.reload}/>;}
function FullPhotograph({photo}:{photo:PublicGalleryMedia}){
  const t=usePublicText(),read=useTranslatedContent(),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
  return failed?<div className="lp-image-failure" role="alert"><p>{t('The image could not load.')}</p><button className="button secondary" onClick={()=>{setFailed(false);setAttempt(n=>n+1);}}>{t('Retry image')}</button></div>:<img key={attempt} src={photo.url} alt={read(photo.alt,'alt',photo.translations).text} lang={read(photo.alt,'alt',photo.translations).lang} width={photo.width} height={photo.height} onError={()=>setFailed(true)}/>;
}
export function VentureGallery({ gallery, error, onRetry }: { gallery: PublicGallery | null; error: string; onRetry: () => void }) {
  const t=usePublicText(),read=useTranslatedContent();
  const [category, setCategory] = useState('All photos'), [selected, setSelected] = useState<string | null>(null);
  const media = gallery?.media ?? [], categories = ['All photos', ...new Set(media.map(m => m.category))];
  const activeCategory = categories.includes(category) ? category : 'All photos';
  const filtered = media.filter(m => activeCategory === 'All photos' || m.category === activeCategory);
  const index = filtered.findIndex(m => m.id === selected), photo = filtered[index];
  useEffect(() => { if (selected && gallery && !gallery.media.some(m => m.id === selected)) setSelected(null); }, [gallery, selected]);
  const change = (offset: number) => setSelected(filtered[(index + offset + filtered.length) % filtered.length].id);
  return <div>
    {gallery && !error && <p>{t('{count} photos',{count:media.length})}</p>}
    {error ? <div role="alert"><p>{t(error)}</p><button className="lp-button lp-button-outline" onClick={onRetry}>{t("Retry gallery")}</button></div> : !gallery ? <p role="status">{t("Loading site photographs…")}</p> : <>
      {!!media.length && <div className="phase-tabs" aria-label={t("Photo categories")}>{categories.map(c => <button key={c} aria-pressed={c === activeCategory} onClick={() => { setCategory(c); setSelected(null); }}>{t(c)} ({c === 'All photos' ? media.length : media.filter(m => m.category === c).length})</button>)}</div>}
      <div className="phase-gallery-grid">{filtered.map(m => <button className="phase-photo" key={m.id} onClick={() => setSelected(m.id)} aria-label={t('Open photograph: {title}',{title:read(m.title,'title',m.translations).text})}><GalleryImage media={m} compact/><TranslatedContent source={m.title} field="title" translations={m.translations}/></button>)}</div>
      {!media.length && <p>{t("There are no photographs to show yet.")}</p>}
    </>}
    {!error && photo && <Modal type="phase-lightbox" labelId="gallery-dialog-title" onClose={() => setSelected(null)}><div className="phase-lightbox" onKeyDown={e => { if (e.key === 'ArrowLeft') { e.preventDefault(); change(-1); } if (e.key === 'ArrowRight') { e.preventDefault(); change(1); } }}>
      <header><h2 id="gallery-dialog-title"><TranslatedContent source={photo.title} field="title" translations={photo.translations}/></h2><button className="button secondary" onClick={() => setSelected(null)}>{t("Close")}</button></header>
      <FullPhotograph key={photo.id+':'+photo.url} photo={photo}/><p><TranslatedContent source={photo.caption} field="caption" translations={photo.translations}/></p>
      <footer><button className="button secondary" onClick={() => change(-1)}>{t("Previous photo")}</button><span aria-live="polite">{t('Photo {number} of {count}',{number:index+1,count:filtered.length})}</span><button className="button secondary" onClick={() => change(1)}>{t("Next photo")}</button></footer>
    </div></Modal>}
  </div>;
}
