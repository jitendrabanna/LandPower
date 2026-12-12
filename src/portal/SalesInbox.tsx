import {useEffect,useState} from 'react';
import {api,HttpError} from './api.ts';
import type {Session} from './api.ts';
import type {SalesQueue} from '../domain/salesWorkspace.ts';
import {usePublicText} from '../components/usePublicText.ts';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {publicDate} from '../domain/publicLocale.ts';
import {BankAssistanceWorkspace} from './RequestIntegrations.tsx';
import {SalesEnquiryWorkspace} from './SalesEnquiryWorkspace.tsx';
import '../sales-workspace.css';
const selected=()=>/^#sales\/(ENQ-[0-9]{4,})(?:\/bank)?$/.exec(location.hash)?.[1]??'';
export function SalesInbox({session,onRevoked}:{session:Session;onRevoked:()=>void}){
 const t=usePublicText(),[locale]=useHeaderLocale(),[reference,setReference]=useState(selected),[bankView,setBankView]=useState(()=>location.hash.endsWith('/bank')),[data,setData]=useState<SalesQueue|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false),[revision,setRevision]=useState(0),[q,setQ]=useState(''),[filter,setFilter]=useState({q:'',progress:'',venture:'',due:'false'}),[before,setBefore]=useState<number|null>(null);
 useEffect(()=>{const change=()=>{const next=selected();setReference(next);setBankView(location.hash.endsWith('/bank'));if(!next){setBefore(null);setData(null);}};window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change);},[]);
 useEffect(()=>{if(reference)return;let live=true;setBusy(true);setError(false);const query=new URLSearchParams({...filter,...(before!==null?{before:String(before)}:{})});void api<SalesQueue>('/sales-workspace/queue?'+query).then(r=>{if(live)setData(old=>before!==null?{...r,items:[...(old?.items??[]),...r.items]}:r);}).catch(e=>{if(live){setError(true);if(e instanceof HttpError&&[401,403].includes(e.status))onRevoked();}}).finally(()=>{if(live)setBusy(false);});return()=>{live=false;};},[reference,filter,before,revision,session.id,onRevoked]);
 if(reference&&bankView)return <BankAssistanceWorkspace key={session.id+':'+reference} session={session} reference={reference} onRevoked={onRevoked}/>;
 if(reference)return <SalesEnquiryWorkspace key={session.id+':'+reference} session={session} reference={reference} onRevoked={onRevoked}/>;
 const change=(key:string,value:string)=>{setBefore(null);setFilter(v=>({...v,[key]:value}));};
 return <section className="sw-page"><header className="sw-heading"><div><p className="eyebrow">{t('Unassigned Sales')}</p><h1>{t('Sales enquiries')}</h1></div><button className="lp-button lp-button-outline" disabled={busy} onClick={()=>{setBefore(null);setRevision(v=>v+1);}}>{t('Refresh')}</button></header>
 {data&&<div className="sw-counts"><span>{t('Open enquiries')}: {data.counts.open}</span><span>{t('Follow-ups due')}: {data.counts.due}</span><span>{t('Closed')}: {data.counts.closed}</span></div>}
 <form className="sw-filters" onSubmit={e=>{e.preventDefault();change('q',q);}}><label>{t('Search enquiries')}<input value={q} maxLength={100} onChange={e=>setQ(e.target.value)} placeholder={t('Reference, customer or contact')}/></label><button className="lp-button lp-button-outline">{t('Search')}</button><label>{t('Status')}<select value={filter.progress} onChange={e=>change('progress',e.target.value)}><option value="">{t('All enquiries')}</option>{['New','In progress','Closed','Converted'].map(v=><option key={v} value={v}>{t(v)}</option>)}</select></label><label>{t('Venture')}<select value={filter.venture} onChange={e=>change('venture',e.target.value)}><option value="">{t('All ventures')}</option>{data?.ventures.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label><label className="sw-check"><input type="checkbox" checked={filter.due==='true'} onChange={e=>change('due',String(e.target.checked))}/>{t('Follow-ups due')}</label></form>
 {busy&&<p role="status">{t('Loading your requests…')}</p>}{error&&<p role="alert">{t('Your requests could not load. Please retry.')}</p>}
 <div className="sw-queue">{data?.items.map(({summary:r,name,nextAt,nextDate,assignment})=><a className="sw-queue-row" href={'#sales/'+r.reference} key={r.reference}><div><strong>{name}</strong><small>{r.reference} · {publicDate(locale,r.submittedAt.slice(0,10))}</small></div><div>{r.venture.name}<small>{r.plot.number?t('Plot {plotNumber}',{plotNumber:r.plot.number}):t('General enquiry')}</small></div><span className="rw-pill">{t(r.progress)}</span><div>{nextAt?publicDate(locale,new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(nextAt))):nextDate?publicDate(locale,nextDate):t('No follow-up scheduled')}<small>{t(assignment)}</small></div></a>)}</div>{!busy&&!data?.items.length&&<p>{t('No matching enquiries.')}</p>}{data?.next!==null&&data?.next!==undefined&&<button className="lp-button lp-button-outline" disabled={busy} onClick={()=>setBefore(data.next)}>{t('Load earlier')}</button>}
 </section>;
}
