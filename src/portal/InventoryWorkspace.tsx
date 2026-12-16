import {useEffect,useMemo,useRef,useState} from 'react';
import {Icon} from '../components/Icon.tsx';
import {usePublicText} from '../components/usePublicText.ts';
import {VentureLayoutViewer} from '../components/VentureLayoutViewer.tsx';
import {RiverOaksMap} from '../components/RiverOaksMap.tsx';
import {areaText} from '../domain/measurements.ts';
import {EMPTY_FILTERS} from '../domain/inventory.ts';
import type {InventoryData,InventoryPlot,InventoryVenture} from '../domain/plotInventory.ts';
import {api,HttpError} from './api.ts';
import type {Session} from './api.ts';
import {InventoryRequestPage} from './InventoryRequest.tsx';
import {useInventoryRoute} from './inventoryUpdates.ts';
import {Pager} from './InventoryPager.tsx';
import {openRequest} from '../domain/plotInventory.ts';
import {InventoryEditor,Status} from './InventoryEditor.tsx';
import {InventoryFilters,empty,matches} from './InventoryFilters.tsx';
import type {Filters} from './InventoryFilters.tsx';
import '../venture-content.css';
import '../inventory-workspace.css';

const cards={'Total plots':'layers',Available:'checkCircle',Held:'pause',Booked:'lock',Registered:'receipt',Restricted:'restricted','Pending approvals':'clock'} as const;
const views={List:'list',Grid:'grid',Layout:'map'} as const;
const headings={number:'Plot No.',ventureId:'Venture',area:'Area (sq yd)',facing:'Facing',road:'Road (ft)',plotType:'Plot type',initialStatus:'Availability',pending:'Approval'};
type Column=keyof typeof headings;
const collator=new Intl.Collator('en-IN',{numeric:true,sensitivity:'base'});
function compare(a:InventoryPlot,b:InventoryPlot,key:Column,venture:(p:InventoryPlot)=>string){
 const value=(p:InventoryPlot)=>key==='plotType'?p.survey?.plotType:key==='ventureId'?venture(p):key==='pending'?Number(!!p.pending):p[key];
 const x=value(a),y=value(b);
 return (typeof x==='number'&&typeof y==='number'?x-y:collator.compare(String(x??''),String(y??'')))
  ||collator.compare(a.number,b.number)||collator.compare(venture(a),venture(b))||a.id.localeCompare(b.id);
}
type Open={plot:InventoryPlot;history:boolean};
export default function InventoryWorkspace({session,onRevoked}:{session:Session;onRevoked:()=>void}){
 const t=usePublicText(),[scope,setScope]=useState(''),[data,setData]=useState<InventoryData>(),[loading,setLoading]=useState(true);
 const [failed,setFailed]=useState(false),[refresh,setRefresh]=useState(0),[notice,setNotice]=useState('');
 const [resetVersion,setResetVersion]=useState(0);
 const [filters,setFilters]=useState(empty),[page,setPage]=useState(1),[size,setSize]=useState(10);
 const [sort,setSort]=useState<{key:Column;desc:boolean}>({key:'number',desc:false});
 const [view,setView]=useState<keyof typeof views>('List'),[selected,setSelected]=useState(''),[open,setOpen]=useState<Open>();
 const saved=useRef<InventoryPlot|null>(null),table=useRef<HTMLDivElement>(null);
 const reload=()=>setRefresh(i=>i+1);
 const resetPage=()=>{setPage(1);table.current?.scrollTo(0,0);};
 const apply=(f:Filters)=>{setResetVersion(n=>n+1);setFilters(f);resetPage();setNotice('');};
 const choose=(id:string)=>{setScope(id);setSort(sort=>['ventureId','plotType'].includes(sort.key)?{key:'number',desc:false}:sort);setData(undefined);setSelected('');apply(empty);setLoading(true);};
 const reference=useInventoryRoute(reload);
 const [receipt,setReceipt]=useState('');
 useEffect(()=>{if(reference){setNotice('');setReceipt('');}},[reference]);
 const changed=(message:string,id:string)=>{
  setReceipt(data?.capability==='submit'?id:'');
  saved.current=open!.plot;setOpen(undefined);setNotice(message);setLoading(true);reload();
 };
 useEffect(()=>{
  const controller=new AbortController();
  setLoading(true);setFailed(false);
  api<InventoryData>('/inventory?venture='+encodeURIComponent(scope),undefined,undefined,controller.signal).then(result=>{
   if(controller.signal.aborted)return;
   setData(result);
  }).catch(e=>{
   if(controller.signal.aborted)return;
   if(e instanceof HttpError&&[401,403,499].includes(e.status)){setData(undefined);setOpen(undefined);onRevoked();return;}
   setFailed(true);
  }).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>controller.abort();
 },[scope,refresh,onRevoked]);
 const plots=data?.plots,ventures=data?.ventures,venture=ventures?.find(v=>v.id===scope);
 const name=(p:InventoryPlot)=>ventures?.find(v=>v.id===p.ventureId)?.name??p.ventureId;
 const results=useMemo(()=>{
  const label=(p:InventoryPlot)=>ventures?.find(v=>v.id===p.ventureId)?.name??p.ventureId;
  return (plots??[]).filter(p=>matches(p,filters)).sort((a,b)=>compare(a,b,sort.key,label)*(sort.desc?-1:1));
 },[filters,sort,plots,ventures]);
 const total=results.length,current=Math.min(page,Math.max(1,Math.ceil(total/size)));
 const rows=results.slice((current-1)*size,current*size);
 useEffect(()=>{
  if(!plots||loading||failed||!saved.current)return;
  const id=saved.current.id;saved.current=null;
  if(!results.some(q=>q.id===id))setNotice(v=>v+' '+t('This plot no longer matches your filters.'));
 },[plots,results,loading,failed,t]);
 const selection=results.find(p=>p.id===selected);
 const columns=(Object.keys(headings) as Column[]).filter(k=>scope?k!=='ventureId':k!=='plotType');
 const start=(plot:InventoryPlot,history=false)=>{setSelected(plot.id);setOpen({plot,history});};
 const action=(p:InventoryPlot,detail=false)=>{
  if(p.request&&openRequest(p)&&data?.capability!=='publish')return <a className="iv-action" href={'#workspace/'+p.request.reference}><Icon name="receipt"/>{t('View request')}</a>;
  return <button className={detail?'iv-btn gold':'iv-action'} disabled={failed||loading} onClick={()=>start(p)}>
   <Icon name="edit"/>{t(data?.capability==='view'?'View details':detail?'Edit plot':'Edit')}</button>;
 };
 const value=(p:InventoryPlot,k:Column,card=false)=>{
  const dash=<span aria-label={t('Not recorded')}>—</span>;
  switch(k){
   case 'initialStatus':return <Status value={p.initialStatus}/>;
   case 'pending':return p.request?<a className="iv-badge ia-badge" data-color={p.request.reviewRequired?'Review required':p.request.status} title={t('View request')+' · '+p.request.reference} href={'#workspace/'+p.request.reference}>{t(p.request.reviewRequired?'Review required':p.pending?'Pending':p.request.status)}</a>:card?t('No pending changes'):<span aria-label={t('No pending changes')}>—</span>;
   case 'number':return <button className="iv-plot" onClick={()=>start(p)}>{t('Plot {plotNumber}',{plotNumber:p.number})}</button>;
   case 'ventureId':return name(p);
   case 'plotType':return p.survey?.plotType?t(p.survey.plotType):dash;
   case 'road':return p.road>0?p.road:dash;
   case 'area':return p.area>0?areaText(p.area):dash;
   case 'facing':return t(p.facing);
  }
 };
 const find=(id:string)=>{apply(empty);setSelected(id);};
 const cardFilter=(label:string):Filters=>label==='Total plots'?empty:label==='Pending approvals'?{...empty,approval:'Pending'}:{...empty,status:label};
 const count=(label:string)=>{
  const f=cardFilter(label);
  return plots?.filter(p=>matches(p,f)).length;
 };
 const tabs=<div className="iv-tabs" role="group" aria-label={t('View')}>
  {(Object.keys(views) as (keyof typeof views)[]).map(v=><button key={v} aria-pressed={view===v} onClick={()=>setView(v)}><Icon name={views[v]}/>{t(v)}</button>)}
 </div>;
 if(reference)return <InventoryRequestPage key={reference} reference={reference} session={session} onRevoked={onRevoked} peers={plots??[]} reload={reload}/>;
 return <section className="iv-page">
  <div className="iv-top"><h1>{t('Plot inventory')}</h1>
   {session.role==='admin'&&session.modules.includes('administration')&&<a className="iv-btn" href="#inventory-approvals">{t('Inventory Approvals')}</a>}
   {venture?.href&&<a href={'/'+venture.href} className="iv-btn" target="_blank" rel="noreferrer"><Icon name="external"/>{t('View Venture')}</a>}
   <button className="iv-btn" disabled={loading} onClick={reload}><Icon name="reset"/>{t('Refresh')}</button>
  </div>
  {failed&&<p role="alert">{t('Inventory could not load.')} <button className="iv-link" onClick={reload}>{t('Retry')}</button></p>}
  {notice&&<p role="status" className="iv-notice">{notice}{receipt&&<> · {t('Pending Admin Approval')} <a className="iv-link" href={'#workspace/'+receipt}>{t('View request')}</a></>}</p>}
  {loading&&<p role="status" className={data?'sr-only':''}>{t('Loading…')}</p>}
  {data&&plots&&ventures&&<>
   <div className="iv-cards">{(Object.keys(cards) as (keyof typeof cards)[]).map(label=>{
    const active=label==='Total plots'?!Object.values(filters).some(Boolean):label==='Pending approvals'?filters.approval==='Pending':filters.status===label;
    return <button key={label} aria-pressed={active} data-color={label} onClick={()=>apply(cardFilter(label))}>
     <span>{t(label)}</span><strong>{count(label)}</strong><Icon name={cards[label]}/>
    </button>;
   })}</div>
   <div className="iv-panel" aria-busy={loading}>
    <InventoryFilters key={resetVersion} ventures={ventures} scope={scope} select={choose} filters={filters} apply={apply}/>
    <div className="iv-bar"><h2>{venture?.name??t('All ventures')}</h2><span aria-live="polite">{total} {t(total===1?'plot':'plots')}</span>{tabs}</div>
    {view==='Layout'&&!venture?<p className="iv-empty">{t('Select a venture to view its layout.')}</p>:
     !total?<div className="iv-empty">{t(plots.length?'No matching plots':'No plots in this venture scope.')}{plots.length>0&&<button className="iv-link" onClick={()=>apply(empty)}>{t('Reset')}</button>}</div>:
     view==='Layout'&&venture?<InventoryLayout venture={venture} plots={plots} results={results} selected={selection} onSelect={setSelected} onFind={find} fallback={()=>setView('List')}>
      {selection&&<><div className="iv-bar"><span>{t('Selected plot')}</span>{value(selection,'initialStatus')}</div>
       <h2>{value(selection,'number')}</h2>{venture.name}
       <dl>{(['area','facing','road','pending'] as const).map(k=><div key={k}><dt>{t(headings[k])}</dt><dd>{value(selection,k,true)}</dd></div>)}
        <div><dt>{t('Dimensions')}</dt><dd>{t(selection.dimensions)}</dd></div></dl>
       {action(selection,true)}{data.capability==='submit'&&<small>{t('Changes require Admin approval.')}</small>}</>}
     </InventoryLayout>:
     <>
      {view==='Grid'?<div className="iv-grid">{rows.map(p=><article key={p.id} data-selected={selection===p}>
       <div className="iv-bar">{value(p,'number')}{value(p,'initialStatus')}</div>
       {!venture&&<span>{name(p)}</span>}
       <dl>{(['area','facing','road','pending'] as const).map(k=><div key={k}><dt>{t(headings[k])}</dt><dd>{value(p,k,true)}</dd></div>)}</dl>
       {action(p)}</article>)}</div>:
      <><div className="iv-mobile-sort"><label>{t('Sort by')}<select value={sort.key} onChange={e=>{setSort({key:e.target.value as Column,desc:false});resetPage();}}>
       {columns.map(k=><option key={k} value={k}>{t(headings[k])}</option>)}</select></label>
       <button className="iv-btn" onClick={()=>{setSort({...sort,desc:!sort.desc});resetPage();}}>{t(sort.desc?'Descending':'Ascending')} {sort.desc?'↓':'↑'}</button>
      </div><div className="iv-table" ref={table} role="region" aria-label={t('Plot inventory')} tabIndex={0}><table>
       <thead><tr>{columns.map(k=><th key={k} aria-sort={sort.key===k?sort.desc?'descending':'ascending':undefined}>
        <button onClick={()=>{setSort({key:k,desc:sort.key===k&&!sort.desc});resetPage();}}>{t(headings[k])}<span aria-hidden="true">{sort.key===k?sort.desc?'↓':'↑':'⇅'}</span></button>
       </th>)}<th>{t('Action')}</th></tr></thead>
       <tbody>{rows.map(p=><tr key={p.id} data-selected={p===selection}>{columns.map(k=><td key={k} data-field={k} data-label={t(headings[k])}>{value(p,k)}</td>)}<td>{action(p)}</td></tr>)}</tbody>
      </table></div></>}
      <Pager page={current} total={total} size={size} move={n=>{setPage(n);table.current?.scrollTo(0,0);}} resize={n=>{setSize(n);resetPage();}}/>
     </>}
   </div>
  </>}
  {open&&<InventoryEditor session={session} ventureName={name(open.plot)} initial={open.plot} history={open.history} peers={plots??[]} onClose={()=>setOpen(undefined)} onSaved={changed} onRevoked={onRevoked}/>}
 </section>;
}

function InventoryLayout({venture,plots,results,selected,onSelect,onFind,fallback,children}:{
 venture:InventoryVenture;plots:InventoryPlot[];results:InventoryPlot[];selected?:InventoryPlot;children:React.ReactNode;
 onSelect:(id:string)=>void;onFind:(id:string)=>void;fallback:()=>void;
}){
 const t=usePublicText(),matchingIds=new Set(results.map(p=>p.id));
 const mapped=plots.filter(p=>p.sitePlan);
 const river=venture.id==='grove'&&mapped.some(p=>p.sitePlan?.source==='river-oaks-photo-v1');
 const palm=venture.id==='palm-springs'&&mapped.some(p=>p.sitePlan?.source==='palm-springs-numbered-v1');
 if(!river&&!(palm&&venture.layoutImage))return <div className="iv-empty">{t('No interactive plan is available for this venture.')} <button className="iv-link" onClick={fallback}>{t('List')}</button></div>;
 return <div className="iv-layout">
  <div>{river?<RiverOaksMap inventory venture={venture} plots={plots} matchingIds={matchingIds} selected={selected} filters={EMPTY_FILTERS} onSelect={onSelect} onFind={onFind}/>:
   <VentureLayoutViewer src={venture.layoutImage!} name={venture.name} width={714} height={1280} plots={mapped} matchingIds={matchingIds} selectedId={selected?.id} onSelect={onSelect} onFind={onFind}/>}</div>
  <aside aria-live="polite">{selected?children:t('Select a plot to explore its details.')}</aside>
 </div>;
}
