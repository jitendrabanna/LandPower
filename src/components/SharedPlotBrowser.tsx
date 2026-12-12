import {useHeaderLocale} from './useHeaderLocale.ts';
import {publicMoney,publicTime} from '../domain/publicLocale.ts';
import { usePublicText } from './usePublicText.ts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../portal/api.ts';
import { browseContext, browseCounts, browseHref, matchingPlots } from '../domain/plotBrowse.ts';
import type { BrowseContext, BrowseSnapshot } from '../domain/plotBrowse.ts';
import { EMPTY_FILTERS, STATUSES } from '../domain/inventory.ts';
import { plotNumber } from '../domain/catalog.ts';
import { areaText } from '../domain/measurements.ts';
import { RiverOaksMap } from './RiverOaksMap.tsx';
import { Badge, PlotFacts } from './shared.tsx';
import { PlotSourceDetails } from './PlotSourceDetails.tsx';
import { GeneralEnquiryDialog } from './GeneralEnquiryDialog.tsx';
import { SiteVisitDialog } from './SiteVisitDialog.tsx';
import { promotionOrigin, rememberPromotionOrigin } from '../domain/promotionSession.ts';
import { CurrentOffer } from './CurrentOffer.tsx';
import { PUBLIC_OFFER_COPY } from '../domain/publicOffer.ts';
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
  const t=usePublicText(),[locale]=useHeaderLocale(),money=(amount:number)=>publicMoney(locale,amount);
  const c=browseContext(hash,where==='venture'),detailRef=useRef<HTMLElement>(null);
  const [enquiry,setEnquiry]=useState(false);
  const [visit,setVisit]=useState<{plotId?:string;campaignId?:string}|null>(null);
  const change=(patch:Partial<BrowseContext>,replace=false)=>{
    const next={...c,...patch,error:''},href=browseHref(next,where);
    if(replace){window.history.replaceState(null,'',href);window.dispatchEvent(new HashChangeEvent('hashchange'));}else window.location.hash=href;
  };
  const valid=data?.venture.id===c.ventureId?data:null;
  const priceFilterUnavailable=!!valid?.simulation&&!!(c.filters.price||c.sort==='price-asc');
  const matching=valid&&!priceFilterUnavailable?matchingPlots(valid,c):[],matchingIds=new Set(matching.map(p=>p.id));
  const selected=valid?.plots.find(p=>p.id===c.plotId),fact=selected?valid?.facts[selected.id]:null;
  const select=(id:string,reveal=true)=>{change({plotId:id});if(reveal)requestAnimationFrame(()=>{detailRef.current?.focus({preventScroll:true});detailRef.current?.scrollIntoView({block:'nearest'});});};
  const counts=valid?browseCounts(valid):null;
  const originCampaign=valid?.campaigns.find(p=>p.id===(c.campaignId||promotionOrigin(c.ventureId)));
  const plotCampaign=selected?valid?.campaigns.find(p=>p.id===valid.offers[selected.id]?.campaignId):undefined;
  const visitCampaign=selected?(originCampaign?.id===plotCampaign?.id?originCampaign:undefined):originCampaign;
  const openVisit=()=>{if(c.error||!valid||(c.plotId&&!selected))return;if(visitCampaign)rememberPromotionOrigin(visitCampaign.venture.id,visitCampaign.id);setVisit({plotId:selected&&!selected.sourceMissing?selected.id:undefined,campaignId:visitCampaign?.id});};
  const clear=()=>change({filters:{...EMPTY_FILTERS},query:'',sort:'number'});
  const heading=where==='venture'?'Plots & layout':'Explore Plots';
  return <section id="venture-plots" className="pb-browser" aria-label={t(heading)}>
    {where==='venture'&&<CurrentOffer data={valid} campaignId={c.campaignId||promotionOrigin(c.ventureId)||''} plotId={c.plotId} pending={pending} error={error} onRetry={()=>void refresh()} onVisit={openVisit}/>}
    <div className="pb-heading"><div><p className="lp-eyebrow">{t("FIND YOUR SPACE")}</p><h2>{t(heading)}</h2></div><button className="lp-button lp-button-outline" disabled={pending} onClick={()=>void refresh()}>{t(pending?'Refreshing…':'Refresh inventory')}</button></div>
    {where==='explore'&&<div className="pb-ventures" aria-label={t("Choose a venture")}>{(valid?.ventures??[]).map(v=><button key={v.id} aria-pressed={v.id===c.ventureId} onClick={()=>change({ventureId:v.id,plotId:'',filters:{...EMPTY_FILTERS},query:'',campaignId:'',sort:'number'})}><strong>{v.name}</strong><small>{t("View venture")}</small></button>)}</div>}
    {c.error&&<p role="alert" className="pb-notice">{t('Review the selected venture, plot and request details before trying again.')} <button onClick={()=>{window.location.hash=where==='venture'?browseHref(browseContext(''),'venture'):browseHref(browseContext(''));}}>{t("Reset browsing link")}</button></p>}
    {error&&<p role="alert" className="pb-notice">{t('Inventory unavailable. No availability has been assumed.')} <button onClick={()=>void refresh()}>{t("Retry inventory")}</button></p>}
    {!valid?<p className="pb-initial-loading" role="status">{t(pending?'Loading current inventory…':'Inventory unavailable. No availability has been assumed.')}</p>:<>
      <p className="pb-note">{t(valid.simulation?PUBLIC_OFFER_COPY.pricing:'Availability may change. Confirm current terms before booking.')} <span>{t('Updated {time} IST',{time:publicTime(locale,valid.capturedAt)})}</span></p>
      <div className="pb-counts" aria-label={t("Whole venture inventory")}><strong>{t('{count} plots',{count:counts!.plots})}</strong><span>{t('{count} available in listed inventory',{count:counts!.available})}</span>{Object.entries(counts!.statuses).filter(([s,n])=>s!=='Available'&&n>0).map(([status,n])=><span key={status}>{n} {t(status)}</span>)}</div>
      {where==='explore'&&<CurrentOffer data={valid} campaignId={c.campaignId||promotionOrigin(c.ventureId)||''} plotId={c.plotId} pending={pending} error={error} onRetry={()=>void refresh()} onVisit={openVisit}/>}
      <div className="pb-toolbar"><div className="pb-filters"><label>{t("Plot number")}<input value={c.query} maxLength={40} placeholder={t("e.g. 12")} onChange={e=>change({query:e.target.value},true)}/></label>
        <label>{t("Availability")}<select value={c.filters.status} onChange={e=>change({filters:{...c.filters,status:e.target.value}})}><option value="">{t("All statuses")}</option>{[...STATUSES,'Needs review'].map(s=><option key={s} value={s}>{t(s)}</option>)}</select></label>
        <label>{t("Area · sq yd")}<select value={c.filters.area} onChange={e=>change({filters:{...c.filters,area:e.target.value}})}><option value="">{t("All areas")}</option>{[...new Set(valid.plots.filter(p=>!p.sourceMissing).map(p=>p.area))].sort((a,b)=>a-b).map(a=><option key={a} value={a}>{areaText(a)}{valid.plots.some(p=>p.area!==a&&areaText(p.area)===areaText(a))?' · '+valid.plots.filter(p=>p.area===a).map(plotNumber).slice(0,3).join(', '):''}</option>)}</select></label>
        <label>{t("Facing")}<select value={c.filters.facing} onChange={e=>change({filters:{...c.filters,facing:e.target.value}})}><option value="">{t("All directions")}</option>{['North','South','East','West'].map(s=><option key={s} value={s}>{t(s)}</option>)}</select></label>
        <label>{t("Price · total")}<select disabled={valid.simulation} title={valid.simulation?t('Current prices are unavailable'):undefined} value={c.filters.price} onChange={e=>change({filters:{...c.filters,price:e.target.value}})}><option value="">{t(valid.simulation?'Prices unavailable':'All prices')}</option><option value="under">{t("Under ₹35 lakh")}</option><option value="mid">{t("₹35–45 lakh")}</option><option value="over">{t("Above ₹45 lakh")}</option></select></label>
        <label>{t("Sort")}<select value={c.sort} onChange={e=>change({sort:e.target.value as BrowseContext['sort']})}><option value="number">{t("Plot number")}</option><option value="price-asc" disabled={valid.simulation}>{t("Price: low to high")}</option><option value="area-asc">{t("Area: low to high")}</option></select></label></div>
        <div className="pb-results"><span role="status">{t('{count} matching plots',{count:matching.length})}</span><button className="text-button" onClick={clear}>{t("Clear filters")}</button><div className="pb-toggle" aria-label={t("Plot view")}><button aria-pressed={c.view==='layout'} onClick={()=>change({view:'layout'})}>{t("Layout")}</button><button aria-pressed={c.view==='list'} onClick={()=>change({view:'list'})}>{t("List")}</button></div></div>
      </div>
      {priceFilterUnavailable&&<p role="alert" className="pb-notice">{t("Current prices are unavailable, so the price filter or sort in this link cannot be applied.")}<button onClick={()=>change({filters:{...c.filters,price:''},sort:'number'})}>{t("Remove price filter and sort")}</button></p>}
      {c.plotId&&!selected&&<p role="alert" className="pb-notice">{t("The selected plot does not belong to this venture or is unavailable. Select a plot from this inventory.")}</p>}
      <div className="pb-grid"><div className="pb-map-list">
        {!matching.length&&<div className="pb-empty"><h3>{t("No matching plots")}</h3><p>{t("Adjust the filters to see more of this venture.")}</p><button className="lp-button lp-button-outline" onClick={clear}>{t("Clear filters")}</button></div>}
        {c.view==='layout'&&valid.plots.some(p=>p.sitePlan)?<RiverOaksMap key={valid.venture.id} venture={valid.venture} plots={valid.plots} snapshot={valid} matchingIds={matchingIds} filters={c.filters} selected={selected} onSelect={select} onFind={id=>change({plotId:id,filters:{...EMPTY_FILTERS},query:''})}/>:<>
          {c.view==='layout'&&<p className="pb-note">{t("No mapped plan is available for this fictional venture. Use the plot list.")}</p>}
          <div className="pb-list" aria-label={t("Plot list")}>{matching.map(p=><button key={p.id} aria-pressed={selected?.id===p.id} onClick={()=>select(p.id)}><strong>{t('Plot {plotNumber}',{plotNumber:plotNumber(p)})}</strong><Badge localized status={valid.facts[p.id].status}/><span>{p.sourceMissing?t('Area unverified'):areaText(p.area)+' '+t('sq yd')} · {t(p.facing)}</span><span>{!valid.simulation&&valid.facts[p.id].price?money(valid.facts[p.id].price!.total):t('Request current price')}</span></button>)}</div>
        </>}
      </div><aside ref={detailRef} tabIndex={-1} className="pb-detail" aria-label={t("Selected plot details")}>
        {!selected||!fact?<div className="pb-empty"><p className="lp-eyebrow">{t("YOUR SELECTED PLOT")}</p><h3>{t("A place for your plans")}</h3><p>{t("Select a parcel on the layout or choose from the list to review its details.")}</p></div>:<>
          <p className="lp-eyebrow">{t("YOUR SELECTED PLOT")}</p><div className="pb-detail-title"><h3>{t('Plot {plotNumber}',{plotNumber:plotNumber(selected)})}</h3><Badge localized status={fact.status}/></div><p>{valid.venture.name}</p>
          {!matchingIds.has(selected.id)&&<p className="pb-notice">{t("This selection is outside the current results.")}<button onClick={clear}>{t("Clear filters")}</button></p>}
          <PlotFacts plot={selected} publicView/>{fact.issue&&<p className="pb-note">{t(fact.issue)}</p>}<details><summary>{t("Plot measurements")}</summary><PlotSourceDetails plot={selected} publicView/></details>
          {!valid.simulation&&fact.price?<div className="pb-price"><p>{t("Current price")}</p><dl>{[['Base price',fact.price.base],['Additional premium',fact.price.premium],['Campaign discount',-fact.price.discount],['Total price',fact.price.total],['Booking amount',fact.price.booking]].map(([label,amount])=><div key={label}><dt>{t(String(label))}</dt><dd>{money(amount as number)}</dd></div>)}</dl><small>{t("Whole-number area is for display. Prices use the exact recorded measurement.")}</small>{plotCampaign?<p>{t(plotCampaign.headline)} · {t('{discount}% OFF',{discount:plotCampaign.discount.basisPoints/100})} {t('the plot base price')}</p>:<p>{t("No current campaign discount for this plot.")}</p>}<p className="fineprint">{t("Other charges are excluded from this price. Confirm the full amount before booking.")}</p></div>:<p>{t("Current price unavailable. Send an enquiry for confirmed terms.")}</p>}
          <p className="pb-note">{t("Online booking and payments are unavailable. Send an enquiry or request a site visit for confirmed terms.")}</p>
          {!selected.sourceMissing&&<button className="lp-button lp-button-outline" disabled={pending||!!c.error} onClick={openVisit}>{t("Book a Site Visit")}</button>}
          {!selected.sourceMissing&&!c.error&&<button className="lp-button lp-button-outline" disabled={pending} onClick={()=>setEnquiry(true)}>{t("Send an Enquiry")}</button>}
          <small>{t("Selection creates no hold, enquiry or payment.")}</small>
        </>}
        {where==='explore'&&(valid.venture.id==='grove'?<a className="pb-return" href={browseHref({...c,section:'plots'},'venture')}>{t("← Venture overview")}</a>:<a className="pb-return" href="#home">{t("Public website")}</a>)}
      </aside></div>
    </>}
    {enquiry&&valid&&selected&&<GeneralEnquiryDialog key={selected.id} ventureId={valid.venture.id} plotId={selected.id} campaignId={visitCampaign?.id} context={valid.venture.name+' · Plot '+plotNumber(selected)} onClose={()=>setEnquiry(false)}/>}
    {visit&&valid&&<SiteVisitDialog ventureId={valid.venture.id} plotId={visit.plotId} campaignId={visit.campaignId} context={valid.venture.name+(visit.plotId?' · Plot '+plotNumber(valid.plots.find(p=>p.id===visit.plotId)!):'')} onClose={()=>setVisit(null)}/>}
  </section>;
}
