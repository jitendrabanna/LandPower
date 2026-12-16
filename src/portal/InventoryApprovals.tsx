import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Icon} from '../components/Icon.tsx';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {usePublicText} from '../components/usePublicText.ts';
import {INVENTORY_STATUSES} from '../domain/plotInventory.ts';
import type {ApprovalQueue,QueueItem} from '../domain/plotInventory.ts';
import {api,HttpError} from './api.ts';
import type {Session} from './api.ts';
import {Pager} from './InventoryPager.tsx';
import {InventoryRequestPage} from './InventoryRequest.tsx';
import {useInventoryRoute} from './inventoryUpdates.ts';
import {salesTimestamp} from './salesDates.ts';
import '../inventory-workspace.css';
import '../inventory-approvals.css';

const columns={reference:'Request',venture:'Venture / Plot',fields:'Fields changed',actor:'Submitted by',at:'Submitted (IST)',status:'Status'};
const icons=['clock','checkCircle','reset','restricted'] as const;
const pending=INVENTORY_STATUSES[0];
type Column=keyof typeof columns;
const collator=new Intl.Collator('en-IN',{numeric:true,sensitivity:'base'});
function compare(a:QueueItem,b:QueueItem,key:Column){
 return collator.compare(String(a[key]),String(b[key]))||
  (key==='venture'?collator.compare(a.number,b.number):0)||collator.compare(a.reference,b.reference);
}
export default function InventoryApprovals({session,onRevoked}:{session:Session;onRevoked:()=>void}){
 const t=usePublicText(),[locale]=useHeaderLocale();
 const [refresh,setRefresh]=useState(0),[data,setData]=useState<ApprovalQueue>();
 const [busy,setBusy]=useState(true),[failed,setFailed]=useState(false);
 const [venture,setVenture]=useState(''),[status,setStatus]=useState<string>(pending);
 const [text,setText]=useState(''),[query,setQuery]=useState('');
 const [page,setPage]=useState(1),[size,setSize]=useState(10);
 const [sort,setSort]=useState<{key:Column;desc:boolean}>({key:'at',desc:false});
 const table=useRef<HTMLDivElement>(null),position=useRef<{y:number;top:number;left:number;link:string}|undefined>(undefined);
 const reload=()=>setRefresh(n=>n+1);
 const reference=useInventoryRoute(reload);
 useEffect(()=>{
  const controller=new AbortController(),{signal}=controller;
  setBusy(true);setFailed(false);
  api<ApprovalQueue>('/inventory/queue',undefined,undefined,signal).then(r=>{
   if(!signal.aborted)setData(r);
  }).catch(e=>{
   if(signal.aborted)return;
   setData(undefined);
   if(e instanceof HttpError&&[401,403,499].includes(e.status))onRevoked();
   else setFailed(true);
  }).finally(()=>{if(!signal.aborted)setBusy(false);});
  return()=>controller.abort();
 },[refresh,onRevoked]);
 useLayoutEffect(()=>{
  if(reference||!position.current||!table.current)return;
  const {y,top,left,link}=position.current;
  table.current.querySelector<HTMLElement>('[data-ref="'+link+'"]')?.focus({preventScroll:true});
  table.current.scrollTo(left,top);window.scrollTo(0,y);
  position.current=undefined;
 },[reference,data]);
 const resetPage=()=>{setPage(1);table.current?.scrollTo(0,0);};
 const filter=(v:string)=>{setStatus(v);resetPage();};
 const reset=()=>{filter(pending);setVenture('');setText('');setQuery('');setSort({key:'at',desc:false});};
 if(reference)return <InventoryRequestPage key={reference} reference={reference} session={session} admin onRevoked={onRevoked} reload={reload}/>;
 const scoped=(data?.requests??[]).filter(r=>!venture||r.ventureId===venture);
 const results=scoped.filter(r=>(!status||r.status===status)&&
  [r.reference,r.venture,r.number,r.actor].some(s=>s.toLowerCase().includes(query)))
  .sort((a,b)=>compare(a,b,sort.key)*(sort.desc?-1:1));
 const current=Math.min(page,Math.max(1,Math.ceil(results.length/size)));
 return <section className="iv-page ia-queue">
  <a className="ia-back" href="#administration">‹ {t('Administration')}</a>
  <div className="iv-top"><h1>{t('Inventory Approvals')}</h1>
   <button className="iv-btn" disabled={busy} onClick={reload}><Icon name="reset"/>{t('Refresh')}</button>
  </div>
  {busy&&<p role="status" className={data?'sr-only':''}>{t('Loading…')}</p>}
  {failed&&<p role="alert">{t('Inventory could not load.')} <button className="iv-link" onClick={reload}>{t('Retry')}</button></p>}
  {data&&<>
   <div className="ia-counts">{INVENTORY_STATUSES.map((label,i)=>
    <button key={label} data-color={label} aria-pressed={status===label} onClick={()=>filter(label)}>
     <Icon name={icons[i]}/><span>{t(label)}</span><strong>{scoped.filter(r=>r.status===label).length}</strong>
    </button>)}</div>
   <div className="iv-panel" aria-busy={busy}>
    <form className="iv-filters ia-search" onSubmit={e=>{e.preventDefault();setQuery(text.trim().toLowerCase());resetPage();}}>
     <input type="search" aria-label={t('Search')} placeholder={t('Reference, venture, plot or submitter')} value={text} onChange={e=>setText(e.target.value)}/>
     <select aria-label={t('Venture')} value={venture} onChange={e=>{setVenture(e.target.value);resetPage();}}>
      <option value="">{t('All ventures')}</option>{data.ventures.map(v=><option value={v.id} key={v.id}>{v.name}</option>)}
     </select>
     <select aria-label={t('Status')} value={status} onChange={e=>filter(e.target.value)}>
      <option value="">{t('All statuses')}</option>{INVENTORY_STATUSES.map(v=><option value={v} key={v}>{t(v)}</option>)}
     </select>
     <button className="iv-btn gold">{t('Search')}</button>
     <button type="button" className="iv-link" onClick={reset}>{t('Reset')}</button>
    </form>
    <div className="iv-bar"><h2>{t(status===pending?'Pending requests':status||'All requests')}</h2>
     {sort.key==='at'&&!sort.desc&&<span>{t('Oldest first')}</span>}</div>
    <div className="iv-mobile-sort">
     <label>{t('Sort by')}<select value={sort.key} onChange={e=>{setSort({key:e.target.value as Column,desc:false});resetPage();}}>
      {(Object.keys(columns) as Column[]).map(k=><option key={k} value={k}>{t(columns[k])}</option>)}</select></label>
     <button className="iv-btn" onClick={()=>{setSort({...sort,desc:!sort.desc});resetPage();}}>{t(sort.desc?'Descending':'Ascending')} {sort.desc?'↓':'↑'}</button>
    </div>
    <div className="iv-table" ref={table}>
     {!results.length?<p role="status" className="iv-empty">{t('No matching requests.')}</p>:
     <table><thead><tr>{(Object.keys(columns) as Column[]).map(key=>
      <th scope="col" key={key} aria-sort={key!==sort.key?'none':sort.desc?'descending':'ascending'}>
       <button onClick={()=>{setSort({key,desc:key===sort.key&&!sort.desc});resetPage();}}>{t(columns[key])}
        {key===sort.key&&<span aria-hidden>{sort.desc?'↓':'↑'}</span>}</button>
      </th>)}<th scope="col">{t('Action')}</th></tr></thead>
      <tbody>{results.slice((current-1)*size,current*size).map(r=><tr key={r.reference}>
       <td data-label={t(columns.reference)}><strong>{r.reference}</strong><small>{t('Revision')} {r.revision}</small></td>
       <td data-label={t(columns.venture)}>{r.venture}<small>{t('Plot {plotNumber}',{plotNumber:r.number})}</small></td>
       <td data-label={t(columns.fields)}>{r.fields}</td><td data-label={t(columns.actor)}>{r.actor}</td><td data-label={t(columns.at)}>{salesTimestamp(r.at,locale)}</td>
       <td data-label={t(columns.status)}><span data-color={r.status} className="iv-badge">{t(r.status===pending?'Pending':r.status)}</span>
        {r.reviewRequired&&<small className="ia-warning">{t('Review required')}</small>}</td>
       <td><a className="iv-btn" href={'#inventory-approvals/'+r.reference} data-ref={r.reference}
        onClick={()=>{if(table.current)position.current={y:window.scrollY,top:table.current.scrollTop,left:table.current.scrollLeft,link:r.reference};}}>
        {t(r.status===pending?'Review':'View')}</a></td>
      </tr>)}</tbody></table>}
    </div>
    {!!results.length&&<Pager noun="requests" page={current} total={results.length} size={size}
     move={n=>{setPage(n);table.current?.scrollTo(0,0);}} resize={n=>{setSize(n);resetPage();}}/>}
   </div>
  </>}
 </section>;
}
