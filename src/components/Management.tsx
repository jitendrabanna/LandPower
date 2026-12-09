import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { SummaryCard, WorkspaceHeader } from './Operational.tsx';
import type { DemoState } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import type { ManagementSnapshot, MetricCoverage, ReportKey, ReportQuery, ReportRow } from '../domain/managementTypes.ts';
import { ManagementSession } from '../services/mockManagementService.ts';
import { defaultManagementQuery, REPORTS, reportDefinition } from '../domain/managementDefinitions.ts';
import { managementOverview } from '../domain/managementReports.ts';
import { businessDate } from '../domain/salesTime.ts';
import { istInstant, reportCell } from '../domain/managementCsv.ts';
import { periodBounds } from '../domain/managementMath.ts';
import { Denied } from './SalesCommon.tsx';
import { Modal } from './shared.tsx';
import './management.css';
const ManagementCharts=lazy(()=>import('./ManagementCharts.tsx'));

function amount(m:MetricCoverage){return m.sum===null?'Unavailable':reportCell({key:'amount',label:'INR',kind:'money'},m.sum);}
function Coverage({value:m}:{value:MetricCoverage}){return <small>{m.state==='Empty'?'No purchases':m.state==='Complete'?`Complete · ${m.covered}/${m.eligible} covered`:m.state==='Unavailable'?`Unavailable · 0/${m.eligible} covered`:`Verified subtotal · ${m.covered}/${m.eligible} covered; ${m.unavailable} need review`}</small>;}
export function ManagementWorkspace(props:{state:DemoState;store:DemoStore;onCustomer:()=>void;onControls:()=>void}){
  if(props.state.workspace.context.mode!=='management')return <Denied/>;
  return <ManagementEntry {...props}/>;
}
function ManagementEntry({state,store,onCustomer,onControls}:{state:DemoState;store:DemoStore;onCustomer:()=>void;onControls:()=>void}){
  const session=useRef<ManagementSession|null>(null),reportHeading=useRef<HTMLHeadingElement>(null);
  const [snapshot,setSnapshot]=useState<ManagementSnapshot|null>(null),[query,setQuery]=useState<ReportQuery>(()=>defaultManagementQuery(businessDate(new Date().toISOString())));
  const [busy,setBusy]=useState(true),[exporting,setExporting]=useState(false),[message,setMessage]=useState(''),[detail,setDetail]=useState<ReportRow|null>(null);
  const [dateEdit,setDateEdit]=useState({start:query.start,end:query.end}),[clock,setClock]=useState(()=>new Date().toISOString());
  const snapshotRef=useRef<ManagementSnapshot|null>(null);
  async function load(s:ManagementSession,explicit=false,q?:ReportQuery){
    const generation=s.viewGeneration;setBusy(true);setMessage('');setDetail(null);
    const result=await s.capture(explicit,undefined,q);
    if(session.current!==s||s.viewGeneration!==generation)return;
    setBusy(false);
    if(result.ok){snapshotRef.current=result.value;setSnapshot(result.value);setQuery(p=>({...p,page:1,...(p.status&&!result.value.reports[p.report].some(r=>r.cells.status===p.status)?{status:''}:{}),...(!explicit?{start:result.value.istDate.slice(0,7)+'-01',end:result.value.istDate}:{})}));if(q?.status&&!result.value.reports[q.report].some(r=>r.cells.status===q.status))setMessage('Refreshed. The previous status is no longer present; showing all statuses.');if(!explicit)setDateEdit({start:result.value.istDate.slice(0,7)+'-01',end:result.value.istDate});}
    else setMessage(result.message);
  }
  useEffect(()=>{const s=new ManagementSession(store);session.current=s;void load(s);return()=>{s.close();session.current=null;snapshotRef.current=null;};},[store]);
  useEffect(()=>{const timer=setInterval(()=>setClock(new Date().toISOString()),30000);return()=>clearInterval(timer);},[]);
  function change(patch:Partial<ReportQuery>,focus=false){
    const s=session.current;if(!s)return;s.advanceView();setDetail(null);setExporting(false);setBusy(false);setMessage('');
    setQuery(q=>({...q,...patch,page:patch.page??1}));
    if(!snapshotRef.current)void load(s);
    if(focus)queueMicrotask(()=>reportHeading.current?.focus());
  }
  function open(report:ReportKey,predicate='',status=''){change({report,predicate,status,search:'',sort:'',page:1},true);}
  let report:ReturnType<ManagementSession['derive']>|null=null,overview:ReturnType<typeof managementOverview>|null=null,stale='';
  if(snapshot&&session.current){try{report=session.current.derive(snapshot.id,query);overview=managementOverview(snapshot,query.venture);stale=session.current.staleLabel(clock);}catch{/* A permission/context change clears the protected surface immediately. */}}
  const period=reportDefinition(query.report).period;
  const unapplied=period&&(dateEdit.start!==query.start||dateEdit.end!==query.end);
  async function exportReport(){
    const s=session.current;if(!s||!snapshot)return;const generation=s.viewGeneration;setExporting(true);setMessage('');
    const result=await s.prepareExport(snapshot.id,query);
    if(session.current!==s||s.viewGeneration!==generation)return;setExporting(false);
    if(!result.ok){setMessage(result.message);return;}
    try{const file=await s.authorizeDownload(result.value);const url=URL.createObjectURL(new Blob([file.text],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download=file.filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setMessage(`Exported ${file.rowCount} matching business rows from the displayed snapshot.`);}catch{setMessage('The reporting context changed. No obsolete export was downloaded.');}
  }
  async function openDetail(row:ReportRow){const s=session.current;if(!s||!snapshot)return;const generation=s.viewGeneration;setMessage('Loading report detail…');const result=await s.detail(snapshot.id,query,row.key);if(s!==session.current||generation!==s.viewGeneration)return;setMessage(result.ok?'':result.message);if(result.ok)setDetail(result.value);}
  return <main id="main" tabIndex={-1} className="main management-workspace">
    <WorkspaceHeader eyebrow="Business overview" title="Management dashboard" description="A clear view of inventory, purchases and collections." actions={!store.remote&&<><button className="button secondary" onClick={onCustomer}>Customer site</button><button className="button secondary" onClick={onControls}>Demo Controls</button></>}/>
    <div className="management-toolbar"><label>Venture<select value={query.venture} onChange={e=>change({venture:e.target.value,status:''})}><option value="">All ventures</option>{(snapshot?.ventures??[]).map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label><div className="management-actions"><button className="button primary" disabled={busy||unapplied} onClick={()=>session.current&&void load(session.current,true,query)}>{busy?'Loading snapshot…':'Refresh'}</button><button className="button secondary" disabled={!report||busy||exporting||unapplied} onClick={()=>void exportReport()}>{exporting?'Preparing CSV…':'Export displayed snapshot'}</button></div></div>
    {snapshot&&report&&<div className="management-capture"><strong>Snapshot captured at {istInstant(snapshot.capturedAt)}</strong><span>{stale}. {overview?.issues.length??0} scoped quality issues.</span>{session.current?.failedAt&&<span role="status">Refresh failed — showing data captured at {istInstant(snapshot.capturedAt)}. Attempted {istInstant(session.current.failedAt)}.</span>}</div>}
    {message&&<p role="status" className="notice">{message}</p>}
    {!report&&<p className="notice" role="status">{busy?'Loading the saved evidence…':'Reporting unavailable. Use Refresh to retry; no zero-filled totals have been inferred.'}</p>}
    <nav className="management-modes" aria-label="Reporting mode"><button className={'button '+(!period?'primary':'secondary')} aria-pressed={!period} onClick={()=>open('inventory')}>Current position</button><button className={'button '+(period?'primary':'secondary')} aria-pressed={period} onClick={()=>open('bookings')}>Period activity</button></nav>
    {overview&&!period&&<>
      <div className="op-summary-grid management-kpis">
        <SummaryCard icon="layers" label="Available to book" value={overview.bookable} note="Distinct plots · allocation checked" onClick={()=>open('inventory','bookable')}/>
        <SummaryCard icon="receipt" label="Confirmed purchases" value={overview.purchases} note="Legitimate booking IDs · not customers" onClick={()=>open('purchases')}/>
        <SummaryCard icon="card" label="Verified collected" value={amount(overview.metrics.collected)} note={<Coverage value={overview.metrics.collected}/>} onClick={()=>open('purchases')}/>
        <SummaryCard icon="bank" label="Total outstanding sale balance" value={amount(overview.metrics.outstanding)} note={<Coverage value={overview.metrics.outstanding}/>} onClick={()=>open('purchases')}/>
      </div>
      {snapshot&&<Suspense fallback={<p role="status">Loading chart views…</p>}><ManagementCharts snapshot={snapshot} query={query} open={patch=>change(patch,true)}/></Suspense>}
      <details className="management-group" open><summary>Sale value, due timing and coverage</summary><div className="management-amounts">{[['sale','Accepted sale value'],['due','Currently due'],['overdue','Overdue'],['today','Due today']].map(([key,label])=><div key={key}><span>{label}</span><strong>{amount(overview!.metrics[key])}</strong><Coverage value={overview!.metrics[key]}/></div>)}</div><p className="fineprint">Whole-sale balance includes future instalments. Unscheduled timing is unavailable. Same complete-financial cohort: accepted {amount(overview.reconciliation.sale)} = collected {amount(overview.reconciliation.collected)} + outstanding {amount(overview.reconciliation.outstanding)} ({overview.reconciliation.sale.eligible} purchases). Wider accepted-value coverage is shown separately above.</p></details>
      <div className="management-groups">{([['inventory','Recorded inventory statuses','plots'],['enquiries','Sales enquiries','enquiries'],['progress','Purchase progress · overlapping','purchases'],['banks','Linked bank referrals','referrals'],['support','Support','requests']] as const).map(([key,label,unit])=><section className="management-group" key={key}><h2>{label}</h2><div className="management-counts">{overview![key].map((g,i)=><button className="text-button" key={i} onClick={()=>'predicate'in g?open(key,g.predicate):open(key,'',g.label)}>{g.label}: <strong>{g.count} {unit}</strong></button>)}</div></section>)}</div>
      <details className="management-group"><summary>Marketing · three separate concepts</summary><p>Current configuration, captured acquisition and accepted offers. Linked counts describe current relationships, not conversions during a period.</p>{overview.marketing.length?<ul>{overview.marketing.map((g,i)=><li key={i}>{g.kind} · {g.label}: {g.count} records{g.kind==='Enquiry acquisition'?` · ${g.linked} currently linked purchases`:''}</li>)}</ul>:<p>No marketing source records.</p>}<button className="text-button" onClick={()=>open('marketing')}>Open marketing report</button></details>
    </>}
    {report&&<section className="management-report"><h2 ref={reportHeading} tabIndex={-1}>Report · {query.venture?snapshot?.ventures.find(v=>v.id===query.venture)?.name:'All ventures'}</h2>
      <div className="management-toolbar"><label>Report<select value={query.report} onChange={e=>open(e.target.value as ReportKey)}>{REPORTS.filter(d=>d.period===period).map(d=><option key={d.key} value={d.key}>{d.label}</option>)}</select></label><label>Search displayed columns<input value={query.search} maxLength={120} onChange={e=>change({search:e.target.value})}/></label>{report.statuses.length>0&&<label>Status<select value={query.status} onChange={e=>change({status:e.target.value})}><option value="">All statuses</option>{report.statuses.map(s=><option key={s}>{s}</option>)}</select></label>}</div>
      {period&&<form className="management-toolbar" onSubmit={e=>{e.preventDefault();try{periodBounds(dateEdit.start,dateEdit.end);change({...dateEdit,page:1});}catch{setMessage('Enter real IST dates with Start on or before End.');}}}><label>Start date · IST<input type="date" value={dateEdit.start} onInput={e=>{session.current?.advanceView();setExporting(false);setBusy(false);setDetail(null);setDateEdit(d=>({...d,start:(e.target as HTMLInputElement).value}));}}/></label><label>End date · IST (inclusive)<input type="date" value={dateEdit.end} onInput={e=>{session.current?.advanceView();setExporting(false);setBusy(false);setDetail(null);setDateEdit(d=>({...d,end:(e.target as HTMLInputElement).value}));}}/></label><button className="button secondary" type="submit">Apply dates</button>{unapplied&&<span>Dates not yet applied; export is disabled.</span>}</form>}
      <p>{report.definition.population}</p><p className="fineprint">{report.definition.dateBasis}. {report.definition.missing}</p>
      {query.predicate&&<p>Drill-down: {query.predicate.replaceAll('-',' ')} <button className="text-button" onClick={()=>change({predicate:''})}>Clear drill-down</button></p>}
      <div className="management-table-total"><strong>Filtered table: {report.count} {report.definition.unit}</strong><span>{period?'Period activity does not represent the balance or inventory at period end.':'Overview figures above retain their venture-wide scope.'}</span>{Object.entries(report.metrics).map(([k,m])=><span key={k}>{report.definition.columns.find(c=>c.key===k)?.label}: {amount(m)} · {m.state} {m.covered}/{m.eligible}</span>)}</div>
      {period&&<p className="notice">Validated against this captured dataset. Unassignable timestamps: {report.undated}; unsupported future events: {report.future}; {query.report==='collections'?`${report.excludedPurchases} purchases excluded for incomplete financial evidence in the selected venture scope.`:''} {report.count===0?(report.undated||report.future||report.excludedPurchases?'No known matching events; coverage is incomplete.':'No matching events with complete date coverage.'):''}</p>}
      {period&&snapshot&&<Suspense fallback={<p role="status">Loading activity chart…</p>}><ManagementCharts period snapshot={snapshot} query={query} open={patch=>{if(patch.start&&patch.end)setDateEdit({start:patch.start,end:patch.end});change(patch,true);}}/></Suspense>}
      <div className="management-toolbar"><label>Sort<select value={query.sort} onChange={e=>change({sort:e.target.value})}><option value="">Stable row order</option>{report.definition.columns.map(c=><option key={c.key} value={c.key}>{c.label}</option>)}</select></label><label>Direction<select value={query.direction} onChange={e=>change({direction:e.target.value as 'asc'|'desc'})}><option value="asc">Ascending</option><option value="desc">Descending</option></select></label><label>Rows per page<select value={query.pageSize} onChange={e=>change({pageSize:Number(e.target.value)})}>{[10,25,50].map(n=><option key={n}>{n}</option>)}</select></label>{(query.search||query.status||query.predicate)&&<button className="text-button" onClick={()=>change({search:'',status:'',predicate:''})}>Clear report filters</button>}</div>
      <div className="management-table-wrap" tabIndex={0} role="region" aria-label={report.definition.label+' table'}><table><thead><tr>{report.definition.columns.map(c=><th className={c.kind==='money'||c.kind==='number'?'amount':undefined} key={c.key}>{c.label}</th>)}<th>Detail</th></tr></thead><tbody>{report.pageRows.map(r=><tr key={r.key}>{report!.definition.columns.map(c=><td className={c.kind==='money'||c.kind==='number'?'amount':undefined} key={c.key}>{reportCell(c,r.cells[c.key])}</td>)}<td><button className="text-button" onClick={()=>void openDetail(r)}>View</button></td></tr>)}</tbody></table>{!report.count&&<p className="notice">No matching {report.definition.unit}. No records have been created.</p>}</div>
      <div className="management-pagination"><button className="button secondary" disabled={query.page<=1} onClick={()=>change({page:query.page-1})}>Previous</button><span>Page {query.page} of {Math.max(1,Math.ceil(report.count/query.pageSize))}</span><button className="button secondary" disabled={query.page*query.pageSize>=report.count} onClick={()=>change({page:query.page+1})}>Next</button><small>CSV includes all {report.count} filtered rows.</small></div>
    </section>}
    {overview&&<details className="management-group"><summary>Data quality · {overview.issues.length} scoped issues</summary><p>Read-only coverage. Unscoped identity issues are shown only in All ventures; source records are retained.</p>{overview.issues.length?<ul>{overview.issues.map((i,n)=><li key={n}>{reportDefinition(i.report).label}: {i.label}{i.ventureId?'':' · Unscoped'}</li>)}</ul>:<p>No identified source issues in this scope.</p>}</details>}
    <p className="fineprint">Demo / Simulated. Accepted sale value is not accounting revenue. Payments, documents, bank decisions, registration and handover remain independent. {state.workspace.context.mode==='management'?'Management is read-only.':''}</p>
    {detail&&report&&<Modal type="management-detail" onClose={()=>setDetail(null)}><div className="modal-header"><h2 id="dialog-title">Read-only report detail</h2><button className="button secondary" onClick={()=>setDetail(null)}>Close</button></div><div className="modal-body"><p>{report.definition.label} · {snapshot&&istInstant(snapshot.capturedAt)}</p><dl className="management-detail">{report.definition.columns.map(c=><div key={c.key}><dt>{c.label}</dt><dd>{reportCell(c,detail.cells[c.key])}</dd></div>)}</dl></div></Modal>}
  </main>;
}
