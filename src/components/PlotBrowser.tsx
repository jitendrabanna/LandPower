import { PublicContactPanel } from './PublicContact.tsx';
import { PlotSourceDetails } from './PlotSourceDetails.tsx';
import { areaText } from '../domain/measurements.ts';
import { campaignsIn, campaignOffer, offerForPlot, currentPrice, pricedPlot } from '../domain/offers.ts';
import { campaignCounts } from '../domain/marketing.ts';
import { Fragment, useRef, useState } from 'react';
import type { DemoStore } from '../persistence/demoStorage.ts';
import type { WebsiteScope, WebsiteCta } from '../domain/websiteTypes.ts';
import { PublicWebsiteRegion, WebsiteFaqs, useWebsitePublic, websiteDestination } from './WebsitePresentation.tsx';
import type { CSSProperties, Dispatch, SetStateAction } from 'react';
import { BRAND } from '../config/brand.ts';
import { plotsFor, plotNumber } from '../domain/catalog.ts';
import { countsFor, EMPTY_FILTERS, matchesFilters, statusFor, plotStatusLabel, STATUSES } from '../domain/inventory.ts';
import { offerPercent } from '../domain/pricing.ts';
import type { DemoState, Plot, PlotFilters, VentureId } from '../domain/types.ts';
import { money } from '../utils/format.ts';
import { Icon } from './Icon.tsx';
import { Badge, Exclusions, PlotFacts, PriceBreakdown } from './shared.tsx';
import { VentureReference } from './VentureReference.tsx';
import { RiverOaksMap } from './RiverOaksMap.tsx';

export interface BrowsePreferences {
  ventureId: VentureId;
  layout: 'layout' | 'list';
  ventures: Record<VentureId, { selectedId: string; filters: PlotFilters }>;
}
export function initialBrowsePreferences(): BrowsePreferences {
  return {ventureId:'grove', layout:'layout', ventures:{
    grove:{selectedId:'RO-012', filters:{...EMPTY_FILTERS}},
    meadows:{selectedId:'B-12', filters:{...EMPTY_FILTERS}},
    'palm-springs':{selectedId:'',filters:{...EMPTY_FILTERS}},
  }};
}
interface Props { state: DemoState; store: DemoStore; storageError: string; preferences: BrowsePreferences; onPreferences: Dispatch<SetStateAction<BrowsePreferences>>; onBook: (plot: Plot) => void; onEnquire:(ventureId:VentureId,plotId?:string,campaignId?:string)=>void }
function Filter({ name, label, value, options, onChange }: {
  name: keyof PlotFilters; label: string; value: string; options: [string, string][];
  onChange: (name: keyof PlotFilters, value: string) => void;
}) {
  return <label className="filter"><span className="sr-only">{label}</span>
    <select aria-label={label} value={value} onChange={e => onChange(name, e.target.value)}>
      <option value="">{label}: All</option>{options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
    </select>
  </label>;
}
export function PlotBrowser({ state, store, storageError, preferences, onPreferences, onBook, onEnquire }: Props) {
  const {ventureId, layout} = preferences;
  const homeScope: WebsiteScope = { familyId: 'home', kind: 'home', ventureId: null };
  const ventureScope: WebsiteScope = { familyId: `venture:${ventureId}`, kind: 'venture', ventureId };
  const homeContent = useWebsitePublic(store, state, homeScope), ventureContent = useWebsitePublic(store, state, ventureScope);
  const [ctaMessage, setCtaMessage] = useState('');
  const handleWebsiteCta = (scope: WebsiteScope, cta: WebsiteCta) => {
    try {
      const action = websiteDestination(store.getSnapshot().data, scope, cta); setCtaMessage('');
      if (action.action === 'ENQUIRE_VENTURE') {
        if (state.workspace.context.mode !== 'customer') { setCtaMessage('Use View customer site from your Workspace to open the prepared-customer enquiry flow.'); return; }
        onEnquire(action.ventureId as VentureId); return;
      }
      if (action.action === 'VIEW_VENTURE_PLOTS') onPreferences(p => ({ ...p, ventureId: action.ventureId as VentureId }));
      if (action.action !== 'NONE') requestAnimationFrame(() => { const section = document.getElementById('explore-plots-section'); section?.focus(); section?.scrollIntoView({ block: 'start' }); });
    } catch { setCtaMessage('This website action is unavailable. Refresh and review the current venture.'); }
  };
  const {selectedId, filters} = preferences.ventures[ventureId];
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const setLayout = (layout: BrowsePreferences['layout']) => onPreferences(p => ({...p, layout}));
  const setSelectedId = (id: string, reveal = true) => {
    onPreferences(p => ({...p, ventures:{...p.ventures, [ventureId]:{...p.ventures[ventureId], selectedId:id}}}));
    if (reveal) requestAnimationFrame(() => {
      detailHeading.current?.focus({preventScroll:true});
      detailHeading.current?.scrollIntoView({block:'start', behavior:'instant'});
    });
  };
  const setFilters = (next: PlotFilters) => onPreferences(p => ({...p, ventures:{...p.ventures, [ventureId]:{...p.ventures[ventureId], filters:next}}}));
  const ventures = state.catalog.ventures;
  const venture = ventures.find(v => v.id === ventureId)!;
  const campaigns = campaignsIn(state.catalog).filter(c=>c.ventureId===ventureId&&c.status==='Active'&&campaignCounts(c,state).available>0);
  const plots = plotsFor(ventureId, state.catalog);
  const matching = plots.filter(p => matchesFilters(p, filters, state));
  const selected = matching.find(p => p.id === selectedId) ?? matching[0];
  const counts = countsFor(ventureId, state);
  const activeFilters = Object.values(filters).some(Boolean);
  const clear = () => setFilters(EMPTY_FILTERS);
  const changeFilter = (name: keyof PlotFilters, value: string) => setFilters({ ...filters, [name]: value });

  return <main id="main" tabIndex={-1} aria-label="Explore Plots" className="main explore-main">
    <section className="hero"><div className="hero-copy">
      <span className="stage-label">{BRAND.stage} <span>·</span> CUSTOMER DEMO</span>
      <h1>{BRAND.tagline}</h1><PublicWebsiteRegion read={homeContent} onAction={cta => handleWebsiteCta(homeScope, cta)} />
      <small>Demo introduction · {BRAND.credit}</small>
    </div></section>
    <section className="venture-row" aria-label="Choose a venture">
      {ventures.map(v => <button key={v.id} className={`venture-card ${v.id === ventureId ? 'selected' : ''}`} aria-pressed={v.id === ventureId} onClick={() => {
        onPreferences(p => ({...p, ventureId:v.id}));
      }}>
        <span className="venture-copy"><strong>{v.name}</strong><span>{v.location} · {v.region}</span>
          <span className="venture-tags"><small>{v.kind === 'real' ? 'Real venture' : 'Fictional venture'}</small><small>{plotsFor(v.id, state.catalog).length} {v.kind==='real'?'mapped':'demo'} plots</small><small className="available-count">{countsFor(v.id, state).Available} available</small></span>
        </span><span className="radio-marker">{v.id === ventureId && <Icon name="check" />}</span>
      </button>)}
      {campaigns.length>0&&<aside className="campaign campaign-offers"><Icon name="leaf"/><div>{campaigns.map(c=><article key={c.id}><span className="eyebrow">DEMO CAMPAIGN</span><strong>{c.title}</strong><p>{c.message}</p><span>{offerPercent(campaignOffer(c))} off base only · Offer on selected plots · {campaignCounts(c,state).available} available now</span></article>)}</div></aside>}
    </section>
    <VentureReference key={venture.id} venture={venture} plotCount={plots.length} />
    <button className="text-button" onClick={()=>onEnquire(venture.id)}>Enquire about this venture</button>
    {venture.description&&<p className="venture-description">{venture.description}</p>}
    {ventureContent.value?.status !== 'DEFAULT' && <section className="cms-public-venture" aria-label="Additional venture presentation"><PublicWebsiteRegion read={ventureContent} onAction={cta => handleWebsiteCta(ventureScope, cta)} /></section>}
    {ctaMessage && <p className="notice warning" role="status">{ctaMessage}</p>}
    <section className="explore-section" id="explore-plots-section" tabIndex={-1}>
      <div className="explore-toolbar"><div className="section-title"><span className="eyebrow">FIND YOUR SPACE</span><h2>Explore Plots</h2>
        <p><strong>{plots.length} {venture.kind==='real'?'mapped':'demo'} plots</strong>{STATUSES.map(s => <Fragment key={s}><span>·</span><b className={`count-${s.toLowerCase()}`}>{counts[s]} {s}</b></Fragment>)}</p>
      </div><div className="view-switch" aria-label="Plot display">
        <button onClick={() => setLayout('layout')} className={layout === 'layout' ? 'active' : ''} aria-pressed={layout === 'layout'}><Icon name="grid" />Layout</button>
        <button onClick={() => setLayout('list')} className={layout === 'list' ? 'active' : ''} aria-pressed={layout === 'list'}><Icon name="list" />List</button>
      </div></div>
      <div className="filters-row"><div className="filters">
        <Filter name="status" label="Availability" value={filters.status} options={STATUSES.map(s => [s, s])} onChange={changeFilter} />
        <Filter name="area" label="Area" value={filters.area} options={[...new Set(plots.map(p=>p.area))].sort((a,b)=>a-b).map(n => [String(n), `${areaText(n)} sq yd`])} onChange={changeFilter} />
        <Filter name="facing" label="Facing" value={filters.facing} options={['East', 'West', 'North', 'South'].map(s => [s, s])} onChange={changeFilter} />
        <Filter name="price" label="Price" value={filters.price} options={[[ 'under', 'Below ₹35 lakh'], ['mid', '₹35–45 lakh'], ['over', 'Above ₹45 lakh']]} onChange={changeFilter} />
        {activeFilters && <button className="text-button" onClick={clear}>Clear filters</button>}
      </div><span className="filter-helper" role="status">{activeFilters ? `${matching.length} matching plots` : 'Select a plot to see the details'}</span></div>
      <p className="sr-only" role="status" aria-atomic="true">{selected ? `Plot ${plotNumber(selected)} selected. ${plotStatusLabel(selected, state)}. ${areaText(selected.area)} square yards${selected.sourceRecord?' SUDA area':selected.sitePlan?' demo area':''}.` : 'No plots match these filters.'}</p>
      {!(venture.id==='grove' && plots.some(p=>p.sitePlan)) && <div className="reference-key" aria-label="Plot colour key"><span><i className="legend-swatch available" />White · Available</span><span><i className="legend-swatch booked" />Gold · Booked</span><span><i className="legend-swatch registered" />Rose · Registered</span><span><i className="legend-swatch restricted" />Hatched · Unverified / restricted</span></div>}
      <div className="browse-grid">
        {layout === 'layout' ? (venture.id==='grove' && plots.some(p=>p.sitePlan) ? <RiverOaksMap venture={venture} plots={plots} state={state} filters={filters} selected={selected} onSelect={setSelectedId} onFind={id=>onPreferences(p=>({...p,ventures:{...p.ventures,[ventureId]:{selectedId:id,filters:{...EMPTY_FILTERS}}}}))}/> : <div className="layout-card">
          <div className="map-heading"><span><Icon name="map" />{venture.name}<span className="map-subtitle">Illustrative demo layout</span></span><span className="north">N <Icon name="compass" /></span></div>
          <div className="plot-map-scroll" tabIndex={0} role="region" aria-label={`${venture.name} plot layout`}><div className="plot-map">
            {Array.from({ length: 16 }, (_, i) => <Fragment key={i}>
              <i style={{ '--x': `${i * 6.2 + 3}%`, '--s': .7 + i % 3 * .15 } as CSSProperties} className="tree tree-top" />
              <i style={{ '--x': `${i * 6.2 + 3}%`, '--s': .8 + i % 2 * .15 } as CSSProperties} className="tree tree-bottom" />
            </Fragment>)}
            <div className="perimeter-road"><div className="plot-grid">{plots.map(p => {
              const status = statusFor(p, state); const included = matchesFilters(p, filters, state);
              return <button key={p.id} className={`map-plot ${status.toLowerCase()} ${p.id === selected?.id ? 'selected' : ''} ${!included ? 'filtered' : ''}`}
                onClick={() => setSelectedId(p.id)} aria-label={`Plot ${plotNumber(p)}, ${plotStatusLabel(p, state)}, ${areaText(p.area)} square yards`} aria-pressed={p.id === selected?.id} disabled={!included}>
                <strong>{plotNumber(p)}</strong><span>{p.restrictionReason ?? status}</span>{p.id === selected?.id && <span className="plot-selected-mark"><Icon name="check" /></span>}
              </button>;
            })}</div></div>
          </div>
          </div><p className="map-scroll-hint">Swipe, or focus the layout and use arrow keys, to see all plots.</p>
          <div className="map-legend"><span>Illustrative layout · Not to scale</span><div>{STATUSES.map(s => <span key={s}><i className={`legend-swatch ${s.toLowerCase()}`} />{s} ({counts[s]})</span>)}</div></div>
          {!matching.length && <div className="map-empty">No plots match these filters. <button className="text-button" onClick={clear}>Clear filters</button></div>}
        </div>) : <div className="list-card">
          <div className="list-heading"><strong>{venture.name}</strong><span>{venture.kind==='real'?'Plan numbers · Source measurements · Simulated prices':'Illustrative sample plots'}</span></div>
          <div className="table-scroll"><table className="plots-table"><thead><tr><th>Plot</th><th>Area</th><th className="facing-column">Facing</th><th className="price-column">Sample price</th><th>Status</th><th><span className="sr-only">Select</span></th></tr></thead>
            <tbody>{matching.map(p => <tr key={p.id} className={p.id === selected?.id ? 'selected' : ''} onClick={() => setSelectedId(p.id)}>
              <td><button className="plot-link" aria-label={`Select plot ${plotNumber(p)}, ${plotStatusLabel(p, state)}`} aria-pressed={p.id === selected?.id} onClick={event => {event.stopPropagation(); setSelectedId(p.id);}}>{plotNumber(p)}</button></td>
              <td>{areaText(p.area)} <span>sq yd</span></td><td className="facing-column">{p.facing}</td><td className="price-column">{money(currentPrice(p,state).total)}</td><td><Badge status={statusFor(p, state)} label={plotStatusLabel(p, state)} /></td><td><Icon name={p.id === selected?.id ? 'checkCircle' : 'chevron'} /></td>
            </tr>)}</tbody>
          </table></div>
          {!matching.length && <div className="no-results"><Icon name="map" /><h3>No matching plots</h3><p>Try another area, facing, price, or availability.</p><button className="button secondary" onClick={clear}>Clear filters</button></div>}
          <div className="list-footer">Showing {matching.length} of {plots.length} {venture.kind==='real'?'mapped':'sample'} plots</div>
        </div>}
        {selected ? <aside className="detail-card" aria-label="Selected plot details">
          <div className="detail-heading"><div><span className="eyebrow">YOUR SELECTED PLOT</span><h2 ref={detailHeading} tabIndex={-1}>Plot {plotNumber(selected)}</h2></div><Badge status={statusFor(selected, state)} label={plotStatusLabel(selected, state)} /></div>
          <div className="detail-location"><Icon name="pin" /><div><strong>{venture.name}</strong><span>{venture.location} · {venture.region}</span></div></div>
          {selected.sitePlan&&<div className="plan-detail-note"><strong>{selected.sitePlan.section}</strong><p>Position follows the supplied plan. Facing is indicative. {selected.sourceRecord?'Measurements below come from the supplied inventory. Prices and bookings remain simulated.':'Area, dimensions and prices below are sample booking inputs.'}</p>{selected.sitePlan.note&&<p>{selected.sitePlan.note}</p>}</div>}
          {statusFor(selected, state) !== 'Available' && <div className={`notice ${statusFor(selected, state) === 'Booked' ? 'error' : 'warning'}`}>{selected.restrictionReason ? 'Mortgage plot · Restricted from booking.' : `This plot is ${statusFor(selected, state)}.`} Choose an available plot.</div>}
          <PlotSourceDetails plot={selected} acceptedPlot={state.purchases.find(p=>p.plot.id===selected.id)?.plot}/><PlotFacts plot={pricedPlot(selected,state)} /><PriceBreakdown plot={pricedPlot(selected,state)} offer={offerForPlot(selected,state.catalog,state.purchases)} label={['Booked','Sold','Registered'].includes(statusFor(selected,state))?'Accepted / protected price':'Sale price'} /><Exclusions />
          <button className="button primary book-button" onClick={() => onBook(selected)} disabled={statusFor(selected, state) !== 'Available' || !!storageError}>Book Plot<Icon name="home" /></button>
          <button className="button secondary" onClick={()=>onEnquire(venture.id,selected.id)} disabled={!!storageError}>Enquire about this plot</button>
          <p className="secure-note"><Icon name="checkCircle" />Simple booking. Simulated payment.</p>
        </aside> : <aside className="detail-card blank-detail"><Icon name="map" /><h2>A place for your next chapter</h2><p>Clear your filters to explore the available plots.</p></aside>}
      </div>
    </section>
    {homeContent.value?.content && <WebsiteFaqs content={homeContent.value.content} />}
  <PublicContactPanel store={store} state={state}/></main>;
}
