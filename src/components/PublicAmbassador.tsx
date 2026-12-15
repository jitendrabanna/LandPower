import { usePublicText } from './usePublicText.ts';
import '../public-ambassador.css';

/** Integrate after PublicLeadership once the approved original local portrait is available. */
export function PublicAmbassador({ portraitSrc }: { portraitSrc: string }) {
  const t = usePublicText();
  return <section className="lp-home-ambassador lp-container" aria-labelledby="lp-ambassador-title">
    <div className="lp-ambassador-copy">
      <p className="lp-eyebrow">{t('BRAND AMBASSADOR')}</p>
      <h2 id="lp-ambassador-title"><span>Mishti</span>{' '}<span>Chakraborty</span></h2>
      <p className="lp-ambassador-subtitle">{t('FACE OF LAND POWER')}</p>
      <p className="lp-ambassador-introduction">{t('We are proud to have the renowned and graceful Mishti Chakraborty representing the essence of LAND POWER.')}</p>
      <p className="lp-ambassador-description">{t('Her dedication to elegance, authenticity, and excellence mirrors our core values. Together, we celebrate the joy of finding a safe piece of earth rooted in peace, beauty, and trust.')}</p>
    </div>
    <img className="lp-ambassador-portrait" src={portraitSrc}
      alt={t('Mishti Chakraborty, Brand Ambassador of Land Power.')}
      width="800" height="1000" loading="lazy" decoding="async" />
  </section>;
}
