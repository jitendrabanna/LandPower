import {useId,useState} from 'react';
import {Icon} from '../components/Icon.tsx';
import {usePublicText} from '../components/usePublicText.ts';
import {STATUSES} from '../domain/inventory.ts';
import {DIRECTIONS} from '../domain/plotInventory.ts';
import type {InventoryPlot,InventoryVenture} from '../domain/plotInventory.ts';

export const empty={number:'',status:'',facing:'',min:'',max:'',road:'',approval:''};
export type Filters=typeof empty;
const extra={min:'Min area (sq yd)',max:'Max area (sq yd)',road:'Road width (ft)',approval:'Approval'};
const moreKeys=Object.keys(extra) as (keyof typeof extra)[];
const labels={number:'Plot number',status:'Availability',facing:'Facing',...extra};
export function matches(p:InventoryPlot,f:Filters){
 return (!f.number||p.number.toLowerCase().includes(f.number.trim().toLowerCase()))
  &&(!f.status||p.initialStatus===f.status)&&(!f.facing||p.facing===f.facing)
  &&(!f.min||p.area>=Number(f.min))&&(!f.max||p.area>0&&p.area<=Number(f.max))
  &&(!f.road||p.road===Number(f.road))&&(!f.approval||(f.approval==='Pending'?!!p.pending:f.approval==='No pending changes'?!p.pending:p.request?.status===f.approval));
}

function VenturePicker({options,value,onSelect}:{options:InventoryVenture[];value:string;onSelect:(id:string)=>void}){
 const t=usePublicText(),id=useId(),[query,setQuery]=useState<string|null>(null),[index,setIndex]=useState(0);
 const all=[{id:'',name:t('All ventures')},...options],current=all.find(v=>v.id===value);
 const choices=all.filter(v=>v.name.toLowerCase().includes((query??'').trim().toLowerCase()));
 const select=(key:string)=>{setQuery(null);setIndex(0);if(key!==value)onSelect(key);};
 return <div className="iv-picker"><label htmlFor={id}>{t('Venture')}</label>
  <input id={id} role="combobox" autoComplete="off" aria-expanded={query!==null} aria-autocomplete="list" aria-controls={id+'-list'}
   value={query??current?.name??''} placeholder={t('All ventures')} aria-activedescendant={query!==null&&choices[index]?id+index:undefined}
   onFocus={e=>e.currentTarget.select()} onClick={()=>{if(query===null){setIndex(0);setQuery('');}}}
   onBlur={()=>setQuery(null)} onChange={e=>{setIndex(0);setQuery(e.target.value);}}
   onKeyDown={e=>{
    if(e.key==='Escape'){e.preventDefault();setQuery(null);}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
     e.preventDefault();if(query===null){setQuery('');setIndex(0);}
     else setIndex(i=>(i+(e.key==='ArrowDown'?1:-1)+choices.length)%Math.max(choices.length,1));
    }
    if(e.key==='Enter'&&query!==null){e.preventDefault();if(choices[index])select(choices[index].id);}
   }}/><Icon name="chevron"/>
  <div id={id+'-list'} role="listbox" aria-label={t('Venture')} hidden={query===null}>
   {choices.map((v,i)=><div key={v.id} role="option" id={id+i} aria-selected={v.id===value} data-current={i===index}
    onPointerDown={e=>e.preventDefault()} onClick={()=>select(v.id)}>{v.name}</div>)}
   {!choices.length&&<span>{t('No matching ventures')}</span>}
  </div></div>;
}

export function InventoryFilters({ventures,scope,select,filters,apply}:{ventures:InventoryVenture[];scope:string;select:(id:string)=>void;filters:Filters;apply:(f:Filters)=>void}){
 const t=usePublicText(),[draft,setDraft]=useState(filters),[more,setMore]=useState(false);
 const update=(key:keyof Filters,value:string)=>setDraft({...draft,[key]:value});
 const invalid=!!(draft.min&&draft.max&&Number(draft.max)<Number(draft.min));
 const count=moreKeys.filter(k=>filters[k]).length;
 const selector=(key:'status'|'facing'|'approval',placeholder:string,choices:readonly string[])=>
  <label>{t(labels[key])}<select value={draft[key]} onChange={e=>update(key,e.target.value)}>
   <option value="">{t(placeholder)}</option>{choices.map(v=><option key={v} value={v}>{t(v)}</option>)}</select></label>;
 return <form className="iv-filters" onSubmit={e=>{e.preventDefault();if(invalid)setMore(true);else apply({...draft,number:draft.number.trim()});}}>
  <VenturePicker options={ventures} value={scope} onSelect={select}/>
  <label>{t('Plot number')}<span className="iv-search"><Icon name="search"/><input type="search" placeholder={t('Find plot')} value={draft.number} onChange={e=>update('number',e.target.value)}/></span></label>
  {selector('status','All statuses',STATUSES)}{selector('facing','All directions',[...DIRECTIONS,'Not recorded'])}
  <button className="iv-btn" type="button" aria-expanded={more} onClick={()=>setMore(!more)}><Icon name="sliders"/>{t('More filters')}{count>0&&' ('+count+')'}</button>
  <button className="iv-btn gold">{t('Search')}</button>
  <button className="iv-link" type="button" onClick={()=>{setDraft(empty);setMore(false);apply(empty);}}>{t('Reset')}</button>
  {more&&<div className="iv-extra">
   {(['min','max','road'] as const).map(k=><label key={k}>{t(extra[k])}<input type="number" min={k==='road'?1:0.000001} step={k==='road'?1:'any'} value={draft[k]} onChange={e=>update(k,e.target.value)}/></label>)}
   {selector('approval','All approvals',['Pending','Approved','Returned for Correction','Rejected','No pending changes'])}
   {invalid&&<span role="alert">{t('Maximum area must be at least the minimum area.')}</span>}
  </div>}
  {Object.values(filters).some(Boolean)&&<div className="iv-chips">{(Object.keys(filters) as (keyof Filters)[]).map(k=>filters[k]&&
   <button type="button" key={k} onClick={()=>apply({...filters,[k]:''})}>{t(labels[k])} · {t(filters[k])} <Icon name="close"/></button>)}</div>}
 </form>;
}
