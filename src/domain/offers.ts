import type { Campaign, DemoCatalog, DemoState, Plot, Purchase, SampleOffer } from './types.ts';
import { priceFor } from './pricing.ts';

export const NO_OFFER: SampleOffer = Object.freeze({id:'no-active-campaign',discountBasisPoints:0,appliesTo:'base'});
export const campaignsIn = (catalog:DemoCatalog):Campaign[] => catalog.marketing?.campaigns ?? [];
export const allocated = (plot:Plot,purchases:Purchase[]):boolean => ['Booked','Sold','Registered'].includes(plot.initialStatus)||!!(plot.sourceRecord&&plot.sourceRecord.status!=='Available')||purchases.some(p=>p.plot.id===plot.id);
export function campaignOffer(c:Campaign):SampleOffer {
  if(c.kind==='membership')return NO_OFFER;
  return {id:c.legacyOfferId??`offer-${c.id}`,discountBasisPoints:c.discountBasisPoints??0,appliesTo:'base',campaignId:c.id,campaignRevision:c.revision,title:c.title,message:c.message,scope:'Offer on selected plots · Base amount only'};
}
/** The ONLY current campaign resolver. Protected records use accepted terms. */
export function offerForPlot(plot:Plot,catalog:DemoCatalog,purchases:Purchase[]=[]):SampleOffer {
  const purchase=purchases.find(p=>p.plot.id===plot.id);
  if(purchase)return purchase.offer;
  if(allocated(plot,purchases)) return catalog.marketing?.protectedOffers[plot.id]??NO_OFFER;
  const matches=campaignsIn(catalog).filter(c=>c.kind!=='membership'&&c.status==='Active'&&c.ventureId===plot.ventureId&&c.targetPlotIds.includes(plot.id));
  if(matches.length>1)throw new Error('Conflicting saved campaign coverage. Existing data has been retained.');
  return matches[0]?campaignOffer(matches[0]):NO_OFFER;
}
export const pricedPlot=(plot:Plot,state:Pick<DemoState,'purchases'>):Plot=>state.purchases.find(p=>p.plot.id===plot.id)?.plot??plot;
export const currentPrice=(plot:Plot,state:Pick<DemoState,'catalog'|'purchases'>)=>priceFor(pricedPlot(plot,state),offerForPlot(plot,state.catalog,state.purchases));
