import { areaText } from '../domain/measurements.ts';
import { printCurrentView } from '../services/protectedPrint.ts';
import { useEffect, useState } from 'react';
import { BRAND } from '../config/brand.ts';
import type { DemoState } from '../domain/types.ts';
import type { Quotation } from '../domain/salesTypes.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { readQuotation } from '../services/mockSalesService.ts';
import { PlanSummary } from './PaymentSchedule.tsx';
import { quotationNotice } from '../domain/sales.ts';
import { visitTime } from '../domain/salesTime.ts';
import { plotNumber } from '../domain/catalog.ts';
import { money } from '../utils/format.ts';
import { BrandLockup } from './BrandLockup.tsx';

export function QuotationView({state,store,enquiryId,quotationId}:{state:DemoState;store:DemoStore;enquiryId:string;quotationId:string}){
  const [q,setQ]=useState<Quotation|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);
  useEffect(()=>{const c=new AbortController();setLoading(true);setQ(null);void readQuotation(store,enquiryId,quotationId,{signal:c.signal}).then(r=>{if(c.signal.aborted)return;setLoading(false);if(r.ok){setQ(r.value);setError('');}else setError(r.message);});return()=>c.abort();},[store,enquiryId,quotationId,state.profileId,state.workspace.context.mode,state.revision]);
  return <main id="main" tabIndex={-1} className="main quotation-view"><div className="quotation-toolbar"><a className="button secondary" href={state.workspace.context.mode==='sales'?'#sales':'#enquiries'}>Back to {state.workspace.context.mode==='sales'?'Sales':'My Enquiries'}</a><button className="button primary" disabled={!q||loading} onClick={()=>window.setTimeout(()=>printCurrentView(store,state,['customer', 'sales']),0)}>Print Demo Quotation</button></div>
    {loading&&<p role="status">Loading saved quotation…</p>}{error&&<p className="notice error" role="alert">{error}</p>}
    {q&&<>{q.status!=='Draft'&&<p className="quotation-current-notice">{quotationNotice(state,q)}</p>}<article className="quotation-paper"><header><BrandLockup/><span className="demo-badge">Demo / Simulated</span></header><h1>Demo Indicative Quotation</h1><p><strong>{q.status==='Draft'?'Draft — not shared':q.status}</strong> · {q.reference} · Revision {q.documentRevision}</p><p>{visitTime(q.refreshedAt)} · Enquiry {enquiryId}</p>
      <div className="notice warning">{q.snapshot.terms}</div>
      <section><h2>{q.snapshot.contact.name}</h2><p>{q.snapshot.contact.email}<br/>{q.snapshot.contact.mobile}</p></section>
      <section><h2>{q.snapshot.venture.name} · Plot {plotNumber(q.snapshot.plot)}</h2><p>{q.snapshot.venture.location}</p>{q.snapshot.venture.description&&<p>{q.snapshot.venture.description}</p>}<p>{areaText(q.snapshot.plot.area)} sq yd · {q.snapshot.plot.dimensions}{q.snapshot.plot.sourceRecord?'':' ft'} · {q.snapshot.plot.facing} · {q.snapshot.plot.road} ft road</p></section>
      <dl className="quotation-amounts"><div><dt>Recorded base · Rate {money(q.snapshot.plot.rate)}</dt><dd>{money(q.snapshot.price.base)}</dd></div><div><dt>Fixed premium</dt><dd>+{money(q.snapshot.price.premium)}</dd></div><div><dt>Campaign discount · {q.snapshot.offer.discountBasisPoints/100}% of base only</dt><dd>−{money(q.snapshot.price.discount)}</dd></div><div className="total"><dt>Indicative sale amount</dt><dd>{money(q.snapshot.price.total)}</dd></div><div><dt>Booking amount · Demo</dt><dd>{money(q.snapshot.price.booking)}</dd></div><div><dt>Remaining balance after booking</dt><dd>{money(q.snapshot.price.balance)}</dd></div></dl>
      {q.snapshot.paymentPlan&&<PlanSummary selection={q.snapshot.paymentPlan}/>}
      <p>{q.snapshot.offer.campaignId?q.snapshot.offer.title+' · Offer on selected plots':'No active campaign discount at generation.'}</p><p>{BRAND.exclusions}</p><footer>{BRAND.credit}</footer>
    </article></>}
  </main>;
}
