import type { Campaign, DemoCatalog, Purchase, SampleOffer } from '../domain/types.ts';
import { allocated } from '../domain/offers.ts';

/** Deterministic conversion only. Legacy arrays remain historical source references. */
export function upgradeMarketing(catalog:DemoCatalog,purchases:Purchase[]=[]):DemoCatalog {
  if(catalog.marketing)return catalog;
  const campaigns:Campaign[]=[],protectedOffers:Record<string,SampleOffer>={};
  for(const venture of catalog.ventures){
    const legacy=catalog.campaigns.filter(c=>c.ventureIds.includes(venture.id));
    if(legacy.length!==1)throw new Error('The saved sample campaign coverage cannot be mapped. Existing data has been retained.');
    const source=legacy[0],offer=catalog.offers.find(o=>o.id===source.offerId);
    if(!offer||offer.discountBasisPoints<=0||offer.discountBasisPoints>=10000)throw new Error('The saved sample discount cannot be mapped. Existing data has been retained.');
    const plots=catalog.plots.filter(p=>p.ventureId===venture.id);
    for(const p of plots)if(allocated(p,purchases))protectedOffers[p.id]=structuredClone(purchases.find(b=>b.plot.id===p.id)?.offer??offer);
    campaigns.push({id:`converted-${source.id}-${venture.id}`,revision:0,title:source.name,message:source.headline,ventureId:venture.id,
      targetPlotIds:plots.filter(p=>!allocated(p,purchases)).map(p=>p.id),discountBasisPoints:offer.discountBasisPoints,status:'Active',
      createdAt:'2026-11-22T00:00:00.000Z',updatedAt:'2026-11-22T00:00:00.000Z',legacyOfferId:offer.id});
  }
  return {...catalog,marketing:{version:1,campaigns,protectedOffers}};
}
