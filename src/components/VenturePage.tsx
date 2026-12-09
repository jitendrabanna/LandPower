import { promotionOrigin } from '../domain/promotionSession.ts';
import { useEffect, useState } from 'react';
import { PublicHeader, SiteVisitDialog } from './PublicHomepage.tsx';
import { PublicFooter } from './PublicSections.tsx';
import { GalleryImage, useGallery, VentureGallery } from './VentureGallery.tsx';
import { SharedPlotBrowser, useBrowseSnapshot } from './SharedPlotBrowser.tsx';
import { browseContext, browseHref } from '../domain/plotBrowse.ts';
import { RIVER_ROUTE } from '../domain/gallery.ts';

export function VenturePage({hash}:{hash:string}){
  const c=browseContext(hash,true),read=useBrowseSnapshot(c.ventureId),data=read.data;
  const [visit,setVisit]=useState<{context:string;plotId?:string;campaignId?:string}|null>(null);
  const openVisit=(context:string)=>{
    const selected=data?.plots.find(p=>p.id===c.plotId&&!p.sourceMissing);
    const origin=data?.campaigns.find(p=>p.id===(c.campaignId||promotionOrigin(c.ventureId)));
    setVisit({context,plotId:selected?.id,campaignId:origin&&(!selected||data?.offers[selected.id]?.campaignId===origin.id)?origin.id:undefined});
  };
  const {gallery,error:galleryError}=useGallery();const path=hash.split('?')[0];
  useEffect(()=>{window.scrollTo(0,0);document.title='River Oaks Phase-II | Land Power';},[]);
  useEffect(()=>{const section=new URLSearchParams(hash.split('?')[1]).get('section');if(section&&['overview','plots','gallery','location','documents','faqs'].includes(section))requestAnimationFrame(()=>document.getElementById('venture-'+section)?.scrollIntoView());},[hash]);
  const hero=gallery?.media.find(m=>m.hero)??gallery?.media[0];
  return <div className="lp-site phase-site"><PublicHeader home={false} onVisit={()=>openVisit('River Oaks Phase-II')}/><main id="lp-main" className="lp-container" tabIndex={-1}>
    {path!==RIVER_ROUTE?<section className="phase-section"><h1>Project not found</h1><a href="/#projects">Explore projects</a></section>:<>
    <nav className="phase-breadcrumb" aria-label="Breadcrumb"><a href="/#home">Home</a><span>/</span><a href="/#projects?status=ongoing">Ongoing Projects</a><span>/ River Oaks Phase-II</span></nav>
    <section id="venture-overview" className="phase-intro"><div><span className="phase-status">Ongoing project</span><p className="lp-eyebrow">Space for your next chapter</p><h1>{data?.venture.name??'River Oaks Phase-II'}</h1><p>A closer look at the site, its mapped plots and the details that matter to your next step.</p><div className="lp-actions"><a className="lp-button" href={browseHref(c)}>Explore Plots</a><button className="lp-button lp-button-outline" onClick={()=>openVisit('River Oaks Phase-II')}>Book a Site Visit</button></div></div><figure>{hero?<GalleryImage media={hero} eager/>:<img src="/assets/land-power/plots-800.webp" alt="River Oaks plotted-development photograph" width={800} height={600}/>}<figcaption>Actual site photograph · Capture date not supplied</figcaption></figure></section>
    <nav className="phase-section-nav" aria-label="Venture sections">{[['overview','Overview'],['plots','Plots & Layout'],['gallery','Gallery'],['location','Location'],['documents','Documents'],['faqs','FAQs']].map(([id,label])=><a key={id} href={browseHref({...c,section:id},'venture')} onClick={()=>document.getElementById('venture-'+id)?.scrollIntoView()}>{label}</a>)}</nav>
    <SharedPlotBrowser key={c.ventureId} hash={hash} {...read} where="venture"/>
    <VentureGallery gallery={gallery} error={galleryError}/>
    <section id="venture-location" className="phase-section phase-two-col"><div><p className="lp-eyebrow">Plan your visit</p><h2>See the site for yourself</h2><p>Ask our team for the precise meeting point and directions before travelling.</p></div><div><h3>Let’s find the right plot</h3><p>Share your preferred plot number when arranging a visit or requesting details.</p><button className="lp-button" onClick={()=>openVisit('River Oaks Phase-II · Location and directions')}>Request location information</button></div></section>
    <section id="venture-documents" className="phase-section"><p className="lp-eyebrow">Review the details</p><h2>Layout &amp; documents</h2><p>The supplied layout is a reference for exploring plots. Its photographed colours do not represent current availability. Boundaries and facing are approximate.</p>{data?.venture.layoutImage&&<a className="lp-button lp-button-outline" href={data.venture.layoutImage} target="_blank" rel="noreferrer">View original layout</a>}<button className="lp-button lp-button-outline" onClick={()=>openVisit('River Oaks Phase-II · Brochure and approval documents')}>Request brochure &amp; approval documents</button></section>
    <section id="venture-faqs" className="phase-section"><p className="lp-eyebrow">Good to know</p><h2>Your questions, answered</h2>{[['How do I explore a plot?','Search by plot number or use the accessible list. Select a plot to see its recorded area, dimensions and status.'],['Are online bookings and prices live?','This local application uses a supplied inventory snapshot and simulated prices and payments. Ask the sales team to confirm current availability and commercial terms.'],['Why are some plots restricted?','Plots without verified source records and other blocked inventory remain unavailable for booking.'],['How do I arrange a visit?','Use Book a Site Visit to submit a request for this venture. Our team will contact you to confirm the arrangements. The request does not confirm an appointment or reserve a plot.']].map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section>
    </>}
  </main><PublicFooter/>{visit!==null&&<SiteVisitDialog ventureId="grove" plotId={visit.plotId} campaignId={visit.campaignId} context={visit.context} onClose={()=>setVisit(null)}/>}</div>;
}
