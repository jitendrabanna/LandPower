import {AccountContact} from './AccountContact.tsx';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {Session} from './api.ts';
import {api,HttpError} from './api.ts';
import type {RequestList} from '../domain/requestWorkspace.ts';
import {bookingContext} from '../domain/plotBrowse.ts';
import {BookingRequest} from './BookingRequest.tsx';
import {RequestWorkspace} from './RequestWorkspace.tsx';
import {usePublicText} from '../components/usePublicText.ts';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {publicDate} from '../domain/publicLocale.ts';
import {ventureBrowseLink} from '../domain/ventureRoutes.ts';
import '../booking-request.css';

export function CustomerJourney({session,onRevoked}:{session:Session;onRevoked:()=>void}){
 const t=usePublicText(),context=bookingContext(location.search);
 if(context.error)return <section className="br-page" role="alert"><h1>{t('The selected plot is unavailable. Return to the layout to choose a plot.')}</h1><a href={'/'+ventureBrowseLink(context.ventureId)}>{t('Back to plot')}</a></section>;
 if(context.plotId)return <BookingRequest key={session.id+':'+context.ventureId+':'+context.plotId} session={session} ventureId={context.ventureId} plotId={context.plotId} onRevoked={onRevoked}/>;
 return <CustomerRequests session={session} onRevoked={onRevoked}/>;
}
const selectedReference=()=>new URLSearchParams(location.hash.split('?')[1]).get('reference')??'';
function CustomerRequests({session,onRevoked}:{session:Session;onRevoked:()=>void}){
 const t=usePublicText(),[locale]=useHeaderLocale(),[data,setData]=useState<RequestList|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState(false),[selected,setSelected]=useState(selectedReference),sequence=useRef(0);
 const [detailRefresh,setDetailRefresh]=useState(0);
 const load=useCallback(async(before?:number)=>{const n=++sequence.current;setBusy(true);setError(false);try{const r=await api<RequestList>('/request-workspace/list'+(before===undefined?'':'?before='+before));if(n===sequence.current){setData(old=>before===undefined?r:{...r,items:[...(old?.items??[]),...r.items]});if(before===undefined){setSelected(s=>s||r.items[0]?.reference||'');setDetailRefresh(n=>n+1);}}}catch(e){if(n===sequence.current){setError(true);if(e instanceof HttpError&&[401,403].includes(e.status))onRevoked();}}finally{if(n===sequence.current)setBusy(false);}},[onRevoked]);
 useEffect(()=>{
  const guard=sequence;void load();
  const channel=typeof BroadcastChannel==='undefined'?null:new BroadcastChannel('land-power-public-campaign');
  if(channel)channel.onmessage=e=>{if(e.data==='inventory')void load();};
  return()=>{guard.current++;channel?.close();};
 },[load,session.id]);
 useEffect(()=>{const change=()=>setSelected(selectedReference());window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change);},[]);
 function choose(ref:string){location.hash='requests?reference='+encodeURIComponent(ref);setSelected(ref);}
 return <section className="br-page request-account"><div className="rw-account-heading"><h1>{t('My Booking Requests')}</h1><a className="lp-button lp-button-outline" href={'/'+ventureBrowseLink(data?.items.find(r=>r.reference===selected)?.venture.id)}>{t('New Booking Request')}</a></div>
 <AccountContact session={session}/>
 <div className="rw-request-selector">{data&&data.items.length>1&&<label>{t('Select a request')}<select value={selected} onChange={e=>choose(e.target.value)}>{!data.items.some(r=>r.reference===selected)&&selected&&<option value={selected}>{selected}</option>}{data.items.map(r=><option key={r.reference} value={r.reference}>{r.reference} · {r.venture.name}{r.plot.number?' · '+t('Plot {plotNumber}',{plotNumber:r.plot.number}):''} · {t(r.bookingConfirmed?'Booking confirmed':r.progress)} · {publicDate(locale,r.submittedAt.slice(0,10))}</option>)}</select></label>}<button className="text-button" disabled={busy} onClick={()=>void load()}>{t('Refresh requests')}</button>{data?.next!==null&&data?.next!==undefined&&<button disabled={busy} onClick={()=>void load(data.next!)}>{t('Load earlier')}</button>}</div>
 {error&&<p role="alert">{t('Your requests could not load. Please retry.')}</p>}{busy&&!data&&<p role="status">{t('Loading your requests…')}</p>}
 {selected&&<RequestWorkspace key={session.id+':'+selected} session={session} reference={selected} refreshKey={detailRefresh} onRevoked={onRevoked}/>}
 {data&&!data.items.length&&!selected&&<p>{t('No booking requests yet.')}</p>}
 {!!data?.historicalCount&&<details className="rw-history"><summary>{t('Historical records')}</summary><p>{t('Your earlier purchase records are preserved. Contact our team with your existing reference for help.')}</p><a href="/#contact">{t('Contact our team')}</a></details>}
 </section>;
}
