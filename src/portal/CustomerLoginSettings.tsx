import {useEffect,useRef,useState} from 'react';
import {api,HttpError} from './api.ts';
import type {Session} from './api.ts';
import {validCustomerAccess} from '../domain/customerAccess.ts';
import type {CustomerAccessSetting} from '../domain/customerAccess.ts';
import {notifyCustomerAccessChanged} from '../components/CustomerAccessConfig.tsx';
import {usePublicText} from '../components/usePublicText.ts';
type Change={customerLoginEnabled:boolean;expectedRevision:number;operationId:string};
export function CustomerLoginSettings({session}:{session:Session}){
 const t=usePublicText(),[value,setValue]=useState<CustomerAccessSetting|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[saved,setSaved]=useState(false),pending=useRef<Change|null>(null),flight=useRef(false),generation=useRef(0);
 const allowed=session.role==='admin'&&session.modules.includes('administration');
 useEffect(()=>{const guard=generation,n=++guard.current;if(allowed)void api<CustomerAccessSetting>('/admin/customer-access').then(v=>{if(!validCustomerAccess(v))throw Error();if(n===generation.current)setValue(v);}).catch(()=>{if(n===generation.current)setError('Customer access settings could not load. Please retry.');});return()=>{guard.current++;};},[allowed,session.id,session.accessRevision]);
 async function read(){const n=generation.current;setBusy(true);setError('');setSaved(false);try{const v=await api<CustomerAccessSetting>('/admin/customer-access');if(!validCustomerAccess(v))throw Error();if(n===generation.current)setValue(v);}catch{if(n===generation.current)setError('Customer access settings could not load. Please retry.');}finally{if(n===generation.current)setBusy(false);}}
 async function change(enabled:boolean){
  if(!value||flight.current)return;flight.current=true;setBusy(true);setError('');setSaved(false);const n=generation.current;
  pending.current??={customerLoginEnabled:enabled,expectedRevision:value.revision,operationId:crypto.randomUUID()};
  try{const result=await api<CustomerAccessSetting>('/admin/customer-access',pending.current,session.csrf);if(!validCustomerAccess(result))throw Error();pending.current=null;notifyCustomerAccessChanged(result.revision);
   const current=await api<CustomerAccessSetting>('/admin/customer-access');if(!validCustomerAccess(current))throw Error();if(n===generation.current){setValue(current);setSaved(true);}
  }catch(e){if(n===generation.current){if(e instanceof HttpError&&e.status>=400&&e.status<500)pending.current=null;setError(pending.current?'The change could not be confirmed. Retry the same change.':'Website settings changed or could not load. Reload before trying again.');if(e instanceof HttpError&&[401,403,499].includes(e.status))setValue(null);}}
  finally{flight.current=false;if(n===generation.current)setBusy(false);}
 }
 if(!allowed)return null;
 return <section className="security-control customer-access-settings" aria-label={t('Customer access')}><p className="lp-eyebrow">{t('Website settings')}</p><h2>{t('Customer access')}</h2>
  {error&&<div className="security-error" role="alert"><p>{t(error)}</p><button className="button secondary" disabled={busy} onClick={()=>pending.current?void change(pending.current.customerLoginEnabled):void read()}>{t('Retry')}</button></div>}
  {!value?(!error&&<p role="status">{t('Loading website settings…')}</p>):<><div className="security-control-heading"><div><h3>{t('Enable Customer Login')}</h3><p>{t('Control customer sign-in and account creation on the website.')}</p></div><label className="security-toggle"><input type="checkbox" role="switch" aria-label={t('Enable Customer Login')} checked={value.customerLoginEnabled} disabled={busy||!!error} onChange={e=>void change(e.target.checked)}/><span aria-hidden="true"/><strong>{t(value.customerLoginEnabled?'On':'Off')}</strong></label></div>
   <div className="customer-access-explanation"><strong>{t(value.customerLoginEnabled?'When ON':'When OFF')}</strong><p>{t(value.customerLoginEnabled?'Customers sign in or create an account before confirming their booking request.':'Book Plot opens the guest booking-request form.')}</p></div>
   <p>{t('Site visits and enquiries remain available. Employee Login remains available.')}</p><p role="status" aria-live="polite">{t(busy?'Saving…':saved?'Changes saved':'')}</p></>}
 </section>;
}
