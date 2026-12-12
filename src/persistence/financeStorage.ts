import { historicalStaff } from '../domain/staffAccess.ts';
import type { DemoState, Price, Purchase } from '../domain/types.ts';
import type { AcceptedSchedule, BookingPlan, FinanceState, PaymentEvidence, PlanSelection } from '../domain/financeTypes.ts';
import { allocateBalance, bookingPlan, integer, newFinance, planIssues, publicSelection, purchaseSchedule, ROUNDING, scheduleContext } from '../domain/paymentPlans.ts';
import { validRequestId } from '../domain/attempts.ts';

const invalid=():never=>{throw new Error('Saved payment-plan data could not be read. Original data is retained. Restore a supported copy or explicitly Reset Demo.');};
const str=(v:unknown,max=500):v is string=>typeof v==='string'&&v.length<=max;
const canonical=(v:unknown):unknown=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,canonical(x)])):v;
const equal=(a:unknown,b:unknown)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
export function readSelection(value:unknown,price?:Pick<Price,'total'|'booking'|'balance'>):PlanSelection {
  try {
    const v=value as PlanSelection;scheduleContext(v);
    if(price&&JSON.stringify(scheduleContext(v))!==JSON.stringify(scheduleContext(price)))invalid();
    if(!['selected','none','zero','unselected'].includes(v.kind)||(v.kind==='zero')!==(v.balance===0))invalid();
    if(v.kind==='selected'){
      const p=v.plan;if(!p||!str(p.familyId,150)||!str(p.versionId,150)||!integer(p.number)||p.number<1||!str(p.name,100)||!p.name.trim()||!str(p.description)||!Array.isArray(p.rows))invalid();
      const rules=p.rows.map(r=>({id:r.id,name:r.name,basisPoints:r.basisPoints,days:r.days}));
      const amounts=allocateBalance(v.balance,rules);if(!equal(amounts,p.rows))invalid();
    }
    return publicSelection(v);
  }catch{return invalid();}
}
export function readBookingPlan(value:unknown,price?:Pick<Price,'total'|'booking'|'balance'>):BookingPlan {
  try {const v=value as BookingPlan,selection=readSelection(v.selection,price),expected=bookingPlan(selection,v.businessDate+'T12:00:00+05:30');
    if(selection.kind==='unselected'||!equal(expected,v))invalid();return structuredClone(expected);
  }catch{return invalid();}
}
export function readAcceptedSchedule(value:unknown,p:Purchase):AcceptedSchedule {
  try {const a=value as AcceptedSchedule;
    const expected=bookingPlan(readSelection(a.selection,p.price),p.createdAt);
    if(a.bookingId!==p.id||a.customerId!==p.profileId||a.ventureId!==p.ventureId||a.plotId!==p.plot.id||a.paymentId!==p.paymentId||a.confirmedAt!==p.createdAt||a.rounding!==ROUNDING||a.selection.kind==='unselected'||!equal({...expected,bookingId:p.id,customerId:p.profileId,ventureId:p.ventureId,plotId:p.plot.id,paymentId:p.paymentId,confirmedAt:p.createdAt,rounding:ROUNDING},a))invalid();
    return structuredClone(a);
  }catch{return invalid();}
}
export function readFinance(value:unknown,state:Pick<DemoState,'catalog'|'workspace'>):FinanceState {
  if(value===undefined){if(state.workspace.history.some(h=>h.entity==='plan')||state.workspace.context.mode==='finance')invalid();return newFinance(state.catalog.ventures);}
  try {
    const f=value as FinanceState;
    if(!f||f.version!==1||!historicalStaff(f.staff)||![f.families,f.versions,f.defaults,f.operations].every(Array.isArray)||!['success','failure'].includes(f.nextAction))invalid();
    if(new Set(f.families.map(v=>v.id)).size!==f.families.length||new Set(f.versions.map(v=>v.id)).size!==f.versions.length||new Set(f.defaults.map(v=>v.ventureId)).size!==f.defaults.length||new Set(f.operations.map(o=>o.requestId)).size!==f.operations.length)invalid();
    for(const family of f.families){if(!str(family.id,120)||!integer(family.revision)||!f.versions.some(v=>v.familyId===family.id))invalid();const versions=f.versions.filter(v=>v.familyId===family.id);if(versions.filter(v=>v.status==='Draft').length>1||versions.filter(v=>v.status==='Active').length>1||new Set(versions.map(v=>v.number)).size!==versions.length)invalid();}
    for(const v of f.versions){if(!str(v.id,150)||!f.families.some(f=>f.id===v.familyId)||!integer(v.number)||v.number<1||!integer(v.revision)||!['Draft','Active','Retired'].includes(v.status)||!Number.isFinite(Date.parse(v.createdAt))||!Number.isFinite(Date.parse(v.updatedAt))||planIssues(v,v.status!=='Draft').length||v.ventureIds.some(id=>!state.catalog.ventures.some(v=>v.id===id)))invalid();}
    if(state.catalog.ventures.some(v=>v.inventoryMode!=='reference-only'&&!f.defaults.some(d=>d.ventureId===v.id)))invalid();
    for(const d of f.defaults)if(!integer(d.revision)||!state.catalog.ventures.some(v=>v.id===d.ventureId)||(d.familyId!==null&&!f.versions.some(p=>p.familyId===d.familyId&&p.status==='Active'&&p.ventureIds.includes(d.ventureId))))invalid();
    for(const o of f.operations)if(!validRequestId(o.requestId)||!str(o.fingerprint,100000)||!f.families.some(f=>f.id===o.value.familyId)||(o.value.versionId&&!f.versions.some(v=>v.id===o.value.versionId&&v.familyId===o.value.familyId)))invalid();
    for(const h of state.workspace.history.filter(h=>h.entity==='plan'))if(!f.operations.some(o=>o.requestId===h.requestId&&o.value.familyId===h.entityId))invalid();
    return structuredClone(f);
  }catch{return invalid();}
}
export function readPaymentEvidence(value:unknown,state:Pick<DemoState,'purchases'|'attempts'>):PaymentEvidence {
  try {
    const evidence=value as PaymentEvidence;if(!evidence||!Array.isArray(evidence.payments)||!Array.isArray(evidence.allocations)||new Set(evidence.payments.map(p=>p.id)).size!==evidence.payments.length||new Set(evidence.allocations.map(p=>p.id)).size!==evidence.allocations.length)invalid();
    for(const p of evidence.payments)if(!str(p.id,150)||!p.id||!state.purchases.some(b=>b.id===p.bookingId)||state.purchases.some(b=>b.paymentId===p.id))invalid();
    for(const a of evidence.allocations)if(!str(a.id,150)||!a.id||!state.purchases.some(b=>b.id===a.bookingId)||!evidence.payments.some(p=>p.id===a.paymentId&&p.bookingId===a.bookingId))invalid();
    for(const p of state.purchases){if(!state.attempts.some(a=>a.outcome==='success'&&a.purchaseId===p.id))invalid();purchaseSchedule(p,evidence);}
    return structuredClone(evidence);
  }catch{return invalid();}
}
