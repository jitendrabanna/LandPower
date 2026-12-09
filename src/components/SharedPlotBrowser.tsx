import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../portal/api.ts';
import { bookingHref, browseContext, browseCounts, browseHref, matchingPlots } from '../domain/plotBrowse.ts';
import type { BrowseContext, BrowseSnapshot } from '../domain/plotBrowse.ts';
import { EMPTY_FILTERS, STATUSES } from '../domain/inventory.ts';
import { plotNumber } from '../domain/catalog.ts';
import { areaText } from '../domain/measurements.ts';
import { money } from '../utils/format.ts';
import { RiverOaksMap } from './RiverOaksMap.tsx';
import { Badge, Exclusions, PlotFacts } from './shared.tsx';
import { PlotSourceDetails } from './PlotSourceDetails.tsx';
import { GeneralEnquiryDialog } from './GeneralEnquiryDialog.tsx';
import { SiteVisitDialog } from './SiteVisitDialog.tsx';
import { promotionOrigin, rememberPromotionOrigin } from '../domain/promotionSession.ts';
import '../plot-browse.css';

/** One public-only response namespace. No profile, recovery handle or personal payload is cached. */
export function useBrowseSnapshot(ventureId:string){
  const [value,setValue]=useState<{id:string;data:BrowseSnapshot|null;error:string;pending:boolean}>({id:ventureId,data:null,error:'',pending:true});
  const generation=useRef(0);
  const refresh=useCallback(async()=>{
    const n=++generation.current;setValue(v=>({id:ventureId,data:v.id===ventureId?v.data:null,error:'',pending:true}));
    try{const data=await api<BrowseSnapshot>('/ventures/'+encodeURIComponent(ventureId));if(generation.current===n)setValue({id:ventureId,data,error:'',pending:false});}
    catch(e){if(generation.current===n)setValue({id:ventureId,data:null,error:(e as Error).message,pending:false});}
  },[ventureId]);
  useEffect(()=>{
    const guard=generation;
    void refresh();const resume=()=>{if(document.visibilityState==='visible')void refresh();};
    window.addEventListener('focus',resume);window.addEventListener('online',resume);document.addEventListener('visibilitychange',resume);
    let channel:BroadcastChannel|undefined;try{channel=new BroadcastChannel('land-power-public-campaign');channel.onmessage=()=>void refresh();}catch{/* Focus/manual refresh remains available. */}
    return()=>{guard.current++;channel?.close();window.removeEventListener('focus',resume);window.removeEventListener('online',resume);document.removeEventListener('visibilitychange',resume);};
  },[refresh]);
  return {...(value.id===ventureId?value:{id:ventureId,data:null,error:'',pending:true}),refresh};
}

export function SharedPlotBrowser({hash,data,pending,error,refresh,where='explore'}:{hash:string;data:BrowseSnapshot|null;pending:boolean;error:string;refresh:()=>Promise<void>;where?:'explore'|'venture'}){
  const c=browseContext(hash,where==='venture'),detailRef=useRef<HTMLElement>(null);
  const [enquiry,setEnquiry]=useState(false);
  const [visit,setVisit]=useState<{plotId?:string;campaignId?:string}|null>(null);
  const change=(patch:Partial<BrowseContext>,replace=false)=>{
    const next={...c,...patch,error:''},href=browseHref(next,where);
    if(replace){window.history.replaceState(null,'',href);window.dispatchEvent(new HashChangeEvent('hashchange'));}else window.location.hash=href;
  };
  const valid=data?.venture.id===c.ventureId?data:null;
  const matching=valid?matchingPlots(valid,c):[],matchingIds=new Set(matching.map(p=>p.id));
  const selected=valid?.plots.find(p=>p.id===c.plotId),fact=selected?valid?.facts[selected.id]:null;
  const select=(id:string,reveal=true)=>{change({plotId:id});if(reveal)requestAnimationFrame(()=>{detailRef.current?.focus({preventScroll:true});detailRef.current?.scrollIntoView({block:'nearest'});});};
  const counts=valid?browseCounts(valid):null;
  const originCampaign=valid?.campaigns.find(p=>p.id===(c.campaignId||promotionOrigin(c.ventureId)));
  const currentCampaign=originCampaign??valid?.campaigns[0];
  const plotCampaign=selected?valid?.campaigns.find(p=>p.id===valid.offers[selected.id]?.campaignId):undefined;
  const visitCampaign=selected?(originCampaign?.id===plotCampaign?.id?originCampaign:undefined):originCampaign;
  const openVisit=()=>{if(visitCampaign)rememberPromotionOrigin(visitCampaign.venture.id,visitCampaign.id);setVisit({plotId:selected&&!selected.sourceMissing?selected.id:undefined,campaignId:visitCampaign?.id});};
  const clear=()=>change({filters:{...EMPTY_FILTERS},query:'',sort:'number'});
  const heading=where==='venture'?'Plots & layout':'Explore Plots';
  return <section id="venture-plots" className="pb-browser" aria-label={heading}>
    <div className="pb-heading"><div><p className="lp-eyebrow">FIND YOUR SPACE</p><h2>{heading}</h2></div><button className="lp-button lp-button-outline" disabled={pending} onClick={()=>void refresh()}>{pending?'Refreshing…':'Refresh inventory'}</button></div>
    {where==='explore'&&<div className="pb-ventures" aria-label="Choose a venture">{(valid?.ventures??[{id:'grove',name:'River Oaks Phase-II',kind:'real'},{id:'meadows',name:'Radiant Meadows',kind:'fictional'}]).map(v=><button key={v.id} aria-pressed={v.id===c.ventureId} onClick={()=>change({ventureId:v.id,plotId:'',filters:{...EMPTY_FILTERS},query:'',campaignId:'',sort:'number'})}><strong>{v.name}</strong><small>{v.kind==='real'?'Client-supplied venture':'Fictional demo venture'}</small></button>)}</div>}
    {c.error&&<p role="alert" className="pb-notice">{c.error} <button onClick={()=>{window.location.hash=where==='venture'?browseHref(browseContext(''),'venture'):browseHref(browseContext(''));}}>Reset browsing link</button></p>}
    {error&&<p role="alert" className="pb-notice">{error} <button onClick={()=>void refresh()}>Retry inventory</button></p>}
    {!valid?<p role="status">{pending?'Loading current inventory…':'Inventory unavailable. No availability has been assumed.'}</p>:<>
      <p className="pb-note">{valid.venture.kind==='real'?'Client-supplied inventory':'Fictional inventory'} · Simulated prices &amp; bookings. Confirm live availability with the team. <span>Captured {new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date(valid.capturedAt))} IST</span></p>
      <div className="pb-counts" aria-label="Whole venture inventory"><strong>{counts!.plots} plots</strong>{counts!.mapped>0&&<span>{counts!.mapped} mapped parcels · {counts!.matched} matched source records</span>}<span>{counts!.available} available to book</span>{Object.entries(counts!.statuses).filter(([,n])=>n>0).map(([status,n])=><span key={status}>{n} {status}</span>)}</div>
      {currentCampaign&&<aside className="pb-campaign"><div><span className="lp-eyebrow">CURRENT DEMO CAMPAIGN</span><strong>{currentCampaign.headline}</strong><p>{currentCampaign.message}</p></div><p><b>{currentCampaign.discount.basisPoints/100}% off base only</b><br/>Selected plots · {valid.plots.filter(p=>valid.facts[p.id].bookable&&valid.offers[p.id]?.campaignId===currentCampaign.id).length} eligible available plots</p></aside>}
      {c.campaignId&&!valid.campaigns.some(p=>p.id===c.campaignId)&&<p className="pb-note">The linked offer is no longer available for this venture. Current plot prices and ordinary browsing remain available.</p>}
      <div className="pb-toolbar"><div className="pb-filters"><label>Plot number<input value={c.query} maxLength={40} placeholder="e.g. 12" onChange={e=>change({query:e.target.value},true)}/></label>
        <label>Availability<select value={c.filters.status} onChange={e=>change({filters:{...c.filters,status:e.target.value}})}><option value="">All statuses</option>{[...STATUSES,'Needs review'].map(s=><option key={s}>{s}</option>)}</select></label>
        <label>Area · sq yd<select value={c.filters.area} onChange={e=>change({filters:{...c.filters,area:e.target.value}})}><option value="">All areas</option>{[...new Set(valid.plots.filter(p=>!p.sourceMissing).map(p=>p.area))].sort((a,b)=>a-b).map(a=><option key={a} value={a}>{areaText(a)}{valid.plots.some(p=>p.area!==a&&areaText(p.area)===areaText(a))?' · '+valid.plots.filter(p=>p.area===a).map(plotNumber).slice(0,3).join(', '):''}</option>)}</select></label>
        <label>Facing<select value={c.filters.facing} onChange={e=>change({filters:{...c.filters,facing:e.target.value}})}><option value="">All directions</option>{['North','South','East','West'].map(s=><option key={s}>{s}</option>)}</select></label>
        <label>Price · total<select value={c.filters.price} onChange={e=>change({filters:{...c.filters,price:e.target.value}})}><option value="">All prices</option><option value="under">Under ₹35 lakh</option><option value="mid">₹35–45 lakh</option><option value="over">Above ₹45 lakh</option></select></label>
        <label>Sort<select value={c.sort} onChange={e=>change({sort:e.target.value as BrowseContext['sort']})}><option value="number">Plot number</option><option value="price-asc">Price: low to high</option><option value="area-asc">Area: low to high</option></select></label></div>
        <div className="pb-results"><span role="status">{matching.length} matching plots</span><button className="text-button" onClick={clear}>Clear filters</button><div className="pb-toggle" aria-label="Plot view"><button aria-pressed={c.view==='layout'} onClick={()=>change({view:'layout'})}>Layout</button><button aria-pressed={c.view==='list'} onClick={()=>change({view:'list'})}>List</button></div></div>
      </div>
      {c.plotId&&!selected&&<p role="alert" className="pb-notice">The selected plot does not belong to this venture or is unavailable. Select a plot from this inventory.</p>}
      <div className="pb-grid"><div className="pb-map-list">
        {!matching.length&&<div className="pb-empty"><h3>No matching plots</h3><p>Adjust the filters to see more of this venture.</p><button className="lp-button lp-button-outline" onClick={clear}>Clear filters</button></div>}
        {c.view==='layout'&&valid.plots.some(p=>p.sitePlan)?<RiverOaksMap key={valid.venture.id} venture={valid.venture} plots={valid.plots} snapshot={valid} matchingIds={matchingIds} filters={c.filters} selected={selected} onSelect={select} onFind={id=>change({plotId:id,filters:{...EMPTY_FILTERS},query:''})}/>:<>
          {c.view==='layout'&&<p className="pb-note">No mapped plan is available for this fictional venture. Use the plot list.</p>}
          <div className="pb-list" aria-label="Plot list">{matching.map(p=><button key={p.id} aria-pressed={selected?.id===p.id} onClick={()=>select(p.id)}><strong>Plot {plotNumber(p)}</strong><Badge status={valid.facts[p.id].status}/><span>{p.sourceMissing?'Area unverified':areaText(p.area)+' sq yd'} · {p.facing}</span><span>{valid.facts[p.id].price?money(valid.facts[p.id].price!.total)+' · Demo':'Price unavailable'}</span></button>)}</div>
        </>}
      </div><aside ref={detailRef} tabIndex={-1} className="pb-detail" aria-label="Selected plot details">
        {!selected||!fact?<div className="pb-empty"><p className="lp-eyebrow">YOUR SELECTED PLOT</p><h3>A place for your plans</h3><p>Select a parcel on the layout or choose from the list to review its details.</p></div>:<>
          <p className="lp-eyebrow">YOUR SELECTED PLOT</p><div className="pb-detail-title"><h3>Plot {plotNumber(selected)}</h3><Badge status={fact.status}/></div><p>{valid.venture.name}</p>
          {!matchingIds.has(selected.id)&&<p className="pb-notice">This selection is outside the current results. <button onClick={clear}>Clear filters</button></p>}
          <PlotFacts plot={selected}/>{fact.issue&&<p className="pb-note">{fact.issue}</p>}<details><summary>Measurements &amp; source</summary><PlotSourceDetails plot={selected}/></details>
          {fact.price?<div className="pb-price"><p>Current public price · Simulated</p><dl>{[['Base price',fact.price.base],['Additional premium',fact.price.premium],['Campaign discount',-fact.price.discount],['Total price',fact.price.total],['Booking amount',fact.price.booking]].map(([label,amount])=><div key={label}><dt>{label}</dt><dd>{money(amount as number)}</dd></div>)}</dl><small>Whole-number area is for display. Prices use the exact recorded measurement.</small>{plotCampaign?<p>{plotCampaign.headline} · {plotCampaign.discount.basisPoints/100}% off base only.</p>:<p>No current campaign discount for this plot.</p>}</div>:<p>Current public price unavailable. Existing customer terms remain private.</p>}
          <Exclusions/>{fact.bookable&&!c.error&&selected.ventureId==='grove'?<a className={'lp-button'+(pending?' pb-disabled':'')} aria-disabled={pending} onClick={e=>{if(pending)e.preventDefault();}} href={bookingHref(c,where)}>Book Plot</a>:<p className="pb-note">{selected.ventureId!=='grove'?'Booking this fictional venture is not available in the server customer journey.':'Booking is unavailable for this plot.'}</p>}
          {!selected.sourceMissing&&<button className="lp-button lp-button-outline" disabled={pending||!!c.error} onClick={openVisit}>Book a Site Visit</button>}
          {!selected.sourceMissing&&!c.error&&<button className="lp-button lp-button-outline" disabled={pending} onClick={()=>setEnquiry(true)}>Send an Enquiry</button>}
          <small>Selection creates no hold, enquiry or payment.</small>
        </>}
        {where==='venture'?<a className="pb-return" href={browseHref(c)}>Continue in Explore Plots →</a>:valid.venture.id==='grove'?<a className="pb-return" href={browseHref({...c,section:'plots'},'venture')}>← Venture overview</a>:<a className="pb-return" href="#home">Public website</a>}
      </aside></div>
    </>}
    {enquiry&&valid&&selected&&<GeneralEnquiryDialog key={selected.id} ventureId={valid.venture.id} plotId={selected.id} campaignId={visitCampaign?.id} context={valid.venture.name+' · Plot '+plotNumber(selected)} onClose={()=>setEnquiry(false)}/>}
    {visit&&valid&&<SiteVisitDialog ventureId={valid.venture.id} plotId={visit.plotId} campaignId={visit.campaignId} context={valid.venture.name+(visit.plotId?' · Plot '+plotNumber(valid.plots.find(p=>p.id===visit.plotId)!):'')} onClose={()=>setVisit(null)}/>}
  </section>;
}
