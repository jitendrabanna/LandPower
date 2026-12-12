import type { Campaign, DemoState } from './types.ts';
import { allocated, campaignsIn, offerForPlot } from './offers.ts';
import { statusFor } from './inventory.ts';
import { priceFor } from './pricing.ts';
import { readCampaign } from '../persistence/marketingStorage.ts';
import { readPresentation } from './campaignPresentation.ts';
import { RIVER_ROUTE } from './gallery.ts';
import {ventureRoute} from './ventureRoutes.ts';
import {resolveWebsitePublic} from './websiteReads.ts';
import type {MembershipContent} from './membershipCampaign.ts';
import { publicVentureLocation } from './publicOffer.ts';
import {currentTranslations,translationSource} from './contentTranslations.ts';
import type {CampaignFields} from './types.ts';

export interface PromotionVenture {id:string;name:string;location:string|null;category:string;href:string;image:string|null}
export interface PromotionBase {
  translations?:import('./contentTranslations.ts').PublicTranslations;
  id:string; revision:number; venture:PromotionVenture;
  eyebrow:string; headline:string; message:string; details:string;
  simulated:boolean;
}
export interface PropertyPromotion extends PromotionBase {kind?:'property';membership?:never;discount:{kind:'percentage';basisPoints:number;basis:'plot base price'};applicability:'On selected plots only'}
export interface MembershipPromotion extends PromotionBase {kind:'membership';membership:MembershipContent;discount?:never;applicability?:never}
export type PublicPromotion=PropertyPromotion|MembershipPromotion;
export interface PromotionResponse {promotion:PublicPromotion|null;venture:PromotionVenture|null;status?:'Draft'|'Active'|'Paused'|'Ended'|'missing'}
export function campaignTranslationSource(c:CampaignFields){const p=readPresentation(c.presentation);return translationSource({...(c.kind==='membership'?{kind:c.kind,membership:c.membership}:{}),eyebrow:p.eyebrow||'FEATURED OFFER',headline:p.headline||c.title,message:c.message,details:p.details,ventureId:c.ventureId,targetPlotIds:[...c.targetPlotIds].sort(),discountBasisPoints:c.discountBasisPoints});}

/** Only ventures with an existing public overview are advertised. No invented route or photograph. */
export function promotionVenture(state:DemoState,id:unknown):PromotionVenture|null {
  const v=state.catalog.ventures.find(v=>v.id===id);
  if(!v)return null;
  if(v.id==='palm-springs')return {id:v.id,name:v.name,location:'Bhogapuram',category:'Resort-style residential plots',href:ventureRoute(v.id),image:'/assets/palm-springs-resort.webp'};
  if(v.id!=='grove')return null;
  return {id:v.id,name:v.name,location:publicVentureLocation(v.id),category:'Open plots',href:RIVER_ROUTE,image:'/assets/land-power/plots-800.webp'};
}
export function promotionCopy(state:DemoState,c:Campaign):PublicPromotion|null {
  const venture=promotionVenture(state,c.ventureId);if(!venture)return null;
  const p=readPresentation(c.presentation);
  const translations=currentTranslations(p.translations,campaignTranslationSource(c));
  if(c.kind==='membership'&&c.membership)return {kind:'membership',id:c.id,revision:c.revision,venture:{...venture,image:c.membership.image,category:c.membership.positioning},eyebrow:p.eyebrow||'Membership benefits',headline:p.headline||c.title,message:c.message,details:p.details,membership:structuredClone(c.membership),...(translations?{translations}:{}),simulated:false};
  return {id:c.id,revision:c.revision,venture,eyebrow:p.eyebrow||'FEATURED OFFER',headline:p.headline||c.title,message:c.message,details:p.details,...(translations?{translations}:{}),discount:{kind:'percentage',basisPoints:c.discountBasisPoints!,basis:'plot base price'},applicability:'On selected plots only',simulated:true};
}
/** Existing campaigns have no schedule/fixed-amount model. Unsupported evidence fails closed;
 * never silently treat an imported deadline or fixed amount as an undated percentage offer. */
export function eligiblePromotion(state:DemoState,c:Campaign):PublicPromotion|null {
  try {
    const raw=c as unknown as Record<string,unknown>;
    if(['startsAt','endsAt','startDate','endDate','validFrom','validUntil','discountType','discountAmount'].some(k=>raw[k]!==undefined))return null;
    readCampaign(c);
    if(c.status!=='Active'||!promotionVenture(state,c.ventureId))return null;
    if(c.kind==='membership'){const page=resolveWebsitePublic(state,{familyId:'venture:'+c.ventureId,kind:'venture',ventureId:c.ventureId!});return page.status==='PUBLISHED'?promotionCopy(state,c):null;}
    if(!c.targetPlotIds.every(id=>state.catalog.plots.some(p=>p.id===id&&p.ventureId===c.ventureId)))return null;
    const available=c.targetPlotIds.some(id=>{
      const plot=state.catalog.plots.find(p=>p.id===id)!;
      if(statusFor(plot,state)!=='Available'||allocated(plot,state.purchases))return false;
      const offer=offerForPlot(plot,state.catalog,state.purchases);
      return offer.campaignId===c.id&&priceFor(plot,offer).total>0;
    });
    return available?promotionCopy(state,c):null;
  }catch{return null;}
}
export function selectPromotion(state:DemoState,id?:string):PromotionResponse {
  const campaigns=campaignsIn(state.catalog);
  if(id){const c=campaigns.find(c=>c.id===id);return {promotion:c?eligiblePromotion(state,c):null,venture:c?promotionVenture(state,c.ventureId):null,status:c?.status??'missing'};}
  const candidates=campaigns.flatMap(c=>{const promotion=eligiblePromotion(state,c);return promotion?[{promotion,priority:readPresentation(c.presentation).priority}]:[];});
  candidates.sort((a,b)=>b.priority-a.priority||(a.promotion.id<b.promotion.id?-1:a.promotion.id>b.promotion.id?1:0));
  const promotion=candidates[0]?.promotion??null;return {promotion,venture:promotion?.venture??null};
}
