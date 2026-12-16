import {useState} from 'react';
import type {ReactNode} from 'react';
import {Icon} from '../components/Icon.tsx';
import {usePublicText} from '../components/usePublicText.ts';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {publicDate} from '../domain/publicLocale.ts';
import {istInput,istTimestamp} from '../domain/salesTime.ts';
import {FOLLOWUP_CHANNELS,FOLLOWUP_OUTCOMES,SALES_RESPONSES,RESPONSE_REMARKS_LIMIT,isSalesResponse} from '../domain/salesWorkspace.ts';
import type {SalesWorkflowDetail,SalesFollowup} from '../domain/salesWorkspace.ts';
import {salesTimestamp} from './salesDates.ts';

export function responseDraft(old?:SalesFollowup){
 return {
  responseCode:old?.responseCode??'',channel:old?.channel??'Phone call',at:istInput(old?.contactAt??new Date().toISOString()),
  remarks:old?.remarks??'',note:old?.noteId??'',outcome:old?.outcome??'',
  expanded:false,schedule:'keep' as 'keep'|'set'|'clear'|'complete',day:'',time:'',dirty:false,
 };
}
type Draft=ReturnType<typeof responseDraft>;

export function InternalBadge(){
 const t=usePublicText();
 return <span className="sw-internal"><Icon name="lock"/>{t('Internal only')}</span>;
}

interface ResponseProps {
 data:SalesWorkflowDetail;busy:boolean;saving:boolean;dialog:boolean;draft:Draft;change:(draft:Draft)=>void;
 mode:'record'|'correct'|'reschedule';cancel:()=>void;submit:(fields:Record<string,unknown>)=>void;
 feedback?:ReactNode;note?:ReactNode;resume?:()=>void;
}

export function SalesResponse({data,busy,saving,dialog,draft,change,mode,cancel,submit,feedback,note,resume}:ResponseProps){
 const t=usePublicText(),[locale]=useHeaderLocale(),[error,setError]=useState('');
 const old=mode==='record'?null:data.followup,rescheduling=mode==='reschedule';
 const detailed=!old||!!old.responseCode;
 const expanded=dialog||draft.expanded;
 const scheduled=data.scheduledNext?salesTimestamp(data.scheduledNext,locale):data.scheduledDate?publicDate(locale,data.scheduledDate):'';
 const keep=draft.schedule==='keep',complete=draft.schedule==='complete';
 const [savedDay,savedTime]=(data.scheduledNext?istInput(data.scheduledNext):data.scheduledDate??'').split('T');
 const day=keep?savedDay:draft.day,time=keep?savedTime??'':draft.time;
 const success=isSalesResponse(draft.responseCode)&&['Contacted','Callback requested'].includes(SALES_RESPONSES[draft.responseCode].outcome);
 function update(values:Partial<Draft>){setError('');change({...draft,...values,dirty:true});}
 function save(){
  if(busy)return;
  if(detailed&&!isSalesResponse(draft.responseCode))return setError('Select a response');
  const contactAt=old&&draft.at===istInput(old.contactAt)?old.contactAt:istTimestamp(draft.at);
  if(!contactAt||Date.parse(contactAt)>Date.now())return setError('Enter a contact time that is not in the future.');
  const nextAt=draft.schedule==='set'?istTimestamp(day+'T'+time):null;
  if(draft.schedule==='set'&&(!day||!time))return setError('Enter both a date and a time for the follow-up.');
  if(draft.schedule==='set'&&(!nextAt||Date.parse(nextAt)<=Math.max(Date.now(),Date.parse(contactAt))))
   return setError('Choose a future follow-up after the contact time.');
  if(complete&&(!success||!scheduled))return setError('Choose a successful contact to complete a scheduled follow-up.');
  if(rescheduling&&keep)return setError('Choose a new time or clear the follow-up.');
  submit({
   mode,supersedes:old?.id??null,channel:draft.channel,contactAt,noteId:draft.note||null,
   ...(detailed&&!rescheduling?{responseCode:draft.responseCode,remarks:draft.remarks}:{outcome:draft.outcome}),
   schedule:draft.schedule,nextAt,
  });
 }
 const response=detailed?<label>{t('Customer response')}
  <select required disabled={rescheduling} value={draft.responseCode} onChange={e=>update({responseCode:e.target.value})}>
   <option value="" disabled>{t('Select a response')}</option>
   {Object.entries(SALES_RESPONSES).map(([code,v])=><option key={code} value={code}>{t(v.label)}</option>)}
  </select>
 </label>:<label>{t('Outcome')}
  <select value={draft.outcome} disabled={rescheduling} onChange={e=>update({outcome:e.target.value})}>
   {FOLLOWUP_OUTCOMES.map(v=><option key={v} value={v}>{t(v)}</option>)}
  </select>
 </label>;
 return <form className="sw-response" noValidate onSubmit={e=>{e.preventDefault();save();}}>
  {!dialog&&<div className="sw-response-title"><h2>{t('Record customer response')}</h2><InternalBadge/></div>}
  <fieldset disabled={busy}>
   {!dialog&&response}
   <div className="sw-response-fields">
    <label>{t(dialog?'Communication channel':'Channel')}
     <select value={draft.channel} disabled={rescheduling} onChange={e=>update({channel:e.target.value as Draft['channel']})}>
      {FOLLOWUP_CHANNELS.map(v=><option key={v} value={v}>{t(v)}</option>)}
     </select>
    </label>
    <label>{t('Contact time (IST)')}
     <input type="datetime-local" required disabled={rescheduling} value={draft.at} onChange={e=>update({at:e.target.value})}/>
    </label>
   </div>
   {dialog&&response}
   {detailed&&!rescheduling&&<label>
    <span className="sw-note-label">{t('Sales remarks (optional)')}{dialog&&<InternalBadge/>}</span>
    <textarea aria-label={t('Sales remarks (optional)')} rows={dialog?3:2} maxLength={RESPONSE_REMARKS_LIMIT} value={draft.remarks} onChange={e=>update({remarks:e.target.value})}/>
   </label>}
   {note}
   {expanded&&<section className="sw-schedule" aria-label={t('Next follow-up')}>
    <div><Icon name="calendar"/><strong>{t('Next follow-up')}</strong> ({t('optional')})
     <button type="button" className="text-button" onClick={()=>update({
      schedule:complete||draft.schedule==='clear'||!scheduled?'keep':'clear',day:'',time:''
     })}>{t(draft.schedule==='clear'||complete?'Undo':'Clear')}</button>
    </div>
    {scheduled&&!keep&&<p>{t('Scheduled follow-up')} · {scheduled}</p>}
    {draft.schedule==='clear'?<p role="status">{t('Clear scheduled follow-up')}</p>:!complete&&<div className="sw-response-fields">
     <label>{t('Date')}<input type="date" value={day} onChange={e=>update({schedule:'set',day:e.target.value,time})}/></label>
     <label>{t('Time (IST)')}<input type="time" value={time} onChange={e=>update({schedule:'set',day,time:e.target.value})}/></label>
    </div>}
    {scheduled&&mode==='record'&&(complete||keep&&success)&&<label className="sw-clear">
     <input type="checkbox" checked={complete} onChange={e=>update({schedule:e.target.checked?'complete':'keep'})}/>
     {t('Mark current follow-up complete')}
    </label>}
   </section>}
   {dialog&&<div className="sw-recorder"><Icon name="user"/>{t('Recorded by')} <strong>{data.recorder}</strong></div>}
  </fieldset>
  {error&&<p role="alert">{t(error)}</p>}
  {feedback}
  <div className="sw-response-actions">
   {!dialog&&<button type="button" disabled={busy} className="text-button" aria-expanded={expanded}
    onClick={()=>update({expanded:!expanded,day:'',time:'',schedule:'keep'})}>
    <Icon name="calendar"/>{t(expanded?'Cancel schedule changes':scheduled?'Edit next follow-up':'Schedule follow-up')}
   </button>}
   {resume&&<button type="button" disabled={busy} className="text-button" onClick={resume}>{t('Continue in Conversation')}</button>}
   <button type="button" disabled={busy} className="lp-button lp-button-outline" onClick={()=>{setError('');cancel();}}>{t('Cancel')}</button>
   <button type="submit" disabled={busy} className="lp-button lp-button-gold">{t(saving?'Saving…':dialog?'Save follow-up':'Save response')}</button>
  </div>
 </form>;
}
