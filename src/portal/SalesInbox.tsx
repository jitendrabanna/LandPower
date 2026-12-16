import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {api,HttpError} from './api.ts';
import type {Session} from './api.ts';
import type {SalesQueue} from '../domain/salesWorkspace.ts';
import {usePublicText} from '../components/usePublicText.ts';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {Icon} from '../components/Icon.tsx';
import {istDay,salesTimestamp} from './salesDates.ts';
import {publicDate} from '../domain/publicLocale.ts';
import {SalesOwner,useOwnershipRefresh} from './SalesOwner.tsx';
import {followupStatus} from '../domain/salesTime.ts';
import {FollowupBadge,useSalesMinute} from './SalesNextAction.tsx';
import {SalesEnquiryWorkspace} from './SalesEnquiryWorkspace.tsx';
import '../sales-workspace.css';
const selected=()=>/^#sales\/(ENQ-[0-9]{4,})(?:\/bank)?$/.exec(location.hash)?.[1]??'';
const initial={q:'',progress:'',venture:'',due:'false'};
const columns=['Customer / Reference','Venture / Plot','Status','Assigned to','Next follow-up','Action'];
export function SalesInbox({session,onRevoked}:{session:Session;onRevoked:()=>void}){
 const t=usePublicText(),[locale]=useHeaderLocale();
 const now=useSalesMinute(),today=istDay(new Date(now));
 const [reference,setReference]=useState(selected),[bankView,setBankView]=useState(()=>location.hash.endsWith('/bank'));
 const [data,setData]=useState<SalesQueue|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState(false);
 const [q,setQ]=useState(''),[filter,setFilter]=useState(initial),[revision,setRevision]=useState(0);
 const [boundaries,setBoundaries]=useState<number[]>([]),before=boundaries.at(-1);
 const position=useRef<{ref:string;y:number}|null>(null),heading=useRef<HTMLHeadingElement>(null);
 const refresh=()=>{setBusy(true);setRevision(v=>v+1);};
 useOwnershipRefresh('',()=>{if(!reference)setRevision(v=>v+1);});
 useEffect(()=>{
  const change=()=>{
   setBusy(true);setError(false);setReference(selected());setBankView(location.hash.endsWith('/bank'));
   setRevision(v=>v+1);
  };
  window.addEventListener('hashchange',change);
  return()=>window.removeEventListener('hashchange',change);
 },[]);
 useEffect(()=>{
  if(reference)return;
  let live=true;
  setError(false);
  const query=new URLSearchParams({...filter,...(before!==undefined?{before:String(before)}:{})});
  void api<SalesQueue>('/sales-workspace/queue?'+query).then(r=>{
   if(live)setData(r);
  }).catch(e=>{
   if(!live)return;
   if(e instanceof HttpError&&[401,403].includes(e.status)){setData(null);onRevoked();return;}
   if(before!==undefined&&e instanceof HttpError&&e.code==='sales_stale'){
    // A record may have left the active filter while its detail was open.
    live=false;setBoundaries([]);return;
   }
   setError(true);
  }).finally(()=>{if(live)setBusy(false);});
  return()=>{live=false;};
 },[reference,filter,before,revision,session.id,onRevoked,today]);
 useLayoutEffect(()=>{
  if(reference){window.scrollTo(0,0);return;}
  if(busy||error||!position.current)return;
  const {ref,y}=position.current;
  position.current=null;
  const link=document.getElementById('view-'+ref);
  (link??heading.current)?.focus({preventScroll:true});
  window.scrollTo(0,y);
  link?.scrollIntoView({block:'nearest'});
 },[reference,busy,error]);
 if(reference)return <SalesEnquiryWorkspace bankView={bankView} key={session.id+':'+reference} session={session} reference={reference} onRevoked={onRevoked}/>;
 const change=(patch:Partial<typeof initial>)=>{
  position.current=null;setBusy(true);setBoundaries([]);setFilter({...filter,...patch});
 };
 const due=filter.due==='true',closed=filter.progress==='Closed',next=data?.next;
 const move=(pages:number[])=>{setBusy(true);setBoundaries(pages);heading.current?.focus();};

 return <section className="sw-page sw-inbox">
  <header className="sw-heading">
   <h1 ref={heading} tabIndex={-1}>{t('Sales enquiries')}</h1>
   <button className="lp-button lp-button-outline" disabled={busy} onClick={refresh}><Icon name="reset"/><span>{t('Refresh')}</span></button>
  </header>
  <div className="sw-counts">
   <div><Icon name="layers"/><span>{t('Open enquiries')}<strong>{data?.counts.open??'—'}</strong></span></div>
   <button aria-pressed={due} onClick={()=>change({due:String(!due),progress:''})}>
    <Icon name="calendar"/><span>{t('Follow-ups due')}<strong>{data?.counts.due??'—'}</strong></span><Icon name="chevron"/>
   </button>
   <button aria-pressed={closed} onClick={()=>change({progress:closed?'':'Closed',due:'false'})}>
    <Icon name="checkCircle"/><span>{t('Closed')}<strong>{data?.counts.closed??'—'}</strong></span><Icon name="chevron"/>
   </button>
  </div>
  <div className="sw-paper sw-results">
   <form className="sw-filters" onSubmit={e=>{e.preventDefault();change({q});}}>
    <label><span className="sr-only">{t('Search enquiries')}</span><Icon name="search"/>
     <input type="search" autoComplete="off" value={q} maxLength={100} onChange={e=>setQ(e.target.value)} placeholder={t('Reference, customer or contact')}/>
    </label>
    <label><span className="sr-only">{t('Status')}</span>
     <select value={filter.progress} onChange={e=>change({progress:e.target.value})}>
      <option value="">{t('All statuses')}</option>
      {['New','In progress','Closed','Converted'].map(v=><option key={v} value={v}>{t(v)}</option>)}
     </select>
    </label>
    <label><span className="sr-only">{t('Venture')}</span>
     <select value={filter.venture} onChange={e=>change({venture:e.target.value})}>
      <option value="">{t('All ventures')}</option>
      {data?.ventures.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}
     </select>
    </label>
    <button className="lp-button">{t('Search')}</button>
    <button type="button" className="text-button" onClick={()=>{setQ('');change(initial);}}>{t('Reset')}</button>
   </form>
   {busy?<p role="status">{t('Loading your requests…')}</p>:error?<p role="alert">{t('Your requests could not load. Please retry.')} <button className="text-button" onClick={refresh}>{t('Retry')}</button></p>:
    !data?.items.length?<p role="status">{t('No matching enquiries.')}</p>:
    <table className="sw-queue" aria-label={t('Sales enquiries')} role="table">
     <thead role="rowgroup"><tr role="row">{columns.map(c=><th role="columnheader" key={c} scope="col">{t(c)}</th>)}</tr></thead>
     <tbody role="rowgroup">{data.items.map(item=>{
      const {summary:r,name,nextAt,nextDate}=item;
      const status=followupStatus(item,now);
      return <tr role="row" key={r.reference} data-owned={item.ownerId===session.id||undefined}>
       <th scope="row" role="rowheader"><div className="sw-person">
        <span aria-hidden="true">{name.trim().split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join('')}</span>
        <div><strong>{name}</strong><small>{r.reference} · {publicDate(locale,istDay(r.submittedAt))}</small></div>
       </div></th>
       <td role="cell" data-label={t(columns[1])}><div>{r.venture.name}<small>{r.plot.number?t('Plot {plotNumber}',{plotNumber:r.plot.number}):t('General enquiry')}</small></div></td>
       <td role="cell" data-label={t(columns[2])}><span data-progress={r.progress} className="rw-pill">{t(r.progress)}</span>{r.bookingConfirmed&&<small>{t('Booking confirmed')}</small>}</td>
       <td role="cell" data-label={t(columns[3])}><SalesOwner reference={r.reference} value={item} session={session}
        changed={ownership=>setData(old=>old&&({...old,items:old.items.map(row=>row.summary.reference===r.reference?{...row,...ownership}:row)}))}/></td>
       <td role="cell" data-label={t(columns[4])}><div><FollowupBadge status={status}/>
        {(nextAt||nextDate)&&<small>{nextAt?salesTimestamp(nextAt,locale):publicDate(locale,nextDate!)}</small>}</div></td>
       <td role="cell"><a id={'view-'+r.reference} href={'#sales/'+r.reference} aria-label={t('View')+' '+r.reference}
        onClick={e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey)position.current={ref:r.reference,y:window.scrollY};}}>
        {t('View')}<Icon name="chevron"/>
       </a></td>
      </tr>;
     })}</tbody>
    </table>}
   {!busy&&!error&&(before!==undefined||next!=null)&&<div className="sw-paging">
    <button className="lp-button lp-button-outline" disabled={before===undefined} onClick={()=>move(boundaries.slice(0,-1))}>{t('Previous')}</button>
    <button className="lp-button lp-button-outline" disabled={next==null} onClick={()=>{if(next!=null)move([...boundaries,next]);}}>{t('Next')}</button>
   </div>}
  </div>
 </section>;
}
