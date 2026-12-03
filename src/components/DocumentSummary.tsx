import { areaText } from '../domain/measurements.ts';
import { printCurrentView } from '../services/protectedPrint.ts';
import { BRAND } from '../config/brand.ts';
import type { PublicSummary } from '../domain/documentTypes.ts';
import type { DemoState } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { readDocumentSummary } from '../services/mockDocumentService.ts';
import { dateText, money, timeText } from '../utils/format.ts';
import { useDocumentRead } from './DocumentCommon.tsx';

export function SummarySheet({summary:q}:{summary:PublicSummary}){
  const c=q.content,p=c.source,plan=p.schedule?.selection;
  return <article className="document-summary-sheet receipt-sheet"><header className="receipt-brand"><div><strong>{c.brand}</strong><p>{c.descriptor}</p></div><span className="demo-badge">Demo / Simulated</span></header>
    <span className="eyebrow">{q.status==='Draft'?'Draft — not shared':q.status==='Superseded'?'Superseded · Previously published':'Current Shared version'} · Version {q.number}</span><h1>{c.title}</h1><div className="notice warning">{c.warning}</div>
    <dl className="document-facts"><div><dt>Booking reference</dt><dd>{p.bookingId}</dd></div><div><dt>Booking confirmed · IST</dt><dd>{dateText(p.confirmedAt)} · {timeText(p.confirmedAt)}</dd></div><div><dt>Generated · IST</dt><dd>{dateText(q.generatedAt)} · {timeText(q.generatedAt)}</dd></div><div><dt>Shared · IST</dt><dd>{q.sharedAt?`${dateText(q.sharedAt)} · ${timeText(q.sharedAt)}`:'Not shared'}</dd></div></dl>
    <section><h2>{p.customer.name}</h2><p>{p.customer.email} · {p.customer.mobile}</p><h2>{p.ventureName} · Plot {p.plotNumber}</h2><p>{p.location}</p><p>{areaText(p.area)} sq yd · {p.dimensions}{/ft|'|not captured/i.test(p.dimensions)?'':' ft'} · {money(p.rate)} / sq yd</p></section>
    <dl className="document-money"><div><dt>Accepted base amount</dt><dd>{money(p.price.base)}</dd></div><div><dt>Accepted discount · base only</dt><dd>−{money(p.price.discount)}</dd></div><div><dt>Accepted fixed premium</dt><dd>+{money(p.price.premium)}</dd></div><div><dt>Accepted sale amount</dt><dd>{money(p.price.total)}</dd></div><div><dt>Booking amount received — Demo</dt><dd>{money(p.price.booking)}</dd></div><div><dt>{c.balanceLabel}</dt><dd>{money(p.price.balance)}</dd></div></dl><p>Successful booking payment: {p.paymentId} · Demo receipt: {p.receiptId}</p>
    <section><h2>{c.scheduleLabel}</h2>{plan?.kind==='selected'&&<><p>{plan.plan.name} · Version {plan.plan.number} · Accepted dates in Asia/Kolkata (IST)</p><div className="document-schedule">{plan.plan.rows.map((r,i)=><div key={r.id}><strong>{r.name}</strong><span>{r.basisPoints/100}% · {r.days} calendar days after booking</span><span>{p.schedule!.dueDates[i]}</span><b>{money(r.amount)}{r.amount===0?' · No amount due':''}</b></div>)}</div></>}<p>These are the original accepted terms. The historical remaining sale balance is not today's outstanding balance. This summary records no instalment payment.</p></section>
    {c.note&&<section><h2>Sample explanatory note</h2><p className="plain-text">{c.note}</p></section>}<p>{BRAND.exclusions}</p><p>Sample review and demo acknowledgement do not confirm payment, loan approval, KYC, legal compliance or registration.</p><footer>{c.credit}</footer></article>;
}
export function DocumentSummaryView({state,store,caseId,summaryId}:{state:DemoState;store:DemoStore;caseId:string;summaryId:string}){
  const read=useDocumentRead(state.profileId+state.workspace.context.epoch+caseId+summaryId,state.revision,o=>readDocumentSummary(store,caseId,summaryId,o));
  return <main id="main" tabIndex={-1} className="main receipt-main document-print"><div className="receipt-toolbar"><a href={state.workspace.context.mode==='documents'?'#documents':'#account'}>← Back to {state.workspace.context.mode==='documents'?'Documents':'My Purchase'}</a><button className="button primary" disabled={!read.value||read.loading} onClick={()=>printCurrentView(store,state,['customer', 'documents'])}>Print demo summary</button></div>{read.loading&&<p role="status">Loading saved summary…</p>}{read.error&&<p className="notice error" role="alert">{read.error}</p>}{read.value&&<SummarySheet summary={read.value}/>}</main>;
}
