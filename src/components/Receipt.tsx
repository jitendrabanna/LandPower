import { areaText } from '../domain/measurements.ts';
import { printCurrentView } from '../services/protectedPrint.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import type { DemoState } from '../domain/types.ts';
import { BrandLockup } from './BrandLockup.tsx';
import { BRAND } from '../config/brand.ts';
import { offerDescription } from '../domain/pricing.ts';
import { ventureLabel, plotNumber } from '../domain/catalog.ts';
import type { Purchase } from '../domain/types.ts';
import { dateText, money } from '../utils/format.ts';
import { navigate } from '../hooks/useRoute.ts';
import { Icon } from './Icon.tsx';

export function Receipt({store,state, purchase: p, finance=false }: {store:DemoStore;state:DemoState; purchase?: Purchase; finance?:boolean }) {
  if (!p) return <main id="main" tabIndex={-1} className="main"><section className="empty-account"><h1>Receipt unavailable</h1><p>Select the customer profile that owns this purchase, or return to My Purchase.</p><button className="button primary" onClick={() => navigate(finance?'collections':'account')}>Back to {finance?'Collections':'My Purchase'}</button></section></main>;
  return <main id="main" tabIndex={-1} className="receipt-main">
    <div className="receipt-toolbar"><button className="text-button" onClick={() => navigate(finance?'collections':'account')}>Back to {finance?'Collections':'My Purchase'}</button><span>{BRAND.stage} · Customer demo</span><button className="button primary" onClick={() => printCurrentView(store,state,['customer','finance'])}><Icon name="print" />Print</button></div>
    <article className="receipt-sheet">
      <header className="receipt-brand"><BrandLockup/><span className="demo-badge">Demo / Simulated</span></header>
      <div className="receipt-title"><span className="eyebrow">FOR DEMONSTRATION ONLY</span><h1>Demo Receipt</h1><p>Simulated booking payment</p></div>
      <div className="notice warning"><Icon name="info" /><strong>No real payment occurred. This is a sample receipt for demonstration.</strong></div>
      <dl className="receipt-refs">{[['Receipt', p.receiptId], ['Booking', p.id], ['Payment', p.paymentId], ['Date', dateText(p.createdAt)]].map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
      <section className="receipt-person"><Icon name="user" /><div><span>Customer</span><h2>{p.customer.name}</h2><p>{p.customer.email}<br />Demo mobile: {p.customer.mobile}</p></div></section>
      <section className="receipt-property"><Icon name="home" /><div><span>Property · {ventureLabel(p.venture)}</span><h2>{p.venture.name}</h2><p>{p.venture.location} · {p.venture.region}<br />{p.plot.sitePlan?'Plan':'Demo'} plot {plotNumber(p.plot)} · {areaText(p.plot.area)} sq yd · {p.plot.dimensions}{p.plot.sourceRecord?'':' ft'} · {p.plot.facing}-facing · {p.plot.road} ft road</p>{p.plot.sitePlan&&<p className="plan-fact-caption">Location: {p.plot.sitePlan.section}. Photo-traced boundaries and facing are approximate. {p.plot.sourceRecord?'Measurements are the accepted client-source snapshot; prices and payment are simulated.':'Area, dimensions and price are demo inputs.'}</p>}{p.ventureId==='grove'&&!p.plot.sitePlan&&<p className="legacy-booking-note">Earlier illustrative A-series booking; not linked to a numbered parcel on the supplied plan.</p>}</div></section>
      {p.venture.description&&<p className="venture-description">{p.venture.description}</p>}
      <table className="receipt-table"><thead><tr><th>Particulars</th><th>Amount</th></tr></thead><tbody>
        <tr><td>Recorded base · Rate {money(p.plot.rate)}</td><td>{money(p.price.base)}</td></tr>
        <tr><td>Fixed sample premium</td><td>+{money(p.price.premium)}</td></tr>
        <tr><td>Sample offer · {offerDescription(p.offer)}</td><td>−{money(p.price.discount)}</td></tr>
        <tr className="receipt-total"><th>Accepted sale price</th><td>{money(p.price.total)}</td></tr>
      </tbody></table>
      <div className="receipt-paid"><strong>Booking amount received — Demo</strong><b>{money(p.price.booking)}</b></div>
      <div className="receipt-balance"><strong>Remaining balance</strong><b>{money(p.price.balance)}</b></div>
      <p className="receipt-milestones">Booking: Confirmed <span>·</span> Loan: {p.loanRequest ? `${p.loanRequest.status} (${p.loanRequest.bank} · Fictional)` : 'Not requested'} <span>·</span> Registration: Not started</p>
      <div className="receipt-note"><Icon name="info" /><p>{BRAND.exclusions}<br />This receipt records the simulated booking amount only.</p></div>
      <footer><p>{BRAND.disclaimer} For demonstration only.</p><p>{BRAND.credit}</p></footer>
    </article>
  </main>;
}
