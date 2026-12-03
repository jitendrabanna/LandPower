import { GalleryImage, useGallery } from './VentureGallery.tsx';
import { areaText } from '../domain/measurements.ts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PurchaseSupport } from './Support.tsx';
import { PurchaseRegistration } from './Registration.tsx';
import { SourceBankLinks } from './BankLoans.tsx';
import { BRAND } from '../config/brand.ts';
import { activityLabel } from '../domain/activity.ts';
import { offerDescription } from '../domain/pricing.ts';
import { ventureLabel, plotNumber } from '../domain/catalog.ts';
import type { Profile, Purchase } from '../domain/types.ts';
import { dateText, money, timeText } from '../utils/format.ts';
import { navigate } from '../hooks/useRoute.ts';
import { Icon } from './Icon.tsx';
import type { IconName } from './Icon.tsx';
import { PlotFacts } from './shared.tsx';
import type { DemoStore } from '../persistence/demoStorage.ts';
import type { DemoState } from '../domain/types.ts';
import { PurchaseCollections } from './Collections.tsx';
import { collectionProjection } from '../domain/collections.ts';
import { PurchaseDocuments } from './Documents.tsx';
import type { NavigationGuard } from './SalesCommon.tsx';
import { AccountTabs } from './SalesCommon.tsx';

function Milestones({ purchase: p }: { purchase: Purchase }) {
  const rows: [IconName, string, string, string, string][] = [
    ['checkCircle', 'Booking', 'Confirmed', 'complete', 'Your plot is reserved'],
    ['card', 'Payment', 'Booking amount received — Demo', 'complete', 'Simulated payment only'],
    ['bank', 'Booking assistance', p.loanRequest ? 'Assistance requested' : 'Not requested', p.loanRequest ? 'pending' : 'neutral', p.loanRequest ? `${p.loanRequest.bank} · Historical interest only; bank referral not submitted` : 'Self-funded at booking'],
    ['receipt', 'Registration & Handover', 'See tracking below', 'neutral', 'Separate simulated coordination'],
  ];
  return <div className="milestones">{rows.map(([icon, title, status, cls, note]) =>
    <section key={title} className={`milestone ${cls}`}><Icon name={icon} /><div><h3>{title}</h3><span className="milestone-status">{status}</span><p>{note}</p></div></section>)}</div>;
}
function AcceptedPrice({ purchase: p }: { purchase: Purchase }) {
  return <div className="purchase-price" aria-label="Accepted price breakdown">
    <div><span>Base amount</span><strong>{money(p.price.base)}</strong></div>
    <div><span>Fixed premium</span><strong>+{money(p.price.premium)}</strong></div>
    <div><span>Sample offer</span><strong>{offerDescription(p.offer)}</strong></div>
    <div><span>Discount</span><strong>−{money(p.price.discount)}</strong></div>
    <div className="accepted"><span>Accepted price</span><strong>{money(p.price.total)}</strong></div>
  </div>;
}
export function Account({ profile, purchases, selectedId, onSelect,store,state,onGuard }: {
  store:DemoStore;state:DemoState;onGuard?:NavigationGuard;
  profile: Profile; purchases: Purchase[]; selectedId: string; onSelect: (id: string) => void;
}) {
  const destinations=['Overview','Payments & Receipts','Documents','Support & Enquiries','Registration & Handover','Assistance','Activity'];
  const [section,setSection]=useState(()=>Math.max(0,Number(window.location.hash.split('/')[1])||0));
  const {gallery}=useGallery();const photo=gallery?.media.find(m=>m.hero)??gallery?.media[0];
  useEffect(()=>{const read=()=>setSection(Math.min(6,Math.max(0,Number(window.location.hash.split('/')[1])||0)));window.addEventListener('hashchange',read);return()=>window.removeEventListener('hashchange',read);},[]);
  const guards=useRef<Record<string,(proceed?:()=>void)=>boolean>>({});
  const canNavigate=useCallback((proceed?:()=>void)=>Object.values(guards.current).every(g=>g(proceed)),[]);
  const documentGuard=useCallback<NavigationGuard>(g=>{guards.current.documents=g;},[]);
  const supportGuard=useCallback<NavigationGuard>(g=>{guards.current.support=g;},[]);
  const registrationGuard=useCallback<NavigationGuard>(g=>{guards.current.registration=g;},[]);
  useEffect(()=>{onGuard?.(canNavigate);return()=>onGuard?.(()=>true);},[onGuard,canNavigate]);
  const p = purchases.find(p => p.id === selectedId) ?? purchases.at(-1);
  const balance=p?collectionProjection(state,p.id).financial:null;
  return <main id="main" tabIndex={-1} className="main account-main">
    <AccountTabs/>
    <div className="account-heading"><div><span className="eyebrow">MY ACCOUNT <span> / </span> {profile.name}</span><h1>My Purchase</h1><p>Your booking and next steps, in one place.</p></div>
      {p && purchases.length > 1 && <label className="purchase-select"><span className="sr-only">Choose a purchase</span><select value={p.id} onChange={e => {const id=e.target.value;const go=()=>onSelect(id);if(canNavigate(go))go();}} aria-label="Choose a purchase">
        {purchases.map(p => <option key={p.id} value={p.id}>{p.venture.name} · Plot {plotNumber(p.plot)}</option>)}
      </select></label>}
    </div>
    <nav className="account-destination-nav" aria-label="Purchase sections">{destinations.map((label,i)=><button className="button secondary" aria-pressed={section===i} key={label} onClick={()=>{const go=()=>{setSection(i);window.location.hash='account/'+i;};if(canNavigate(go))go();}}>{label}</button>)}</nav>
    {!p ? <section className="empty-account">
      <div className="empty-illustration"><span className="empty-tree one" /><span className="empty-tree two" /><div className="empty-plot" /><Icon name="leaf" /></div>
      <span className="eyebrow">A NEW BEGINNING AWAITS</span><h2>No purchases yet</h2><p>Your saved demo purchases will appear here.<br />Find a plot and take the first step.</p>
      <button className="button primary" onClick={() => navigate('explore/available')}><Icon name="map" />Explore Plots</button><small>Browse available plots · Prepared profile: {profile.name}</small>
    </section> : <>
      <div className="confirmation-banner"><Icon name="checkCircle" /><strong>Demo booking confirmed</strong><span>{p.id}</span><small>Saved on this browser</small></div>
      {p.ventureId==='grove'&&!p.plot.sitePlan&&<p className="legacy-booking-note">Earlier illustrative booking · This A-series record is not linked to a numbered parcel on the supplied River Oaks plan.</p>}
      {p.plot.sitePlan&&<p className="plan-fact-caption">Plan location: {p.plot.sitePlan.section}. Boundaries and facing are approximate. {p.plot.sourceRecord?'Accepted measurements use the client-source snapshot; price and payment are simulated.':'Area, dimensions and prices are demo inputs.'}</p>}
      <div hidden={section!==0}><section className="purchase-overview">{p.ventureId==='grove'&&photo?<GalleryImage media={photo}/>:<img src="/assets/landscape.svg" alt="Illustrated green community landscape" />}
        <div className="purchase-info"><span className="eyebrow">{ventureLabel(p.venture)}</span><h2>{p.venture.name}</h2><p>{p.venture.location} · {p.venture.region}</p>
          <span className="property-chip">Plot {plotNumber(p.plot)} · {areaText(p.plot.area)} sq yd{p.plot.sourceRecord?' SUDA':p.plot.sitePlan?' (demo)':''} · {p.plot.facing}-facing{p.plot.sitePlan?'*':''}</span>
          {p.venture.description&&<p className="venture-description">{p.venture.description}</p>}
          <p className="reference">Booking reference <strong>{p.id}</strong><span>Booked by <b>{p.customer.name}</b></span></p>
        </div><PlotFacts plot={p.plot} compact /><AcceptedPrice purchase={p} />
      </section>
      <section className="balance-strip" aria-label="Payment summary"><div><span>Accepted price</span><strong>{money(p.price.total)}</strong></div><div><span>Total collected · Demo</span><strong>{balance?money(balance.amountPaid):'Amount unavailable'}</strong></div><div><span>Outstanding purchase balance</span><strong>{balance?money(balance.outstanding):'Payment records need review'}</strong></div><span className="demo-badge">Simulated</span></section>
</div>      <div id="purchase-payments" hidden={section!==1}><PurchaseCollections key={state.workspace.context.epoch+':'+p.id} state={state} store={store} bookingId={p.id}/></div>
      {section===0&&<Milestones purchase={p} />}
      <section hidden={section!==5} className="purchase-schedule"><h2>Bank & Loans</h2><p>Review fictional referrals separately from your payments, documents and registration.</p><SourceBankLinks state={state} store={store} origin={{kind:'booking',id:p.id}}/></section>
      <div id="purchase-documents" hidden={section!==2}><PurchaseDocuments key={'documents:'+state.profileId+':'+p.id} state={state} store={store} bookingId={p.id} onGuard={documentGuard}/></div>
      <div hidden={section!==3}><PurchaseSupport key={state.generation+':'+state.workspace.context.epoch+':support:'+p.id} state={state} store={store} bookingId={p.id} ventureId={p.ventureId} onGuard={supportGuard}/></div>
      <div hidden={section!==4}><PurchaseRegistration key={state.generation+':'+state.workspace.context.epoch+':registration:'+p.id} state={state} store={store} bookingId={p.id} onGuard={registrationGuard}/></div>
      <div hidden={section!==6}><div className="purchase-bottom"><section className="activity-card"><div className="card-title"><h2>Saved activity</h2><span>{dateText(p.createdAt)}</span></div>
        <ol className="timeline">{p.events.map(event =>
          <li key={event.id}><time dateTime={event.occurredAt}>{timeText(event.occurredAt)}</time><span>{activityLabel(event, p)}</span></li>)}</ol><small>Saved event times shown in India Standard Time.</small>
      </section><section className="next-step"><span className="eyebrow">WHAT HAPPENS NEXT</span><h2>Your journey continues</h2>
        <div className="notice warning"><Icon name="info" /><p>{p.funding === 'bank' ? 'Your original assistance interest remains separate from an authorised bank referral. See Bank & Loans for each current demo route.' : 'At booking, you selected self-funding. Later referrals are shown separately in Bank & Loans.'} The remaining balance and separate registration/handover tracking are shown above.</p></div>
        <div className="next-actions"><button className="button primary" onClick={() => navigate(p.id)}><Icon name="receipt" />View/Print Demo Receipt</button><button className="button secondary" onClick={() => navigate('explore')}>Back to Explore Plots</button></div>
        <p className="fineprint"><Icon name="checkCircle" />Saved demo purchase · {BRAND.exclusions}</p>
      </section></div></div>
    </>}
  </main>;
}
