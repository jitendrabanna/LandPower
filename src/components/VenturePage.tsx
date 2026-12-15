import {useVentureNavigation} from './useVentureNavigation.ts';
import {ventureForRoute} from '../domain/ventureRoutes.ts';
import {VentureOverview,VentureIntroduction,VentureAmenities,VentureReferenceLocation} from './VenturePresentation.tsx';
import '../venture-content.css';
import '../venture-premium.css';
import '../venture-spacing.css';
import { usePublicText } from './usePublicText.ts';
import { promotionOrigin } from '../domain/promotionSession.ts';
import { useEffect, useState } from 'react';
import { PublicHeader } from './PublicHeader.tsx';
import { SiteVisitDialog } from './SiteVisitDialog.tsx';
import { PublicFooter } from './PublicSections.tsx';
import {DeferredGallery} from './DeferredGallery.tsx';
import {useSectionReveals} from './useDeferredContent.ts';
import { SharedPlotBrowser, useBrowseSnapshot } from './SharedPlotBrowser.tsx';
import { browseContext, browseHref } from '../domain/plotBrowse.ts';
import { VentureFacts, VentureLocation, RegistrationDetails } from './VentureFacts.tsx';


export function VenturePage({hash}:{hash:string}){
  const t=usePublicText();
  const c=browseContext(hash,true),read=useBrowseSnapshot(c.ventureId),data=read.data?.venture.id===c.ventureId?read.data:null;
  const rich=!!data?.presentation?.page,name=data?.venture.name??'',validRoute=ventureForRoute(hash)===c.ventureId&&!c.error;
  const [visit,setVisit]=useState<{context:string;plotId?:string;campaignId?:string}|null>(null);
  const openVisit=(context:string)=>{
    if(!validRoute||!data)return;
    const selected=data?.plots.find(p=>p.id===c.plotId&&!p.sourceMissing);
    const origin=data?.campaigns.find(p=>p.id===(c.campaignId||promotionOrigin(c.ventureId)));
    setVisit({context,plotId:selected?.id,campaignId:origin&&(!selected||data?.offers[selected.id]?.campaignId===origin.id)?origin.id:undefined});
  };
  useSectionReveals(c.ventureId);
  const {active,jump}=useVentureNavigation(c.section,c.ventureId,!!data&&validRoute);
  useEffect(()=>{document.title=(name||'Project')+' | Land Power';},[name]);
  if(validRoute&&!data)return <div className={"lp-site phase-site"+(rich?" venture-presentation-site":"")}><PublicHeader hash={hash} onVisit={()=>{}}/><main className="lp-container phase-section"><h1>{t(read.pending?'Loading project…':'Project details are unavailable right now.')}</h1>{read.error&&<button className="lp-button" onClick={()=>void read.refresh()}>{t('Retry details')}</button>}</main><PublicFooter/></div>;
  return <div className={"lp-site phase-site"+(rich?" venture-presentation-site":"")}><PublicHeader hash={hash} onVisit={()=>openVisit(name)}/><main id="lp-main" data-venture={validRoute && (c.ventureId === 'grove' || c.ventureId === 'palm-springs') ? c.ventureId : undefined} className="lp-container" tabIndex={-1}>
    {!validRoute?<section className="phase-section"><h1>{t("Project not found")}</h1><p>{t("This link does not identify the requested venture.")}</p><a href="/#projects">{t("Explore projects")}</a></section>:<>
    <nav className="phase-breadcrumb" aria-label={t("Breadcrumb")}><a href="/#home">{t("Home")}</a><span>/</span><a href="/#projects">{t("Projects")}</a><span>/ {t(name)}</span></nav>
    {rich&&data?<VentureOverview data={data} layoutHref={browseHref({...c,section:'plots'},'venture')} onVisit={()=>openVisit(name)}/>:<section id="venture-overview" className="phase-intro"><span className="phase-status">{t("Ongoing project")}</span><h1>{data?.venture.name??'River Oaks Phase-II'}</h1><p>{t("Explore the layout, review plot details and plan your site visit.")}</p><div className="lp-actions"><a className="lp-button" href={browseHref({...c,section:'plots'},'venture')}>{t("Explore Plots")}</a><button className="lp-button lp-button-outline" disabled={!!c.error} onClick={()=>openVisit('River Oaks Phase-II')}>{t("Book a Site Visit")}</button></div></section>}
    {!rich&&(read.pending&&!data?<div className="venture-facts-loading" role="status">{t("Loading current inventory…")}</div>:<VentureFacts facts={data?.venture.publicFacts??null}/>)}{read.error&&<p role="status">{t("Project details are unavailable right now.")}<button className="text-button" onClick={()=>void read.refresh()}>{t("Retry details")}</button></p>}
    <nav className="phase-section-nav" aria-label={t("Venture sections")}><span className="venture-nav-name">{name}</span><div className="venture-nav-links">{(rich?[['overview','Overview'],['plots','Layout & Plots'],['amenities','Amenities'],['gallery','Gallery'],['location','Location']]:[['overview','Overview'],['plots','Plots & Layout'],['gallery','Gallery'],['location','Location'],['documents','Documents'],['faqs','FAQs']]).map(([id,label])=><a key={id} aria-current={active===id?'location':undefined} href={browseHref({...c,section:id},'venture')} onClick={event=>{if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();const href=browseHref({...c,section:id},'venture');if(window.location.hash!==href){window.history.pushState(null,'',href);window.dispatchEvent(new HashChangeEvent('hashchange'));}else jump(id);}} >{t(label)}</a>)}</div></nav>
    {rich&&data&&<VentureIntroduction data={data}/>}
    <SharedPlotBrowser key={c.ventureId} hash={hash} {...read} where="venture"/>
    {rich&&data&&<VentureAmenities data={data}/>}
    <DeferredGallery key={'gallery:'+c.ventureId} ventureId={c.ventureId} illustrations={rich} requested={c.section==='gallery'}/>
    {rich&&data?<VentureReferenceLocation data={data} onVisit={()=>openVisit(name+' · Location')}/>:<VentureLocation facts={data?.venture.publicFacts??null} onVisit={()=>openVisit(name+' · Location and directions')}/>}
    {!rich&&<><section id="venture-documents" className="phase-section"><p className="lp-eyebrow">{t("Review the details")}</p><h2>{t("Layout & documents")}</h2><RegistrationDetails facts={data?.venture.publicFacts??null}/><p>{t("The supplied layout is a reference for exploring plots. Its photographed colours do not represent current availability. Boundaries and facing are approximate.")}</p>{data?.venture.layoutImage&&<a className="lp-button lp-button-outline" href={data.venture.layoutImage} target="_blank" rel="noreferrer">{t("View original layout")}</a>}<button className="lp-button lp-button-outline" onClick={()=>openVisit('River Oaks Phase-II · Brochure and approval documents')}>{t("Request brochure & approval documents")}</button></section>
    <section id="venture-faqs" className="phase-section"><p className="lp-eyebrow">{t("Good to know")}</p><h2>{t("Your questions, answered")}</h2>{[['How do I explore a plot?','Search by plot number or use the accessible list. Select a plot to see its recorded area, dimensions and status.'],['Can I reserve or pay online?','Online prices and reservations are currently unavailable. Send an enquiry for current availability and terms. Your request does not reserve a plot or take a payment.'],['Why are some plots restricted?','Plots awaiting verification and other restricted plots are unavailable for booking.'],['How do I arrange a visit?','Use Book a Site Visit to submit a request for this venture. Our team will contact you to confirm the arrangements. The request does not confirm an appointment or reserve a plot.']].map(([q,a])=><details key={q}><summary>{t(q)}</summary><p>{t(a)}</p></details>)}</section></>}
    </>}
  </main><PublicFooter/>{visit!==null&&<SiteVisitDialog ventureId={c.ventureId} plotId={visit.plotId} campaignId={visit.campaignId} context={visit.context} onClose={()=>setVisit(null)}/>}</div>;
}
