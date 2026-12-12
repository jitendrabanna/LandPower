import type { DemoCatalog, Plot, Venture } from './types.ts';

export function plotsFor(ventureId: string, catalog: DemoCatalog): Plot[] {
  return catalog.plots.filter(plot => plot.ventureId === ventureId);
}
export function ventureLabel(venture: Venture): string {
  return venture.kind === 'real' ? 'Real venture · Simulated booking' : 'Fictional venture';
}

export function plotNumber(plot: Pick<Plot,'id'|'number'|'sitePlan'>): string {
  return plot.number ?? (plot.sitePlan ? String(plot.sitePlan.number) : plot.id);
}

export function plotNumberFromId(id: string): string {
  return /^RO-\d+$/.test(id) ? String(Number(id.slice(3))) : id;
}
