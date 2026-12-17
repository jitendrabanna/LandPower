import {useEffect,useState} from 'react';
import {usePublicText} from '../components/usePublicText.ts';
import {CONTACT_FIELDS,validContactName,validContactEmail} from '../domain/salesWorkspace.ts';
import type {SalesWorkflowDetail} from '../domain/salesWorkspace.ts';
import {api} from './api.ts';

type Contact=SalesWorkflowDetail['contact'];
interface Props {
 reference:string;busy:boolean;cancel:()=>void;submit:(changes:Partial<Contact>,revision:string)=>void;
}
export function SalesContactCorrection({reference,busy,cancel,submit}:Props){
 const t=usePublicText(),[record,setRecord]=useState<SalesWorkflowDetail|null>(null),[failed,setFailed]=useState(false);
 const [reload,setReload]=useState(0),[changes,setChanges]=useState<Partial<Contact>>({});
 useEffect(()=>{
  const controller=new AbortController();
  setFailed(false);setRecord(null);setChanges({});
  void api<SalesWorkflowDetail>('/sales-workspace/detail?reference='+encodeURIComponent(reference),undefined,undefined,controller.signal)
   .then(data=>{if(data.reference!==reference)throw Error();if(!controller.signal.aborted)setRecord(data);})
   .catch(()=>{if(!controller.signal.aborted)setFailed(true);});
  return ()=>controller.abort();
 },[reference,reload]);
 if(!record||record.reference!==reference)return failed?<p role="alert">{t('Records could not load. Please retry.')} <button onClick={()=>setReload(n=>n+1)}>{t('Retry')}</button></p>:<p role="status">{t('Loading your requests…')}</p>;
 if(!record.canCorrectContact)return <p role="alert">{t('Contact correction is unavailable.')}</p>;
 const {contact,summary:r}=record,edited={...contact,...changes};
 const keys=CONTACT_FIELDS.filter(k=>Object.hasOwn(changes,k)&&edited[k].trim()!==contact[k].trim());
 const valid=validContactName(edited.name)&&/^\+[1-9]\d{7,14}$/.test(edited.mobile.replace(/[ ()-]/g,''))&&
  validContactEmail(edited.email.trim());
 return <form onSubmit={e=>{
  e.preventDefault();if(!busy&&keys.length&&valid)submit(Object.fromEntries(keys.map(k=>[k,edited[k].trim()])),record.revision);
 }}>
  <p className="sw-dialog-context">{[reference,r.venture.name,r.plot.number?t('Plot {plotNumber}',{plotNumber:r.plot.number}):''].filter(Boolean).join(' · ')}</p>
  <fieldset disabled={busy} className="sd-contact-form">
   <label>{t('Customer name')}<input autoComplete="off" required maxLength={80} value={edited.name}
    onChange={e=>setChanges({...changes,name:e.target.value})}/></label>
   <label>{t('Mobile number')}<input type="tel" autoComplete="off" required maxLength={24} value={edited.mobile}
    onChange={e=>setChanges({...changes,mobile:e.target.value})}/></label>
   <label>{t('Email')} ({t('optional')})<input type="email" autoComplete="off" maxLength={120} value={edited.email}
    onChange={e=>setChanges({...changes,email:e.target.value})}/></label>
   {!valid&&<p role="alert">{t('Check the name, mobile with country code and email.')}</p>}
   <p className="rw-note">{t('Only this enquiry will change.')}</p>
   <div className="sd-actions"><button className="lp-button lp-button-outline" type="button" onClick={cancel}>{t('Cancel')}</button>
    <button className="lp-button lp-button-gold" disabled={!keys.length||!valid}>{t('Save Changes')}</button></div>
  </fieldset>
 </form>;
}
