import type { DemoCatalog, Purchase } from '../domain/types.ts';
import { RIVER_SOURCE_RECORDS } from './riverSourceRecords.ts';
import { sourceDimensions } from '../domain/measurements.ts';
import { NO_OFFER, offerForPlot } from '../domain/offers.ts';

export const RIVER_SOURCE_REVISION='river-oaks-source-2026-11-23' as const;
/** One client-requested catalogue refresh. Purchase/receipt snapshots are never rewritten. */
export function upgradeRiverSource(catalog:DemoCatalog,purchases:Purchase[]=[]):DemoCatalog {
  if(catalog.sourceRevision===RIVER_SOURCE_REVISION)return catalog;
  const protectedOffers={...catalog.marketing?.protectedOffers};
  const plots=catalog.plots.map(plot=>{
    if(!plot.sitePlan||plot.ventureId!=='grove')return plot;
    const source=RIVER_SOURCE_RECORDS.find(r=>r.number===plot.sitePlan!.number);
    const revision=(plot.revision??0)+1;
    if(!source)return {...plot,revision,initialStatus:'Restricted' as const,sourceMissing:true as const};
    if(source.status!=='Available'||purchases.some(p=>p.plot.id===plot.id))protectedOffers[plot.id]=offerForPlot(plot,catalog,purchases)??NO_OFFER;
    // The dated website supersedes the old photograph's coloured mortgage markings.
    // Keep explicitly entered bank notes, but do not manufacture a bank release.
    const {restrictionReason:oldRestriction,...rest}=plot;
    void oldRestriction;
    return {...rest,revision,sourceRecord:structuredClone(source),area:source.sudaArea,dimensions:sourceDimensions(source),initialStatus:purchases.some(p=>p.plot.id===plot.id)?'Booked' as const:source.status};
  });
  return {...catalog,sourceRevision:RIVER_SOURCE_REVISION,plots,...(catalog.marketing?{marketing:{...catalog.marketing,protectedOffers}}:{})};
}
