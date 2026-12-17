import {MembershipBenefits, MembershipDetails, PromotionDiscount} from './MembershipPromotion.tsx';
import {TranslatedContent} from './TranslatedContent.tsx';
import { usePublicText } from './usePublicText.ts';
import { useEffect, useRef, useState } from 'react';
import { api } from '../portal/api.ts';
import type { PromotionResponse, PublicPromotion, PromotionVenture } from '../domain/campaignPromotion.ts';
import { isPromotionHome, promotionSession, rememberPromotionOrigin } from '../domain/promotionSession.ts';
import { REVIEWS_HASH } from '../domain/publicContent.ts';
import { Modal } from './shared.tsx';
import { Icon } from './Icon.tsx';
import { offerTerms } from '../domain/publicOffer.ts';
import '../campaign-promotion.css';
import '../public-campaign.css';

type ActionProps = {preview?:boolean; busy?:boolean; onAction?:(action:'explore'|'visit')=>void};

function CampaignActions({preview,busy,onAction}:ActionProps){
  const t=usePublicText();
  return <div className="cp-actions">
    <button className={preview?'lp-button':'lp-button lp-button-light'} type="button" disabled={preview||busy} onClick={()=>onAction?.('explore')}>{t("Explore This Venture")}</button>
    <button className="lp-button lp-button-outline" type="button" disabled={preview||busy} onClick={()=>onAction?.('visit')}><Icon name="calendar"/>{t("Book a Site Visit")}</button>
  </div>;
}

export function PromotionCreative({promotion:p,preview=false,onAction,busy=false}:ActionProps & {promotion:PublicPromotion}){
  const t=usePublicText();
  const terms=offerTerms(preview?{...p,simulated:false}:p);
  const m=p.membership, v=p.venture;
  const label=m
    ? <p className="lp-eyebrow"><TranslatedContent source={p.eyebrow} field="eyebrow" translations={p.translations}/></p>
    : <div className="cp-kicker">
        <span className="lp-eyebrow">{t(preview?p.eyebrow:terms.available?'Featured offer':'Offer information')}</span>
        {preview&&<span className="cp-badge">{t("Staff preview")}</span>}
      </div>;
  const heading=<>
    <h2 id={preview?undefined:'cp-title'} tabIndex={preview?undefined:-1}><TranslatedContent source={p.headline} field="headline" translations={p.translations}/></h2>
    <p className={preview?(m?'membership-intro':'cp-message'):'cp-intro'}><TranslatedContent source={p.message} field="message" translations={p.translations}/></p>
  </>;
  const image=m?<figure>
    <img src={m.image} alt={t('Palm Springs resort concept · Project illustration')} width={2000} height={1117}/>
    <figcaption className={preview?undefined:'lp-small'}>{t('Project illustration')}</figcaption>
  </figure>:v.image&&<img src={v.image} alt={t("Land Power plotted-development photograph")} width={800} height={600}/>;
  const facts=<>
    <p className="lp-eyebrow">{t("FEATURED VENTURE")}</p>
    <h3>{v.name}</h3>
    {v.location&&<p className={preview&&m?'membership-location':'cp-location'}>{(!preview||!m)&&<Icon name="pin"/>}{v.location}</p>}
    <p>{m?<TranslatedContent source={m.positioning} field="positioning" translations={p.translations}/>:t(v.category)}</p>
  </>;
  const credit=m&&<p className={preview?'membership-attribution':'lp-small cp-credit'}><TranslatedContent source={m.attribution} field="attribution" translations={p.translations}/></p>;
  const actions=<CampaignActions preview={preview} busy={busy} onAction={onAction}/>;
  const body=p.kind==='membership'?<>
    <MembershipBenefits promotion={p} popup={!preview}/>
    {actions}
    <MembershipDetails promotion={p} popup={!preview}/>
    {preview&&<p>{t('Staff preview')}</p>}
  </>:<>
    <div className={preview?'cp-offer'+(!terms.available?' cp-offer-unavailable':''):'cp-card cp-property'}>
      {terms.available?<>
        <PromotionDiscount value={terms.percentage??''} popup={!preview}/>
        <div><b>{t('the plot base price')}</b><span>{t("On selected eligible plots")}</span></div>
      </>:<div><b>{t("Online offer unavailable")}</b><span>{t("Explore the venture or request a visit.")}</span></div>}
    </div>
    <p className={preview?'cp-essential':'lp-small'}>{t(terms.essential)}</p>
    {actions}
    {preview&&<p className="cp-disclosure">{t("Preview only · Actions are inactive · No visitor dismissal is recorded.")}</p>}
    <details className="cp-details">
      <summary>{t("View offer details")}{!preview&&<Icon name="chevron"/>}</summary>
      <p>{terms.available?t('Save {discount}% on the base price of selected eligible plots. Premiums and other charges are excluded. Eligibility and the final amount are confirmed during booking.',{discount:terms.percentage??''}):t(terms.detail)}</p>
      {terms.available&&p.details&&<p><TranslatedContent source={p.details} field="details" translations={p.translations}/></p>}
      <p>{t(terms.request)}</p>
    </details>
  </>;

  // Keep the embedded staff previews in their existing containers.
  if(preview)return m?<div className="membership-layout">
    <aside className="membership-venture">{image}{facts}{credit}</aside>
    <section className="membership-content">{label}{heading}{body}</section>
  </div>:<div className="cp-layout">
    <aside className="cp-venture">{image}<div className="cp-venture-copy">{facts}</div></aside>
    <section className="cp-content">{label}{heading}{body}</section>
  </div>;

  return <div className="cp-public">
    <div className="cp-heading">{label}</div>
    <header className="cp-title-block">{heading}</header>
    <aside className="cp-project">{image}<div className="cp-facts">{facts}</div>{credit}</aside>
    <div className="cp-body">{body}</div>
  </div>;
}

export function CampaignPromotion({hash,blocked,onVisit}:{hash:string;blocked:boolean;onVisit:(venture:PromotionVenture,campaignId?:string)=>void}){
  const t=usePublicText();
  const [view,setView]=useState<PromotionResponse|null>(null),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  const sequence=useRef(0),flight=useRef(false),current=useRef(view);current.current=view;
  const dismissed=useRef(false);
  const home=isPromotionHome(hash,location.pathname,import.meta.env.BASE_URL);
  useEffect(()=>{
    let live=true,interacted=false;const guard=sequence;
    ++sequence.current;
    setView(null);setNotice('');setBusy(false);flight.current=false;
    if(blocked&&home)promotionSession.skip();
    if(!home||blocked||promotionSession.used())return;
    const interact=()=>{interacted=true;};
    document.addEventListener('pointerdown',interact,{once:true});document.addEventListener('keydown',interact,{once:true});
    const load=()=>{
      const ticket=++sequence.current;
      void api<PromotionResponse>('/campaign-promotion').then(data=>{
        if(!live||ticket!==sequence.current||interacted||!isPromotionHome(location.hash,location.pathname,import.meta.env.BASE_URL)||document.querySelector('dialog[open]')||!data.promotion)return;
        if(promotionSession.claim(data.promotion.id,data.promotion.revision)){
          dismissed.current=false;
          setView(data);
        }
      }).catch(()=>{/* Optional advertising never blocks the homepage. */});
    };
    void load();
    let channel:BroadcastChannel|undefined;try{channel=new BroadcastChannel('land-power-public-campaign');channel.onmessage=()=>{if(!interacted&&!current.current)load();};}catch{/* Entry refresh remains available. */}
    return()=>{live=false;++guard.current;channel?.close();document.removeEventListener('pointerdown',interact);document.removeEventListener('keydown',interact);};
  },[home,hash,blocked]);
  const id=view?.promotion?.id;
  useEffect(()=>{
    if(!id)return;
    let alive=true;
    const refresh=()=>{
      if(document.visibilityState==='hidden')return;
      const ticket=++sequence.current;
      void api<PromotionResponse>('/campaign-promotion?id='+encodeURIComponent(id)).then(data=>{
        if(!alive||ticket!==sequence.current)return;
        if(JSON.stringify([data.promotion,data.venture])!==JSON.stringify([current.current?.promotion,current.current?.venture])){setView(data);setNotice(data.promotion?'This offer has changed. Review its current details.':'This offer is no longer available. You can still explore the venture or request a visit.');}
      }).catch(()=>{if(alive&&ticket===sequence.current){setView(v=>v?{...v,promotion:null}:v);setNotice('We could not confirm the current offer. Ordinary venture browsing and visit requests remain available.');}});
    };
    const timer=window.setInterval(refresh,30000);
    window.addEventListener('focus',refresh);window.addEventListener('online',refresh);document.addEventListener('visibilitychange',refresh);
    let channel:BroadcastChannel|undefined;try{channel=new BroadcastChannel('land-power-public-campaign');channel.onmessage=refresh;}catch{/* Resume/entry/action checks remain available. */}
    return()=>{alive=false;window.clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener('online',refresh);document.removeEventListener('visibilitychange',refresh);channel?.close();};
  },[id]);
  const visible=home&&!blocked&&view!==null;
  useEffect(()=>{if(!visible)return;const prior=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=prior;};},[visible]);
  function close(){++sequence.current;dismissed.current=true;setView(null);}
  async function action(kind:'explore'|'visit'){
    if(flight.current||!view?.venture)return;
    flight.current=true;setBusy(true);const ticket=++sequence.current;
    try{
      const latest=view.promotion?await api<PromotionResponse>('/campaign-promotion?id='+encodeURIComponent(view.promotion.id)):view;
      if(ticket!==sequence.current||(!isPromotionHome(location.hash)&&location.hash!==REVIEWS_HASH))return;
      if(view.promotion&&JSON.stringify([latest.promotion,latest.venture])!==JSON.stringify([view.promotion,view.venture])){setView(latest);setNotice(latest.promotion?'This offer changed. Review the current details before continuing.':'This offer is no longer available. Continue with an ordinary venture visit or browsing.');return;}
      if(!latest.venture){setNotice('This venture is unavailable. Please explore the current projects.');return;}
      setView(null);
      // One React commit unmounts this dialog before mounting the shared visit dialog.
      if(kind==='visit')onVisit(latest.venture,latest.promotion?.id);
      else {if(latest.promotion)rememberPromotionOrigin(latest.venture.id,latest.promotion.id);location.hash=latest.venture.href+(latest.promotion?'?'+new URLSearchParams({venture:latest.venture.id,campaign:latest.promotion.id}):'');}
    }catch{if(ticket===sequence.current){setView(v=>v?{...v,promotion:null}:v);setNotice('We could not confirm the offer. Continue with ordinary venture browsing or a visit request.');}}
    finally{flight.current=false;setBusy(false);}
  }
  if(!visible)return null;
  return <Modal type="lp-campaign" labelId="cp-title" trapFocus focusLabel onClose={close}
    fallbackFocus={()=>dismissed.current&&isPromotionHome(location.hash)?document.getElementById('lp-headline'):null}><div className="cp-close-bar"><button className="cp-close" aria-label={t("Close campaign promotion")} onClick={close}><Icon name="close"/></button></div>{notice&&<p className="cp-notice" role="status">{t(notice)}</p>}{view.promotion?<PromotionCreative promotion={view.promotion} onAction={kind=>void action(kind)} busy={busy}/>:<section className="cp-unavailable"><p className="lp-eyebrow">{t("CURRENT OFFER")}</p><h2 id="cp-title" tabIndex={-1}>{t("Offer unavailable")}</h2>{view.venture&&<><p>{view.venture.name}</p><CampaignActions busy={busy} onAction={kind=>void action(kind)}/></>}</section>}</Modal>;
}
