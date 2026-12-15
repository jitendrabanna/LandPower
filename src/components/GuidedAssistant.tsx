import {MembershipBenefits,MembershipDetails} from './MembershipPromotion.tsx';
import {publicContactChoices} from '../domain/publicContact.ts';
import {REQUEST_ERRORS,isRequestErrorCode} from '../domain/requestErrors.ts';
import {publicText} from '../domain/publicLocale.ts';
import {TranslatedContent} from './TranslatedContent.tsx';
import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import type {RefObject} from 'react';
import {useAuth} from '../portal/Auth.tsx';
import {api} from '../portal/api.ts';
import {useHeaderLocale} from './useHeaderLocale.ts';
import {chatText} from '../domain/chatLocale.ts';
import type {ChatKey} from '../domain/chatLocale.ts';
import {FAQS,chatRouteContext,changeChatVenture,chatHref,chatPublicFacts,chatData,chatOffer,createChatReadGuard} from '../domain/chatbot.ts';
import type {ChatContext,ChatOrigin,ChatVenture,FaqId} from '../domain/chatbot.ts';
import type {WebsiteBrowse as BrowseSnapshot} from '../domain/websiteViews.ts';
import {validateCustomerRequest,RequestFieldError} from '../domain/customerRequest.ts';
import type {CustomerRequestInput} from '../domain/customerRequest.ts';
import {safeSourceRoute} from '../domain/siteVisitRequest.ts';
import {CONTENT_LINKS} from '../domain/publicContent.ts';
import {submitCustomerRequest} from '../services/customerRequests.ts';
import {createChatAttempt} from '../services/chatAttempt.ts';
import {SiteVisitDialog} from './SiteVisitDialog.tsx';
import {Icon} from './Icon.tsx';


interface Draft {context:ChatContext;ventureName:string;plotLabel:string;sourceRoute:string;chatbot:ChatOrigin;name:string;mobile:string;callingCode:string;email:string;remarks:string}
interface Props {hash:string;open:boolean;blocked:boolean;onClose:()=>void;launcher:RefObject<HTMLButtonElement|null>}
export function GuidedAssistant({hash,open,blocked,onClose,launcher}:Props){
  const auth=useAuth(),[language]=useHeaderLocale(),t=(key:ChatKey,values?:Record<string,string>)=>chatText(language,key,values);
  const route=chatRouteContext(hash),routeKey=JSON.stringify(route),[selection,setSelection]=useState<{routeKey:string;context:ChatContext}|null>(null),context=selection?.routeKey===routeKey?selection.context:route;
  const [view,setView]=useState<'menu'|'answer'|'form'>('menu'),[faqId,setFaqId]=useState<FaqId>('FAQ-01'),[draft,setDraft]=useState<Draft|null>(null),[error,setError]=useState<{key:ChatKey;field:string}|null>(null),[receiptIntent,setReceiptIntent]=useState('question');
  const [attempt]=useState(()=>createChatAttempt(body=>submitCustomerRequest('enquiry',body))),save=useSyncExternalStore(attempt.subscribe,attempt.get,attempt.get),locked=attempt.locked();
  const [choices,setChoices]=useState<ChatVenture[]>([]),[choicesError,setChoicesError]=useState(false),[refresh,setRefresh]=useState(0),[showTerms,setShowTerms]=useState(false);
  const [read,setRead]=useState<{tag:string;data:BrowseSnapshot|null;pending:boolean;error:boolean}>({tag:'',data:null,pending:false,error:false});
  const [visit,setVisit]=useState<{context:ChatContext;pickup:boolean}|null>(null),closeRef=useRef<HTMLButtonElement>(null),choiceRef=useRef<HTMLSelectElement>(null),formRef=useRef<HTMLFormElement>(null),errorRef=useRef<HTMLParagraphElement>(null),readGuard=useRef(createChatReadGuard());
  const faq=FAQS.find(f=>f.id===faqId)!,active=view==='form'&&draft?draft.context:context,selected=choices.find(v=>v.id===active.ventureId),tag=JSON.stringify([active,faqId,language,refresh]),needRead=!!active.ventureId&&(!!active.plotId||view==='answer'&&faq.dependency==='inventory');
  const current=read.tag===tag?read:{tag,data:null,pending:needRead,error:false},resolved=chatData(current.data,active),facts=chatPublicFacts(active.ventureId),badPlot=!!active.plotId&&!current.pending&&(!resolved?.plot||!!resolved.plot.sourceMissing),topicLabel=t(`faq.${faq.key}`);
  useEffect(()=>()=>attempt.invalidate(),[attempt]);
  useEffect(()=>{if(save.status==='saved')setDraft(null);},[save.status]);
  useEffect(()=>{if(open&&!blocked)closeRef.current?.focus();},[open,blocked]);
  useEffect(()=>{if(!open)return;let live=true;setChoicesError(false);void api<{ventures:ChatVenture[]}>('/public/venture-choices').then(r=>{if(live)setChoices(r.ventures);}).catch(()=>{if(live)setChoicesError(true);});return()=>{live=false;};},[open,refresh]);
  useEffect(()=>{const guard=readGuard.current;if(!open||!needRead){guard.invalidate();return;}const valid=guard.begin();setRead({tag,data:null,pending:true,error:false});void api<BrowseSnapshot>('/ventures/'+encodeURIComponent(active.ventureId!)).then(data=>{if(valid())setRead({tag,data,pending:false,error:false});}).catch(()=>{if(valid())setRead({tag,data:null,pending:false,error:true});});return()=>guard.invalidate();},[open,needRead,tag,active.ventureId]);
  useEffect(()=>{if(!open)return;const refreshCurrent=()=>{if(document.visibilityState==='visible')setRefresh(n=>n+1);};window.addEventListener('focus',refreshCurrent);document.addEventListener('visibilitychange',refreshCurrent);const channel=new BroadcastChannel('land-power-public-campaign');channel.onmessage=refreshCurrent;return()=>{channel.close();window.removeEventListener('focus',refreshCurrent);document.removeEventListener('visibilitychange',refreshCurrent);};},[open]);
  useEffect(()=>{if(!error)return;const control=formRef.current?.elements.namedItem(error.field);if(control instanceof HTMLElement)control.focus();else errorRef.current?.focus();},[error]);
  useEffect(()=>{if(save.status==='rejected'||save.status==='uncertain')errorRef.current?.focus();},[save.status]);
  function chooseVenture(value:string){setShowTerms(false);setError(null);if(view==='form'&&draft&&!locked){setDraft({...draft,context:changeChatVenture(value||null),ventureName:choices.find(v=>v.id===value)?.name??'',plotLabel:''});}else setSelection({routeKey,context:changeChatVenture(value||null)});}
  function begin(origin:ChatOrigin,message=''){
    if(locked)return;setError(null);setView('form');if(draft)return;attempt.reset();
    const customer=auth.session?.role==='customer'?auth.session.customer:null,phone=customer?.mobile.replace(/[ ()-]/g,'')??'',code=['+91','+974','+971','+44','+1','+61','+65'].find(c=>phone.startsWith(c))??(phone.startsWith('+')?phone.slice(0,2):'+91');
    setDraft({context:structuredClone(context),ventureName:choices.find(v=>v.id===context.ventureId)?.name??'',plotLabel:chatData(current.data,context)?.label??'',sourceRoute:safeSourceRoute(location.pathname+hash),chatbot:origin,name:customer?.name??'',mobile:phone.startsWith(code)?phone.slice(code.length):phone,callingCode:code,email:customer?.email??'',remarks:message});
  }
  function returnToQuestions(){setView('menu');setError(null);requestAnimationFrame(()=>choiceRef.current?.focus());}
  function discard(){
    if(!attempt.reset())return;
    if(draft)setSelection({routeKey,context:structuredClone(draft.context)});
    setDraft(null);returnToQuestions();
  }
  function setField(field:'name'|'email'|'callingCode'|'mobile'|'remarks',value:string){if(!draft||locked)return;setDraft({...draft,[field]:value});setError(null);}
  function send(){
    if(auth.loading||save.status==='pending')return;if(save.status==='uncertain'){void attempt.submit();return;}if(!draft)return;
    if(badPlot){setError({key:'invalidContext',field:'ventureId'});return;}
    const body:CustomerRequestInput={requestVersion:2,operationId:crypto.randomUUID(),identity:auth.session?.role==='customer'?'customer':'guest',name:draft.name.trim(),mobile:draft.callingCode.trim()+draft.mobile.replace(/[ ()-]/g,''),callingCode:draft.callingCode.trim(),email:draft.email.trim(),remarks:draft.remarks.trim(),ventureId:draft.context.ventureId,...(draft.context.plotId?{plotId:draft.context.plotId}:{}),...(draft.context.campaignId?{campaignId:draft.context.campaignId}:{}),sourceRoute:draft.sourceRoute,language,chatbot:draft.chatbot};
    try{validateCustomerRequest(body as unknown as Record<string,unknown>,'enquiry','0000-01-01');}catch(e){const field=e instanceof RequestFieldError?e.field:'context';setError({key:['name','mobile','callingCode','email','remarks'].includes(field)?('error.'+field) as ChatKey:'error.context',field});return;}
    setReceiptIntent(draft.chatbot.intent);setError(null);void attempt.submit(body);
  }
  function openVisit(pickup:boolean){if(badPlot||active.plotId&&current.pending)return;const c=structuredClone(context);if(c.campaignId&&(!resolved?.data.campaigns.some(p=>p.id===c.campaignId)||c.plotId&&resolved.data.offers[c.plotId]?.campaignId!==c.campaignId))c.campaignId=null;setVisit({context:c,pickup});onClose();}
  function go(href:string){onClose();location.hash=href;}
  const ask=(label:ChatKey='ask')=><button className="lp-button lp-button-outline" onClick={()=>begin({intent:'topic',topicId:faqId},topicLabel)}>{t(label)}</button>;
  const link=(label:ChatKey,section='plots')=><button className="lp-button lp-button-outline" onClick={()=>go(chatHref(context,section))}>{t(label)}</button>;
  function answer(){
    if(faqId==='FAQ-01')return <><p>{t('answer.ventures')}</p><button className="lp-button" onClick={()=>go('#projects')}>{t('projects')}</button></>;
    if(faqId==='FAQ-07'||faqId==='FAQ-08')return <><p>{t(faqId==='FAQ-07'?'answer.visit':'answer.pickup')}</p><button className="lp-button" disabled={!!active.plotId&&(current.pending||badPlot)} onClick={()=>openVisit(faqId==='FAQ-08')}>{t(faqId==='FAQ-07'?'visit':'pickup')}</button>{badPlot&&<p>{t('invalidContext')}</p>}</>;
    if(faqId==='FAQ-10')return <><p>{t('answer.callback')}</p><button className="lp-button" onClick={()=>begin({intent:'callback',topicId:'FAQ-10'})}>{t('callback')}</button></>;
    if(faqId==='FAQ-04')return <><p>{t('answer.sizes')}</p>{link('plots')}</>;
    if(!context.ventureId&&faqId==='FAQ-03')return <><p>{t('answer.availability')}</p>{link('plots')}</>;
    if(!context.ventureId&&faqId==='FAQ-05')return <><p>{publicText(language,'Our Sales team will explain the booking formalities.')}</p>{link('plots')}{ask()}</>;
    if(!context.ventureId)return <><p>{t('choose')}</p>{ask()}</>;
    if(faqId==='FAQ-02')return <><p>{facts?.location?t('answer.location',{venture:selected?.name??facts.rera?.project??t('venture'),location:facts.location}):t('answer.locationMissing')}</p>{facts?.location?link('location','location'):ask()}</>;
    if(faqId==='FAQ-09')return <><p>{t(facts?.rera||facts?.layoutApproval?'answer.documents':'answer.documentsMissing')}</p>{facts?.rera&&<p>{facts.rera.project} · AP RERA {facts.rera.number}</p>}{facts?.rera||facts?.layoutApproval?link('documents','documents'):ask('requestDocuments')}</>;
    if(current.pending)return <p>{t('loading')}</p>;
    if(current.error||!resolved)return <><p>{t('fetchError')}</p><button className="lp-button lp-button-outline" onClick={()=>setRefresh(n=>n+1)}>{t('retry')}</button>{ask()}</>;
    if(faqId==='FAQ-03')return <><p>{t('answer.availability')}</p>{resolved.data.simulation&&<p className="chat-notice">{t('answer.simulation')}</p>}{resolved.fact&&<p>{t('answer.status',{status:publicText(language,resolved.fact.status)})}</p>}{link('plots')}</>;
    if(faqId==='FAQ-05')return <><p>{publicText(language,'Our Sales team will explain the booking formalities.')}</p>{link(context.plotId?'details':'plots')}{ask()}</>;
    const membership=resolved.data.campaigns.find(p=>p.kind==='membership');
    if(membership?.kind==='membership')return <><h4><TranslatedContent source={membership.headline} field="headline" translations={membership.translations}/></h4><MembershipBenefits promotion={membership}/><MembershipDetails promotion={membership}/>{link('plots')}{ask()}</>;
    const offer=chatOffer(resolved.data,context);
    return <>{offer.state==='active'?<><h4><TranslatedContent source={offer.title??''} field="headline" translations={resolved.data.campaigns.find(p=>p.id===offer.campaignId)?.translations}/></h4><p>{t('answer.offers')}</p><button className="lp-button" aria-expanded={showTerms} onClick={()=>setShowTerms(v=>!v)}>{t('offers')}</button>{showTerms&&<div className="chat-notice"><p>{publicText(language,'Save {discount}% on the base price of selected eligible plots. Premiums and other charges are excluded. Eligibility and the final amount are confirmed during booking.',{discount:(resolved.data.campaigns.find(p=>p.id===offer.campaignId)?.discount?.basisPoints??0)/100})}</p><p><TranslatedContent source={resolved.data.campaigns.find(p=>p.id===offer.campaignId)?.details??''} field="details" translations={resolved.data.campaigns.find(p=>p.id===offer.campaignId)?.translations}/></p></div>}</>:<><p>{t(offer.state==='none'?'answer.noOffer':offer.state==='ineligible'?'answer.ineligible':'answer.offerMissing')}</p>{ask()}</>}</>;
  }
  const attrs=(name:string)=>({name,id:'chat-'+name,'aria-invalid':error?.field===name||undefined,'aria-describedby':error?.field===name?'chat-error':undefined});
  const serverError:ChatKey=save.status==='uncertain'?'uncertain':save.error===401?'error.session':save.error===409?'error.conflict':save.error===429?'error.limit':save.error===400?'error.context':'error.rejected';
  return <>
    <section id="land-power-assistant" className={'chat-panel'+(view==='form'?' chat-panel-form':'')} role="region" aria-labelledby="chat-title" hidden={!open||blocked} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();onClose();}}}>
      <header className="chat-header"><Icon name="chat"/><div><h2 id="chat-title">{t('title')}</h2><p>{t('subtitle')}</p></div><button ref={closeRef} type="button" aria-label={t('close')} onClick={onClose}><Icon name="close"/></button></header>
      <div className="chat-body">
        {view!=='menu'&&<button type="button" className="chat-back" disabled={locked} onClick={returnToQuestions}>{t('common')}</button>}
        {view==='menu'&&<p>{t('greeting')}</p>}
        {view!=='form'&&<><label className="chat-venture" htmlFor="chat-choice">{t('venture')}<select ref={choiceRef} id="chat-choice" value={context.ventureId??''} onChange={e=>chooseVenture(e.target.value)}><option value="">{t('all')}</option>{context.ventureId&&!choices.some(v=>v.id===context.ventureId)&&<option value={context.ventureId} disabled>{t('unknownVenture')}</option>}{choices.map(v=><option key={v.id} value={v.id}>{v.name}{v.kind==='fictional'?' · '+t('fictional'):''}</option>)}</select></label>{context.plotId&&<p className="chat-context">{resolved?.label?t('plot',{plot:resolved.label}):t('plotPending')}</p>}</>}
        {choicesError&&<p className="chat-notice">{t('choicesError')} <button className="text-button" onClick={()=>setRefresh(n=>n+1)}>{t('retry')}</button></p>}
        {view==='menu'?<><div className="chat-faqs" aria-label={t('common')}>{FAQS.map(f=><button key={f.id} data-faq-id={f.id} onClick={()=>{setFaqId(f.id);setShowTerms(false);setView('answer');}}>{t(`faq.${f.key}`)}</button>)}</div><button className="lp-button chat-submit" onClick={()=>begin({intent:'question',topicId:null})}>{t('others')}</button><p className="chat-caption">{t('othersHelp')}</p></>:view==='answer'?<><article className="chat-answer" aria-live="polite" aria-atomic="true"><h3>{topicLabel}</h3>{answer()}</article><button className="chat-back" onClick={()=>begin({intent:'question',topicId:null})}>{t('others')}</button></>:save.status==='saved'?<div role="status" className="chat-receipt"><h3>{t(receiptIntent==='callback'?'callbackSaved':'saved')}</h3><p>{t('reference',{reference:save.reference})}</p><button className="lp-button" onClick={()=>begin({intent:'question',topicId:null})}>{t('newEnquiry')}</button></div>:draft&&<form ref={formRef} className="chat-form" noValidate onSubmit={e=>{e.preventDefault();send();}}>
          <h3>{t(draft.chatbot.intent==='callback'?'callbackTitle':'sendQuestion')}</h3><p>{t(draft.chatbot.intent==='callback'?'callbackHelp':'sendHelp')}</p>
          <p className="chat-context">{draft.context.ventureId?draft.ventureName||selected?.name||t('venture'):t('general')}{draft.context.plotId?' · '+(draft.plotLabel||resolved?.label?t('plot',{plot:draft.plotLabel||resolved!.label!}):t('plotPending')):''}</p><p className="chat-caption">{t('bound')}</p>
          <fieldset disabled={locked||save.error===401}><div className="chat-fields">
            <div><label>{publicText(language,'Choose a message')} {draft.chatbot.intent==='question'?'*':'('+t('optional')+')'}<select {...attrs('remarks')} value={draft.remarks} onChange={e=>setField('remarks',e.target.value)}><option value="">{publicText(language,'Choose a message')}</option>{publicContactChoices.map(c=><option key={c.id} value={c.text}>{publicText(language,c.text)}</option>)}</select></label><p className="chat-field-help">{publicText(language,'For other questions, request a callback.')}</p></div>
            <label>{t('name')} *<input {...attrs('name')} autoComplete="name" maxLength={80} value={draft.name} onChange={e=>setField('name',e.target.value)}/></label>
            <div><label htmlFor="chat-mobile">{t('mobile')} *</label><div className="chat-phone"><input {...attrs('callingCode')} type="tel" aria-label={t('code')} autoComplete="tel-country-code" maxLength={5} value={draft.callingCode} onChange={e=>setField('callingCode',e.target.value)}/><input {...attrs('mobile')} type="tel" autoComplete="tel-national" maxLength={20} value={draft.mobile} onChange={e=>setField('mobile',e.target.value)}/></div></div>
            <label>{t('email')} ({t('optional')})<input {...attrs('email')} type="email" autoComplete="email" maxLength={120} value={draft.email} onChange={e=>setField('email',e.target.value)}/></label>
            <label>{t('venture')}<select {...attrs('ventureId')} value={draft.context.ventureId??''} onChange={e=>chooseVenture(e.target.value)}><option value="">{t('general')}</option>{draft.context.ventureId&&!choices.some(v=>v.id===draft.context.ventureId)&&<option value={draft.context.ventureId} disabled>{t('unknownVenture')}</option>}{choices.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
          </div></fieldset><p className="chat-privacy">{t('purpose')} <a href={'/'+CONTENT_LINKS.privacy} target="_blank" rel="noreferrer">{t('privacy')}</a></p>
          {(error||save.status==='rejected'||save.status==='uncertain')&&<p id="chat-error" ref={errorRef} tabIndex={-1} className="chat-error" role="alert">{!error&&isRequestErrorCode(save.errorCode)?publicText(language,REQUEST_ERRORS[save.errorCode]):t(error?.key??serverError)}</p>}
          {!locked&&save.status==='rejected'&&save.error===409&&draft.context.campaignId&&<button type="button" className="chat-back" onClick={()=>{attempt.reset();setDraft({...draft,context:{...draft.context,campaignId:null}});}}>{t('clearCampaign')}</button>}
          <div className="chat-form-actions">
            <button className="lp-button chat-submit" disabled={save.status==='pending'||auth.loading||save.error===401||!!draft.context.plotId&&current.pending} type="submit">{auth.loading?t('checkingIdentity'):save.status==='pending'?t('pending'):save.status==='uncertain'?t('recover'):t(draft.chatbot.intent==='callback'?'callback':'send')}</button>
            <button type="button" className="lp-button lp-button-outline" disabled={locked} onClick={discard}>{publicText(language,'Cancel')}</button>
          </div>
          <p role="status" className="chat-caption">{save.status==='pending'?t('pending'):save.status==='uncertain'||save.status==='rejected'?t('unconfirmed'):t('followup')}</p>
        </form>}
      </div>
    </section>
    {visit&&<SiteVisitDialog ventureId={visit.context.ventureId??undefined} plotId={visit.context.plotId??undefined} campaignId={visit.context.campaignId??undefined} initialVisitMode={visit.pickup?'pickup':'self'} chatbot={{intent:visit.pickup?'pickup':'site-visit',topicId:visit.pickup?'FAQ-08':'FAQ-07'}} fallbackFocus={()=>launcher.current} onClose={()=>{setVisit(null);requestAnimationFrame(()=>launcher.current?.focus());}}/>}
  </>;
}
