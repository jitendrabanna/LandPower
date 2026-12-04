import { publicContentRoute } from '../domain/publicContent.ts';
import { PublicContent } from './PublicContent.tsx';
import { GalleryImage, useGallery } from './VentureGallery.tsx';
import { RIVER_ROUTE } from '../domain/gallery.ts';
import { useEffect, useRef, useState } from 'react';
import { BRAND } from '../config/brand.ts';
import { DEVELOPMENT_STATUSES, EMPTY_PUBLIC_FILTERS, filterPublicDevelopments, PROPERTY_CATEGORIES, projectsHash, PUBLIC_CONTACT, PUBLIC_DEVELOPMENTS, publicFiltersFromHash, siteVisitWhatsApp } from '../domain/publicMarketing.ts';
import type { PublicFilters } from '../domain/publicMarketing.ts';
import { BrandLockup } from './BrandLockup.tsx';
import { Icon } from './Icon.tsx';
import { Modal } from './shared.tsx';
import { PublicCompanySections, PublicContact, PublicFooter } from './PublicSections.tsx';
import { MarketingPhoto } from './MarketingPhoto.tsx';

export function PublicHeader({ onVisit, home }: { onVisit: () => void; home: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  return <header className="lp-header" onKeyDown={event => {
    if (event.key === 'Escape' && menuOpen) { setMenuOpen(false); menuButton.current?.focus(); }
  }}>
    <div className="lp-utility"><div className="lp-container">
      <span className="lp-location"><Icon name="pin" />{PUBLIC_CONTACT.location}</span>
      <div className="lp-logins"><a href="/portal?entry=customer"><Icon name="user" />Customer Login</a><a href="/portal?entry=employee"><Icon name="bank" />Employee Login</a></div>
    </div></div>
    <div className="lp-navigation lp-container">
      <a href="/#home" className="lp-brand" aria-label="Land Power home"><BrandLockup /></a>
      <button ref={menuButton} className="lp-menu-toggle" aria-expanded={menuOpen} aria-controls="lp-navigation" onClick={() => setMenuOpen(value => !value)}><Icon name={menuOpen ? 'close' : 'list'} />{menuOpen ? 'Close' : 'Menu'}</button>
      <nav id="lp-navigation" className={menuOpen ? 'is-open' : ''} aria-label="Public navigation">
        {['Home', 'Projects', 'About', 'Gallery', 'Contact'].map(label => <a key={label} href={'/#' + label.toLowerCase()} aria-current={home && label === 'Home' ? 'page' : undefined} onClick={() => setMenuOpen(false)}>{label}</a>)}
        <button className="lp-button" onClick={() => { setMenuOpen(false); onVisit(); }}>Book a Site Visit</button>
      </nav>
    </div>
  </header>;
}

function PropertyFinder({ filters }: { filters: PublicFilters }) {
  const [draft, setDraft] = useState(filters);
  return <form className="lp-finder lp-container" aria-label="Find a property" onSubmit={event => { event.preventDefault(); window.location.hash = projectsHash(draft); document.getElementById('projects')?.scrollIntoView(); }}>
    <div className="lp-finder-field"><Icon name="pin" /><div><span>Location</span><strong>{PUBLIC_CONTACT.location}</strong></div></div>
    <label className="lp-finder-field"><Icon name="layers" /><span><span>Property type</span><select value={draft.type} onChange={event => setDraft({ ...draft, type: event.target.value as PublicFilters['type'] })}><option value="">All types</option>{PROPERTY_CATEGORIES.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></span></label>
    <label className="lp-finder-field"><Icon name="grid" /><span><span>Project status</span><select value={draft.status} onChange={event => setDraft({ ...draft, status: event.target.value as PublicFilters['status'] })}><option value="">All statuses</option>{PUBLIC_DEVELOPMENTS.map(item => <option key={item.id} value={item.id}>{item.statusLabel}</option>)}</select></span></label>
    <button className="lp-button" type="submit">Find a Property</button>
  </form>;
}

function RiverProjectCard(){
  const {gallery}=useGallery();const cover=gallery?.media.find(m=>m.cover)??gallery?.media[0];
  return <article className="lp-project-card phase-river-card"><a className="lp-card-photo" href={RIVER_ROUTE} tabIndex={-1} aria-hidden="true">{cover?<GalleryImage media={cover}/>:<div className="phase-image-empty">River Oaks Phase-II</div>}<span>Ongoing</span></a><div className="lp-card-body"><p className="lp-eyebrow">Open plots · Phase-II</p><h3><a href={RIVER_ROUTE}>River Oaks Phase-II</a></h3><div className="lp-card-bottom"><span>Explore the mapped layout</span><a href={RIVER_ROUTE}>View venture</a></div></div></article>;
}
function Portfolio({ filters }: { filters: PublicFilters }) {
  const results = filterPublicDevelopments(filters);
  const river=(!filters.status||filters.status==='ongoing')&&(!filters.type||filters.type==='open-plots');
  const category = PROPERTY_CATEGORIES.find(item => item.id === filters.type);
  const detailHash = (id: string) => '#developments/' + id + projectsHash(filters).slice('#projects'.length);
  return <section id="projects" tabIndex={-1} className="lp-portfolio lp-container" aria-labelledby="portfolio-title">
    <div className="lp-section-heading"><div><p className="lp-eyebrow">Projects &amp; ventures</p><h2 id="portfolio-title">Explore our portfolio</h2></div>
      <div className="lp-status-filters" aria-label="Filter development overviews by status">{['', ...DEVELOPMENT_STATUSES].map(status => <button key={status} aria-pressed={filters.status === status} onClick={() => { window.location.hash = projectsHash({ ...filters, status: status as PublicFilters['status'] }); }}>{status ? PUBLIC_DEVELOPMENTS.find(item => item.id === status)!.statusLabel : 'All'}</button>)}</div>
      <a className="lp-text-link" href={projectsHash(EMPTY_PUBLIC_FILTERS)}>View all</a>
    </div>
    <p className="lp-portfolio-note">Explore our development overviews. For individual project details and current availability, speak with our team.</p>
    {(filters.type || filters.status) && <div className="lp-filter-summary"><span role="status">{category?.name || 'All property types'} · {filters.status ? PUBLIC_DEVELOPMENTS.find(item => item.id === filters.status)!.statusLabel : 'All statuses'} · {results.length+(river?1:0)} {results.length+(river?1:0) === 1 ? 'overview' : 'overviews'}</span><a className="lp-text-link" href={projectsHash(EMPTY_PUBLIC_FILTERS)}>Reset filters</a></div>}
    {results.length||river ? <div className="lp-project-grid">{river&&<RiverProjectCard/>}{results.map(item => <article className="lp-project-card" key={item.id}>
      <a className="lp-card-photo" href={detailHash(item.id)} tabIndex={-1} aria-hidden="true"><MarketingPhoto name={item.image} alt="" /><span>{item.statusLabel}</span></a>
      <div className="lp-card-body"><p className="lp-eyebrow">Development overview</p><h3><a href={detailHash(item.id)}>{item.title}</a></h3><div className="lp-card-bottom"><span><Icon name="pin" />{PUBLIC_CONTACT.location}</span><a href={detailHash(item.id)} aria-label={'View details of ' + item.title}>View details</a></div></div>
    </article>)}</div> : <div className="lp-empty" role="status"><Icon name="layers" /><h3>No published overviews match these filters</h3><p>Ask our team about current {category?.name.toLowerCase() || 'property'} options. You can also reset your filters to explore all development overviews.</p><div className="lp-actions"><a className="lp-button" href={projectsHash(EMPTY_PUBLIC_FILTERS)}>Reset filters</a>{category && <a className="lp-button lp-button-outline" href={category.href}>About {category.name}</a>}</div></div>}
  </section>;
}

function PublicDetail({ hash, onVisit }: { hash: string; onVisit: (context: string) => void }) {
  const [path] = hash.split('?');
  const item = PUBLIC_DEVELOPMENTS.find(value => path === '#developments/' + value.id);
  const category = PROPERTY_CATEGORIES.find(value => path === '#services/' + value.id);
  if (!item && !category) return <section className="lp-detail lp-container"><p className="lp-eyebrow">Land Power</p><h1>Page not found</h1><p>Explore our current property categories and development overviews.</p><a className="lp-button" href="#projects">Explore our portfolio</a></section>;
  const title = item?.title || category!.name;
  return <article className="lp-detail lp-container">
    <a className="lp-text-link" href={projectsHash(publicFiltersFromHash(hash))}>Back to projects &amp; ventures</a>
    <div className="lp-detail-grid"><div><p className="lp-eyebrow">{item ? 'Development overview' : 'What we offer'}</p><h1>{title}</h1><p className="lp-detail-location"><Icon name="pin" />{PUBLIC_CONTACT.region}</p><p>{item?.description || category!.description}</p><p>For named projects, prices, availability, layout plans and approval documents, please contact our team. We’ll help you review the details of the property you’re considering.</p><div className="lp-actions"><button className="lp-button" onClick={() => onVisit(title)}>Book a Site Visit</button><a className="lp-button lp-button-outline" href="#contact">Request information</a></div></div>
      <figure><MarketingPhoto name={item?.image || (category?.id === 'open-plots' ? 'plots' : 'villa')} alt={item?.imageAlt || 'Land Power’s published property imagery'} /><figcaption>Company imagery; contact the team for photographs of a specific property.</figcaption></figure>
    </div>
  </article>;
}

export function SiteVisitDialog({ context, onClose }: { context: string; onClose: () => void }) {
  return <Modal type="lp-visit" labelId="lp-visit-title" onClose={onClose}>
    <div className="lp-dialog-content" onKeyDown={event => {
      if (event.key !== 'Tab') return;
      const controls = event.currentTarget.querySelectorAll<HTMLElement>('button, a[href]');
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }}>
    <div className="lp-dialog-heading"><p className="lp-eyebrow">Let’s plan a visit</p><button className="lp-close" aria-label="Close site visit dialog" onClick={onClose}><Icon name="close" /></button></div>
    <h2 id="lp-visit-title">Book a Site Visit</h2>
    {context && <p className="lp-visit-context">Your interest: <strong>{context}</strong></p>}
    <p>Contact our team to arrange your visit. We’ll discuss the property, meeting point and a suitable date with you.</p>
    <div className="lp-contact-options"><a className="lp-button" href={siteVisitWhatsApp(context)} target="_blank" rel="noreferrer">Continue to WhatsApp</a><a className="lp-button lp-button-outline" href={PUBLIC_CONTACT.telephone}>Call {PUBLIC_CONTACT.phone}</a><a className="lp-button lp-button-outline" href={'mailto:' + PUBLIC_CONTACT.salesEmail + '?subject=' + encodeURIComponent('Site visit request' + (context ? ': ' + context : ''))}>Email the sales team</a></div>
    <p className="lp-contact-explanation">WhatsApp opens a draft for you to review and send. Opening a contact option does not submit a request or confirm an appointment.</p>
    </div>
  </Modal>;
}

export function PublicHomepage({ hash }: { hash: string }) {
  const [visitContext, setVisitContext] = useState<string | null>(null);
  const content = publicContentRoute(hash);
  const detail = Boolean(content) || hash.startsWith('#developments/') || hash.startsWith('#services/');
  const section = content?.kind === 'company' ? content.section : undefined;
  const contentTitle = content?.title;
  const filters = publicFiltersFromHash(hash);
  useEffect(() => {
    const path = hash.split('?')[0];
    const title = contentTitle || PUBLIC_DEVELOPMENTS.find(item => path === '#developments/' + item.id)?.title || PROPERTY_CATEGORIES.find(item => path === '#services/' + item.id)?.name;
    document.title = title ? title + ' | ' + BRAND.name : BRAND.title;
    setVisitContext(null);
    const frame = requestAnimationFrame(() => {
      if (detail) {
        const target = document.getElementById(section || 'lp-main');
        target?.focus({ preventScroll: true });
        if (section) target?.scrollIntoView(); else window.scrollTo(0, 0);
      }
      else if (!path || path === '#home') window.scrollTo(0, 0);
      else {
        const section = document.getElementById(path.slice(1));
        section?.focus({ preventScroll: true });
        section?.scrollIntoView();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [hash, detail, section, contentTitle]);
  return <div id="home" className="lp-site">
    <a className="skip-link" href="#lp-main" onClick={event => { event.preventDefault(); document.getElementById('lp-main')?.focus(); }}>Skip to content</a>
    <PublicHeader key={hash} home={!detail && (!hash || hash === '#home')} onVisit={() => setVisitContext('')} />
    <main id="lp-main" tabIndex={-1}>
      {content ? <PublicContent route={content} onVisit={setVisitContext} /> : detail ? <PublicDetail hash={hash} onVisit={setVisitContext} /> : <>
        <section className="lp-hero" aria-labelledby="lp-headline"><MarketingPhoto name="plots" alt="Open plots, marked boundaries and roads in Land Power’s published development imagery" hero /><div className="lp-hero-shade" /><div className="lp-container lp-hero-content"><p className="lp-eyebrow">Land Power · Visakhapatnam</p><h1 id="lp-headline">Real Estate Handled<br className="lp-desktop-break" /> the Way It Always<br className="lp-desktop-break" /> Should Be</h1><p className="lp-hero-location"><Icon name="pin" />{PUBLIC_CONTACT.region}</p><div className="lp-actions"><a className="lp-button lp-button-light" href="#projects">Explore Ventures</a><button className="lp-button lp-button-glass" onClick={() => setVisitContext('')}>Book a Site Visit</button></div></div></section>
        <PropertyFinder key={filters.type + ':' + filters.status} filters={filters} />
        <nav className="lp-categories lp-container" aria-label="Property categories">{PROPERTY_CATEGORIES.map(category => <a key={category.id} href={category.href}><Icon name={category.icon} /><span>{category.name}</span></a>)}</nav>
        <Portfolio filters={filters} />
        <div className="lp-feature-pair lp-container"><section className="lp-story-teaser"><p className="lp-eyebrow">Our company</p><h2>Get to know Land Power</h2><a className="lp-button" href="#about">Our story</a><Icon name="home" /></section><button className="lp-visit-feature" onClick={() => setVisitContext('')}><Icon name="grid" /><span><span className="lp-eyebrow">See it for yourself</span><strong>Plan your site visit</strong><span>Let’s find a time to explore.</span></span></button></div>
        <PublicCompanySections />
      </>}
      <PublicContact onVisit={() => setVisitContext('')} />
    </main>
    <PublicFooter />
    {visitContext !== null && <SiteVisitDialog context={visitContext} onClose={() => setVisitContext(null)} />}
  </div>;
}
