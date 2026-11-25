import type { DemoState } from '../src/domain/types.ts';
import { currentPrice } from '../src/domain/offers.ts';
import { bookingPlan, planSelection } from '../src/domain/paymentPlans.ts';
/** D01–D04 request fixtures now include the explicitly reviewed D05 default. */
export function reviewedPlan(s:DemoState,id='RO-012',at=new Date().toISOString()){
  const p=s.catalog.plots.find(p=>p.id===id)??s.catalog.plots.find(p=>p.id==='RO-012')!;
  return bookingPlan(planSelection(s,p.ventureId,currentPrice(p,s)),at);
}
