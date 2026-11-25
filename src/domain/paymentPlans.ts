import type { DemoState, Price, Purchase, VentureId } from './types.ts';
import type { AcceptedSchedule, AmountRow, BookingPlan, FinanceState, PaymentEvidence, PlanFields, PlanSelection, PlanVersion, PublicPlan, PurchaseScheduleView, ScheduleContext, ScheduleRowView } from './financeTypes.ts';
import { businessDate, validBusinessDate } from './salesTime.ts';
import { BOOKING_AMOUNT_PAISE } from './pricing.ts';

export const FINANCE={id:'finance-team',name:'Finance Team (Demo)',role:'finance-editor'} as const;
const canonical=(v:unknown):unknown=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,canonical(x)])):v;
export const samePlanTerms=(a:unknown,b:unknown)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
export const PLAN_TIMEZONE='Asia/Kolkata' as const;
export const ROUNDING='largest-remainder-paise-v1' as const;
export const blankPlan=():PlanFields=>({name:'',description:'',ventureIds:[],rows:[]});
export function newFinance(ventures:readonly {id:VentureId}[]):FinanceState {
  const familyId='demo-balance-plan',id='demo-balance-plan-v1',at='2026-11-23T00:00:00.000Z';
  return {version:1,staff:{...FINANCE},families:[{id:familyId,revision:0}],versions:[{id,familyId,number:1,revision:0,status:'Active',createdAt:at,updatedAt:at,name:'Demonstration 50 / 50',description:'Fictional demonstration terms for future demo bookings. Not the venture’s real commercial terms.',ventureIds:ventures.map(v=>v.id),rows:[{id:'demo-day-30',name:'First instalment',basisPoints:5000,days:30},{id:'demo-day-60',name:'Final instalment',basisPoints:5000,days:60}]}],defaults:ventures.map(v=>({ventureId:v.id,familyId,revision:0})),nextAction:'success',operations:[]};
}
export const integer=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function planIssues(fields:PlanFields,complete=false):string[] {
  const errors:string[]=[];
  if(typeof fields.name!=='string'||!fields.name.trim()||fields.name.trim().length>100)errors.push('Enter a plan name of 1–100 characters.');
  if(typeof fields.description!=='string'||fields.description.length>500)errors.push('Description must be text up to 500 characters.');
  if(!Array.isArray(fields.ventureIds)||new Set(fields.ventureIds).size!==fields.ventureIds.length)errors.push('Select unique existing ventures.');
  if(!Array.isArray(fields.rows)||fields.rows.length>12)return [...errors,'Use at most 12 instalments.'];
  if(new Set(fields.rows.map(r=>r.id)).size!==fields.rows.length)errors.push('Instalment identifiers must be unique.');
  for(const r of fields.rows){
    if(!r||typeof r.id!=='string'||!/^[-\w]{1,150}$/.test(r.id)||Object.keys(r).some(k=>!['id','name','basisPoints','days'].includes(k)))errors.push('Invalid instalment row.');
    if(typeof r.name!=='string'||r.name.length>80||(complete&&!r.name.trim()))errors.push('Each instalment needs a name (up to 80 characters).');
    if(r.basisPoints===null?complete:!integer(r.basisPoints)||r.basisPoints<=0||r.basisPoints>10000)errors.push('Enter percentages greater than 0 and at most 100, to two decimal places.');
    if(r.days===null?complete:!integer(r.days)||r.days>365000)errors.push('Enter calendar-day offsets from 0 to 365,000.');
  }
  const supplied=fields.rows.filter(r=>r.days!==null);
  if(supplied.some((r,i)=>i>0&&r.days!<=supplied[i-1].days!))errors.push('Day offsets must strictly increase in saved row order.');
  if(complete){if(!fields.ventureIds.length)errors.push('Select at least one eligible venture.');if(!fields.rows.length)errors.push('Add 1–12 instalments.');if(fields.rows.reduce((sum,r)=>sum+(r.basisPoints??0),0)!==10000)errors.push('Instalment percentages must total exactly 100%.');}
  return [...new Set(errors)];
}
export function scheduleContext(price:Pick<Price,'total'|'booking'|'balance'>):ScheduleContext {
  if(!integer(price.total)||price.total<=0||!integer(price.booking)||price.booking<=0||price.booking!==Math.min(price.total,BOOKING_AMOUNT_PAISE)||!integer(price.balance)||price.balance!==price.total-price.booking)throw new Error('Invalid sale, booking payment or remaining balance.');
  return {total:price.total,booking:price.booking,balance:price.balance};
}
/** Exact largest remainder; no independently rounded rows or hidden adjustment. */
export function allocateBalance(balance:number,rows:PlanFields['rows']):AmountRow[] {
  if(!integer(balance))throw new Error('Remaining balance must be safe integer paise.');
  const errors=planIssues({name:'Calculation',description:'',ventureIds:['grove'],rows},true);
  if(errors.length)throw new Error(errors.join(' '));
  if(balance===0)return [];
  const shares=rows.map((r,index)=>{const value=BigInt(balance)*BigInt(r.basisPoints!);return {index,floor:value/10000n,remainder:value%10000n};});
  const spare=BigInt(balance)-shares.reduce((s,r)=>s+r.floor,0n);
  const order=[...shares].sort((a,b)=>a.remainder===b.remainder?a.index-b.index:a.remainder>b.remainder?-1:1);
  for(let i=0;i<Number(spare);i++)order[i].floor++;
  return shares.map((s,i)=>({id:rows[i].id,name:rows[i].name,basisPoints:rows[i].basisPoints!,days:rows[i].days!,amount:Number(s.floor)}));
}
export function addCalendarDays(date:string,days:number):string {
  if(!validBusinessDate(date)||!integer(days)||days>365000)throw new Error('Invalid calendar date or day offset.');
  const value=new Date(date+'T00:00:00.000Z');value.setUTCDate(value.getUTCDate()+days);
  if(!Number.isFinite(value.getTime()))throw new Error('The due date is not representable.');
  const result=value.toISOString().slice(0,10);if(!validBusinessDate(result))throw new Error('The due date must be within years 0001–9999.');return result;
}
export const activePlans=(s:DemoState,v:VentureId):PlanVersion[]=>s.finance.versions.filter(p=>p.status==='Active'&&p.ventureIds.includes(v));
export const defaultPlan=(s:DemoState,v:VentureId):PlanVersion|undefined=>activePlans(s,v).find(p=>p.familyId===s.finance.defaults.find(d=>d.ventureId===v)?.familyId);
export function planSelection(s:DemoState,v:VentureId,price:Pick<Price,'total'|'booking'|'balance'>,versionId?:string|null):PlanSelection {
  const context=scheduleContext(price);if(!context.balance)return {...context,kind:'zero'};
  const choices=activePlans(s,v);if(!choices.length)return {...context,kind:'none'};
  const selected=versionId===undefined?defaultPlan(s,v):choices.find(p=>p.id===versionId);
  if(!selected)return {...context,kind:'unselected'};
  const plan:PublicPlan={familyId:selected.familyId,versionId:selected.id,number:selected.number,name:selected.name,description:selected.description,rows:allocateBalance(context.balance,selected.rows)};
  return {...context,kind:'selected',plan};
}
export function publicSelection(value:PlanSelection):PlanSelection {
  const context={total:value.total,booking:value.booking,balance:value.balance};
  return value.kind==='selected'?{...context,kind:'selected',plan:{familyId:value.plan.familyId,versionId:value.plan.versionId,number:value.plan.number,name:value.plan.name,description:value.plan.description,rows:value.plan.rows.map(r=>({id:r.id,name:r.name,basisPoints:r.basisPoints,days:r.days,amount:r.amount}))}}:{...context,kind:value.kind};
}
export const selectionKey=(value:PlanSelection):string=>JSON.stringify(publicSelection(value));
export function selectionIssue(s:DemoState,v:VentureId,price:Pick<Price,'total'|'booking'|'balance'>,reviewed?:PlanSelection):string|null {
  if(!reviewed)return 'Payment plan terms have not been reviewed. Refresh current terms.';
  if(reviewed.kind==='unselected')return 'Choose a payment plan and review its terms.';
  if(reviewed.kind==='selected'&&!activePlans(s,v).some(p=>p.id===reviewed.plan.versionId))return 'The selected plan is retired or no longer eligible. Choose and review current terms.';
  const current=planSelection(s,v,price,reviewed.kind==='selected'?reviewed.plan.versionId:null);
  if(selectionKey(reviewed)!==selectionKey(current))return 'Payment plan or remaining-balance terms changed. Refresh and explicitly review the current choice.';
  return null;
}
export function bookingPlan(selection:PlanSelection,at=new Date().toISOString()):BookingPlan {
  const date=businessDate(at);if(!validBusinessDate(date))throw new Error('Invalid IST booking date.');
  return {selection:publicSelection(selection),businessDate:date,timezone:PLAN_TIMEZONE,dueDates:selection.kind==='selected'?selection.plan.rows.map(r=>addCalendarDays(date,r.days)):[]};
}
export function bookingPlanIssue(s:DemoState,v:VentureId,price:Price,reviewed:BookingPlan|undefined,at:string):string|null {
  const issue=selectionIssue(s,v,price,reviewed?.selection);if(issue)return issue;
  return !samePlanTerms(reviewed,bookingPlan(reviewed!.selection,at))?'The IST booking date or displayed due dates changed. Review the refreshed schedule and confirm again.':null;
}
export function acceptSchedule(p:Purchase,reviewed:BookingPlan):AcceptedSchedule {
  return {...structuredClone(reviewed),bookingId:p.id,customerId:p.profileId,ventureId:p.ventureId,plotId:p.plot.id,paymentId:p.paymentId,confirmedAt:p.createdAt,rounding:ROUNDING};
}
/** Evidence is validated, never capped or manufactured. Booking deposit cannot be allocated. */
export function purchaseSchedule(p:Purchase,evidence:PaymentEvidence={payments:[],allocations:[]},at=new Date().toISOString(),activityDates:'required'|'coverage'='required'):PurchaseScheduleView {
  const context=scheduleContext(p.price),accepted=p.schedule??null;
  let paid=BigInt(context.booking);const rowPaid=new Map<string,bigint>();
  const payments=evidence.payments.filter(v=>v.bookingId===p.id),allocations=evidence.allocations.filter(v=>v.bookingId===p.id);
  if(new Set(payments.map(v=>v.id)).size!==payments.length||new Set(allocations.map(v=>v.id)).size!==allocations.length)throw new Error('Duplicate payment evidence.');
  for(const payment of payments){if(payment.id===p.paymentId||payment.customerId!==p.profileId||payment.status!=='success'||!integer(payment.amount)||payment.amount<=0||activityDates==='required'&&!Number.isFinite(Date.parse(payment.recordedAt)))throw new Error('Invalid successful-payment evidence.');paid+=BigInt(payment.amount);}
  for(const a of allocations){const payment=payments.find(v=>v.id===a.paymentId),row=accepted?.selection.kind==='selected'?accepted.selection.plan.rows.find(r=>r.id===a.rowId):undefined;if(!payment||!row||!integer(a.amount)||a.amount<=0)throw new Error('Invalid instalment allocation relationship.');rowPaid.set(a.rowId,(rowPaid.get(a.rowId)??0n)+BigInt(a.amount));}
  for(const payment of payments)if(allocations.filter(a=>a.paymentId===payment.id).reduce((sum,a)=>sum+BigInt(a.amount),0n)>BigInt(payment.amount))throw new Error('Allocations exceed the recorded payment.');
  if(paid>BigInt(context.total))throw new Error('Recorded payments exceed the accepted sale amount.');
  const today=businessDate(at);
  const rows:ScheduleRowView[]=accepted?.selection.kind==='selected'?accepted.selection.plan.rows.map((r,index)=>{
    const amountPaid=rowPaid.get(r.id)??0n;if(amountPaid>BigInt(r.amount))throw new Error('Allocation exceeds the accepted instalment.');
    const outstanding=r.amount-Number(amountPaid),dueDate=accepted.dueDates[index];
    return {...r,dueDate,paid:Number(amountPaid),outstanding,paymentStatus:r.amount===0?'No amount due':!outstanding?'Paid':amountPaid>0n?'Partly paid':'Unpaid',timing:outstanding>0?(dueDate<today?'Overdue':dueDate===today?'Due today':'Upcoming'):null};
  }):[];
  const outstanding=context.total-Number(paid),known=accepted?.selection.kind==='selected'||!outstanding;
  return {bookingId:p.id,accepted,rows,total:context.total,bookingPaid:context.booking,amountPaid:Number(paid),outstanding,currentlyDue:known?rows.filter(r=>r.dueDate<=today).reduce((sum,r)=>sum+r.outstanding,0):null,nextDue:rows.find(r=>r.outstanding>0)??null,label:accepted?.selection.kind==='selected'?accepted.selection.plan.name+' · Version '+accepted.selection.plan.number:!outstanding?'No instalments required':'Payment schedule not configured'};
}
