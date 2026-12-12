import {HumanVerification} from './HumanVerification.tsx';
import {publicContactChoices} from '../domain/publicContact.ts';
import { REQUEST_ERRORS, requestHttpError } from '../domain/requestErrors.ts';
import type { RequestErrorCode } from '../domain/requestErrors.ts';
import { usePublicText } from './usePublicText.ts';
import { useEffect, useRef, useState } from 'react';
import { Modal } from './shared.tsx';
import { Icon } from './Icon.tsx';
import { BrandLockup } from './BrandLockup.tsx';
import { useAuth } from '../portal/Auth.tsx';
import { api, HttpError } from '../portal/api.ts';
import { CONTENT_LINKS } from '../domain/publicContent.ts';
import { publicVentureFacts } from '../config/venturePublicFacts.ts';
import { safeSourceRoute, SITE_VISIT_TIMES } from '../domain/siteVisitRequest.ts';
import type { SiteVisitOptions, SiteVisitReceipt } from '../domain/siteVisitRequest.ts';
import { createLocationLookup, positionMapUrl, RequestFieldError, validateCustomerRequest } from '../domain/customerRequest.ts';
import type { CustomerRequestInput, RequestKind, SharedPosition, VisitMode } from '../domain/customerRequest.ts';
import { submitCustomerRequest } from '../services/customerRequests.ts';
import { useHeaderLocale } from './useHeaderLocale.ts';
import { requestLabels } from '../domain/requestLabels.ts';
import type {ChatOrigin} from '../domain/chatbot.ts';
import '../site-visit.css';

export interface CustomerRequestProps { kind:RequestKind; context?:string; onClose:()=>void; ventureId?:string; plotId?:string; campaignId?:string; requireQuestion?:boolean; initialVisitMode?:VisitMode; chatbot?:ChatOrigin; fallbackFocus?:()=>HTMLElement|null }
const callingCodes=['+91','+974','+971','+44','+1','+61','+65'];
export function CustomerRequestDialog(props:CustomerRequestProps){
  const {session}=useAuth();
  return <RequestForm key={(session?.id??'guest')+':'+(session?.accessRevision??0)+':'+props.kind+':'+(props.ventureId??'')+':'+(props.plotId??'')} {...props}/>;
}
function RequestForm({kind,onClose,ventureId,plotId,campaignId,requireQuestion=false,initialVisitMode='self',chatbot,fallbackFocus}:CustomerRequestProps){
  const t=usePublicText();
  const auth=useAuth(),customer=auth.session?.role==='customer'?auth.session.customer:null,visit=kind==='visit';
  const [language]=useHeaderLocale(),labels=requestLabels(language);
  const phone=customer?.mobile.replace(/[ ()-]/g,'')??'',prefix=callingCodes.find(p=>phone.startsWith(p))??(phone.startsWith('+')?phone.slice(0,2):'+91');
  const [form,setForm]=useState({name:customer?.name??'',callingCode:prefix,mobile:phone.startsWith(prefix)?phone.slice(prefix.length):phone,email:customer?.email??'',ventureId:ventureId??'',preferredDate:'',preferredTime:'Any time',remarks:'',pickupAddress:'',pickupMaps:''});
  const [mode,setMode]=useState<VisitMode>(initialVisitMode),[position,setPosition]=useState<SharedPosition|null>(null),[locating,setLocating]=useState(false),[locationError,setLocationError]=useState('');
  const [options,setOptions]=useState<SiteVisitOptions|null>(null),[loadError,setLoadError]=useState(''),[retry,setRetry]=useState(0);
  const [busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false),[error,setError]=useState<RequestErrorCode|''>(''),[field,setField]=useState(''),[receipt,setReceipt]=useState<SiteVisitReceipt|null>(null),[expired,setExpired]=useState(false);
  const [campaign,setCampaign]=useState(campaignId);
  const pending=useRef<CustomerRequestInput|null>(null),flight=useRef(false),alive=useRef(true),lookup=useRef(createLocationLookup()),formNode=useRef<HTMLFormElement>(null),alert=useRef<HTMLParagraphElement>(null);
  const id='request-'+kind,selected=options?.ventures.find(v=>v.id===form.ventureId),selectedPlot=selected?.plots?.find(p=>p.id===plotId),facts=selected?publicVentureFacts(selected.id):null;
  const title=visit?labels.visit:labels.enquiry;
  useEffect(()=>{alive.current=true;const locator=lookup.current;return()=>{alive.current=false;locator.invalidate();};},[]);
  useEffect(()=>{let active=true;setLoadError('');void api<SiteVisitOptions>('/site-visits/options').then(data=>{if(active)setOptions(data);}).catch(()=>{if(active)setLoadError('The request form could not load. Please try again.');});return()=>{active=false;};},[retry]);
  useEffect(()=>{if(!error)return;const input=field?formNode.current?.elements.namedItem(field):null;if(input instanceof HTMLElement)input.focus();else alert.current?.focus();},[error,field]);
  function set(key:keyof typeof form,value:string){setForm(f=>({...f,[key]:value}));setError('');setField('');}
  function clearLocation(){lookup.current.invalidate();setPosition(null);setLocating(false);setLocationError('');}
  function chooseMode(next:VisitMode){clearLocation();setMode(next);setForm(f=>({...f,pickupAddress:'',pickupMaps:''}));setError('');setField('');}
  function close(){if(busy)return;if(uncertain&&!window.confirm(t('The save is not confirmed. Recover the same request here before starting another. Close anyway?')))return;clearLocation();onClose();}
  function locate(){
    if(locating)return;setLocationError('');
    if(!window.isSecureContext){setLocationError('Location sharing needs HTTPS or localhost. Enter an address or Maps link instead.');return;}
    if(!navigator.geolocation){setLocationError('This browser cannot share location. Enter an address or Maps link instead.');return;}
    setPosition(null);setLocating(true);
    lookup.current.start(navigator.geolocation,p=>{if(alive.current){setPosition(p);setLocating(false);}},message=>{if(alive.current){setLocationError(message);setLocating(false);}});
  }
  async function submit(){
    if(flight.current||!options||auth.loading||expired)return;
    lookup.current.invalidate();setLocating(false);
    if(!pending.current){
      const body:CustomerRequestInput={requestVersion:2,operationId:crypto.randomUUID(),identity:customer?'customer':'guest',name:form.name.trim(),callingCode:form.callingCode.trim(),mobile:form.callingCode.trim()+form.mobile.replace(/[ ()-]/g,''),email:form.email.trim(),ventureId:form.ventureId||null,remarks:form.remarks.trim(),language,...(chatbot?{chatbot}:{}),sourceRoute:safeSourceRoute(location.pathname+location.hash),...(plotId&&form.ventureId===ventureId?{plotId}:{}),...(campaign&&form.ventureId===ventureId?{campaignId:campaign}:{}),...(visit?{preferredDate:form.preferredDate,preferredTime:form.preferredTime,visitMode:mode,...(mode==='pickup'?{pickup:{address:form.pickupAddress,mapsUrl:form.pickupMaps,position}}:{})}:{requireQuestion})};
      try{validateCustomerRequest(body as unknown as Record<string,unknown>,kind,options.today);}catch(e){setError(e instanceof RequestFieldError?e.code:'rejected');setField(e instanceof RequestFieldError?e.field:'');return;}
      pending.current=body;
    }
    flight.current=true;setBusy(true);setError('');setField('');
    try{const result=await submitCustomerRequest(kind,pending.current);if(alive.current){setReceipt(result);setUncertain(false);pending.current=null;clearLocation();setForm(f=>({...f,name:'',mobile:'',email:'',remarks:'',pickupAddress:'',pickupMaps:'',preferredDate:'',preferredTime:'Any time'}));}}
    catch(e){if(alive.current){const unknown=!(e instanceof HttpError)||e.status===0||e.status>=500||!!e.code?.startsWith('bot_');setUncertain(unknown);setError(unknown?'uncertain':requestHttpError(e as HttpError));if(e instanceof HttpError&&e.field)setField(e.field);if(e instanceof HttpError&&e.status===401)setExpired(true);if(!unknown)pending.current=null;}}
    finally{flight.current=false;if(alive.current)setBusy(false);}
  }
  const attributes=(name:string)=>({name,id:id+'-'+name,'aria-invalid':field===name||undefined,'aria-describedby':field===name?id+'-error':undefined});
  return <Modal type="lp-visit" labelId={id+'-title'} onClose={close} fallbackFocus={fallbackFocus??(()=>document.querySelector<HTMLElement>('.lp-hero .lp-button-glass'))}>
    <button className="lp-close sv-close" type="button" aria-label={t(visit?'Close site visit dialog':'Close enquiry dialog')} disabled={busy} onClick={close}><Icon name="close"/></button>
    {receipt?<section className="sv-receipt" role="status"><BrandLockup/><p className="lp-eyebrow">{t("REQUEST RECEIVED")}</p><h2 id={id+'-title'}>{t(visit?'Your site-visit request has been received.':'Your enquiry has been received.')}</h2><p className="sv-reference">{t('Reference: {reference}',{reference:receipt.reference})}</p><p>{t(visit?'Our team will contact you to confirm the arrangements.':'Our team will contact you using the details provided.')}</p>{visit&&mode==='pickup'&&<p>{t("Your pickup request has been included. Our team will confirm availability and the pickup details.")}</p>}<button className="lp-button" autoFocus onClick={close}>{t("Done")}</button></section>:<div className="sv-layout">
      <aside className="sv-preview">{selected?.image?<img src={selected.image} alt={t('{ventureName} site photograph',{ventureName:selected.name})} width={800} height={600} onError={e=>{e.currentTarget.hidden=true;}}/>:<div className="sv-general"><BrandLockup/></div>}<div className="sv-preview-copy"><span className="lp-eyebrow">{t(visit?'YOUR VISIT':'YOUR ENQUIRY')}</span><h3>{selected?.name??t('Let’s find your place')}</h3>{selectedPlot&&<p>{t('Plot {plotNumber}',{plotNumber:selectedPlot.label})}</p>}{facts?.location&&<p>{facts.location}</p>}{!selected&&<p>{t("Tell us what you have in mind. Our team can help you explore the options.")}</p>}<ul>{(visit?['Explore the layout','Discuss plot options','Meet our team']:['Explore plot details','Discuss pricing and availability','Speak with our team']).map((label,i)=><li key={label}><span aria-hidden="true">0{i+1}</span>{t(label)}</li>)}</ul></div></aside>
      <section className="sv-main"><header><p className="lp-eyebrow">{t(visit?'LET’S PLAN A VISIT':'LET’S TALK ABOUT YOUR NEXT CHAPTER')}</p><h2 id={id+'-title'}>{title}</h2><p>{t(visit?'Share your details. Our team will contact you to arrange your visit.':'Tell us what you would like to know. Our team will contact you.')}</p></header>
        {loadError?<div role="alert"><p>{t(loadError)}</p><button className="lp-button" onClick={()=>setRetry(n=>n+1)}>{t("Retry loading form")}</button></div>:!options||auth.loading?<p role="status">{t("Loading request form…")}</p>:<form ref={formNode} noValidate onSubmit={e=>{e.preventDefault();void submit();}}>
          <fieldset disabled={busy||uncertain||expired}><legend className="sr-only">{t(visit?'Visit request details':'Enquiry details')}</legend><div className="sv-fields">
            <label htmlFor={id+'-name'}>{labels.name} *<input {...attributes('name')} autoComplete="name" required maxLength={80} value={form.name} onChange={e=>set('name',e.target.value)}/></label>
            <div><label htmlFor={id+'-mobile'}>{labels.mobile} *</label><div className="sv-phone"><input {...attributes('callingCode')} aria-label={t("Country calling code")} list={id+'-codes'} autoComplete="tel-country-code" type="tel" required maxLength={5} value={form.callingCode} onChange={e=>set('callingCode',e.target.value)}/><datalist id={id+'-codes'}>{callingCodes.map(code=><option key={code} value={code}/>)}</datalist><input {...attributes('mobile')} type="tel" autoComplete="tel-national" required maxLength={20} value={form.mobile} onChange={e=>set('mobile',e.target.value)}/></div></div>
            <label className="sv-wide">{labels.email} <span className="sv-optional">({labels.optional})</span><input {...attributes('email')} type="email" autoComplete="email" maxLength={120} value={form.email} onChange={e=>set('email',e.target.value)}/></label>
            {!ventureId&&<label className="sv-wide">{t("Interested venture")}{visit&&'*'}<select {...attributes('ventureId')} required={visit} value={form.ventureId} onChange={e=>{set('ventureId',e.target.value);setCampaign(undefined);clearLocation();setForm(f=>({...f,pickupAddress:'',pickupMaps:''}));}}><option value="">{t(visit?'Select a venture':'General enquiry / help me choose')}</option>{options.ventures.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>}
            {visit&&<><label>{labels.date} <span className="sv-optional">({labels.optional})</span><input {...attributes('preferredDate')} type="date" min={options.today} value={form.preferredDate} onChange={e=>set('preferredDate',e.target.value)}/></label><label>{labels.time} <span className="sv-optional">({labels.optional})</span><select {...attributes('preferredTime')} value={form.preferredTime} onChange={e=>set('preferredTime',e.target.value)}>{SITE_VISIT_TIMES.map(time=><option key={time} value={time}>{t(time)}</option>)}</select></label><p className="sv-wide sv-timezone">{t("Visit times are in IST. These are preferences for our team to confirm.")}</p>
            <fieldset className="sv-wide sv-travel"><legend>{labels.travel}</legend><div className="sv-travel-options">{(['self','pickup'] as const).map(value=><label key={value} className={mode===value?'selected':''}><input type="radio" name="visitMode" value={value} checked={mode===value} onChange={()=>chooseMode(value)}/>{value==='self'?labels.self:labels.pickup}</label>)}</div></fieldset>
            {mode==='self'&&facts?.destination&&<a className="sv-wide" href={facts.destination.directionsUrl??facts.destination.url} target="_blank" rel="noreferrer">{t("View directions to the site")}</a>}
            {mode==='pickup'&&<div className="sv-wide sv-pickup"><p>{t("Enter an address, paste a Maps link, or share your current location.")}</p><div className="sv-fields"><label>{labels.address}<input {...attributes('pickupAddress')} maxLength={400} placeholder={t("Street, building or landmark")} value={form.pickupAddress} onChange={e=>set('pickupAddress',e.target.value)}/></label><label>{labels.maps}<input {...attributes('pickupMaps')} type="url" maxLength={2048} placeholder={t("Paste your location link")} value={form.pickupMaps} onChange={e=>set('pickupMaps',e.target.value)}/></label></div>
              <div className="sv-location-actions"><button className="lp-button lp-button-outline" type="button" disabled={locating} onClick={locate}><Icon name="pin"/>{locating?t('Getting your location...'):labels.share}</button>{locating&&<button type="button" className="text-button" onClick={clearLocation}>{t("Cancel location lookup")}</button>}</div><p className="sv-optional">{t("Shared location is included only when you submit this request. You can use an address or link without location permission.")}</p>
              {position&&<div className="sv-attached" role="status"><strong>{t("Current location attached")}</strong><p>{t("Check the pin and add a landmark if needed.")}{position.accuracy!==null&&<> {t('Approximate accuracy: {accuracy} m.',{accuracy:Math.round(position.accuracy)})}</>}</p><a href={positionMapUrl(position)} target="_blank" rel="noreferrer">{t("View on map")}</a><button type="button" className="text-button" onClick={clearLocation}>{t("Remove location")}</button></div>}{locationError&&<p role="status">{t(locationError)}</p>}
            </div>}</>}
            <label className="sv-wide">{t('Choose a message')} <span className="sv-optional">{!visit&&requireQuestion?'*':'('+labels.optional+')'}</span><select {...attributes('remarks')} value={form.remarks} onChange={e=>set('remarks',e.target.value)}><option value="">{t('Choose a message')}</option>{publicContactChoices.map(c=><option key={c.id} value={c.text}>{t(c.text)}</option>)}</select><small>{t('For other questions, request a callback.')}</small></label>
          </div></fieldset>
          <HumanVerification route={visit?"/site-visits":"/enquiries"}/>
          <p className="sv-privacy">{t(visit?'We’ll use your details to respond to this request.':'We’ll use your details to respond to your enquiry.')} <a href={'/'+CONTENT_LINKS.privacy} target="_blank" rel="noreferrer">{t("Privacy policy")}</a></p>
          {error&&<p id={id+'-error'} ref={alert} tabIndex={-1} className="sv-error" role="alert">{t(REQUEST_ERRORS[error])}</p>}{expired&&<p>{t("Close this form and review your sign-in state before starting another request.")}</p>}
          {!uncertain&&error==='offer'&&<button type="button" className="text-button" onClick={()=>{setCampaign(undefined);setError('');}}>{t("Continue without the offer")}</button>}
          <button className="lp-button sv-submit" type="submit" disabled={busy||expired}>{busy?t(visit?'Submitting...':'Sending...'):uncertain?t('Recover the same request'):visit?labels.submit:labels.send}</button>
          <p className="sv-footer-note">{t(visit?'Our team will confirm your visit and pickup arrangements.':'Our team will contact you about your enquiry.')}</p>{campaign&&<p className="sv-footer-note">{t("A request does not reserve a plot or confirm offer eligibility.")}</p>}
        </form>}
      </section>
    </div>}
  </Modal>;
}
