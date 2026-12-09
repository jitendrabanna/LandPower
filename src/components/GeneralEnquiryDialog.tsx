import { useEffect, useRef, useState } from 'react';
import { Modal } from './shared.tsx';
import { Icon } from './Icon.tsx';
import { useAuth } from '../portal/Auth.tsx';
import { api, HttpError } from '../portal/api.ts';
import { safeSourceRoute } from '../domain/siteVisitRequest.ts';
import '../site-visit.css';

type EnquiryProps={ventureId:string;plotId?:string;campaignId?:string;context:string;onClose:()=>void};
export function GeneralEnquiryDialog(props:EnquiryProps){
  const {session}=useAuth();
  return <EnquiryForm key={(session?.id??'guest')+':'+(session?.accessRevision??0)} {...props}/>;
}
function EnquiryForm({ventureId,plotId,campaignId,context,onClose}:EnquiryProps){
  const auth=useAuth(),customer=auth.session?.role==='customer'?auth.session.customer:null;
  const [form,setForm]=useState({name:'',mobile:'',prefix:'+91',email:'',remarks:''}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[uncertain,setUncertain]=useState(false),[reference,setReference]=useState(''),[expired,setExpired]=useState(false),[campaign,setCampaign]=useState(campaignId);
  const initialIdentity=useRef(auth.session?.id??''),pending=useRef<Record<string,unknown>|null>(null),flight=useRef(false),alive=useRef(true);
  useEffect(()=>{const guard=alive;guard.current=true;return()=>{guard.current=false;};},[]);
  const identityChanged=initialIdentity.current!==(auth.session?.id??'');
  async function submit(){
    if(flight.current||identityChanged||expired||auth.loading)return;
    if(!pending.current){
      const mobile=customer?.mobile??form.prefix+form.mobile.replace(/[ ()-]/g,'');
      if(!/^\+[1-9]\d{7,14}$/.test(mobile.replace(/[ ()-]/g,''))){setError('Enter a country code and mobile number with 8–15 digits in total.');return;}
      pending.current={operationId:crypto.randomUUID(),identity:customer?'customer':'guest',name:customer?.name??form.name,mobile,email:customer?.email??form.email,ventureId,...(plotId?{plotId}:{}),...(campaign?{campaignId:campaign}:{}),remarks:form.remarks,sourceRoute:safeSourceRoute(location.pathname+location.hash)};
    }
    flight.current=true;setBusy(true);setError('');
    try{const r=await api<{reference:string}>('/enquiries',pending.current);if(alive.current){setReference(r.reference);pending.current=null;setUncertain(false);}}
    catch(e){if(alive.current){const unknown=!(e instanceof HttpError)||e.status===0||e.status>=500;setUncertain(unknown);setError(unknown?'The result is not confirmed. Retry the same request to recover its reference.':(e as Error).message);if(e instanceof HttpError&&e.status===401)setExpired(true);if(!unknown)pending.current=null;}}
    finally{flight.current=false;if(alive.current)setBusy(false);}
  }
  return <Modal type="lp-visit" labelId="general-enquiry-title" onClose={()=>{if(!busy&&(!uncertain||confirm('The save is not confirmed. Close without recovering the reference?')))onClose();}} trapFocus>
    <section className="sv-main general-enquiry"><button className="lp-close sv-close" aria-label="Close enquiry" disabled={busy} onClick={onClose}><Icon name="close"/></button><p className="lp-eyebrow">LET’S TALK ABOUT YOUR NEXT CHAPTER</p><h2 id="general-enquiry-title">Send an Enquiry</h2><p>{context}</p>
    {reference?<div role="status"><h3>Your enquiry has been received.</h3><p>Reference: <strong>{reference}</strong></p><p>Saved for our Sales team. No booking or site visit has been made.</p><button className="lp-button" onClick={onClose}>Done</button></div>:<form onSubmit={e=>{e.preventDefault();void submit();}}>
      {customer&&<div className="portal-notice"><strong>{customer.name}</strong><p>{customer.mobile} · {customer.email||'Email not recorded'}</p><small>Linked to your signed-in customer account.</small></div>}
      <fieldset disabled={busy||uncertain||expired||identityChanged||auth.loading}><legend className="sr-only">Enquiry details</legend><div className="sv-fields">{!customer&&<><label>Full name *<input required autoComplete="name" maxLength={80} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label><div><label htmlFor="enquiry-mobile">Mobile number *</label><div className="sv-phone"><input aria-label="Country calling code" type="tel" required pattern="\+[1-9][0-9]{0,3}" maxLength={5} value={form.prefix} onChange={e=>setForm({...form,prefix:e.target.value})}/><input id="enquiry-mobile" type="tel" required autoComplete="tel-national" maxLength={20} value={form.mobile} onChange={e=>setForm({...form,mobile:e.target.value})}/></div></div><label>Email (optional)<input type="email" autoComplete="email" maxLength={120} value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label></>}<label className="sv-wide">Remarks / description<textarea rows={4} maxLength={1000} value={form.remarks} onChange={e=>setForm({...form,remarks:e.target.value})} placeholder="What would you like to know?"/></label></div></fieldset>
      {(expired||identityChanged)&&<div role="alert"><p>Your sign-in state changed. Sign in again or explicitly continue as a guest.</p><a href="/portal?entry=customer">Customer Login</a><button type="button" className="text-button" onClick={()=>void auth.signOut().then(()=>{initialIdentity.current='';setExpired(false);pending.current=null;setError('');})}>Continue as a guest</button></div>}
      {error&&<p className="sv-error" role="alert">{error}</p>}{error.startsWith('This offer is no longer available')&&<button type="button" className="text-button" onClick={()=>{setCampaign(undefined);setError('');}}>Continue without the offer</button>}
      <p className="sv-privacy">We’ll use these details to respond to your enquiry. No customer account is created by this form.</p><button className="lp-button sv-submit" disabled={busy||expired||identityChanged||auth.loading}>{busy?'Submitting…':uncertain?'Recover the same enquiry':'Send Enquiry'}</button>
    </form>}</section>
  </Modal>;
}
