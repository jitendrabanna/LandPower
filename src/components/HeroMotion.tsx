import { useEffect, useRef, useState } from 'react';
import { MarketingPhoto } from './MarketingPhoto.tsx';
import { usePublicText } from './usePublicText.ts';

export function HeroMotion() {
  const t = usePublicText(), ref = useRef<HTMLDivElement>(null);
  const [manual, setManual] = useState(false), [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [automatic, setAutomatic] = useState(true);
  useEffect(() => {
    const element = ref.current, media = matchMedia('(prefers-reduced-motion: reduce)');
    let visible = true;
    const check = () => setAutomatic(!visible || document.hidden || !!document.querySelector('dialog[open], .lp-header-menu.is-open'));
    const preference = () => setReduced(media.matches);
    let intersection: IntersectionObserver | undefined;
    try { intersection = new IntersectionObserver(entries => { visible = entries.some(e => e.isIntersecting); check(); }); if (element) intersection.observe(element); } catch { /* Static visibility checks still apply. */ }
    const overlay = new MutationObserver(check); overlay.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open','class'] });
    media.addEventListener('change', preference); document.addEventListener('visibilitychange', check); check();
    return () => { intersection?.disconnect(); overlay.disconnect(); media.removeEventListener('change', preference); document.removeEventListener('visibilitychange', check); };
  }, []);
  return <>
    <div ref={ref} className="lp-hero-image" data-paused={manual || automatic || reduced} data-reduced={reduced}>
      <MarketingPhoto name="villa" alt={t('Modern villas, palm trees and a landscaped street in Land Power’s published imagery')} hero/>
    </div>
    <button className="lp-motion-control" aria-pressed={manual || reduced} disabled={reduced} onClick={() => setManual(value => !value)}>
      {t(reduced ? 'Animation off · reduced motion' : manual ? 'Resume animation' : 'Pause animation')}
    </button>
  </>;
}
