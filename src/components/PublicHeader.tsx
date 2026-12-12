import { useEffect, useRef, useState } from 'react';
import { PublicAccountLinks } from '../portal/AccountHeader.tsx';
import { activePublicSection, HEADER_LABELS, HEADER_LANGUAGES, PUBLIC_NAVIGATION } from '../domain/headerLocale.ts';
import { PUBLIC_CONTACT } from '../domain/publicMarketing.ts';
import { BrandLockup } from './BrandLockup.tsx';
import { Icon } from './Icon.tsx';
import { useHeaderLocale } from './useHeaderLocale.ts';

export function PublicHeader({ onVisit, hash }: { onVisit: () => void; hash: string }) {
  const [locale, setLocale] = useHeaderLocale(), labels = HEADER_LABELS[locale];
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null), header = useRef<HTMLElement>(null);
  const active = activePublicSection(hash);
  useEffect(() => {
    // Inline disclosure: keep normal document focus order; no modal/backdrop or body lock.
    const close = (event: PointerEvent) => { if (!header.current?.contains(event.target as Node)) setMenuOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
  useEffect(() => { setMenuOpen(false); }, [hash]);
  const close = () => setMenuOpen(false);
  return <header ref={header} className="lp-header" lang={locale} onKeyDown={event => {
    if (event.key === 'Escape' && menuOpen && !event.defaultPrevented) { event.preventDefault(); close(); menuButton.current?.focus(); }
  }}>
    <div className="lp-header-inner lp-container">
      <a href="/#home" className="lp-brand" aria-label={labels.brandHome} onClick={close}><BrandLockup /></a>
      <div className="lp-header-tools">
        <label className="lp-language"><Icon name="globe" /><span className="sr-only">{labels.language}</span>
          <select value={locale} onChange={event => setLocale(event.target.value)}>
            {HEADER_LANGUAGES.map(language => <option key={language.code} value={language.code} lang={language.code}>{language.name}</option>)}
          </select>
          <Icon name="chevron" className="lp-language-chevron" />
        </label>
        <button ref={menuButton} type="button" className="lp-menu-toggle" aria-label={menuOpen ? labels.close : labels.menu} aria-expanded={menuOpen} aria-controls="lp-header-menu" onClick={() => setMenuOpen(open => !open)}><Icon name={menuOpen ? 'close' : 'list'} /><span className="lp-menu-caption">{labels.menu}</span></button>
      </div>
      <div id="lp-header-menu" className={'lp-header-menu' + (menuOpen ? ' is-open' : '')}>
        <span className="lp-location" lang="en"><Icon name="pin" />{PUBLIC_CONTACT.location}</span>
        <nav aria-label={labels.navigation}>{PUBLIC_NAVIGATION.map(section => <a key={section} href={'/#' + section} aria-current={active === section ? 'page' : undefined} onClick={close}>{labels.nav[section]}</a>)}</nav>
        <div className="lp-header-accounts"><PublicAccountLinks labels={labels} onNavigate={close} /></div>
        <button type="button" className="lp-button lp-header-visit" onClick={() => { close(); onVisit(); }}>{labels.bookVisit}</button>
      </div>
    </div>
  </header>;
}
