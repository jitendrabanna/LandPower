import type { DemoCatalog } from '../domain/types.ts';

export const RIVER_OAKS_RATE_PAISE = 6_500_00;
export const RIVER_OAKS_RATE_REVISION = 'river-oaks-6500-v1' as const;

/** Client-requested catalogue correction. Accepted purchases are never passed here.
 * The marker prevents later individual staff edits from being overwritten on load. */
export function upgradeRiverOaksRate(catalog: DemoCatalog): DemoCatalog {
  if (catalog.rateRevision === RIVER_OAKS_RATE_REVISION) return catalog;
  return {
    ...catalog, rateRevision: RIVER_OAKS_RATE_REVISION,
    ventures: catalog.ventures.map(v => v.id === 'grove' && v.rate !== RIVER_OAKS_RATE_PAISE
      ? {...v, rate:RIVER_OAKS_RATE_PAISE, revision:(v.revision ?? 0)+1} : v),
    plots: catalog.plots.map(p => {
      const rate = p.ventureId === 'grove' ? RIVER_OAKS_RATE_PAISE : p.rate;
      const mortgage = p.restrictionReason === 'Mortgage' && p.bankAvailability === undefined;
      return rate !== p.rate || mortgage
        ? {...p, rate, ...(mortgage ? {bankAvailability:'Not released' as const} : {}), revision:(p.revision ?? 0)+1} : p;
    }),
  };
}
