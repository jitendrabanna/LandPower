import { BANKS, VENTURES, plotsFor } from './sampleData.ts';
import { DEMO_CAMPAIGN, SAMPLE_OFFER } from './campaign.ts';
import type { DemoCatalog } from '../domain/types.ts';
import { RIVER_PLAN_REVISION, riverOaksPlots } from './riverOaksPlan.ts';
import { RIVER_OAKS_RATE_REVISION } from './riverOaksRate.ts';
import { upgradeRiverSource } from './riverSourceMigration.ts';
import { upgradeMarketing } from './marketingMigration.ts';

/** Initialisation/reset only. Runtime queries read the persisted catalog. */
export function seedCatalog(): DemoCatalog {
  return upgradeRiverSource(upgradeMarketing(structuredClone({
    ventures: VENTURES, plots: VENTURES.flatMap(v => plotsFor(v.id)),
    campaigns: [DEMO_CAMPAIGN], offers: [SAMPLE_OFFER], banks: [...BANKS], layoutRevision:RIVER_PLAN_REVISION,rateRevision:RIVER_OAKS_RATE_REVISION,
  })));
}

/** D01-R02 adds real plan-numbered inventory without relabelling old A-series
 * bookings. Accepted purchases/attempts remain untouched by this catalog upgrade. */
export function upgradePlanCatalog(catalog: DemoCatalog): DemoCatalog {
  if (catalog.layoutRevision === RIVER_PLAN_REVISION) return catalog;
  const river = catalog.ventures.find(v=>v.id==='grove')!;
  return {...catalog, layoutRevision:RIVER_PLAN_REVISION,
    ventures:catalog.ventures.map(v=>v.id==='grove'?{...v,prefix:'RO',layoutImage:'/assets/river-oaks-phase-ii.png'}:v),
    plots:[...riverOaksPlots(river.rate),...catalog.plots.filter(p=>p.ventureId!=='grove')]};
}
