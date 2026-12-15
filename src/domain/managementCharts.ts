import { coverage, periodBounds } from './managementMath.ts';
import { deriveManagementReport, managementOverview, scopedRows } from './managementReports.ts';
import { businessDate } from './salesTime.ts';
import type { ManagementSnapshot, ReportQuery } from './managementTypes.ts';

/** Chart inputs are projections of accepted reporting DTOs, never live business reads. */
export function managementCharts(snapshot:ManagementSnapshot,venture:string){
  const overview=managementOverview(snapshot,venture);
  const scopes=venture?snapshot.ventures.filter(v=>v.id===venture):snapshot.ventures;
  const financial=scopes.map(v=>{
    const o=managementOverview(snapshot,v.id),r=o.reconciliation;
    const unknown=o.purchases>0&&r.sale.eligible===0;
    const overflow=[r.sale.sum,r.collected.sum,r.outstanding.sum].some(n=>n===null);
    return {venture:v.id,name:v.name,collected:unknown||overflow?null:r.collected.sum,outstanding:unknown||overflow?null:r.outstanding.sum,sale:unknown||overflow?null:r.sale.sum,covered:r.sale.eligible,eligible:o.purchases,state:overflow?'Unavailable':o.metrics.collected.state};
  });
  const operations=scopes.map(v=>({venture:v.id,name:v.name,enquiries:scopedRows(snapshot,'enquiries',v.id).length,visits:scopedRows(snapshot,'visits',v.id).length,bookings:scopedRows(snapshot,'purchases',v.id).length}));
  const availability=scopes.map(v=>({venture:v.id,name:v.name,count:scopedRows(snapshot,'inventory',v.id).filter(r=>r.cells.bookable==='Yes').length}));
  const r=overview.reconciliation,totals=[r.sale.sum,r.collected.sum,r.outstanding.sum];
  const ring=totals.every(n=>n!==null&&Number.isSafeInteger(n)&&n>=0)&&r.sale.sum!>0&&BigInt(r.sale.sum!)===BigInt(r.collected.sum!)+BigInt(r.outstanding.sum!);
  return {availability,ring,collection:r,covered:r.sale.eligible,purchases:overview.purchases,statuses:overview.inventory,financial,operations,bookable:overview.bookable,conflicts:scopedRows(snapshot,'inventory',venture).filter(r=>r.predicates.includes('conflict')).length,
    unscoped:venture?0:['enquiries','visits','purchases'].reduce((n,key)=>n+snapshot.reports[key as 'enquiries'|'visits'|'purchases'].filter(r=>r.ventureId===null).length,0)};
}
export function managementTrend(snapshot:ManagementSnapshot,query:ReportQuery){
  const report=deriveManagementReport(snapshot,query);
  if(!report.definition.period)throw Error('Trends require an event report.');
  const [start,end]=periodBounds(query.start,query.end),monthly=(end-start)/86400000>62;
  const groups=new Map<string,typeof report.rows>();
  for(const row of report.rows){const date=businessDate(row.eventAt!),key=monthly?date.slice(0,7):date;const list=groups.get(key)??[];list.push(row);groups.set(key,list);}
  // Bounded series. Only buckets with recorded events; no fabricated historical balances.
  const points=[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([date,rows])=>({date,count:rows.length,amount:coverage(rows,query.report==='collections'?'amount':'sale'),start:monthly?date+'-01':date,end:monthly?new Date(Date.UTC(Number(date.slice(0,4)),Number(date.slice(5,7)),0)).toISOString().slice(0,10):date}));
  return {report,points,monthly,incomplete:report.undated>0||report.future>0||report.excludedPurchases>0,unit:query.report==='collections'?'Verified collected (INR)':'Confirmed bookings'};
}
