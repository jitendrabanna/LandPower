import {MembershipBand} from './MembershipPromotion.tsx';
import {TranslatedContent} from './TranslatedContent.tsx';
import { usePublicText } from './usePublicText.ts';
import { currentOffer, offerTerms, PUBLIC_OFFER_COPY } from '../domain/publicOffer.ts';
import type {WebsiteBrowse as BrowseSnapshot} from '../domain/websiteViews.ts';

export function CurrentOffer({data,campaignId,plotId,pending,error,onRetry,onVisit}:{data:BrowseSnapshot|null;campaignId:string;plotId:string;pending:boolean;error:string;onRetry:()=>void;onVisit:()=>void}) {
  const t=usePublicText();
  if(error)return <aside className="offer-band offer-state" role="alert"><h3>{t("Offer information unavailable")}</h3><p>{t("We could not load current offers and availability.")}</p><button className="lp-button" onClick={onRetry}>{t("Retry current information")}</button></aside>;
  if(pending)return <aside className="offer-band offer-state" role="status">{t("Checking current offers and availability…")}</aside>;
  if(!data)return null;
  const view=currentOffer(data,campaignId,plotId),p=view.promotion,terms=p?offerTerms({...p,simulated:!view.publicPricing||p.simulated}):null;
  const linked=view.linked==='ended'?'The linked offer has ended.':view.linked==='paused'?'The linked offer is not currently available.':view.linked?'We could not confirm the linked offer for this venture.':null;
  if(p?.kind==='membership')return <><MembershipBand promotion={p}/>{linked&&<p className="pb-note">{t(linked)}</p>}</>;
  return <>{p&&terms?<aside className="offer-band" aria-label={t(terms.available?'Current offer':'Offer information')}>
    <div className="offer-summary"><div><p className="lp-eyebrow">{t(terms.available?'Current offer':'Offer information')}</p><h3><TranslatedContent source={p.headline} field="headline" translations={p.translations}/></h3><p>{t(terms.available?'On selected eligible plots':'Ask our team for current terms.')}</p></div>
      <div className="offer-benefit">{terms.available?<><strong>{t('{discount}% OFF',{discount:terms.percentage??''})}</strong><span>{t("the plot base price")}</span></>:<strong>{t("Online offer unavailable")}</strong>}</div>
      <details className="offer-details"><summary>{t("View offer details")}</summary><div><p>{terms.available?t('Save {discount}% on the base price of selected eligible plots. Premiums and other charges are excluded. Eligibility and the final amount are confirmed during booking.',{discount:terms.percentage??''}):t(terms.detail)}</p>{terms.available&&p.details&&<p><TranslatedContent source={p.details} field="details" translations={p.translations}/></p>}<p>{t(terms.request)}</p></div></details>
    </div>
    <p className="offer-essential">{t(terms.essential)}</p>
    {view.ineligible&&<p className="offer-selection" role="status">{t("This offer does not apply to the selected plot. Its price and availability are unchanged.")}</p>}
  </aside>:view.empty?<aside className="offer-band offer-state"><h3>{t("No eligible plots currently available")}</h3><p>{t("No plot can currently use this offer. Ask our team about other options.")}</p><button className="lp-button" onClick={onVisit}>{t("Book a Site Visit")}</button></aside>:view.unavailable?<aside className="offer-band offer-state"><h3>{t("Offer information unavailable")}</h3><p>{t(PUBLIC_OFFER_COPY.unavailable)}</p><button className="lp-button" onClick={onVisit}>{t("Book a Site Visit")}</button></aside>:null}
    {linked&&<p className="pb-note">{t(linked)} {t("You can still explore the layout or request current terms.")}</p>}
  </>;
}
