import {readBookingDraft,saveBookingDraft,clearBookingDraft,rememberBookingTransition} from '../services/bookingDraft.ts';
import {HumanVerification} from '../components/HumanVerification.tsx';
import {useCallback,useEffect,useRef,useState,useSyncExternalStore} from 'react';
import type {Session} from './api.ts';
import {api,HttpError} from './api.ts';
import type {BookingRequestContext,BookingRequestInput,BookingRequestReceipt,RequestFunding} from '../domain/bookingRequest.ts';
import {createBookingAttempt} from '../services/bookingAttempt.ts';
import {usePublicText} from '../components/usePublicText.ts';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {areaText} from '../domain/measurements.ts';
import {ventureBrowseLink} from '../domain/ventureRoutes.ts';
import {safeBrowseReturn} from '../domain/plotBrowse.ts';
import '../booking-request.css';

import {RequestIntegrations} from './RequestIntegrations.tsx';
const attempts=new Map<string,ReturnType<typeof createBookingAttempt>>();
const contexts=new Map<string,BookingRequestContext>();
if(typeof window!=='undefined')window.addEventListener('land-power-auth-epoch',()=>{attempts.forEach(a=>a.invalidate());attempts.clear();contexts.clear();});
const explanation='Our Sales team will contact you to arrange the booking payment and guide you through the registration process. If you choose bank assistance, the team will also help coordinate your loan request. Your plot booking will be confirmed after the required formalities are completed.';
const messages:Record<string,string>={booking_funding:'Choose Own funds or Bank assistance.',booking_bank:'Choose an available preferred bank.',booking_unavailable:'This plot is no longer available for a booking request.',booking_context_changed:'Plot or campaign details changed. Review the updated details and confirm again.',booking_customer:'Use your customer account to send a booking request.',booking_plot:'The selected plot is unavailable. Return to the layout to choose a plot.'};
export function BookingRequest({session,ventureId,plotId,onRevoked}:{session:Session;ventureId:string;plotId:string;onRevoked:()=>void}){
  const t=usePublicText(),[locale]=useHeaderLocale(),[context,setContext]=useState<BookingRequestContext|null>(null),[loadError,setLoadError]=useState(''),[loading,setLoading]=useState(true);
  const [funding,setFunding]=useState<RequestFunding|''>(()=>readBookingDraft(ventureId,plotId)?.funding??''),[bankId,setBankId]=useState(()=>readBookingDraft(ventureId,plotId)?.funding==='bank'?'hdfc':''),[mobile,setMobile]=useState(''),[localError,setLocalError]=useState(''),[recovering,setRecovering]=useState(false);
  const storageKey='rt-booking-recovery:'+session.id,[recoveryId,setRecoveryId]=useState(()=>sessionStorage.getItem(storageKey));
  const key=session.id+':'+session.accessRevision+':'+ventureId+':'+plotId,active=useRef(true),sequence=useRef(0),notice=useRef<HTMLDivElement>(null);
  let attempt=attempts.get(key);
  if(!attempt){attempt=createBookingAttempt(body=>api('/booking-request',body,session.csrf),id=>{rememberBookingTransition(ventureId,plotId,id);if(id)sessionStorage.setItem(storageKey,id);else sessionStorage.removeItem(storageKey);});attempts.set(key,attempt);}
  const state=useSyncExternalStore(attempt.subscribe,attempt.get),locked=state.status==='pending'||state.status==='uncertain'||recovering;
  const frozen=attempt.snapshot(),shownFunding=locked&&frozen?frozen.funding:funding,shownBank=locked&&frozen?frozen.bankId??'':bankId,shownMobile=locked&&frozen?frozen.contact?.mobile??'':mobile;
  const back=safeBrowseReturn(new URLSearchParams(location.search).get('returnTo'))??ventureBrowseLink(ventureId,plotId);
  const refresh=useCallback(async()=>{const ticket=++sequence.current;setLoading(true);setLoadError('');
    try{const data=await api<BookingRequestContext>('/booking-request?'+new URLSearchParams({venture:ventureId,plot:plotId}));if(active.current&&ticket===sequence.current){const pending=attempts.get(key)?.snapshot();if(pending&&contexts.has(key))setContext(contexts.get(key)!);else{contexts.set(key,data);setContext(data);}}}
    catch(e){if(active.current&&ticket===sequence.current){setLoadError('Booking request details could not load. Please retry.');if(e instanceof HttpError&&e.status===401)onRevoked();}}
    finally{if(active.current&&ticket===sequence.current)setLoading(false);}
  },[ventureId,plotId,onRevoked,key]);
  useEffect(()=>{const guard=sequence;active.current=true;void refresh();return()=>{active.current=false;guard.current++;};},[refresh]);
  useEffect(()=>{if(['booking_context_changed','booking_unavailable'].includes(state.errorCode))void refresh();if(state.status==='rejected'||state.status==='saved')notice.current?.focus();},[state.status,state.errorCode,refresh]);
  useEffect(()=>{const prevent=(event:BeforeUnloadEvent)=>{if(locked){event.preventDefault();event.returnValue='';}};window.addEventListener('beforeunload',prevent);return()=>window.removeEventListener('beforeunload',prevent);},[locked]);
  const receipt=state.receipt,savedReference=new URLSearchParams(location.search).get('requestReference');
  const [restoreError,setRestoreError]=useState(false),[restoreVersion,setRestoreVersion]=useState(0);
  useEffect(()=>{let live=true;if(!savedReference||receipt)return;setRestoreError(false);void api<BookingRequestReceipt>('/website/request?reference='+encodeURIComponent(savedReference)).then(r=>{if(!live)return;if(r.plot.id!==plotId||r.venture.id!==ventureId){setRestoreError(true);return;}attempt!.recovered(r);}).catch(()=>{if(live)setRestoreError(true);});return()=>{live=false;};},[savedReference,receipt,plotId,ventureId,attempt,restoreVersion]);
  useEffect(()=>{if(!receipt)return;clearBookingDraft();const url=new URL(location.href);url.searchParams.set('requestReference',receipt.reference);history.replaceState(null,'',url.pathname+url.search+url.hash);},[receipt]);
  async function recover(){if(!recoveryId||recovering)return;setRecovering(true);setLocalError('');try{const result=await api<{action:string;result:BookingRequestReceipt}>('/recover',{operationId:recoveryId},session.csrf);if(!active.current)return;attempt!.recovered(result.action==='booking-request'?result.result:null);setRecoveryId(null);if(result.action==='cancelled')setLocalError('No request was saved. You can review the plot and try again.');}
    catch(e){if(active.current){setLocalError('Review your request details and try again.');if(e instanceof HttpError&&e.status===401)onRevoked();}}finally{if(active.current)setRecovering(false);}}
  async function submit(){
    if(!context||loading||locked||state.status==='saved')return;
    if(!funding){setLocalError('Choose Own funds or Bank assistance.');notice.current?.focus();return;}
    if(funding==='bank'&&!context.banks.some(b=>b.id===bankId)){setLocalError('Choose an available preferred bank.');return;}
    setLocalError('');setRecoveryId(null);
    const source=new URLSearchParams(back.split('?')[1]);
    const body:BookingRequestInput={operationId:crypto.randomUUID(),ventureId,plotId,funding,...(funding==='bank'?{bankId}:{}),contextToken:context.contextToken,language:locale,sourceRoute:back,
      ...(source.get('campaign')?{campaignId:source.get('campaign')!}:{}),...(context.missingContact?{contact:{mobile}}:{})};
    await attempt!.submit(body);
  }
  if(savedReference&&!receipt)return <section className="br-page" role="status"><h1>{t(restoreError?'Your requests could not load. Please retry.':'Loading your requests…')}</h1>{restoreError&&<button className="lp-button" onClick={()=>setRestoreVersion(n=>n+1)}>{t('Retry')}</button>}<a className="lp-button lp-button-outline" href="/portal?entry=customer">{t('My requests')}</a></section>;
  if(receipt)return <section className="br-page"><div className="br-success" ref={notice} tabIndex={-1} role="status"><span className="lp-eyebrow">{t('Awaiting Sales follow-up')}</span><h1>{t('Your request has been received')}</h1><p className="br-reference">{t('Reference: {reference}',{reference:receipt.reference})}</p><h2>{receipt.venture.name} · {t('Plot {plotNumber}',{plotNumber:receipt.plot.number})}</h2><p>{t(receipt.funding==='own'?'Own funds':'Bank assistance')}{receipt.preferredBank?' · '+receipt.preferredBank.name:''}</p>{receipt.campaign&&<p>{t('Applicable campaign · {percentage}%',{percentage:receipt.campaign.percentage})}</p>}<p>{t('Our Sales team will contact you about the next steps. Keep this reference for follow-up.')}</p><p>{t('This request does not reserve the plot.')}</p><div className="br-actions"><a className="lp-button lp-button-gold" href={'/portal?entry=customer#requests?reference='+encodeURIComponent(receipt.reference)}>{t('View saved request')}</a><a className="lp-button lp-button-outline" href={'/'+back}>{t('Back to plot')}</a></div></div><RequestIntegrations session={session} reference={receipt.reference} onRevoked={onRevoked} summary smsOnly/></section>;
  return <section className="br-page"><a className="br-back" aria-disabled={locked} onClick={e=>{if(locked)e.preventDefault();}} href={'/'+back}>{t('Back to plot')}</a><h1>{t('Confirm your booking request')}</h1>{context&&<p className="br-context">{context.venture.name} · {t('Plot {plotNumber}',{plotNumber:context.plot.number??plotId.slice(3)})}</p>}
    <div ref={notice} tabIndex={-1} className="br-feedback">{localError&&<p role="alert">{t(localError)}</p>}{state.status==='rejected'&&<p role="alert">{t(messages[state.errorCode]??'Review your request details and try again.')}</p>}{state.status==='uncertain'&&<p role="alert">{t('Your request outcome is not yet confirmed. Retry the original request without changing its details.')}</p>}</div>
    {recoveryId&&state.status==='idle'?<div className="br-success"><button className="lp-button" disabled={recovering} onClick={()=>void recover()}>{t('Recover previous request')}</button></div>:<>
    {loadError&&<p role="alert">{t(loadError)} <button className="lp-button lp-button-outline" disabled={locked} onClick={()=>void refresh()}>{t('Retry')}</button></p>}
    {!context?<p role="status">{t(loading?'Loading booking request details…':'Booking request details could not load. Please retry.')}</p>:<div className="br-grid"><aside className="br-plot"><p className="lp-eyebrow">{t('YOUR SELECTED PLOT')}</p><h2>{t('Plot {plotNumber}',{plotNumber:context.plot.number??plotId.slice(3)})}</h2><p>{context.venture.name}</p><span className="br-status">{t(context.status)}</span><dl><div><dt>{t('Area')}</dt><dd>{context.plot.area>0?areaText(context.plot.area)+' '+t('sq yd'):t('Not recorded')}</dd></div><div><dt>{t('Facing')}</dt><dd>{t(context.plot.facing)}</dd></div><div><dt>{t('Road')}</dt><dd>{context.plot.road>0?context.plot.road+' '+t('ft'):t('Not recorded')}</dd></div></dl>{context.campaign&&<div className="br-campaign"><strong>{t('Applicable campaign · {percentage}%',{percentage:context.campaign.percentage})}</strong><p>{t('Campaign details recorded with your request.')}</p></div>}</aside>
      <form className="br-form" onSubmit={e=>{e.preventDefault();void submit();}} aria-busy={state.status==='pending'}><section><h2>{t('Your details')}</h2><strong>{context.customer.name}</strong><p>{t('Contact details from your account.')}</p><p>{context.customer.mobile}{context.customer.email?' · '+context.customer.email:''}</p>{context.missingContact&&<label>{t('Mobile number for Sales follow-up')}<input type="tel" autoComplete="tel" value={shownMobile} onChange={e=>setMobile(e.target.value)} disabled={locked} required maxLength={25}/></label>}</section>
      <fieldset disabled={locked||!context.eligible||loading}><legend>{t('Funding preference')}</legend><div className="br-funding">{(['own','bank'] as const).map(value=><label key={value} className={shownFunding===value?'selected':''}><input type="radio" name="funding" value={value} checked={shownFunding===value} onChange={()=>{setFunding(value);const draft=readBookingDraft(ventureId,plotId),phone=context.customer.mobile.replace(/[ ()-]/g,''),prefix=['+91','+974','+971','+44','+1','+61','+65'].find(p=>phone.startsWith(p))??(phone.startsWith('+')?phone.slice(0,2):'+91');saveBookingDraft(draft?{...draft,funding:value}:{ventureId,plotId,name:context.customer.name,email:context.customer.email,mobile:phone.startsWith(prefix)?phone.slice(prefix.length):phone,callingCode:prefix,funding:value});setBankId(value==='bank'&&context.banks.length===1?context.banks[0].id:'');setLocalError('');}}/>{t(value==='own'?'Own funds':'Bank assistance')}</label>)}</div>{shownFunding==='bank'&&(context.banks.length?<label className="br-bank">{t('Preferred bank')}<select value={shownBank} required onChange={e=>setBankId(e.target.value)}>{context.banks.length>1&&<option value="">{t('Choose an available preferred bank.')}</option>}{context.banks.map(bank=><option key={bank.id} value={bank.id}>{bank.name}</option>)}</select><small>{t('Your preference will be shared with our Sales team.')}</small></label>:<p role="alert">{t('Bank options could not load. Retry without changing your funding preference.')}<button type="button" onClick={()=>void refresh()}>{t('Retry')}</button></p>)}</fieldset>
      {!context.eligible&&<p role="alert">{t('This plot is no longer available for a booking request.')}</p>}<p className="br-explanation">{t(explanation)}</p>
      <HumanVerification route="/booking-request"/>
      {state.status==='uncertain'?<button type="button" className="lp-button lp-button-gold" onClick={()=>void attempt!.submit()}>{t('Retry original request')}</button>:<button type="submit" className="lp-button lp-button-gold" disabled={locked||loading||!context.eligible}>{t(state.status==='pending'?'Sending your request…':'Confirm Request')}</button>}
      </form></div>}</>}
  </section>;
}
