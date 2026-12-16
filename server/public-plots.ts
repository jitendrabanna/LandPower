import {VENTURE_ROUTES} from '../src/domain/ventureRoutes.ts';
import type { DemoState, Plot, SampleOffer } from '../src/domain/types.ts';
import type { BrowseSnapshot, PlotFact, PublicVenture } from '../src/domain/plotBrowse.ts';
import { statusFor, STATUSES } from '../src/domain/inventory.ts';
import { allocated, campaignsIn, NO_OFFER, offerForPlot } from '../src/domain/offers.ts';
import { priceFor } from '../src/domain/pricing.ts';
import { eligiblePromotion } from '../src/domain/campaignPromotion.ts';
import { readPresentation } from '../src/domain/campaignPresentation.ts';
import { plotNumber } from '../src/domain/catalog.ts';
import { readCampaign } from '../src/persistence/marketingStorage.ts';

/** Explicit public fields. Historical owners, source documents and accepted prices stay private. */
export function publicPlot(p:Plot,status=p.initialStatus):Plot {
  const r=p.sourceRecord;
  return {id:p.id,ventureId:p.ventureId,number:plotNumber(p),area:p.area,dimensions:p.dimensions,facing:p.facing,road:p.road,rate:p.rate,premium:p.premium,initialStatus:status,revision:p.revision,
    ...(p.survey?.corner!==undefined||p.survey?.plotType?{survey:{corner:p.survey.corner,plotType:p.survey.plotType}}:{}),
    ...(p.sitePlan?{sitePlan:{source:p.sitePlan.source,number:p.sitePlan.number,points:p.sitePlan.points.map(v=>[...v]),label:[...p.sitePlan.label],section:p.sitePlan.section}}:{}),
    ...(p.measurementsPending?{measurementsPending:true}:{}),
    ...(p.sourceMissing?{sourceMissing:true}:{}),...(p.restrictionReason?{restrictionReason:p.restrictionReason,bankAvailability:p.bankAvailability}:{}),
    ...(r?{sourceRecord:{number:r.number,status:r.status,sudaArea:r.sudaArea,groundArea:r.groundArea,squareArea:r.squareArea,north:r.north,south:r.south,east:r.east,west:r.west,shape:r.shape?.map(v=>[...v])} as Plot['sourceRecord']}:{}),};
}
import { publicVentureFacts } from '../src/config/venturePublicFacts.ts';
// Explicit release catalogue. Fictional seed ventures remain in staff/history data.
export const PUBLIC_BROWSE_VENTURES:readonly string[]=Object.keys(VENTURE_ROUTES);

export function projectBrowse(s:DemoState,id:string,at=new Date().toISOString()):BrowseSnapshot {
  const source=s.catalog.ventures.find(v=>v.id===id);
  if(!source||!PUBLIC_BROWSE_VENTURES.includes(id)||s.catalog.ventures.filter(v=>v.id===id).length!==1)throw Error('Venture unavailable.');
  const ventures:PublicVenture[]=s.catalog.ventures.filter(v=>PUBLIC_BROWSE_VENTURES.includes(v.id)).map(v=>({id:v.id,name:v.name,location:publicVentureFacts(v.id)?.location??v.location,region:v.region,description:v.description,kind:v.kind,...(v.inventoryMode?{inventoryMode:v.inventoryMode}:{}),publicFacts:publicVentureFacts(v.id),...(v.layoutImage?.startsWith('/assets/')?{layoutImage:v.layoutImage}:{})}));
  const raw=s.catalog.plots.filter(p=>p.ventureId===id);
  if(new Set(raw.map(p=>p.id)).size!==raw.length)throw Error('Conflicting plot identities.');
  const scope={...s,purchases:s.purchases.filter(p=>p.ventureId===id&&p.plot.ventureId===id)};
  const facts:Record<string,PlotFact>={},offers:Record<string,SampleOffer>={};
  const campaigns=campaignsIn(s.catalog).slice().sort((a,b)=>{let x=0,y=0;try{x=readPresentation(a.presentation).priority;y=readPresentation(b.presentation).priority;}catch{/* Ineligible records are excluded below. */}return y-x||a.id.localeCompare(b.id);}).flatMap(c=>{const p=c.ventureId===id?eligiblePromotion(s,c):null;return p?[p]:[];});
  const plots=raw.map(p=>{
    let status=STATUSES.includes(statusFor(p,scope))?statusFor(p,scope):'Needs review' as const;
    // Allocation still wins over a contradictory stored Available label.
    if(status==='Available'&&allocated(p,scope.purchases))status='Booked';
    let issue=p.sourceMissing?'Inventory verification pending':status==='Needs review'?'Status needs review':null;
    let price=null;let offer:SampleOffer={...NO_OFFER};
    if(!p.sourceMissing&&!allocated(p,scope.purchases))try{
      const resolved=offerForPlot(p,s.catalog,scope.purchases);
      // A public quote is current inventory, never another customer's accepted terms.
      if(id==='grove'&&resolved.campaignId&&!campaigns.some(c=>c.id===resolved.campaignId))throw Error('Offer unavailable');
      offer={id:resolved.id,discountBasisPoints:resolved.discountBasisPoints,appliesTo:resolved.appliesTo,...(resolved.campaignId?{campaignId:resolved.campaignId,campaignRevision:resolved.campaignRevision,title:resolved.title,message:resolved.message,scope:resolved.scope}:{})};
      price=priceFor(p,offer);
    }catch{issue='Current price or offer unavailable';}
    const bookable=status==='Available'&&!p.sourceMissing&&!allocated(p,scope.purchases)&&!!price;
    facts[p.id]={status,bookable,price,issue};offers[p.id]=offer;
    return publicPlot(p,status==='Needs review'?'Restricted':status);
  });
  const campaignAvailability=campaignsIn(s.catalog).flatMap<NonNullable<BrowseSnapshot['campaignAvailability']>[number]>(c=>{
    if(c.ventureId!==id||c.status==='Draft'||campaigns.some(p=>p.id===c.id))return [];
    try {
      readCampaign(c);
      if(c.status==='Paused'||c.status==='Ended')return [{id:c.id,reason:c.status==='Ended'?'ended' as const:'paused' as const}];
      const targets=c.targetPlotIds.map(target=>raw.find(p=>p.id===target));
      const empty=targets.length>0&&targets.every(p=>p&&(statusFor(p,scope)!=='Available'||allocated(p,scope.purchases)));
      return [{id:c.id,reason:empty?'no-eligible-plots' as const:'unavailable' as const}];
    }catch{return [{id:c.id,reason:'unavailable' as const}];}
  });
  return {venture:ventures.find(v=>v.id===id)!,ventures,plots,offers,facts,campaigns,campaignAvailability,capturedAt:at,revision:s.revision,sourceDate:id==='grove'?'2026-11-23':null,simulation:true};
}
