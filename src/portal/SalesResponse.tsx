import {useState} from 'react';
import type {ReactNode} from 'react';
import {Icon} from '../components/Icon.tsx';
import {usePublicText} from '../components/usePublicText.ts';
import {istInput,istTimestamp} from '../domain/salesTime.ts';
import {CURRENT_RESPONSES,FOLLOWUP_CHANNELS,SALES_RESPONSES,RESPONSE_REMARKS_LIMIT,isCurrentResponse,meaningfulRemarks} from '../domain/salesWorkspace.ts';
import type {SalesFollowup} from '../domain/salesWorkspace.ts';

export function responseDraft(old?:SalesFollowup){
 return {
  responseCode:old?.responseCode??'',channel:old?.channel??'Phone call',at:istInput(old?.contactAt??new Date().toISOString()),
  remarks:old?.remarks??'',note:old?.noteId??'',dirty:false,
 };
}
type Draft=ReturnType<typeof responseDraft>;

export function InternalBadge(){
 const t=usePublicText();
 return <span className="sw-internal"><Icon name="lock"/>{t('Internal only')}</span>;
}
interface ResponseProps {
 old?:SalesFollowup;busy:boolean;draft:Draft;change:(draft:Draft)=>void;
 cancel:()=>void;submit:(fields:Record<string,unknown>)=>void;
 feedback?:ReactNode;note?:ReactNode;
}

export function SalesResponse({old,busy,draft,change,cancel,submit,feedback,note}:ResponseProps){
 const t=usePublicText(),[error,setError]=useState('');
 const edit=(values:Partial<Draft>)=>{change({...draft,...values,dirty:true});setError('');};
 const legacy=old?.responseCode&&!isCurrentResponse(old.responseCode)?old.responseCode:null;
 const form=<form className="sw-response" onSubmit={e=>{
  e.preventDefault();
  const {at,responseCode,channel,remarks}=draft;
  const contactAt=old&&at===istInput(old.contactAt)?old.contactAt:istTimestamp(at);
  if(!contactAt||Date.parse(contactAt)>Date.now())return setError('Record a past interaction.');
  if(responseCode==='other'&&!meaningfulRemarks(remarks))return setError('Add Sales remarks for Other.');
  if(!busy&&responseCode)submit({mode:old?'correct':'record',supersedes:old?.id??null,
   responseCode,channel,contactAt,remarks:remarks.trim(),schedule:'keep',noteId:draft.note||null});
 }}>
  <fieldset disabled={busy}>
   <label>{t('Customer response')}
    <select required value={draft.responseCode} onChange={e=>edit({responseCode:e.target.value})}>
     <option value="">{t('Select a response')}</option>
     {legacy&&<option value={legacy}>{t(SALES_RESPONSES[legacy].label)}</option>}
     {Object.entries(CURRENT_RESPONSES).map(([id,label])=><option key={id} value={id}>{t(label)}</option>)}
    </select>
   </label>
   <div className="sw-response-fields">
    <label>{t('Channel')}<select value={draft.channel} onChange={e=>edit({channel:e.target.value as Draft['channel']})}>
     {FOLLOWUP_CHANNELS.map(c=><option key={c} value={c}>{t(c)}</option>)}
    </select></label>
    <label>{t('Contact time (IST)')}<input required type="datetime-local" value={draft.at}
     aria-invalid={error==='Record a past interaction.'} onChange={e=>edit({at:e.target.value})}/></label>
   </div>
   <label>{t('Sales remarks')} {draft.responseCode==='other'?'*':'('+t('optional')+')'}
    <textarea rows={2} maxLength={RESPONSE_REMARKS_LIMIT} required={draft.responseCode==='other'}
     aria-invalid={error==='Add Sales remarks for Other.'} value={draft.remarks} onChange={e=>edit({remarks:e.target.value})}/>
   </label>
   {note}
   {error&&<p role="alert">{t(error)}</p>}
   <div className="sd-actions">
    <button type="button" className="text-button" onClick={()=>{setError('');cancel();}}>{t('Cancel')}</button>
    <button className="lp-button lp-button-gold" disabled={!draft.responseCode||!!old&&!draft.dirty}>{t(old?'Save Changes':'Save Response')}</button>
   </div>
  </fieldset>
  {feedback}
 </form>;
 return old?form:<details open className="sd-fold sd-response">
  <summary><span>{t('Record Customer Response')}</span><InternalBadge/><Icon name="chevron"/></summary>{form}
 </details>;
}
