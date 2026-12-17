import {useEffect,useRef,useState} from 'react';
import {usePublicText} from '../components/usePublicText.ts';
import {Icon} from '../components/Icon.tsx';
import type {ReportingLink,SalesMember,SalesReporting} from '../domain/salesHierarchy.ts';

export const identity=(a:Pick<SalesMember,'name'|'username'>)=>a.name+' · @'+a.username;
const levels={L1:'L1 · Sales Lead',L2:'L2 · Sales Agent',unconfigured:'Not configured'};
export function LevelOptions({filter=false}:{filter?:boolean}){
 const t=usePublicText();
 return <>
  {filter&&<option value="">{t('All levels')}</option>}
  <option value={filter?'unconfigured':''}>{t(levels.unconfigured)}</option>
  <option value="L1">{t(levels.L1)}</option>
  <option value="L2">{t(levels.L2)}</option>
 </>;
}
export function StaffInitials({name,lead=false}:{name:string;lead?:boolean}){
 const initials=name.trim().split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join('');
 return <span className="sh-initials" data-lead={lead} aria-hidden="true">{initials}</span>;
}
function Count({n}:{n:number}){
 const t=usePublicText();
 return t(n===1?'{count} agent':'{count} agents',{count:n});
}
export function ReportingCells({value:r,employee,open}:{value:SalesReporting|null;employee:string;open:()=>void}){
 const t=usePublicText();
 return <>
  <td data-title={t('Sales Level')}>{r?<span className="sh-level" data-level={r.level}>{t(levels[r.level??'unconfigured'])}</span>:'—'}</td>
  <td data-title={t('Reporting To / Team')}>
   {r?.level==='L1'?<button type="button" className="sh-team" onClick={open}
     aria-label={t('Reporting Team')+' · '+employee+' · '+t(r.count===1?'{count} agent':'{count} agents',{count:r.count})}>
    <Icon name="user"/><Count n={r.count}/>
   </button>:r?.lead?<>{r.lead.name}<small>@{r.lead.username}</small></>:'—'}
   {r&&(r.level==='L2'&&!r.lead?.eligible||r.count>0&&!r.eligible)&&<small className="sh-warning">{t('Remapping required')}</small>}
  </td>
 </>;
}

interface Props {
 value:ReportingLink;original?:SalesReporting|null;leads:SalesMember[];team:SalesMember[];
 onChange:(next:ReportingLink)=>void;error?:string;focusTeam:boolean;effective:boolean;
}
export function HierarchyFields({value,original,leads,team,onChange,error,focusTeam,effective}:Props){
 const t=usePublicText(),[search,setSearch]=useState('');
 const level=useRef<HTMLSelectElement>(null),lead=useRef<HTMLSelectElement>(null);
 useEffect(()=>{if(focusTeam)level.current?.focus();},[focusTeam]);
 const proposed=leads.find(a=>a.id===value.leadId);
 const previous=original?.lead;
 const blocked=value.level!=='L1'&&team.length>0;
 return <section className="sh-panel" aria-label={t('Sales hierarchy')}>
  <label>{t('Sales Level')}
   <select ref={level} value={value.level??''} aria-invalid={blocked} onChange={e=>{
    const next=e.target.value as 'L1'|'L2'|'';
    setSearch('');
    onChange({level:next||null,leadId:next==='L2'&&previous?.eligible?previous.id:null});
   }}><LevelOptions/></select>
  </label>
  {value.level==='L2'&&!blocked&&<>
   {leads.length>8&&<label>{t('Search leads')}<input type="text" role="searchbox" value={search} autoComplete="off"
     onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();lead.current?.focus();}}}
     onChange={e=>setSearch(e.target.value)}/></label>}
   <label>{t('Reporting To')}
    <select ref={lead} id="sh-lead" aria-required="true" aria-describedby="sh-guidance" aria-invalid={!!error}
     value={proposed?.id??''} onChange={e=>onChange({level:'L2',leadId:e.target.value||null})}>
     <option value="">{t('Select an active L1')}</option>
     {leads.filter(a=>a===proposed||identity(a).toLowerCase().includes(search.trim().toLowerCase()))
      .map(a=><option key={a.id} value={a.id}>{identity(a)}</option>)}
    </select>
   </label>
   <p id="sh-guidance">{t(leads.length?'Only eligible L1 Sales Leads are listed.':'Configure an active L1 Sales Lead first.')}</p>
   {previous&&!previous.eligible&&<p className="sh-warning">{identity(previous)} · {t('Remapping required')}</p>}
   {proposed&&previous&&proposed.id!==previous.id&&<div role="status" className="sh-note">
     <strong>{t('Reporting To')}</strong><p>{identity(previous)} → {identity(proposed)}</p>{t('Existing enquiries keep their owners.')}
   </div>}
  </>}
  {error&&!blocked&&<small role="alert">{t(error)}</small>}
  {(value.level==='L1'||team.length>0)&&<>
   <div className="sh-roster">
    <h3>{t('Reporting Team')} <span><Count n={team.length}/></span></h3>
    {team.length?<ul tabIndex={0} aria-label={t('Reporting Team')}>{team.map(a=><li key={a.id}>
     <div><StaffInitials name={a.name}/><strong>{a.name}</strong><small>@{a.username}</small></div>
     <span className={'au-status '+(a.eligible?'':'inactive')}>{t(a.status==='Active'&&!a.eligible?'Access restricted':a.status)}</span>
    </li>)}</ul>:<p>{t('No agents report to this lead yet.')}</p>}
   </div>
   {team.length>0&&<div className="sh-note" role={blocked?'alert':'note'}>
    {blocked&&<strong>{t('Move all agents before changing this level.')}</strong>}
    {!effective&&<strong>{t('Remapping required')}</strong>}
    {t('To move an agent, edit their L2 account and change Reporting To.')}
   </div>}
  </>}
 </section>;
}
