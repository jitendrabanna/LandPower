import { demandModule } from '../services/demand.ts';
import { useDemand, useNearContent } from './useDeferredContent.ts';
import { usePublicText } from './usePublicText.ts';
import { useState } from 'react';
import '../venture-gallery.css';
const galleryModule = demandModule(() => import('./VentureGallery.tsx'), 'LoadedGallery');
export function DeferredGallery({ requested }: { requested: boolean }) {
  const t = usePublicText(), [explicit, setExplicit] = useState(false), near = useNearContent<HTMLElement>(requested || explicit);
  const { value, failed, retry } = useDemand(galleryModule, near.active);
  return <section ref={near.ref} id="venture-gallery" className="phase-section venture-gallery" aria-labelledby="gallery-title">
    <div className="lp-section-heading"><div><p className="lp-eyebrow">{t('Site photographs')}</p><h2 id="gallery-title">{t('Life on the ground')}</h2><p>{t('Explore photographs of the site.')}</p></div></div>
    <div className="deferred-gallery-body">
      {value ? <value.LoadedGallery/> : failed ? <div role="alert"><p>{t('The gallery could not load. Please try again.')}</p><button className="lp-button lp-button-outline" onClick={retry}>{t('Retry gallery')}</button></div> : near.active ? <p role="status">{t('Loading site photographs…')}</p> : <button className="lp-button lp-button-outline" onClick={() => setExplicit(true)}>{t('Load photographs')}</button>}
    </div>
  </section>;
}
