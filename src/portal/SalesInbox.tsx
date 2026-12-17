import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {api,HttpError} from './api.ts';
import type {Session} from './api.ts';
import {PAGE_SIZES,pageNumbers} from '../domain/pagination.ts';
import {SALES_PROGRESS,SALES_TYPES,SALES_QUICK} from '../domain/salesWorkspace.ts';
import type {SalesQueue,SalesQuery} from '../domain/salesWorkspace.ts';
import {usePublicText} from '../components/usePublicText.ts';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {Icon} from '../components/Icon.tsx';
import {istDay,salesTimestamp} from './salesDates.ts';
import {publicDate} from '../domain/publicLocale.ts';
import {SalesOwner,useOwnershipRefresh} from './SalesOwner.tsx';
import {followupStatus} from '../domain/salesTime.ts';
import {FollowupBadge,useSalesMinute} from './SalesNextAction.tsx';
import {ViewOnly,SalesDenied,salesEditor} from './SalesAccess.tsx';
import {SalesEnquiryWorkspace} from './SalesEnquiryWorkspace.tsx';
import '../sales-workspace.css';
const selected=()=>/^#sales\/(ENQ-[0-9]{4,})(?:\/bank)?$/.exec(location.hash)?.[1]??'';
type Filters=Omit<SalesQuery,'page'>;
const initial:Filters={q:'',progress:'',venture:'',type:'',mine:false,quick:'',size:10};
const columns=['Customer / Reference','Venture / Plot','Enquiry Type','Status','Assigned to','Next follow-up','Action'];
const cards={open:['Open enquiries','layers'],due:['Follow-ups due','calendar'],closed:['Closed','checkCircle']} as const;
const statusLabel=(value:string)=>value==='In progress'?'In Progress':value;
const preference='land-power-sales-mine';

// Only the opt-in is tab-persistent. The opaque scope changes with the authenticated
// session, even for another login to the same account. Never store credentials or the query.
async function mineScope(id:string,revision:number,csrf:string){
 const key=new TextEncoder().encode(JSON.stringify(['sales-grid',id,revision,csrf]));
 const digest=await crypto.subtle.digest('SHA-256',key);
 return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
}

function QueuePager({data,move,resize}:{data:SalesQueue;move:(page:number)=>void;resize:(size:number)=>void}){
 const t=usePublicText(),{total,page,size}=data,last=Math.ceil(total/size);
 const pages=pageNumbers(page,last);
 return <div className="sw-paging">
  <span role="status">{t('Showing {from}–{to} of {total}',{from:(page-1)*size+1,to:Math.min(total,page*size),total})}</span>
  <label>{t('Rows per page')}
   <select value={size} onChange={e=>resize(Number(e.target.value))}>
    {PAGE_SIZES.map(n=><option key={n}>{n}</option>)}
   </select>
  </label>
  {last>1&&<nav aria-label={t('Pagination')}>
   <button disabled={page===1} onClick={()=>move(page-1)}>{t('Previous')}</button>
   {pages.map((n,i)=><span key={n}>
    {n-pages[i-1]>1&&<span aria-hidden="true">…</span>}
    <button aria-label={t('Page {page}',{page:n})} aria-current={n===page?'page':undefined} onClick={()=>move(n)}>{n}</button>
   </span>)}
   <button disabled={page===last} onClick={()=>move(page+1)}>{t('Next')}</button>
  </nav>}
 </div>;
}

export function SalesInbox({session,onRevoked}:{session:Session;onRevoked:()=>void}){
 const t=usePublicText(),[locale]=useHeaderLocale();
 const [denied,setDenied]=useState(false),readOnly=!salesEditor(session);
 const now=useSalesMinute(),today=istDay(new Date(now));
 const [reference,setReference]=useState(selected),[bankView,setBankView]=useState(()=>location.hash.endsWith('/bank'));
 const [data,setData]=useState<SalesQueue|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState(false);
 const [q,setQ]=useState(''),[filter,setFilter]=useState<Filters|null>(null),[revision,setRevision]=useState(0);
 const page=useRef(1),scope=useRef('');
 const leaving=useRef<string|null>(null);
 const position=useRef<{ref:string;y:number}|null>(null),heading=useRef<HTMLHeadingElement>(null);
 const refresh=()=>{setBusy(true);setRevision(v=>v+1);};
 useOwnershipRefresh('',()=>{if(!reference&&!denied)setRevision(v=>v+1);});
 useEffect(()=>{
  let live=true;
  void mineScope(session.id,session.accessRevision,session.csrf).then(key=>{
   if(!live)return;
   scope.current=key;
   setFilter({...initial,mine:sessionStorage.getItem(preference)===key});
  }).catch(()=>{if(live)setFilter(initial);});
  return()=>{live=false;};
 },[session.id,session.csrf,session.accessRevision]);
 useEffect(()=>{
  const change=()=>{
   setBusy(true);setDenied(false);setError(false);setReference(selected());setBankView(location.hash.endsWith('/bank'));
   setRevision(v=>v+1);
  };
  window.addEventListener('hashchange',change);
  return()=>window.removeEventListener('hashchange',change);
 },[]);
 useEffect(()=>{
  if(reference||!filter||denied)return;
  const controller=new AbortController(),{signal}=controller;
  setError(false);
  void api<SalesQueue>('/sales-workspace/queue',{...filter,page:page.current},session.csrf,AbortSignal.any([signal,AbortSignal.timeout(20000)])).then(r=>{
   if(signal.aborted)return;
   page.current=r.page; // The server already returns the last valid page if results shrank.
   setData(r);
  }).catch(e=>{
   if(signal.aborted)return;
   setData(null);
   if(e instanceof HttpError&&e.status===403){setDenied(true);return;}
   setError(true);
  }).finally(()=>{if(!signal.aborted)setBusy(false);});
  return()=>controller.abort();
 },[reference,filter,revision,session.id,session.csrf,denied,today]);
 useLayoutEffect(()=>{
  if(!leaving.current||!data||reference||busy)return;
  if(!data.items.some(row=>row.summary.reference===leaving.current)){
   leaving.current=null;
   if(document.activeElement===document.body){
    (document.getElementById('view-'+data.items[0]?.summary.reference)??heading.current)?.focus();
   }
  }
 },[data,reference,busy]);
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
 if(denied)return <SalesDenied session={session}/>;
 if(!filter)return <p role="status">{t('Loading your requests…')}</p>;
 const change=(patch:Partial<Filters>)=>{
  if(patch.mine!==undefined){
   try{
    if(patch.mine&&scope.current)sessionStorage.setItem(preference,scope.current);
    else sessionStorage.removeItem(preference);
   }catch{/* Tab storage is optional. */}
  }
  leaving.current=null;position.current=null;page.current=1;setBusy(true);setFilter({...filter,...patch});
 };
 const reset=()=>{setQ('');change({...initial,size:filter.size});};
 const move=(n:number)=>{page.current=n;refresh();heading.current?.focus();};
 const counts=!busy&&!error?data?.counts:null;

 return <section className="sw-page sw-inbox">
  <header className="sw-heading">
   <div className="sw-grid-title"><h1 ref={heading} tabIndex={-1}>{t('Sales enquiries')}</h1>{readOnly&&<ViewOnly/>}</div>
   <button className="lp-button lp-button-outline" disabled={busy} onClick={refresh}><Icon name="reset"/><span>{t('Refresh')}</span></button>
  </header>
  <div className="sw-counts">
   {SALES_QUICK.map(key=>{
    const [label,icon]=cards[key],active=filter.quick===key;
    return <button key={key} aria-pressed={active} onClick={()=>change({quick:active?'':key})}>
     <Icon name={icon}/><span>{t(label)}<strong>{counts?.[key]??'—'}</strong></span><Icon name="chevron"/>
    </button>;
   })}
  </div>
  <div className="sw-paper sw-results">
   <form className="sw-filters" onSubmit={e=>{e.preventDefault();change({q});}}>
    <label><span className="sr-only">{t('Search enquiries')}</span><Icon name="search"/>
     <input type="search" autoComplete="off" value={q} maxLength={100} onChange={e=>setQ(e.target.value)} placeholder={t('Reference, customer or contact')}/>
    </label>
    <label><span className="sr-only">{t('Enquiry Type')}</span>
     <select value={filter.type} onChange={e=>change({type:e.target.value as Filters['type']})}>
      <option value="">{t('All Enquiry Types')}</option>
      {Object.entries(SALES_TYPES).map(([key,label])=><option key={key} value={key}>{t(label)}</option>)}
     </select>
    </label>
    <label><span className="sr-only">{t('Status')}</span>
     <select value={filter.progress} onChange={e=>change({progress:e.target.value as Filters['progress'],quick:''})}>
      <option value="">{t('All statuses')}</option>
      {SALES_PROGRESS.map(v=><option key={v} value={v}>{t(statusLabel(v))}</option>)}
     </select>
    </label>
    <label><span className="sr-only">{t('Venture')}</span>
     <select value={filter.venture} onChange={e=>change({venture:e.target.value})}>
      <option value="">{t('All ventures')}</option>
      {data?.ventures.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}
     </select>
    </label>
    <label className="sw-mine">
     <input type="checkbox" checked={filter.mine} onChange={e=>change({mine:e.target.checked})}/>
     {t('Assigned to Me')}
    </label>
    <button className="lp-button">{t('Search')}</button>
    <button type="button" className="text-button" onClick={reset}>{t('Reset')}</button>
   </form>
   {busy?<p role="status">{t('Loading your requests…')}</p>:error?<p role="alert">{t('Your requests could not load. Please retry.')} <button className="text-button" onClick={refresh}>{t('Retry')}</button></p>:
    !data?.items.length?<div className="sw-empty" role="status">{t('No matching enquiries.')} <button className="text-button" onClick={reset}>{t('Clear filters')}</button></div>:
    <>
    <table className="sw-queue" aria-label={t('Sales enquiries')} role="table">
     <thead role="rowgroup"><tr role="row">{columns.map(c=><th role="columnheader" key={c} scope="col">{t(c)}</th>)}</tr></thead>
     <tbody role="rowgroup">{data.items.map(item=>{
      const {summary:r,name,nextAt,nextDate,type}=item;
      const status=followupStatus(item,now),booking=type==='booking-request';
      return <tr role="row" key={r.reference} data-type={type??'unknown'} data-owned={item.ownerId===session.id||undefined}>
       <th scope="row" role="rowheader"><div className="sw-person">
        <span aria-hidden="true">{name.trim().split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join('')}</span>
        <div><strong>{name}</strong><small>{r.reference} · {publicDate(locale,istDay(r.submittedAt))}</small></div>
       </div></th>
       <td role="cell" data-label={t(columns[1])}>{r.venture.name}{r.plot.number&&<small>{t('Plot {plotNumber}',{plotNumber:r.plot.number})}</small>}</td>
       <td role="cell" data-label={t(columns[2])}>
        <span className="sw-type"><Icon name={booking?'receipt':type==='site-visit'?'calendar':'chat'}/>{t(type?SALES_TYPES[type]:'Not specified')}</span>
        {booking&&<small className="sw-priority">{t('High Priority')}</small>}
       </td>
       <td role="cell" data-label={t(columns[3])}><span data-progress={r.progress} className="rw-pill">{t(statusLabel(r.progress))}</span>{r.bookingConfirmed&&<small>{t('Booking confirmed')}</small>}</td>
       <td role="cell" data-label={t(columns[4])}><SalesOwner reference={r.reference} value={item} session={session}
        changed={ownership=>{
         if(filter.mine&&ownership.ownerId!==session.id)leaving.current=r.reference;
         setData(old=>old&&({...old,items:old.items.map(row=>row.summary.reference===r.reference?{...row,...ownership}:row)}));
         // Recheck totals and membership without unmounting the claim notice or its focus.
         setRevision(v=>v+1);
        }}/></td>
       <td role="cell" data-label={t(columns[5])}><div><FollowupBadge status={status}/>
        {(nextAt||nextDate)&&<small>{nextAt?salesTimestamp(nextAt,locale):publicDate(locale,nextDate!)}</small>}</div></td>
       <td role="cell"><a id={'view-'+r.reference} href={'#sales/'+r.reference} aria-label={t('View')+' '+r.reference}
        onClick={e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey)position.current={ref:r.reference,y:window.scrollY};}}>
        {t('View')}<Icon name="chevron"/>
       </a></td>
      </tr>;
     })}</tbody>
    </table>
    <QueuePager data={data} move={move} resize={size=>change({size})}/>
    </>}
  </div>
 </section>;
}
