import { usePublicText } from './usePublicText.ts';
import { promotionOrigin } from '../domain/promotionSession.ts';
import { useEffect, useRef, useState } from 'react';
import { PublicHeader } from './PublicHeader.tsx';
import { SiteVisitDialog } from './SiteVisitDialog.tsx';
import { PublicFooter } from './PublicSections.tsx';
import {DeferredGallery} from './DeferredGallery.tsx';
import {useSectionReveals} from './useDeferredContent.ts';
import { SharedPlotBrowser, useBrowseSnapshot } from './SharedPlotBrowser.tsx';
import { browseContext, browseHref } from '../domain/plotBrowse.ts';
import { VentureFacts, VentureLocation, RegistrationDetails } from './VentureFacts.tsx';
import { RIVER_ROUTE } from '../domain/gallery.ts';

export function VenturePage({hash}:{hash:string}){
  const t=usePublicText();
  const c=browseContext(hash,true),read=useBrowseSnapshot(c.ventureId),data=c.ventureId==='grove'?read.data:null;
  const [visit,setVisit]=useState<{context:string;plotId?:string;campaignId?:string}|null>(null);
  const openVisit=(context:string)=>{
    if(c.ventureId!=='grove'||c.error||path!==RIVER_ROUTE)return;
    const selected=data?.plots.find(p=>p.id===c.plotId&&!p.sourceMissing);
    const origin=data?.campaigns.find(p=>p.id===(c.campaignId||promotionOrigin(c.ventureId)));
    setVisit({context,plotId:selected?.id,campaignId:origin&&(!selected||data?.offers[selected.id]?.campaignId===origin.id)?origin.id:undefined});
  };
  useSectionReveals(c.ventureId);const path=hash.split('?')[0];
  const destination=useRef<{hash:string;cancelled:boolean;done:boolean}>({hash,cancelled:false,done:false});
  useEffect(()=>{window.scrollTo(0,0);document.title='River Oaks Phase-II | Land Power';},[]);
  useEffect(()=>{
    const request={hash,cancelled:false,done:false};destination.current=request;
    const cancel=()=>{request.cancelled=true;};
    window.addEventListener('wheel',cancel,{passive:true});window.addEventListener('touchstart',cancel,{passive:true});window.addEventListener('keydown',cancel);window.addEventListener('pointerdown',cancel);
    return()=>{window.removeEventListener('wheel',cancel);window.removeEventListener('touchstart',cancel);window.removeEventListener('keydown',cancel);window.removeEventListener('pointerdown',cancel);};
  },[hash]);
  useEffect(()=>{
    const section=new URLSearchParams(hash.split('?')[1]).get('section'),request=destination.current;
    if(read.pending||request.hash!==hash||request.cancelled||request.done||!section||!['overview','plots','gallery','location','documents','faqs'].includes(section))return;
    const frame=requestAnimationFrame(()=>{if(!request.cancelled){document.getElementById('venture-'+section)?.scrollIntoView();request.done=true;}});
    return()=>cancelAnimationFrame(frame);
  },[hash,read.pending]);
  return <div className="lp-site phase-site"><PublicHeader hash={hash} onVisit={()=>openVisit('River Oaks Phase-II')}/><main id="lp-main" className="lp-container" tabIndex={-1}>
    {path!==RIVER_ROUTE||c.ventureId!=='grove'?<section className="phase-section"><h1>{t("Project not found")}</h1><p>{t("This link does not identify the requested venture.")}</p><a href="/#projects">{t("Explore projects")}</a></section>:<>
    <nav className="phase-breadcrumb" aria-label={t("Breadcrumb")}><a href="/#home">{t("Home")}</a><span>/</span><a href="/#projects?status=ongoing">{t("Ongoing Projects")}</a><span>/ River Oaks Phase-II</span></nav>
    <section id="venture-overview" className="phase-intro"><span className="phase-status">{t("Ongoing project")}</span><h1>{data?.venture.name??'River Oaks Phase-II'}</h1><p>{t("Explore the layout, review plot details and plan your site visit.")}</p><div className="lp-actions"><a className="lp-button" href={browseHref({...c,section:'plots'},'venture')}>{t("Explore Plots")}</a><button className="lp-button lp-button-outline" disabled={!!c.error} onClick={()=>openVisit('River Oaks Phase-II')}>{t("Book a Site Visit")}</button></div></section>
    {read.pending&&!data?<div className="venture-facts-loading" role="status">{t("Loading current inventory…")}</div>:<VentureFacts facts={data?.venture.publicFacts??null}/>}{read.error&&<p role="status">{t("Project details are unavailable right now.")}<button className="text-button" onClick={()=>void read.refresh()}>{t("Retry details")}</button></p>}
    <nav className="phase-section-nav" aria-label={t("Venture sections")}>{[['overview','Overview'],['plots','Plots & Layout'],['gallery','Gallery'],['location','Location'],['documents','Documents'],['faqs','FAQs']].map(([id,label])=><a key={id} aria-current={(c.section||'overview')===id?'location':undefined} href={browseHref({...c,section:id},'venture')} onClick={()=>document.getElementById('venture-'+id)?.scrollIntoView()}>{t(label)}</a>)}</nav>
    <SharedPlotBrowser key={c.ventureId} hash={hash} {...read} where="venture"/>
    <DeferredGallery requested={c.section==='gallery'}/>
    <VentureLocation facts={data?.venture.publicFacts??null} onVisit={()=>openVisit('River Oaks Phase-II · Location and directions')}/>
    <section id="venture-documents" className="phase-section"><p className="lp-eyebrow">{t("Review the details")}</p><h2>{t("Layout & documents")}</h2><RegistrationDetails facts={data?.venture.publicFacts??null}/><p>{t("The supplied layout is a reference for exploring plots. Its photographed colours do not represent current availability. Boundaries and facing are approximate.")}</p>{data?.venture.layoutImage&&<a className="lp-button lp-button-outline" href={data.venture.layoutImage} target="_blank" rel="noreferrer">{t("View original layout")}</a>}<button className="lp-button lp-button-outline" onClick={()=>openVisit('River Oaks Phase-II · Brochure and approval documents')}>{t("Request brochure & approval documents")}</button></section>
    <section id="venture-faqs" className="phase-section"><p className="lp-eyebrow">{t("Good to know")}</p><h2>{t("Your questions, answered")}</h2>{[['How do I explore a plot?','Search by plot number or use the accessible list. Select a plot to see its recorded area, dimensions and status.'],['Can I reserve or pay online?','Online prices and reservations are currently unavailable. Send an enquiry for current availability and terms. Your request does not reserve a plot or take a payment.'],['Why are some plots restricted?','Plots awaiting verification and other restricted plots are unavailable for booking.'],['How do I arrange a visit?','Use Book a Site Visit to submit a request for this venture. Our team will contact you to confirm the arrangements. The request does not confirm an appointment or reserve a plot.']].map(([q,a])=><details key={q}><summary>{t(q)}</summary><p>{t(a)}</p></details>)}</section>
    </>}
  </main><PublicFooter/>{visit!==null&&<SiteVisitDialog ventureId="grove" plotId={visit.plotId} campaignId={visit.campaignId} context={visit.context} onClose={()=>setVisit(null)}/>}</div>;
}
