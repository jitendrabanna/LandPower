import {useCallback,useEffect,useRef,useState} from 'react';
import {api,HttpError,when} from './api.ts';
import type {Session} from './api.ts';
import type {BotStatus} from '../domain/botProtection.ts';
import {usePublicText} from '../components/usePublicText.ts';
import '../bot-protection.css';
const coverage=[
 ['Public pages','Suspicious browser navigation · Requires connected website challenges'],
 ['Enquiries, site visits & chatbot leads','Verify the final submission'],
 ['Booking requests','Verify confirmation · Keep the same request reference'],
 ['Login & OTP','Server-decided checks and existing attempt limits'],
 ['Documents & conversations','Account ownership and shared action limits'],
 ['Service callbacks','Existing machine authentication; no browser challenge']
];
export function SecuritySettings({session}:{session:Session}){
 const t=usePublicText(),[status,setStatus]=useState<BotStatus|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const live=useRef(true),flight=useRef(false),pending=useRef<{enabled:boolean;revision:number;operationId:string;retry?:true}|null>(null);
 const load=useCallback(async()=>{try{const result=await api<BotStatus>('/admin/security');if(live.current){setStatus(result);if(pending.current?.operationId===result.operationId)pending.current=null;if(!pending.current)setError('');}}catch{if(live.current)setError('Security status could not be read. Retry without assuming the setting changed.');}},[]);
 useEffect(()=>{if(!session.canManageBotProtection)return;live.current=true;void load();const timer=setInterval(()=>void load(),4000);return()=>{live.current=false;clearInterval(timer);};},[load,session.canManageBotProtection]);
 async function change(enabled:boolean,retry=false){
  if(!status||flight.current)return;flight.current=true;setBusy(true);setError('');
  if(!pending.current)pending.current={enabled,revision:status.revision,operationId:crypto.randomUUID(),...(retry?{retry:true as const}:{})};
  try{const result=await api<BotStatus>('/admin/security',pending.current,session.csrf);pending.current=null;if(live.current)setStatus(result);}
  catch(e){if(live.current){setError(e instanceof Error?e.message:'The change could not be confirmed. Retry the same change.');if(e instanceof HttpError&&e.status>=400&&e.status<500)pending.current=null;}}
  finally{flight.current=false;if(live.current)setBusy(false);}
 }
 if(!session.canManageBotProtection)return <p role="alert">{t('Your current access cannot open this workspace. Choose an assigned module.')}</p>;
 return <section className="security-page" aria-label={t('Security settings')}><nav className="security-breadcrumb" aria-label={t('Administration')}><a href="#administration">{t('Administration')}</a><span> / {t('Security settings')}</span></nav>
  <header><h1>{t('Security settings')}</h1><p>{t('Manage verification across your website.')}</p>{status&&<small>{status.scope}</small>}</header>
  {error&&<div className="security-error" role="alert"><p>{t(error)}</p><button type="button" className="button secondary" disabled={busy} onClick={()=>pending.current?void change(pending.current.enabled,!!pending.current.retry):void load()}>{t('Retry')}</button></div>}
  {!status?<p role="status">{t('Loading security settings…')}</p>:<>
   <section className="security-control"><div className="security-control-heading"><div><h2>{t('Bot protection & human verification')}</h2><p>{t('Check suspicious traffic and protect customer submissions.')}</p></div>
    <label className="security-toggle"><input type="checkbox" role="switch" aria-label={t('Bot protection & human verification')} checked={status.requested} disabled={busy||status.outcome==='Applying'||!!pending.current} onChange={e=>void change(e.target.checked)}/><span aria-hidden="true"/><strong>{t(status.requested?'ON':'OFF')}</strong></label>
   </div>
   <div className="security-effective" role="status" aria-live="polite"><strong className={'security-state '+(status.outcome==='Applied'?'applied':'pending')}>{t(busy?'Applying':status.outcome)}</strong><p>{t(status.requested?'Requested ON. Check the effective component states below.':'Requested OFF. Account access and permissions remain active.')}</p></div>
   <dl className="security-components">{([['forms','Form verification'],['edge','Website challenges'],['limits','Feature action limits']] as const).map(([key,label])=><div key={key}><dt>{t(label)}</dt><dd><strong>{t(status.components[key]?.state??'Checking')}</strong><span>{t(status.components[key]?.detail??'Awaiting reconciliation.')}</span></dd></div>)}</dl>
   <footer>{status.changedAt&&<small>{t('Last changed by {name}',{name:status.changedBy??'Administrator'})} · {when(status.changedAt)}</small>}{status.checkedAt&&<small>{t('Last checked')} · {when(status.checkedAt)}</small>}{!['Applied','Applying'].includes(status.outcome)&&<button type="button" className="button secondary" disabled={busy} onClick={()=>void change(status.requested,true)}>{t('Retry')}</button>}</footer>
   </section>
   <div className="security-columns"><section><h2>{t('Coverage')}</h2><dl className="security-coverage">{coverage.map(([name,policy])=><div key={name}><dt>{t(name)}</dt><dd>{t(policy)}</dd></div>)}</dl><p className="security-baseline">{t('Account access and permissions remain active.')}</p></section>
    <section><h2>{t('Recent changes')}</h2>{status.history.length?<ol className="security-history">{status.history.map(item=><li key={item.id}><div><strong>{t(item.event==='Requested'?(item.details.requested?'Requested ON':'Requested OFF'):item.event)}</strong><small>{item.actor??t('Application')} · {when(item.at)}</small></div><span>{t(String(item.details.outcome??(item.event==='Requested'?'Applying':item.details.action??'')))}</span></li>)}</ol>:<p>{t('No changes have been recorded.')}</p>}</section>
   </div>
  </>}
 </section>;
}
