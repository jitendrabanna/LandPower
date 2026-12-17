import {useEffect,useState} from 'react';
import {Icon} from '../components/Icon.tsx';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {usePublicText} from '../components/usePublicText.ts';
import {publicDate} from '../domain/publicLocale.ts';
import {followupStatus,istInput,istTimestamp} from '../domain/salesTime.ts';
import type {FollowupStatus} from '../domain/salesTime.ts';
import type {SalesWorkflowDetail} from '../domain/salesWorkspace.ts';
import {salesTimestamp} from './salesDates.ts';
import type {ReactNode} from 'react';

export function useSalesMinute(){
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{
  let timer:number;
  const update=()=>{
   clearTimeout(timer);
   const time=Date.now();setNow(time);
   timer=window.setTimeout(update,60000-time%60000);
  };
  update();
  document.addEventListener('visibilitychange',update);
  window.addEventListener('focus',update);
  return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',update);window.removeEventListener('focus',update);};
 },[]);
 return now;
}

export function FollowupBadge({status}:{status:FollowupStatus}){
 const t=usePublicText();
 return <span className="sw-due" data-status={status}>
  <Icon name={status==='Completed'?'checkCircle':status==='Overdue'?'warning':'clock'}/>{t(status)}
 </span>;
}


export interface ScheduleDraft {revision:string;value:string;clear:boolean}
export function SalesNextAction({data,editable,busy,draft,change,save,feedback}:{
 data:SalesWorkflowDetail;editable:boolean;busy:boolean;draft:ScheduleDraft|null;
 change:(value:ScheduleDraft|null)=>void;save:(nextAt:string|null,revision:string)=>void;feedback:ReactNode;
}){
 const [locale]=useHeaderLocale(),t=usePublicText(),now=useSalesMinute();
 const {scheduledNext:nextAt,scheduledDate:nextDate}=data;
 const status=followupStatus({nextAt,nextDate,completed:data.completed},now);
 const initial=nextAt?istInput(nextAt):nextDate?nextDate+'T09:00':'';
 const proposed=draft&&!draft.clear?istTimestamp(draft.value):null;
 const invalid=!!draft&&!draft.clear&&(!proposed||Date.parse(proposed)<=now);
 return <details open className="sd-fold sw-paper sd-next">
  <summary><Icon name="calendar"/><span>{t('Next Action')}</span><FollowupBadge status={status}/><Icon name="chevron"/></summary>
  <div className="sd-due">
   <div><small>{t('Next follow-up')}</small>
    <strong>{nextAt?salesTimestamp(nextAt,locale):nextDate?publicDate(locale,nextDate)+' IST':t(data.nextAction)}</strong></div>
   {editable&&!draft&&<button className="text-button" disabled={busy}
    onClick={()=>change({revision:data.revision,value:initial,clear:false})}>{t(nextAt||nextDate?'Reschedule':'Schedule')}</button>}
  </div>
  {draft&&editable&&<form onSubmit={e=>{
   e.preventDefault();if(!invalid&&!busy)save(proposed,draft.revision);
  }}>
   <label>{t('Next follow-up')} (IST)<input type="datetime-local" required={!draft.clear} value={draft.clear?'':draft.value}
    disabled={busy} aria-invalid={invalid} onChange={e=>change({...draft,value:e.target.value,clear:false})}/></label>
   {invalid&&draft.value&&<p role="alert">{t('Choose a future follow-up time.')}</p>}
   {draft.clear&&<p role="status">{t('Save to clear this schedule.')}</p>}
   <div className="sd-actions">
    {(nextAt||nextDate)&&!draft.clear&&<button type="button" disabled={busy} className="text-button" onClick={()=>change({...draft,clear:true})}>{t('Clear')}</button>}
    <button type="button" className="text-button" disabled={busy} onClick={()=>change(null)}>{t('Cancel')}</button>
    <button className="lp-button lp-button-gold" disabled={busy||invalid||!draft.clear&&!!nextAt&&draft.value===initial}>{t('Save Schedule')}</button>
   </div>
  </form>}
  {feedback}
 </details>;
}

export function ContactDetails({contact}:{contact:SalesWorkflowDetail['contact']}){
 const t=usePublicText();
 return <details open className="sd-fold sw-paper sd-contact">
  <summary><span>{t('Contact Details')}</span><Icon name="chevron"/></summary>
  <dl>{([['Name',contact.name],['Mobile number',contact.mobile],['Email',contact.email]]).map(([label,value])=>
   <div key={label}><dt>{t(label)}</dt><dd>{value||t('Not provided')}</dd></div>)}</dl>
 </details>;
}
