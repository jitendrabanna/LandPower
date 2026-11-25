import type { DemoState, Plot } from './types.ts';
import { plotNumber } from './catalog.ts';
import { offerForPlot } from './offers.ts';
import { priceFor } from './pricing.ts';
/** Stable material terms the customer actually reviewed; never compare global revisions. */
export function quoteFor(plot: Plot,state: DemoState): string {
  const venture=state.catalog.ventures.find(v=>v.id===plot.ventureId)!;
  const offer=offerForPlot(plot,state.catalog,state.purchases);
  return JSON.stringify([plot.id,plotNumber(plot),plot.ventureId,plot.dimensions,plot.area,plot.facing,plot.road,plot.rate,plot.premium,
    venture.name,venture.location,venture.region,venture.description??'',offer,priceFor(plot,offer)]);
}
