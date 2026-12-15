import {useCallback,useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {api,HttpError} from '../portal/api.ts';
import {Modal} from './shared.tsx';
import {Icon} from './Icon.tsx';
import {BrandLockup} from './BrandLockup.tsx';
import {GalleryImage,useGallery} from './GalleryMedia.tsx';
import {HumanVerification} from './HumanVerification.tsx';
import {useCustomerAccess} from './CustomerAccessConfig.tsx';
import {usePublicText} from './usePublicText.ts';
import {useHeaderLocale} from './useHeaderLocale.ts';
import {areaText} from '../domain/measurements.ts';
import {CONTENT_LINKS} from '../domain/publicContent.ts';
import {validateCustomerRequest,RequestFieldError} from '../domain/customerRequest.ts';
import type {BookingRequestContext,GuestBookingRequestInput} from '../domain/bookingRequest.ts';
import {createBookingAttempt} from '../services/bookingAttempt.ts';
import {clearBookingDraft,readBookingDraft,saveBookingDraft,bookingTransition,rememberBookingTransition} from '../services/bookingDraft.ts';
import type {BookingDraft} from '../services/bookingDraft.ts';
import '../site-visit.css';
import '../booking-request.css';
import '../guest-booking.css';

type GuestContext=Omit<BookingRequestContext,'customer'|'missingContact'>;
export function GuestBookingDialog({ventureId,plotId,back,accountHref,onClose}:{ventureId:string;plotId:string;back:string;accountHref:string;onClose:()=>void}){
 const t=usePublicText(),[language]=useHeaderLocale(),access=useCustomerAccess();
 const [form,setForm]=useState<BookingDraft>(()=>readBookingDraft(ventureId,plotId)??{ventureId,plotId,name:'',mobile:'',email:'',callingCode:'+91',funding:''});
 const [context,setContext]=useState<GuestContext|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[modeChanged,setModeChanged]=useState(false);
 const [attempt]=useState(()=>createBookingAttempt<GuestBookingRequestInput>(body=>api('/public/booking-request',body),id=>{if(id)rememberBookingTransition(ventureId,plotId,id);}));
 const state=useSyncExternalStore(attempt.subscribe,attempt.get),locked=state.status==='pending'||state.status==='uncertain';
 const {gallery}=useGallery(ventureId,true),cover=gallery?.media.find(m=>m.cover)??gallery?.media[0];
 const alive=useRef(true),notice=useRef<HTMLParagraphElement>(null),flight=useRef(false),sequence=useRef(0);
 const load=useCallback(async()=>{const n=++sequence.current;setLoading(true);setError('');try{const v=await api<GuestContext>('/public/booking-request?'+new URLSearchParams({venture:ventureId,plot:plotId}));if(alive.current&&n===sequence.current)setContext(v);}
  catch(e){if(alive.current&&n===sequence.current){if(e instanceof HttpError&&e.code==='customer_access_on')setModeChanged(true);else setError(e instanceof HttpError?e.message:'Booking request details could not load. Please retry.');}}
  finally{if(alive.current&&n===sequence.current)setLoading(false);}
 },[ventureId,plotId]);
 useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;};},[load]);
 useEffect(()=>{if(state.status==='rejected'){if(state.errorCode==='customer_access_on')setModeChanged(true);else if(['booking_context_changed','booking_unavailable'].includes(state.errorCode))void load();notice.current?.focus();}if(state.status==='saved'){clearBookingDraft();rememberBookingTransition(ventureId,plotId,null);}},[state.status,state.errorCode,load,ventureId,plotId]);
 useEffect(()=>{const guard=(e:BeforeUnloadEvent)=>{if(locked){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',guard);return()=>window.removeEventListener('beforeunload',guard);},[locked]);
 function change(key:keyof BookingDraft,value:string){setForm(f=>({...f,[key]:value}));setError('');}
 function account(){saveBookingDraft(form);location.assign(accountHref);}
 function close(){if(state.status==='pending')return;if(state.status==='uncertain'&&!window.confirm(t('The save is not confirmed. Recover the same request here before starting another. Close anyway?')))return;clearBookingDraft();onClose();}
 async function submit(){
  if(flight.current||state.status==='saved'||state.status==='pending')return;
  if(state.status==='uncertain'){await attempt.submit();return;}
  if(!context||loading)return;
  const body:GuestBookingRequestInput={operationId:bookingTransition(ventureId,plotId)??crypto.randomUUID(),ventureId,plotId,name:form.name.trim(),mobile:form.callingCode.trim()+form.mobile.replace(/[ ()-]/g,''),email:form.email.trim(),callingCode:form.callingCode.trim(),funding:form.funding as 'own'|'bank',language,contextToken:context.contextToken,sourceRoute:back,...(new URLSearchParams(back.split('?')[1]).get('campaign')?{campaignId:new URLSearchParams(back.split('?')[1]).get('campaign')!}:{})};
  try{validateCustomerRequest({...body,requestVersion:2,identity:'guest',remarks:''},'enquiry','0000-01-01');if(!form.funding){setError('Choose Own funds or Bank assistance.');return;}}
  catch(e){setError(e instanceof RequestFieldError?e.message:'Review your request details and try again.');notice.current?.focus();return;}
  flight.current=true;try{const current=await access.refresh();if(!alive.current)return;if(!current){setError('Customer access settings could not load. Please retry.');return;}if(current.customerLoginEnabled){setModeChanged(true);return;}await attempt.submit(body);}finally{flight.current=false;}
 }
 const switchToAccount=modeChanged||access.value?.customerLoginEnabled===true;
 const receipt=state.receipt;
 return <Modal type="lp-visit" labelId="guest-booking-title" onClose={close} fallbackFocus={()=>document.querySelector<HTMLElement>('.pb-detail .lp-button-gold')}>
  <button className="lp-close sv-close" type="button" aria-label={t('Close booking request')} disabled={state.status==='pending'} onClick={close}><Icon name="close"/></button>
  {receipt?<section className="sv-receipt" role="status"><BrandLockup/><h2 id="guest-booking-title">{t('Your request has been received')}</h2><p className="sv-reference">{t('Reference: {reference}',{reference:receipt.reference})}</p><p>{receipt.venture.name} · {t('Plot {plotNumber}',{plotNumber:receipt.plot.number})}</p><p>{t(receipt.funding==='own'?'Own funds':'Bank assistance')}</p><p>{t('Our Sales team will contact you about the next steps. Keep this reference for follow-up.')}</p><p>{t('This request does not reserve the plot.')}</p><button className="lp-button" onClick={close}>{t('Done')}</button></section>:<div className="sv-layout guest-booking-layout">
   <aside className="sv-preview">{cover?<GalleryImage media={cover}/>:<div className="sv-general"><BrandLockup/></div>}<div className="sv-preview-copy"><p className="lp-eyebrow">{t('YOUR BOOKING REQUEST')}</p><h3>{context?.venture.name??t('Your selected plot')}</h3>{context&&<><p>{t('Plot {plotNumber}',{plotNumber:context.plot.number??plotId})}</p><p className="guest-booking-location"><Icon name="pin"/>{context.venture.location}</p><span className="br-status">{t(context.status)}</span><dl className="guest-booking-facts"><div><dt>{t('Area')}</dt><dd>{context.plot.area>0?areaText(context.plot.area)+' '+t('sq yd'):t('Not recorded')}</dd></div><div><dt>{t('Facing')}</dt><dd>{t(context.plot.facing)}</dd></div><div><dt>{t('Road')}</dt><dd>{context.plot.road>0?context.plot.road+' '+t('ft'):t('Not recorded')}</dd></div></dl></>}</div></aside>
   <section className="sv-main"><header><p className="lp-eyebrow">{t('BOOKING REQUEST')}</p><h2 id="guest-booking-title">{t('Book a Plot')}</h2><p>{t('Share your details. Our Sales team will guide you through the booking process.')}</p></header>
    {switchToAccount&&!locked?<div className="guest-booking-mode" role="status"><p>{t('Customer Login is now enabled. Sign in to confirm this booking request. Your selected plot and unsent details will be retained.')}</p><button className="lp-button" onClick={account}>{t('Continue to sign in')}</button></div>:<form noValidate onSubmit={e=>{e.preventDefault();void submit();}} aria-busy={state.status==='pending'}>
     {loading&&<p role="status">{t('Loading booking request details…')}</p>}
     <fieldset disabled={locked||loading}><legend className="sr-only">{t('Booking request details')}</legend><div className="sv-fields">
      <label>{t('Full name')} *<input name="name" autoComplete="name" required maxLength={80} placeholder={t('Enter your full name')} value={form.name} onChange={e=>change('name',e.target.value)}/></label>
      <div><label htmlFor="guest-booking-mobile">{t('Mobile number')} *</label><div className="sv-phone"><input aria-label={t('Country calling code')} type="tel" autoComplete="tel-country-code" required maxLength={5} list="guest-booking-codes" value={form.callingCode} onChange={e=>change('callingCode',e.target.value)}/><datalist id="guest-booking-codes">{['+91','+974','+971','+44','+1','+61','+65'].map(c=><option key={c} value={c}/>)}</datalist><input id="guest-booking-mobile" name="mobile" autoComplete="tel-national" type="tel" required maxLength={20} placeholder={t('Enter mobile number')} value={form.mobile} onChange={e=>change('mobile',e.target.value)}/></div></div>
      <label className="sv-wide">{t('Email')} ({t('optional')})<input name="email" type="email" autoComplete="email" maxLength={120} placeholder={t('Enter email address')} value={form.email} onChange={e=>change('email',e.target.value)}/></label>
     </div><fieldset className="guest-booking-funding"><legend>{t('Funding preference')}</legend><div className="br-funding">{(['own','bank'] as const).map(value=><label key={value} className={form.funding===value?'selected':''}><input type="radio" name="funding" checked={form.funding===value} onChange={()=>change('funding',value)}/>{t(value==='own'?'Own funds':'Bank assistance')}</label>)}</div></fieldset></fieldset>
     <p className="guest-booking-note">{t('Our Sales team will contact you about the next steps. Your booking will be confirmed after the required formalities are completed.')}</p>
     <HumanVerification route="/public/booking-request"/>
     <p className="sv-privacy">{t('We’ll use your details to respond to this request.')} <a href={'/'+CONTENT_LINKS.privacy} target="_blank" rel="noreferrer">{t('Privacy policy')}</a></p>
     {(error||state.status==='rejected'||state.status==='uncertain')&&<p ref={notice} tabIndex={-1} role="alert" className="sv-error">{t(error|| (state.status==='uncertain'?'Your request outcome is not yet confirmed. Retry the original request without changing its details.':state.errorCode==='booking_already_received'?'A booking request was already received. Contact Sales for follow-up.':state.errorCode?.startsWith('bot_')?'Verification is temporarily unavailable. Please retry.':'Review your request details and try again.'))}</p>}
     {context&&!context.eligible&&<p role="alert">{t('This plot is no longer available for a booking request.')}</p>}
     {!context&&!loading&&<button className="lp-button lp-button-outline" type="button" onClick={()=>void load()}>{t('Retry loading form')}</button>}
     <button className="lp-button sv-submit" type="submit" disabled={state.status==='pending'||state.errorCode==='booking_already_received'||loading||!context||!context.eligible}>{t(state.status==='pending'?'Sending your request…':state.status==='uncertain'?'Retry original request':'Submit Booking Request')}</button>
    </form>}
   </section>
  </div>}
 </Modal>;
}
