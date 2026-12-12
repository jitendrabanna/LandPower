import {CampaignWorkspace} from './CampaignWorkspace.tsx';
import {VentureContentEditor} from './VentureContentEditor.tsx';
import {useEffect,useState} from 'react';
import type {Session} from './api.ts';
import {api,HttpError} from './api.ts';
import type {WorkspaceModule} from '../domain/workspaceModules.ts';
import type {WebsiteRecord,WebsiteWorkspace as WorkspaceView} from '../domain/websiteViews.ts';
import {usePublicText} from '../components/usePublicText.ts';
import '../booking-request.css';
export function WebsiteRecords({records}:{records:WebsiteRecord[]}){
 const t=usePublicText();return <div className="website-records">{records.map(r=><article className="website-record" key={r.id}><h3>{r.title}</h3><span>{t(r.historical?'Historical test record':r.status)}</span>{r.reference&&<p>{t('Reference: {reference}',{reference:r.reference})}</p>}<dl>{r.facts.map((f,i)=><div key={i}><dt>{t(f.label)}</dt><dd>{t(f.value)}</dd></div>)}</dl></article>)}</div>;
}
function RecordsWorkspace({session,module,onRevoked}:{session:Session;module:WorkspaceModule;onRevoked:()=>void}){
 const t=usePublicText(),[data,setData]=useState<WorkspaceView|null>(null),[error,setError]=useState(false),[busy,setBusy]=useState(true),[revision,setRevision]=useState(0),[venture,setVenture]=useState('');
 useEffect(()=>{let active=true;setBusy(true);setError(false);setData(null);void api<WorkspaceView>('/website/workspace?module='+encodeURIComponent(module)+'&venture='+encodeURIComponent(venture)).then(r=>{if(active)setData(r);}).catch(e=>{if(active){setError(true);if(e instanceof HttpError&&[401,403].includes(e.status))onRevoked();}}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};},[module,session.id,session.accessRevision,onRevoked,revision,venture]);
 return <section className="website-workspace"><div className="br-account-heading"><h1>{t(data?.label??'Workspace')}</h1><button className="button secondary" disabled={busy} onClick={()=>setRevision(v=>v+1)}>{t('Refresh')}</button></div>{busy&&<p role="status">{t('Loading records…')}</p>}{error&&<p role="alert">{t('Records could not load. Please retry.')}</p>}{data&&<><label>{t('Venture')}<select value={venture} onChange={e=>setVenture(e.target.value)}><option value="">{t('All ventures')}</option>{data.ventures?.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>{data.ventures?.find(v=>v.id===venture)?.href&&<a className="lp-button lp-button-outline" href={'/'+data.ventures.find(v=>v.id===venture)!.href}>{t('View venture')}</a>}{data.requestCounts&&<div className="sw-counts"><span>{t('Open enquiries')}: {data.requestCounts.open}</span><span>{t('Closed')}: {data.requestCounts.closed}</span><span>{t('Booking requests')}: {data.requestCounts.bookings}</span><span>{t('Site visits')}: {data.requestCounts.visits}</span></div>}{data.records.length?<WebsiteRecords records={data.records}/>:<p>{t('No records to display.')}</p>}</>}</section>;
}

export function WebsiteWorkspace(props:{session:Session;module:WorkspaceModule;onRevoked:()=>void}){return props.module==='campaigns'?<CampaignWorkspace session={props.session} onRevoked={props.onRevoked}/>:props.module==='website-content'?<VentureContentEditor session={props.session} onRevoked={props.onRevoked}/>:<RecordsWorkspace {...props}/>;}
