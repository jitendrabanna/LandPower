import { areaText } from '../domain/measurements.ts';
import { printCurrentView } from '../services/protectedPrint.ts';
import type { HandoverSummaryView } from '../domain/handoverSummaries.ts';
import type { DemoState } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { readHandoverSummary } from '../services/mockRegistrationService.ts';
import { useRegistrationRead } from './RegistrationCommon.tsx';
import { dateText, timeText } from '../utils/format.ts';
export const registrationStamp = (at: string) => `${dateText(at)} · ${timeText(at)} IST`;
export function HandoverSheet({ summary: q }: { summary: HandoverSummaryView }) {
  const c = q.content, p = c.source;
  return <article className="receipt-sheet handover-sheet"><header><h2>{c.brand}</h2><p>{c.descriptor}</p><strong>{c.title}</strong><p>{c.simulationLabel} · {q.label} · Version {q.number}</p></header><p className="notice warning">{c.warning}</p><dl className="receipt-details"><dt>Customer</dt><dd>{p.customerName}</dd><dt>Purchase</dt><dd>{p.bookingId}</dd><dt>Property</dt><dd>{p.ventureName} · Plot {p.plotNumber} · {areaText(p.area)} sq yd</dd><dt>Location</dt><dd>{p.propertyLocation}</dd><dt>Registration reference</dt><dd>{p.registrationReference}</dd><dt>Registration recorded</dt><dd>{registrationStamp(p.registrationRecordedAt)}</dd><dt>Generated</dt><dd>{registrationStamp(q.generatedAt)}</dd>{q.sharedAt&&<><dt>Shared</dt><dd>{registrationStamp(q.sharedAt)}</dd></>}</dl>{c.location&&<p>Fictional handover location: {c.location}</p>}{c.publicNote&&<p className="plain-text">{c.publicNote}</p>}{c.sample&&<section><h3>{c.sample.label}</h3><pre>{c.sample.text}</pre></section>}<footer>{c.credit}</footer></article>;
}
export function HandoverPrint({ state, store, bookingId, caseId, summaryId }: { state: DemoState; store: DemoStore; bookingId: string; caseId: string; summaryId: string }) {
  const read = useRegistrationRead([state.generation,state.workspace.context.epoch,bookingId,caseId,summaryId].join(':'),state.revision,o=>readHandoverSummary(store,bookingId,caseId,summaryId,o));
  return <main id="main" tabIndex={-1} className="main document-print"><div className="receipt-toolbar"><a className="button secondary" href={state.workspace.context.mode==='documents'?'#registration':'#account'}>Back to purchase tracking</a><button className="button primary" disabled={!read.value||read.loading} onClick={()=>printCurrentView(store,state,['customer', 'documents'])}>Print demo handover summary</button></div>{read.loading&&<p role="status">Loading permitted saved summary…</p>}{read.error&&<p role="alert" className="notice error">{read.error}</p>}{read.value&&<HandoverSheet summary={read.value}/>}</main>;
}
