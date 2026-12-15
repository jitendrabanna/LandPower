import { CONTENT_LINKS } from '../domain/publicContent.ts';
import { Icon } from './Icon.tsx';
import { usePublicText } from './usePublicText.ts';
import '../public-leadership.css';

const values = [
  { label: 'Vision', icon: 'eye' },
  { label: 'Integrity', icon: 'scales' },
  { label: 'Trust', icon: 'shield' },
  { label: 'Growth', icon: 'trendingUp' },
] as const;

export function PublicLeadership() {
  const t = usePublicText();
  return <section className="lp-home-leadership lp-container" aria-labelledby="lp-leadership-title">
    <img className="lp-leadership-portrait" src="/assets/land-power/director-1536.webp"
      alt={t('Ramakrishna Rompivalasa, Managing Director and Designated Partner, Land Power')}
      width="1536" height="1024" loading="lazy" decoding="async" />
    <div className="lp-leadership-copy">
      <p className="lp-eyebrow">{t('LEADERSHIP PROFILE')}</p>
      <h2 id="lp-leadership-title">{t('Ramakrishna')}<br />{t('Rompivalasa')}</h2>
      <p className="lp-leadership-designation">{t('MANAGING DIRECTOR & DESIGNATED PARTNER, LAND POWER')}</p>
      <blockquote>{t('“Successful business is built not only on financial returns, but on trust, reputation, and the ability to create lasting value for generations to come.”')}</blockquote>
      <p className="lp-leadership-biography">{t('Ramakrishna Rompivalasa brings more than two decades of hands-on leadership and real estate expertise to Visakhapatnam. Guided by deep integrity, hands-on project governance, and an active commitment to social welfare, his leadership has established LAND POWER as a pillar of ethical real estate development.')}</p>
      <ul className="lp-leadership-values">
        {values.map(value => <li key={value.label}><Icon name={value.icon} /><span>{t(value.label)}</span></li>)}
      </ul>
      <div className="lp-leadership-actions">
        <a className="lp-text-link" href={CONTENT_LINKS.leadership}><span>{t('Meet the people behind Land Power')}</span><Icon name="arrowRight" /></a>
        <a className="lp-leadership-email" href="mailto:rk@landpower.in"><Icon name="mail" /><span>rk@landpower.in</span></a>
      </div>
    </div>
  </section>;
}
