import {HeroMotion} from './HeroMotion.tsx';
import {useNearContent, useSectionReveals} from './useDeferredContent.ts';
import { usePublicText } from './usePublicText.ts';
import { PublicHeader } from './PublicHeader.tsx';
import { CampaignPromotion } from './CampaignPromotion.tsx';
import type { PromotionVenture } from '../domain/campaignPromotion.ts';
import { publicContentRoute } from '../domain/publicContent.ts';
import { PublicContent } from './PublicContent.tsx';
import { GalleryImage, useGallery } from './GalleryMedia.tsx';
import { RIVER_ROUTE } from '../domain/gallery.ts';
import { useEffect, useState } from 'react';
import { BRAND } from '../config/brand.ts';
import { DEVELOPMENT_STATUSES, EMPTY_PUBLIC_FILTERS, filterPublicDevelopments, PROPERTY_CATEGORIES, projectsHash, PUBLIC_CONTACT, PUBLIC_DEVELOPMENTS, publicFiltersFromHash } from '../domain/publicMarketing.ts';
import type { PublicFilters } from '../domain/publicMarketing.ts';
import { Icon } from './Icon.tsx';
import { SiteVisitDialog } from './SiteVisitDialog.tsx';
export { SiteVisitDialog } from './SiteVisitDialog.tsx';
import { PublicCompanySections, PublicContact, PublicFooter } from './PublicSections.tsx';
import { MarketingPhoto } from './MarketingPhoto.tsx';

function PropertyFinder({ filters }: { filters: PublicFilters }) {
  const t=usePublicText();
  const [draft, setDraft] = useState(filters);
  return <form className="lp-finder lp-container" aria-label={t("Find a property")} onSubmit={event => { event.preventDefault(); window.location.hash = projectsHash(draft); document.getElementById('projects')?.scrollIntoView(); }}>
    <div className="lp-finder-field"><Icon name="pin" /><div><span>{t("Location")}</span><strong>{PUBLIC_CONTACT.location}</strong></div></div>
    <label className="lp-finder-field"><Icon name="layers" /><span><span>{t("Property type")}</span><select value={draft.type} onChange={event => setDraft({ ...draft, type: event.target.value as PublicFilters['type'] })}><option value="">{t("All types")}</option>{PROPERTY_CATEGORIES.map(category => <option key={category.id} value={category.id}>{t(category.name)}</option>)}</select></span></label>
    <label className="lp-finder-field"><Icon name="grid" /><span><span>{t("Project status")}</span><select value={draft.status} onChange={event => setDraft({ ...draft, status: event.target.value as PublicFilters['status'] })}><option value="">{t("All statuses")}</option>{PUBLIC_DEVELOPMENTS.map(item => <option key={item.id} value={item.id}>{t(item.statusLabel)}</option>)}</select></span></label>
    <button className="lp-button" type="submit">{t("Find a Property")}</button>
  </form>;
}

function RiverProjectCard(){
  const t=usePublicText();
  const near=useNearContent<HTMLElement>();
  const {gallery}=useGallery('grove',near.active);const cover=gallery?.media.find(m=>m.cover)??gallery?.media[0];
  return <article ref={near.ref} className="lp-project-card phase-river-card"><a className="lp-card-photo" href={RIVER_ROUTE} tabIndex={-1} aria-hidden="true">{cover?<GalleryImage media={cover}/>:<div className="phase-image-empty">{t("River Oaks Phase-II")}</div>}<span>{t("Ongoing")}</span></a><div className="lp-card-body"><p className="lp-eyebrow">{t("Open plots · Phase-II")}</p><h3><a href={RIVER_ROUTE}>{t("River Oaks Phase-II")}</a></h3><div className="lp-card-bottom"><span>{t("Explore the mapped layout")}</span><a href={RIVER_ROUTE}>{t("View venture")}</a></div></div></article>;
}
function Portfolio({ filters }: { filters: PublicFilters }) {
  const t=usePublicText();
  const results = filterPublicDevelopments(filters);
  const river=(!filters.status||filters.status==='ongoing')&&(!filters.type||filters.type==='open-plots');
  const category = PROPERTY_CATEGORIES.find(item => item.id === filters.type);
  const detailHash = (id: string) => '#developments/' + id + projectsHash(filters).slice('#projects'.length);
  return <section id="projects" tabIndex={-1} className="lp-portfolio lp-container" aria-labelledby="portfolio-title">
    <div className="lp-section-heading"><div><p className="lp-eyebrow">{t("Projects & ventures")}</p><h2 id="portfolio-title">{t("Explore our portfolio")}</h2></div>
      <div className="lp-status-filters" aria-label={t("Filter development overviews by status")}>{['', ...DEVELOPMENT_STATUSES].map(status => <button key={status} aria-pressed={filters.status === status} onClick={() => { window.location.hash = projectsHash({ ...filters, status: status as PublicFilters['status'] }); }}>{t(status ? PUBLIC_DEVELOPMENTS.find(item => item.id === status)!.statusLabel : 'All')}</button>)}</div>
      <a className="lp-text-link" href={projectsHash(EMPTY_PUBLIC_FILTERS)}>{t("View all")}</a>
    </div>
    <p className="lp-portfolio-note">{t("Explore our development overviews. For individual project details and current availability, speak with our team.")}</p>
    {(filters.type || filters.status) && <div className="lp-filter-summary"><span role="status">{t('{category} · {status} · {count} overviews',{category:t(category?.name || 'All property types'),status:t(filters.status ? PUBLIC_DEVELOPMENTS.find(item => item.id === filters.status)!.statusLabel : 'All statuses'),count:results.length+(river?1:0)})}</span><a className="lp-text-link" href={projectsHash(EMPTY_PUBLIC_FILTERS)}>{t("Reset filters")}</a></div>}
    {results.length||river ? <div className="lp-project-grid">{river&&<RiverProjectCard/>}{results.map(item => <article className="lp-project-card" key={item.id}>
      <a className="lp-card-photo" href={detailHash(item.id)} tabIndex={-1} aria-hidden="true"><MarketingPhoto name={item.image} alt="" /><span>{t(item.statusLabel)}</span></a>
      <div className="lp-card-body"><p className="lp-eyebrow">{t("Development overview")}</p><h3><a href={detailHash(item.id)}>{t(item.title)}</a></h3><div className="lp-card-bottom"><span><Icon name="pin" />{PUBLIC_CONTACT.location}</span><a href={detailHash(item.id)} aria-label={t('View details of {title}',{title:t(item.title)})}>{t("View details")}</a></div></div>
    </article>)}</div> : <div className="lp-empty" role="status"><Icon name="layers" /><h3>{t("No published overviews match these filters")}</h3><p>{t('Ask our team about current {category} options. You can also reset your filters to explore all development overviews.',{category:t(category?.name||'property')})}</p><div className="lp-actions"><a className="lp-button" href={projectsHash(EMPTY_PUBLIC_FILTERS)}>{t("Reset filters")}</a>{category && <a className="lp-button lp-button-outline" href={category.href}>{t('About {category}',{category:t(category.name)})}</a>}</div></div>}
  </section>;
}

function PublicDetail({ hash, onVisit }: { hash: string; onVisit: (context: string) => void }) {
  const t=usePublicText();
  const [path] = hash.split('?');
  const item = PUBLIC_DEVELOPMENTS.find(value => path === '#developments/' + value.id);
  const category = PROPERTY_CATEGORIES.find(value => path === '#services/' + value.id);
  if (!item && !category) return <section className="lp-detail lp-container"><p className="lp-eyebrow">{t("Land Power")}</p><h1>{t("Page not found")}</h1><p>{t("Explore our current property categories and development overviews.")}</p><a className="lp-button" href="#projects">{t("Explore our portfolio")}</a></section>;
  const title = item?.title || category!.name;
  return <article className="lp-detail lp-container">
    <a className="lp-text-link" href={projectsHash(publicFiltersFromHash(hash))}>{t("Back to projects & ventures")}</a>
    <div className="lp-detail-grid"><div><p className="lp-eyebrow">{t(item ? 'Development overview' : 'What we offer')}</p><h1>{t(title)}</h1><p className="lp-detail-location"><Icon name="pin" />{PUBLIC_CONTACT.region}</p><p>{t(item?.description || category!.description)}</p><p>{t("For named projects, prices, availability, layout plans and approval documents, please contact our team. We’ll help you review the details of the property you’re considering.")}</p><div className="lp-actions"><button className="lp-button" onClick={() => onVisit(title)}>{t("Book a Site Visit")}</button><a className="lp-button lp-button-outline" href="#contact">{t("Request information")}</a></div></div>
      <figure><MarketingPhoto name={item?.image || (category?.id === 'open-plots' ? 'plots' : 'villa')} alt={t(item?.imageAlt || 'Land Power’s published property imagery')} /><figcaption>{t("Company imagery; contact the team for photographs of a specific property.")}</figcaption></figure>
    </div>
  </article>;
}



export function PublicHomepage({ hash }: { hash: string }) {
  const t=usePublicText();
  const [visitContext, setVisitContext] = useState<string | null>(null);
  const [visitOrigin,setVisitOrigin]=useState<{venture:PromotionVenture;campaignId?:string}|null>(null);
  useSectionReveals(hash.split('?')[0]);
  const content = publicContentRoute(hash);
  const detail = Boolean(content) || hash.startsWith('#developments/') || hash.startsWith('#services/');
  const section = content?.kind === 'company' ? content.section : undefined;
  const contentTitle = content?.title;
  const filters = publicFiltersFromHash(hash);
  useEffect(() => {
    const path = hash.split('?')[0];
    const title = contentTitle || PUBLIC_DEVELOPMENTS.find(item => path === '#developments/' + item.id)?.title || PROPERTY_CATEGORIES.find(item => path === '#services/' + item.id)?.name;
    document.title = title ? title + ' | ' + BRAND.name : BRAND.title;
    setVisitContext(null);setVisitOrigin(null);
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
  useEffect(()=>{const path=hash.split('?')[0];const title=contentTitle||PUBLIC_DEVELOPMENTS.find(item=>path==='#developments/'+item.id)?.title||PROPERTY_CATEGORIES.find(item=>path==='#services/'+item.id)?.name||({ '#home':'Home','#projects':'Projects','#about':'About','#gallery':'Gallery','#contact':'Contact'}[path]??'Home');document.title=t(title)+' | '+BRAND.name;},[hash,contentTitle,t]);
  return <div id="home" className="lp-site">
    <a className="skip-link" href="#lp-main" onClick={event => { event.preventDefault(); document.getElementById('lp-main')?.focus(); }}>{t("Skip to content")}</a>
    <PublicHeader hash={hash} onVisit={() => setVisitContext('')} />
    <main id="lp-main" tabIndex={-1}>
      {content ? <PublicContent route={content} onVisit={setVisitContext} /> : detail ? <PublicDetail hash={hash} onVisit={setVisitContext} /> : <>
        <section className="lp-hero" aria-labelledby="lp-headline"><HeroMotion/><div className="lp-hero-shade" /><div className="lp-container lp-hero-content"><p className="lp-eyebrow">{t("Land Power · Visakhapatnam")}</p><h1 id="lp-headline">{t('Real Estate Handled the Way It Always Should Be')}</h1><p className="lp-hero-location"><Icon name="pin" />{PUBLIC_CONTACT.region}</p><div className="lp-actions"><a className="lp-button lp-button-light" href="#projects">{t("Explore Ventures")}</a><button className="lp-button lp-button-glass" onClick={() => setVisitContext('')}>{t("Book a Site Visit")}</button></div></div></section>
        <PropertyFinder key={filters.type + ':' + filters.status} filters={filters} />
        <nav className="lp-categories lp-container" aria-label={t("Property categories")}>{PROPERTY_CATEGORIES.map(category => <a key={category.id} href={category.href}><Icon name={category.icon} /><span>{t(category.name)}</span></a>)}</nav>
        <Portfolio filters={filters} />
        <div className="lp-feature-pair lp-container"><section className="lp-story-teaser"><p className="lp-eyebrow">{t("Our company")}</p><h2>{t("Get to know Land Power")}</h2><a className="lp-button" href="#about">{t("Our story")}</a><Icon name="home" /></section><button className="lp-visit-feature" onClick={() => setVisitContext('')}><Icon name="grid" /><span><span className="lp-eyebrow">{t("See it for yourself")}</span><strong>{t("Plan your site visit")}</strong><span>{t("Let’s find a time to explore.")}</span></span></button></div>
        <PublicCompanySections />
      </>}
      <PublicContact onVisit={() => setVisitContext('')} />
    </main>
    <PublicFooter />
    <CampaignPromotion hash={hash} blocked={visitContext!==null} onVisit={(venture,campaignId)=>{setVisitOrigin({venture,campaignId});setVisitContext(venture.name);}}/>
    {visitContext !== null && <SiteVisitDialog context={visitContext} ventureId={visitOrigin?.venture.id} campaignId={visitOrigin?.campaignId} onClose={() => {setVisitContext(null);setVisitOrigin(null);}} />}
  </div>;
}
