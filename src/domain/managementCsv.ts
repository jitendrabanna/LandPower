import type { ManagementSnapshot, ReportColumn, Cell, ReportQuery } from './managementTypes.ts';
import { ManagementError } from './managementTypes.ts';
import { deriveManagementReport,managementOverview,managementRequests,managementActivity } from './managementReports.ts';
import { exactINR, eventInstant } from './managementMath.ts';

export function istInstant(value:string):string {
  const n=eventInstant(value);if(n===null)return 'Unavailable';return new Date(n+19800000).toISOString().replace('T',' ').replace('Z',' +05:30 IST');
}
/** Visible marker is export-only. All user text, including numeric-looking text, follows this rule. */
export function csvText(value:string):string {
  const beginning=value.replace(/^[\s\p{Cf}\p{Cc}]+/u,'');
  const risky=/^[=+\-@＝＋－＠]/u.test(beginning)||/^[\s]*[\p{Cf}\p{Cc}]/u.test(value);
  return '"'+((risky?'[text] ':'')+value).replaceAll('"','""')+'"';
}
export function reportCell(column:ReportColumn,value:Cell|undefined,csv=false):string {
  if(value===null||value===undefined)return 'Unavailable';
  if(column.kind==='money'){if(typeof value!=='number')throw new ManagementError('unavailable','A monetary report cell needs review.');const exact=exactINR(value);if(csv)return exact;const [whole,fraction]=exact.split('.');return '₹'+new Intl.NumberFormat('en-IN').format(BigInt(whole))+'.'+fraction;}
  if(column.kind==='instant')return istInstant(String(value));
  return String(value);
}
export function exportSnapshotCsv(s:ManagementSnapshot,q:ReportQuery,exportedAt:string,stale:string){
  if(eventInstant(exportedAt)===null)throw new ManagementError('unavailable','The export clock is unavailable.');
  const report=deriveManagementReport(s,q),columns=report.definition.columns,width=columns.length;
  const context=(label:string,value:string)=>[label,value,...Array(Math.max(0,width-2)).fill('')];
  const coverage=Object.entries(report.metrics).map(([key,m])=>`${key}: ${m.state}, ${m.covered}/${m.eligible}`).join('; ');
  const overview=managementOverview(s,q.venture),requests=managementRequests(s,q.venture);
  const financial=Object.entries(overview.metrics).map(([key,m])=>context('Current position · '+key,m.sum===null?`Unavailable; coverage ${m.covered}/${m.eligible}`:`INR ${exactINR(m.sum)}; ${m.state}; coverage ${m.covered}/${m.eligible}`));
  const chartAmount=(n:number|null)=>overview.purchases>0&&!overview.reconciliation.sale.eligible||n===null?'Unavailable':exactINR(n);
  const activity=report.definition.period?managementActivity(s,q):null;
  const summary=activity?[
    context('Period · requests received',String(activity.received)),context('Period · closure events',String(activity.closed)),context('Period · booking requests received',String(activity.bookings)),context('Period · site-visit requests received',String(activity.visits)),context('Period · purchases confirmed',String(activity.purchases.count)),context('Period · verified receipts',activity.collections.metrics.amount.sum===null?'Unavailable':exactINR(activity.collections.metrics.amount.sum)+' INR'),context('Period · coverage',`Receipts: ${activity.collections.metrics.amount.state}, ${activity.collections.metrics.amount.covered}/${activity.collections.metrics.amount.eligible}; request dates unavailable: ${activity.undated}; future timestamps: ${activity.future}; excluded financial purchases: ${activity.collections.excludedPurchases}`),
  ]:[context('Current position · available to book',String(overview.bookable)),context('Current position · confirmed purchases',String(overview.purchases)),...financial,...Object.entries(requests).map(([key,n])=>context('Current requests · '+key,String(n))),...s.ventures.filter(v=>!q.venture||v.id===q.venture).map(v=>context('Available to book · '+v.name,String(managementOverview(s,v.id).bookable))),context('Collection chart · same covered cohort',`Accepted INR ${chartAmount(overview.reconciliation.sale.sum)}; collected INR ${chartAmount(overview.reconciliation.collected.sum)}; outstanding INR ${chartAmount(overview.reconciliation.outstanding.sum)}; ${overview.reconciliation.sale.eligible}/${overview.purchases} purchases`)];
  const lines:string[][]=[
    context('Report / mode',report.definition.label+' / '+(report.definition.period?'Period activity':'Current position')),
    context('Venture scope',q.venture?s.ventures.find(v=>v.id===q.venture)!.name:'All ventures'),
    context('Applied filters',`Search: ${q.search||'None'}; Status: ${q.status||'All'}; Predicate: ${q.predicate||'None'}; Sort: ${q.sort||'Stable row order'} ${q.direction}`),
    context('Period / date basis',report.definition.period?`${q.start} through ${q.end}; ${report.definition.dateBasis}`:'Not applicable — current position at capture'),
    context('Snapshot captured at',istInstant(s.capturedAt)),context('Exported at',istInstant(exportedAt)),
    context('Source',s.source==='server'?'Saved website records; simulated purchase and collection ledger':'Browser simulation'),context('Currency / timezone','INR; integer paise aggregated before formatting / Asia/Kolkata'),
    context('Overview basis','Selected venture and applied mode/dates; table search, status and drill-down apply only to report rows'),...summary,
    context('Coverage / stale status',`${coverage||'Not a financial amount report'}; ${stale}; undated events ${report.undated}; unsupported future events ${report.future}; excluded financial purchases ${report.excludedPurchases}; scoped data issues ${s.issues.filter(i=>!q.venture||i.ventureId===q.venture).length}`),
    context('Matching data-row count',String(report.count)),context('Validation basis','Events validated against the captured dataset; not historical as-of reconstruction.'),
    ['Report data',...Array(width-1).fill('')],columns.map(c=>c.label),
    ...report.rows.map(r=>columns.map(c=>reportCell(c,r.cells[c.key],true))),
  ];
  const filename=`management-${q.report}-${q.venture||'all'}-${exportedAt.replace(/[^0-9]/g,'')}.csv`.toLowerCase();
  if(!/^[a-z0-9-]+\.csv$/.test(filename))throw new ManagementError('filter','The export scope is invalid.');
  return {filename,text:lines.map(row=>row.map(csvText).join(',')).join('\r\n')+'\r\n',rowCount:report.count};
}
