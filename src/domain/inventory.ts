import { plotsFor } from './catalog.ts';
import { currentPrice } from './offers.ts';
import type { DemoState, Plot, PlotFilters, PlotStatus } from './types.ts';
import { bankAvailabilityFor, hasMortgage } from './mortgage.ts';

export const STATUSES = ['Available', 'Held', 'Booked', 'Sold', 'Registered', 'Restricted'] as const;

export function statusFor(plot: Plot, state: DemoState): PlotStatus {
  if (state.serverView?.allocatedPlotIds.includes(plot.id)||state.purchases.some(p => p.plot.id === plot.id)) return 'Booked';
  if (plot.sourceRecord && plot.sourceRecord.status !== 'Available') return plot.sourceRecord.status;
  if (plot.sourceMissing) return 'Restricted';
  if (!plot.sourceRecord && plot.initialStatus === 'Available' && hasMortgage(plot) && bankAvailabilityFor(plot) !== 'Released') return 'Restricted';
  return plot.initialStatus;
}
export function countsFor(ventureId: string, state: DemoState): Record<PlotStatus, number> {
  return plotsFor(ventureId, state.catalog).reduce((counts, plot) => {
    counts[statusFor(plot, state)]++;
    return counts;
  }, { Available: 0, Held: 0, Booked: 0, Sold: 0, Registered: 0, Restricted: 0 });
}
export function plotStatusLabel(plot: Plot, state: DemoState): string {
  const status = statusFor(plot, state);
  if(plot.sourceMissing&&status!=='Booked')return 'Unverified · Restricted';
  return status === 'Restricted' && hasMortgage(plot) && bankAvailabilityFor(plot) !== 'Released' ? 'Mortgage · Restricted' : status;
}
export const EMPTY_FILTERS: PlotFilters = { status: '', area: '', facing: '', price: '' };
export function matchesFilters(plot: Plot, filters: PlotFilters, state: DemoState): boolean {
  const total = currentPrice(plot,state).total;
  return (!filters.status || statusFor(plot, state) === filters.status)
    && (!filters.area || plot.area === Number(filters.area))
    && (!filters.facing || plot.facing === filters.facing)
    && (!filters.price || (filters.price === 'under' ? total < 35_00_000_00 : filters.price === 'mid' ? total >= 35_00_000_00 && total <= 45_00_000_00 : total > 45_00_000_00));
}
