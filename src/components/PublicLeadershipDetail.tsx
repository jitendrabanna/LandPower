import { Icon } from './Icon.tsx';
import { usePublicText } from './usePublicText.ts';
import '../public-leadership-detail.css';

/** Detail-page copy is intentionally separate from the approved landing profile. */
export function PublicLeadershipDetail({ primary = false }: { primary?: boolean }) {
  const t = usePublicText();
  const Heading = primary ? 'h1' : 'h2';
  return <div className="lp-detail-leadership">
    <img className="lp-detail-portrait" src="/assets/land-power/director-1536.webp"
      alt={t('Ramakrishna Rompivalasa, Managing Director and Designated Partner of Land Power.')}
      width="1536" height="1024" loading={primary ? 'eager' : 'lazy'} decoding="async" fetchPriority={primary ? 'high' : 'auto'} />
    <div className="lp-detail-copy">
      <p className="lp-eyebrow">{t('LEADERSHIP PROFILE')}</p>
      <Heading className="lp-detail-name" id="company-leadership-title">{t('Ramakrishna')}<br />{t('Rompivalasa')}</Heading>
      <p className="lp-detail-designation">{t('MANAGING DIRECTOR & DESIGNATED PARTNER, LAND POWER')}</p>
      <p className="lp-detail-tagline">{t('Visionary Leader. Ethical Entrepreneur. Committed Philanthropist.')}</p>
      <p className="lp-detail-biography">{t('Rama Krishna Rompivalasa is an accomplished entrepreneur, business leader, and philanthropist with more than two decades of real estate experience. As the Managing Director of Land Power, his leadership is built around total transparency, architectural innovation, customer trust, and long-term value creation.')}</p>
      <div className="lp-detail-actions">
        <a className="lp-detail-email" href="mailto:rk@landpower.in"><Icon name="mail" /><span>rk@landpower.in</span></a>
        <a className="lp-text-link" href="#contact">{t('Connect with Land Power')}</a>
      </div>
      <blockquote>“{t('Successful business is built not only on financial returns, but on trust, reputation and the ability to create lasting value for generations to come.')}”</blockquote>
    </div>
  </div>;
}
