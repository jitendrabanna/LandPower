import {useCallback,useEffect,useRef,useState} from 'react';
import type {PublicGallery,PublicGalleryMedia} from '../domain/gallery.ts';
import {api} from '../portal/api.ts';
import {galleryRevision,galleryUpdateEvent} from '../services/galleryUpdates.ts';
import {useTranslatedContent} from './TranslatedContent.tsx';
import {usePublicText} from './usePublicText.ts';
const pending=new Map<string,Promise<PublicGallery>>();
function readGallery(venture:string){
 const current=pending.get(venture);if(current)return current;
 const request=api<PublicGallery>('/gallery/'+venture).finally(()=>{if(pending.get(venture)===request)pending.delete(venture);});pending.set(venture,request);return request;
}
export function useGallery(venture = 'grove', enabled = true) {
  const [result, setResult] = useState<{ venture: string; gallery: PublicGallery | null; error: string }>({ venture, gallery: null, error: '' });
  const [retry, setRetry] = useState(0);
  const sequence = useRef(0);
  const reload = useCallback(() => setRetry(n => n + 1), []);
  useEffect(() => {
    if (!enabled) return;
    let alive = true, acceptedRevision = 0;
    const read = async () => {
      const request = ++sequence.current;
      try {
        const gallery = await readGallery(venture);
        if (!alive || request !== sequence.current || gallery.ventureId !== venture) return;
        if (gallery.revision < Math.max(acceptedRevision, galleryRevision(venture))) return;
        acceptedRevision = gallery.revision;
        setResult({ venture, gallery, error: '' });
      } catch {
        if (alive && request === sequence.current) setResult({ venture, gallery: null, error: 'The gallery could not load. Please try again.' });
      }
    };
    const visible = () => { if (document.visibilityState === 'visible') void read(); };
    const changed = (event: Event) => { if ((event as CustomEvent<{ventureId:string}>).detail.ventureId === venture) void read(); };
    void read();
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('focus', visible);
    window.addEventListener(galleryUpdateEvent, changed);
    const timer = window.setInterval(visible, 30000);
    return () => { alive = false; clearInterval(timer); document.removeEventListener('visibilitychange', visible); window.removeEventListener('focus', visible); window.removeEventListener(galleryUpdateEvent, changed); };
  }, [venture, retry, enabled]);
  return { gallery: result.venture === venture ? result.gallery : null, error: result.venture === venture ? result.error : '', reload };
}
export function GalleryImage({ media, eager = false, className = '', compact = false, sizes = '(max-width: 600px) 92vw, (max-width: 900px) 45vw, 550px' }: { media: PublicGalleryMedia; eager?: boolean; className?: string; compact?: boolean; sizes?:string }) {
  const read=useTranslatedContent();
  const t=usePublicText(),[failed,setFailed]=useState(''),src=compact?media.thumbnail:media.url;
  if(failed===src)return <span className="lp-image-failure" role="img" aria-label={read(media.alt,'alt',media.translations).text}>{t('The image could not load.')}</span>;
  return <img className={className} src={compact ? media.thumbnail : media.url}
    {...(!compact && media.width > 480 ? { srcSet: `${media.thumbnail} 480w, ${media.url} ${media.width}w`, sizes } : {})}
    alt={read(media.alt,'alt',media.translations).text} lang={read(media.alt,'alt',media.translations).lang} width={media.width} height={media.height} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={()=>setFailed(src)}/>;
}
