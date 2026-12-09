import { useEffect, useRef, useState } from 'react';
import { api } from '../portal/api.ts';
import type { PromotionResponse, PublicPromotion, PromotionVenture } from '../domain/campaignPromotion.ts';
import { isPromotionHome, promotionSession, rememberPromotionOrigin } from '../domain/promotionSession.ts';
import { Modal } from './shared.tsx';
import { Icon } from './Icon.tsx';
import '../campaign-promotion.css';

export function PromotionCreative({promotion,preview=false,onAction,busy=false}:{promotion:PublicPromotion;preview?:boolean;onAction?:(action:'explore'|'visit')=>void;busy?:boolean}){
  const p=promotion;
  return <div className="cp-layout">
    <aside className="cp-venture">{p.venture.image&&<img src={p.venture.image} alt={p.venture.name+' site photograph'} width={800} height={600}/>}<div className="cp-venture-copy"><p className="lp-eyebrow">FEATURED VENTURE</p><h3>{p.venture.name}</h3><p className="cp-location"><Icon name="pin"/>{p.venture.location}</p><p>{p.venture.category}</p></div></aside>
    <section className="cp-content"><div className="cp-decoration" aria-hidden="true">✧</div><div className="cp-kicker"><span className="lp-eyebrow">{p.eyebrow}</span><span className="cp-badge">{preview?'Staff preview':'Demo offer'}</span></div><h2 id={preview?undefined:'cp-title'}>{p.headline}</h2><p className="cp-message">{p.message}</p>
      <div className="cp-offer"><strong>{p.discount.basisPoints/100}<span>%</span><small> OFF</small></strong><div><b>the {p.discount.basis}</b><span>{p.applicability}</span></div></div>
      <div className="cp-actions"><button className="lp-button" type="button" disabled={preview||busy} onClick={()=>onAction?.('explore')}>Explore This Venture <span aria-hidden="true">→</span></button><button className="lp-button lp-button-outline" type="button" disabled={preview||busy} onClick={()=>onAction?.('visit')}><Icon name="calendar"/>Book a Site Visit</button></div>
      {preview&&<p className="cp-disclosure">Preview only · Actions are inactive · No visitor dismissal is recorded.</p>}
      <details className="cp-details"><summary>View offer details</summary><p>{p.details||p.message}</p><p>{p.discount.basisPoints/100}% off the plot base amount only, on selected currently available plots. Premiums and other charges are not discounted by this campaign. Current plot eligibility and price are checked again in the normal booking flow.</p><p>No date window is configured. Availability follows the campaign’s current Active status and eligible targets. A site-visit request records its source, not discount entitlement.</p></details><p className="cp-disclosure">Demo offer. Prices are simulated.</p>
    </section>
  </div>;
}

export function CampaignPromotion({hash,blocked,onVisit}:{hash:string;blocked:boolean;onVisit:(venture:PromotionVenture,campaignId?:string)=>void}){
  const [view,setView]=useState<PromotionResponse|null>(null),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  const sequence=useRef(0),flight=useRef(false),current=useRef(view);current.current=view;
  const home=isPromotionHome(hash,location.pathname,import.meta.env.BASE_URL);
  useEffect(()=>{
    let live=true,interacted=false;const guard=sequence;
    const ticket=++sequence.current;
    setView(null);setNotice('');setBusy(false);flight.current=false;
    if(blocked&&home)promotionSession.skip();
    if(!home||blocked||promotionSession.used())return;
    const interact=()=>{interacted=true;promotionSession.skip();};
    document.addEventListener('pointerdown',interact,{once:true});document.addEventListener('keydown',interact,{once:true});
    void api<PromotionResponse>('/campaign-promotion').then(data=>{
      if(!live||ticket!==sequence.current||interacted||!isPromotionHome(location.hash,location.pathname,import.meta.env.BASE_URL)||document.querySelector('dialog[open]')||!data.promotion)return;
      if(promotionSession.claim(data.promotion.id,data.promotion.revision))setView(data);
    }).catch(()=>{/* Optional advertising never blocks the homepage. */});
    return()=>{live=false;++guard.current;document.removeEventListener('pointerdown',interact);document.removeEventListener('keydown',interact);};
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
        if(JSON.stringify(data)!==JSON.stringify(current.current)){setView(data);setNotice(data.promotion?'This offer has changed. Review its current details.':'This offer is no longer available. You can still explore the venture or request a visit.');}
      }).catch(()=>{if(alive&&ticket===sequence.current){setView(v=>v?{...v,promotion:null}:v);setNotice('We could not confirm the current offer. Ordinary venture browsing and visit requests remain available.');}});
    };
    window.addEventListener('focus',refresh);window.addEventListener('online',refresh);document.addEventListener('visibilitychange',refresh);
    let channel:BroadcastChannel|undefined;try{channel=new BroadcastChannel('land-power-public-campaign');channel.onmessage=refresh;}catch{/* Resume/entry/action checks remain available. */}
    return()=>{alive=false;window.removeEventListener('focus',refresh);window.removeEventListener('online',refresh);document.removeEventListener('visibilitychange',refresh);channel?.close();};
  },[id]);
  const visible=home&&!blocked&&view!==null;
  useEffect(()=>{if(notice&&!document.activeElement?.closest('dialog'))document.querySelector<HTMLButtonElement>('.cp-close')?.focus();},[notice]);
  useEffect(()=>{if(!visible)return;const prior=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=prior;};},[visible]);
  function close(){++sequence.current;setView(null);requestAnimationFrame(()=>document.querySelector<HTMLElement>('.lp-brand')?.focus({preventScroll:true}));}
  async function action(kind:'explore'|'visit'){
    if(flight.current||!view?.venture)return;
    flight.current=true;setBusy(true);const ticket=++sequence.current;
    try{
      const latest=view.promotion?await api<PromotionResponse>('/campaign-promotion?id='+encodeURIComponent(view.promotion.id)):view;
      if(ticket!==sequence.current||!isPromotionHome(location.hash))return;
      if(view.promotion&&JSON.stringify(latest)!==JSON.stringify(view)){setView(latest);setNotice(latest.promotion?'This offer changed. Review the current details before continuing.':'This offer is no longer available. Continue with an ordinary venture visit or browsing.');return;}
      if(!latest.venture){setNotice('This venture is unavailable. Please explore the current projects.');return;}
      setView(null);
      // One React commit unmounts this dialog before mounting the shared visit dialog.
      if(kind==='visit')onVisit(latest.venture,latest.promotion?.id);
      else {if(latest.promotion)rememberPromotionOrigin(latest.venture.id,latest.promotion.id);location.hash=latest.venture.href+(latest.promotion?'?'+new URLSearchParams({venture:latest.venture.id,campaign:latest.promotion.id}):'');}
    }catch{if(ticket===sequence.current){setView(v=>v?{...v,promotion:null}:v);setNotice('We could not confirm the offer. Continue with ordinary venture browsing or a visit request.');}}
    finally{flight.current=false;setBusy(false);}
  }
  if(!visible)return null;
  return <Modal type="lp-campaign" labelId="cp-title" trapFocus onClose={close}><div className="cp-close-bar"><button className="cp-close" aria-label="Close campaign promotion" onClick={close}><Icon name="close"/></button></div>{notice&&<p className="cp-notice" role="status">{notice}</p>}{view.promotion?<PromotionCreative promotion={view.promotion} onAction={kind=>void action(kind)} busy={busy}/>:<section className="cp-unavailable"><p className="lp-eyebrow">CURRENT OFFER</p><h2 id="cp-title">Offer unavailable</h2>{view.venture&&<><p>{view.venture.name}</p><div className="cp-actions"><button className="lp-button" onClick={()=>void action('explore')} disabled={busy}>Explore This Venture</button><button className="lp-button lp-button-outline" onClick={()=>void action('visit')} disabled={busy}>Book a Site Visit</button></div></>}</section>}</Modal>;
}
