import { useEffect, useRef, useState } from 'react';
import { Modal } from './shared.tsx';
import { Icon } from './Icon.tsx';
import { BrandLockup } from './BrandLockup.tsx';
import { api, HttpError } from '../portal/api.ts';
import { CONTENT_LINKS } from '../domain/publicContent.ts';
import { safeSourceRoute, SITE_VISIT_TIMES } from '../domain/siteVisitRequest.ts';
import type { SiteVisitOptions, SiteVisitReceipt } from '../domain/siteVisitRequest.ts';
import '../site-visit.css';

function requestContext(){
  let sessionReference:string|null=null;
  try{sessionReference=sessionStorage.getItem('lp-visit-session');if(!sessionReference||!/^[a-f0-9-]{36}$/i.test(sessionReference)){sessionReference=crypto.randomUUID();sessionStorage.setItem('lp-visit-session',sessionReference);}}catch{/* Optional context never blocks the form. */}
  const ua=navigator.userAgent||'';
  const browser=/Edg\//.test(ua)?'Edge':/Firefox\//.test(ua)?'Firefox':/Chrome\//.test(ua)?'Chrome':/Safari\//.test(ua)?'Safari':null;
  const os=/Android/.test(ua)?'Android':/iPhone|iPad/.test(ua)?'iOS / iPadOS':/Windows/.test(ua)?'Windows':/Macintosh/.test(ua)?'macOS':/Linux/.test(ua)?'Linux':null;
  const device=/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)?'tablet':/Mobi|iPhone/i.test(ua)?'mobile':browser?'desktop':'unknown';
  return {sessionReference,browser,os,device,sourceRoute:safeSourceRoute(location.pathname+location.hash)};
}
export function SiteVisitDialog({context,onClose,ventureId,campaignId,plotId}:{context:string;onClose:()=>void;ventureId?:string;campaignId?:string;plotId?:string}){
  const [options,setOptions]=useState<SiteVisitOptions|null>(null),[loading,setLoading]=useState(true),[loadError,setLoadError]=useState(''),[retry,setRetry]=useState(0);
  const [form,setForm]=useState({name:'',prefix:'+91',mobile:'',email:'',ventureId:ventureId??'',preferredDate:'',preferredTime:'Any time',remarks:'',country:'',region:''});
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[uncertain,setUncertain]=useState(false),[receipt,setReceipt]=useState<SiteVisitReceipt|null>(null);
  const [activeCampaign,setActiveCampaign]=useState(campaignId),[offerUnavailable,setOfferUnavailable]=useState(false);
  const [metadata]=useState(requestContext);const pending=useRef<Record<string,unknown>|null>(null),flight=useRef(false),mounted=useRef(true);
  const alert=useRef<HTMLParagraphElement>(null);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  useEffect(()=>{if(error)alert.current?.focus();},[error]);
  useEffect(()=>{let active=true;setLoading(true);setLoadError('');void api<SiteVisitOptions>('/site-visits/options').then(v=>{if(active)setOptions(v);}).catch(e=>{if(active)setLoadError((e as Error).message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[retry]);
  const selected=options?.ventures.find(v=>v.id===form.ventureId);
  function change(key:keyof typeof form,value:string){setForm(f=>({...f,[key]:value}));setError('');}
  function close(){if(busy)return;if(uncertain&&!window.confirm('The result has not been confirmed. Retry here to recover your reference. Close anyway?'))return;onClose();}
  async function submit(){
    if(flight.current||!options)return;
    if(!pending.current){
      const mobile=form.prefix.trim()+form.mobile.replace(/[ ()-]/g,'');
      if(!/^\+[1-9]\d{7,14}$/.test(mobile)){setError('Enter a country code and mobile number containing 8–15 digits in total.');alert.current?.focus();return;}
      pending.current={operationId:crypto.randomUUID(),name:form.name,mobile,email:form.email,ventureId:form.ventureId==='general'?null:form.ventureId,preferredDate:form.preferredDate,preferredTime:form.preferredTime,remarks:form.remarks,country:form.country,region:form.region,...metadata,...(plotId&&form.ventureId===ventureId?{plotId}:{}),...(activeCampaign&&form.ventureId===ventureId?{campaignId:activeCampaign}:{})};
    }
    flight.current=true;setBusy(true);setError('');
    try{const result=await api<SiteVisitReceipt>('/site-visits',pending.current);if(mounted.current){setReceipt(result);setUncertain(false);pending.current=null;}}
    catch(e){if(mounted.current){if(e instanceof HttpError&&e.status===409&&e.message.startsWith('This offer is no longer available.'))setOfferUnavailable(true);const unknown=!(e instanceof HttpError)||e.status===0||e.status>=500;setUncertain(unknown);setError(unknown?'We could not confirm the save. Your details are retained. Retry the same request to recover its reference without creating another enquiry.':(e as Error).message);if(!unknown)pending.current=null;requestAnimationFrame(()=>alert.current?.focus());}}
    finally{flight.current=false;if(mounted.current)setBusy(false);}
  }
  return <Modal type="lp-visit" labelId="lp-visit-title" onClose={close} trapFocus>
    <button className="lp-close sv-close" type="button" aria-label="Close site visit dialog" disabled={busy} onClick={close}><Icon name="close"/></button>
    {receipt?<section className="sv-receipt" role="status"><BrandLockup/><p className="lp-eyebrow">REQUEST RECEIVED</p><h2 id="lp-visit-title">Your visit request has been received.</h2><p className="sv-reference">Reference: <strong>{receipt.reference}</strong></p><p>Our sales team will contact you to confirm the date and arrangements.</p><button className="lp-button" autoFocus onClick={onClose}>Done</button></section>:<div className="sv-layout">
      <aside className="sv-preview">{selected?.image?<img src={selected.image} alt={selected.name+' plotted-development photograph'} width={800} height={600}/>:<div className="sv-general"><BrandLockup/></div>}<div className="sv-preview-copy"><span className="lp-eyebrow">YOUR VISIT</span><h3>{selected?.name??'Let’s find your place'}</h3><p>{selected?.location??'Tell us what you have in mind. Our team can help you explore the options.'}</p><ul>{['Explore the layout','Discuss plot options','Meet our team'].map((label,i)=><li key={label}><span aria-hidden="true">0{i+1}</span>{label}</li>)}</ul></div></aside>
      <section className="sv-main"><header><p className="lp-eyebrow">LET'S PLAN A VISIT</p><h2 id="lp-visit-title">Book a Site Visit</h2><p>Share your details. Our team will contact you to arrange a convenient visit.</p>{context&&<span className="sv-origin">{context}</span>}</header>
        {loading?<p role="status">Loading current ventures…</p>:loadError?<div role="alert"><p>{loadError}</p><button className="lp-button" onClick={()=>setRetry(n=>n+1)}>Retry loading form</button></div>:<form onSubmit={e=>{e.preventDefault();void submit();}}>
          <fieldset disabled={busy||uncertain}><legend className="sr-only">Visit request details</legend><div className="sv-fields">
            <label>Full name <span aria-hidden="true">*</span><input autoComplete="name" required maxLength={80} value={form.name} onChange={e=>change('name',e.target.value)}/></label>
            <div><label htmlFor="sv-mobile">Mobile number <span aria-hidden="true">*</span></label><div className="sv-phone"><input aria-label="Country calling code" list="sv-calling-codes" autoComplete="tel-country-code" type="tel" required pattern="\+[1-9][0-9]{0,3}" maxLength={5} value={form.prefix} onChange={e=>change('prefix',e.target.value)}/><datalist id="sv-calling-codes">{['+91','+974','+971','+44','+1','+61','+65'].map(code=><option key={code} value={code}/>)}</datalist><input id="sv-mobile" type="tel" autoComplete="tel-national" required maxLength={20} value={form.mobile} onChange={e=>change('mobile',e.target.value)}/></div></div>
            <label>Email <span className="sv-optional">(optional)</span><input type="email" autoComplete="email" maxLength={120} value={form.email} onChange={e=>change('email',e.target.value)}/></label>
            <label>Interested venture <span aria-hidden="true">*</span><select required value={form.ventureId} onChange={e=>change('ventureId',e.target.value)}><option value="" disabled>Select a venture</option>{options?.ventures.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}<option value="general">Help me choose</option></select></label>
            <label>Preferred date <span className="sv-optional">(optional · IST)</span><input type="date" min={options?.today} value={form.preferredDate} onChange={e=>change('preferredDate',e.target.value)}/></label>
            <label>Preferred time <span className="sv-optional">(optional · IST)</span><select value={form.preferredTime} onChange={e=>change('preferredTime',e.target.value)}>{SITE_VISIT_TIMES.map(t=><option key={t}>{t}</option>)}</select></label>
            <label className="sv-wide">Your requirements <span className="sv-optional">(optional)</span><textarea rows={2} maxLength={1000} placeholder="Tell us what you would like to explore…" value={form.remarks} onChange={e=>change('remarks',e.target.value)}/></label>
          </div><details className="sv-location"><summary>Your location <span className="sv-optional">(optional)</span></summary><p>No location estimate is available. You may enter your country and state / region; this is not required to submit.</p><div className="sv-fields"><label>Country<input maxLength={80} autoComplete="country-name" value={form.country} onChange={e=>change('country',e.target.value)}/></label><label>State / region<input maxLength={80} autoComplete="address-level1" value={form.region} onChange={e=>change('region',e.target.value)}/></label></div></details></fieldset>
          <p className="sv-privacy">We'll use your details to respond to this request. <a href={'/'+CONTENT_LINKS.privacy} target="_blank" rel="noreferrer">Privacy policy ↗</a></p>
          {activeCampaign&&form.ventureId===ventureId&&<p className="sv-footer-note">Campaign source recorded with your request; this does not confirm discount eligibility.</p>}
          {offerUnavailable&&<button className="lp-button lp-button-outline" type="button" onClick={()=>{setActiveCampaign(undefined);setOfferUnavailable(false);setError('Offer removed. Review your retained details, then submit an ordinary site-visit request.');}}>Continue without the offer</button>}
          {error&&<p ref={alert} tabIndex={-1} className="sv-error" role="alert">{error}</p>}
          <button className="lp-button sv-submit" type="submit" disabled={busy}>{busy?'Submitting your request…':uncertain?'Retry the same request':'Submit Your Request'}<span aria-hidden="true"> →</span></button>
          <p className="sv-footer-note">Our team will contact you to confirm the arrangements.</p>
        </form>}
      </section></div>}
  </Modal>;
}
