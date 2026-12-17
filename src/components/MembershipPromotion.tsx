import type {MembershipPromotion as Promotion} from '../domain/campaignPromotion.ts';
import {TranslatedContent} from './TranslatedContent.tsx';
import {usePublicText} from './usePublicText.ts';
import {Icon} from './Icon.tsx';
import '../membership-campaign.css';

type MembershipProps = {promotion:Promotion; popup?:boolean};

export function PromotionDiscount({value,popup}:{value:string; popup:boolean}){
  const t=usePublicText();
  if(!popup)return <strong>{t('{discount}% OFF',{discount:value})}</strong>;
  return <strong className="cp-discount">{value}% <small>{t('OFF')}</small></strong>;
}

export function MembershipBenefits({promotion:p,popup=false}:MembershipProps){
  return <div className={popup?'cp-cards':'membership-benefits'}>
    {p.membership.benefits.map((b,i)=><div className={popup?'cp-card':'membership-benefit'} key={i}>
      <PromotionDiscount value={String(b.percentage)} popup={popup}/>
      <span><TranslatedContent source={b.category} field={'benefit'+i} translations={p.translations}/></span>
    </div>)}
  </div>;
}

export function MembershipDetails({promotion:p,popup=false}:MembershipProps){
  const t=usePublicText(),m=p.membership;
  return <>
    <details className="membership-details">
      <summary>{t('View Membership Benefits')}{popup&&<Icon name="chevron"/>}</summary>
      <p><TranslatedContent source={m.ownership} field="ownership" translations={p.translations}/></p>
      <ul>{m.additionalBenefits.map((b,i)=><li key={i}><TranslatedContent source={b} field={'additional'+i} translations={p.translations}/></li>)}</ul>
    </details>
    <p className={popup?'lp-small':'membership-condition'}><TranslatedContent source={m.condition} field="condition" translations={p.translations}/></p>
    <p className={popup?'lp-small cp-support':'membership-support'}><TranslatedContent source={m.support} field="support" translations={p.translations}/></p>
    <p className={popup?'lp-small cp-disclaimer':'membership-disclaimer'}><TranslatedContent source={m.disclaimer} field="disclaimer" translations={p.translations}/></p>
  </>;
}

export function MembershipBand({promotion:p}:{promotion:Promotion}){
 const t=usePublicText();return <aside className="membership-band" aria-label={t('Membership benefits')}><div className="membership-band-heading"><p className="lp-eyebrow"><TranslatedContent source={p.eyebrow} field="eyebrow" translations={p.translations}/></p><h3><TranslatedContent source={p.headline} field="headline" translations={p.translations}/></h3></div><MembershipBenefits promotion={p}/><MembershipDetails promotion={p}/></aside>;
}
