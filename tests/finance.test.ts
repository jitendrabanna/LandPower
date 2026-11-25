import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { newState, confirmBooking } from '../src/domain/booking.ts';
import { applyFinance, planFields } from '../src/domain/finance.ts';
import { FINANCE, allocateBalance, addCalendarDays, planIssues, planSelection, selectionIssue, bookingPlan, purchaseSchedule } from '../src/domain/paymentPlans.ts';
import { businessDate } from '../src/domain/salesTime.ts';
import { setDemoMode, applyStaffSave, STAFF } from '../src/domain/workspace.ts';
import { applyMarketing } from '../src/domain/marketing.ts';
import { applySales, SALES, quotationNotice } from '../src/domain/sales.ts';
import { campaignsIn, currentPrice } from '../src/domain/offers.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { DemoStore, readState } from '../src/persistence/demoStorage.ts';
import { readAcceptedSchedule } from '../src/persistence/financeStorage.ts';
import { financeMutation, readFinanceData, readPlanChoices, readPurchaseSchedule } from '../src/services/mockFinanceService.ts';
import { simulateBooking } from '../src/services/mockBookingService.ts';
import { readQuotation } from '../src/services/mockSalesService.ts';
import type { BookingRequest, DemoState } from '../src/domain/types.ts';
import type { FinanceRequest, PlanFields, PaymentEvidence } from '../src/domain/financeTypes.ts';
import type { SalesAction, SalesRequest } from '../src/domain/salesTypes.ts';

const NOW='2026-11-23T09:00:00.000Z',FAMILY='demo-balance-plan',VERSION=FAMILY+'-v1';
const plot=(s:DemoState,id='RO-012')=>s.catalog.plots.find(p=>p.id===id)!;
const price=(s:DemoState)=>currentPrice(plot(s),s);
const rules=(percents:number[],days=percents.map((_,i)=>(i+1)*30))=>percents.map((basisPoints,i)=>({id:'row-'+i,name:'Instalment '+(i+1),basisPoints,days:days[i]}));
const fields=(name='Alternative'):PlanFields=>({name,description:'Fictional review terms',ventureIds:['grove','meadows'],rows:rules([2000,3000,5000])});
function req(s:DemoState,action:FinanceRequest['action'],familyId=FAMILY,versionId:string|undefined=familyId===FAMILY?VERSION:undefined,changes?:Partial<PlanFields>,defaults?:FinanceRequest['defaults']):FinanceRequest {
  return {requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:FINANCE.id,action,familyId,...(versionId?{versionId,expectedVersionRevision:s.finance.versions.find(v=>v.id===versionId)?.revision}:{}),expectedFamilyRevision:s.finance.families.find(f=>f.id===familyId)?.revision??null,expectedDefaults:Object.fromEntries(s.finance.defaults.map(d=>[d.ventureId,d.revision])),...(changes?{changes}:{}),...(defaults?{defaults}:{})};
}
function run(s:DemoState,r:FinanceRequest){const out=applyFinance(s,r,NOW);assert.ok(out.result.ok,JSON.stringify(out.result));return out.state;}
const alternative=(s:DemoState)=>run(s,req(s,'activate','alternative',undefined,fields()));
function denied(s:DemoState,r:FinanceRequest,code:string){const out=applyFinance(s,r,NOW);assert.ok(!out.result.ok&&out.result.code===code,JSON.stringify(out.result));assert.equal(out.state,s);return out;}
function book(s:DemoState,id='RO-012',at=NOW,versionId?:string|null):BookingRequest {return {requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,profileId:s.profileId,customer:{...s.profiles.find(p=>p.id===s.profileId)!},ventureId:plot(s,id).ventureId,plotId:id,quote:quoteFor(plot(s,id),s),funding:'bank',bank:'Demo Bank A',paymentPlan:bookingPlan(planSelection(s,plot(s,id).ventureId,currentPrice(plot(s,id),s),versionId),at)};}
function bought(s=newState(),at=NOW){const r=book(s,'RO-012',at),o=confirmBooking(s,r,at);assert.ok(o.purchase,o.error);return {s:o.state,p:o.purchase,r};}
class Memory {raw:string|null=null;fail=false;lost=false;writes=0;getItem(){return this.raw;}setItem(_key:string,v:string){if(this.fail)throw Error('Full');this.raw=v;this.writes++;if(this.lost){this.lost=false;throw Error('Lost acknowledgement');}}}
const opts=(at=NOW)=>({signal:new AbortController().signal,delay:async()=>{},now:()=>at});
function stored(s=newState()){const memory=new Memory();memory.raw=JSON.stringify(s);return {memory,store:new DemoStore(memory)};}
function gate(){let release!:()=>void;const wait=new Promise<void>(r=>release=r);return {release,delay:()=>wait};}
function salesReq(s:DemoState,action:SalesAction,fields:Record<string,unknown>={},child=false):SalesRequest {const e=s.sales.enquiries[0],q=s.sales.quotations.at(-1);return {requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:s.workspace.context.mode==='sales'?SALES.id:s.profileId,action,fields,...(e?{enquiryId:e.id,expectedRevision:e.revision}:{}),...(child&&q?{childId:q.id,expectedChildRevision:q.revision}:{})};}
function sales(s:DemoState,action:SalesAction,fields:Record<string,unknown>={},child=false){const out=applySales(s,salesReq(s,action,fields,child),NOW);assert.ok(out.result.ok,JSON.stringify(out.result));return out.state;}
function enquiry(s=newState()){return setDemoMode(sales(setDemoMode(s,'customer'),'create',{customerId:s.profileId,ventureId:'grove',plotId:'RO-012',contact:{name:'Aarav Demo',email:'aarav@example.test',mobile:'+91 00000 00001'},message:'Review payment terms'}),'sales');}
const quote=(s:DemoState)=>s.sales.quotations.at(-1)!;
const noPlans=(s:DemoState)=>{const copy=structuredClone(s);copy.finance.versions.forEach(p=>p.status='Retired');copy.finance.defaults.forEach(d=>d.familyId=null);return copy;};

test('required exact allocation fixtures and overflow-safe products reconcile to the original basis',()=>{
  assert.deepEqual(allocateBalance(95000000,rules([2000,3000,5000])).map(r=>r.amount),[19000000,28500000,47500000]);
  assert.deepEqual(allocateBalance(100,rules([3333,3333,3334])).map(r=>r.amount),[33,33,34]);
  assert.deepEqual(allocateBalance(1,rules([5000,5000])).map(r=>r.amount),[1,0]);
  assert.deepEqual(allocateBalance(0,rules([5000,5000])),[]);
  const amounts=allocateBalance(Number.MAX_SAFE_INTEGER,rules([3333,3333,3334]));assert.equal(amounts.reduce((s,r)=>s+BigInt(r.amount),0n),BigInt(Number.MAX_SAFE_INTEGER));
  assert.throws(()=>allocateBalance(Number.MAX_SAFE_INTEGER+1,rules([10000])));
});
test('percentages, row order, input precision, duplicate IDs, ranges and exact total are validated',()=>{
  for(const rows of [rules([0,10000]),rules([-1,10001]),rules([5000.1,4999.9]),rules([NaN]),rules([Infinity]),rules([5000,5000],[30,30]),rules([10000],[-1]),rules([10000],[1.5]),rules([10000],[365001]),rules([9999]),Array.from({length:13},(_,i)=>({id:'x'+i,name:'x',basisPoints:100,days:i}))])assert.ok(planIssues({...fields(),rows},true).length);
  assert.ok(planIssues({...fields(),rows:[{...rules([5000])[0]},{...rules([5000])[0]}]},true).length);
  assert.deepEqual(planIssues({...fields(),rows:rules([3333,3333,3334])},true),[]);
});
test('IST dates, calendar offsets, leap/month/year rollover and representability',()=>{
  assert.equal(businessDate('2026-11-30T20:00:00Z'),'2026-12-01');assert.equal(addCalendarDays('2026-12-01',30),'2026-12-31');
  assert.equal(addCalendarDays('2026-12-31',1),'2027-01-01');assert.equal(addCalendarDays('2028-02-28',1),'2028-02-29');assert.equal(addCalendarDays('2028-02-29',1),'2028-03-01');assert.equal(addCalendarDays('2026-01-31',30),'2026-03-02');assert.equal(addCalendarDays('2026-11-23',0),'2026-11-23');assert.throws(()=>addCalendarDays('9999-12-31',1));
  const code="import {businessDate} from './src/domain/salesTime.ts';import {addCalendarDays} from './src/domain/paymentPlans.ts';console.log(addCalendarDays(businessDate('2026-11-30T20:00:00Z'),30));";
  for(const TZ of ['America/Los_Angeles','Asia/Kolkata','Pacific/Auckland'])assert.equal(execFileSync(process.execPath,['--input-type=module','-e',code],{cwd:process.cwd(),env:{...process.env,TZ},encoding:'utf8'}).trim(),'2026-12-31');
});
test('Finance saves incomplete Drafts but rejects invalid supplied fields and incomplete activation',()=>{
  let s=setDemoMode(newState(),'finance');s=run(s,req(s,'save','unfinished',undefined,{name:' Incomplete ',rows:[{id:'r',name:'',basisPoints:null,days:null}]}));assert.equal(s.finance.versions.at(-1)!.name,'Incomplete');
  denied(s,req(s,'activate','unfinished','unfinished-v1'),'validation');
  for(const changes of [{name:''},{ventureIds:['foreign']},{rows:rules([NaN])},{rows:[null]},{rows:rules([10000],[-1])},{rate:1}])denied(s,req(s,'save','unfinished','unfinished-v1',changes as Partial<PlanFields>),'validation');
  assert.deepEqual(readState(JSON.stringify(s)),s);
});
test('only Finance can mutate/read configuration; Finance cannot alter inventory, marketing or Sales',async()=>{
  const finance=setDemoMode(newState(),'finance');
  for(const mode of ['customer','staff','marketing','sales'] as const){const s=setDemoMode(finance,mode);denied(s,req(s,'save','new',undefined,{name:'x'}),'permission');assert.equal((await readFinanceData(stored(s).store,opts())).ok,false);}
  assert.equal(applyStaffSave(finance,{requestId:createRequestId(),generation:finance.generation,actorId:STAFF.id,contextEpoch:finance.workspace.context.epoch,entity:'plot',entityId:'RO-012',expectedRevision:0,changes:{rate:1}},NOW).result.ok,false);
  const c=campaignsIn(finance.catalog)[0];assert.equal(applyMarketing(finance,{requestId:createRequestId(),generation:finance.generation,actorId:'marketing-team',contextEpoch:finance.workspace.context.epoch,campaignId:c.id,expectedRevision:c.revision,action:'pause',changes:{}},NOW).result.ok,false);
  const e=setDemoMode(enquiry(),'finance');assert.equal(applySales(e,salesReq(e,'follow-up',{note:'Private'}),NOW).result.ok,false);
});
test('revision copies latest published terms, reuses one Draft and atomically retires the old version',()=>{
  let s=setDemoMode(newState(),'finance');const original=structuredClone(s.finance.versions[0]);s=run(s,req(s,'revision'));
  const same=run(s,req(s,'revision'));assert.equal(same,s);assert.equal(s.finance.versions.length,2);
  s=run(s,req(s,'activate',FAMILY,FAMILY+'-v2',{rows:rules([2500,7500]),name:'Revised'}));
  assert.equal(s.finance.versions.find(p=>p.id===VERSION)!.status,'Retired');assert.equal(s.finance.versions.find(p=>p.id===FAMILY+'-v2')!.status,'Active');assert.deepEqual(s.finance.versions[0].rows,original.rows);assert.ok(s.finance.defaults.every(d=>d.familyId===FAMILY));
  denied(s,req(s,'save',FAMILY,VERSION,{name:'Rewrite'}),'transition');s=run(s,req(s,'revision',FAMILY,FAMILY+'-v2'));assert.equal(s.finance.versions.at(-1)!.number,3);
});
test('duplicate actions replay before lifecycle checks; changed contents conflict and competing revisions are stale',()=>{
  const s=setDemoMode(newState(),'finance'),r=req(s,'activate','alternative',undefined,fields()),first=run(s,r);const replay=applyFinance(first,r,NOW);assert.ok(replay.result.ok&&replay.result.replayed);assert.equal(replay.state,first);assert.equal(first.workspace.history.length,1);
  denied(first,{...r,changes:{...r.changes,name:'Different'}},'stale');const revision=req(first,'revision','alternative','alternative-v1');const newer=run(first,revision);denied(newer,{...revision,requestId:createRequestId()},'stale');
});
test('retiring affected defaults requires explicit replacements, or explicit clearing when none remain',()=>{
  let s=alternative(setDemoMode(newState(),'finance'));denied(s,req(s,'retire'),'defaults');denied(s,req(s,'retire',FAMILY,VERSION,undefined,{grove:null,meadows:null}),'defaults');
  s=run(s,req(s,'retire',FAMILY,VERSION,undefined,{grove:'alternative',meadows:'alternative'}));assert.ok(s.finance.defaults.every(d=>d.familyId==='alternative'));
  denied(s,req(s,'retire','alternative','alternative-v1'),'defaults');s=run(s,req(s,'retire','alternative','alternative-v1',undefined,{grove:null,meadows:null}));assert.ok(s.finance.defaults.every(d=>d.familyId===null));
  assert.equal(planSelection(s,'grove',price(s)).kind,'none');assert.deepEqual(readState(JSON.stringify(s)).finance,s.finance);
});
test('eligibility reduction requires coherent default replacements and rechecks default revisions',()=>{
  let s=alternative(setDemoMode(newState(),'finance'));s=run(s,req(s,'revision'));denied(s,req(s,'activate',FAMILY,FAMILY+'-v2',{ventureIds:['meadows']}),'defaults');
  const r=req(s,'activate',FAMILY,FAMILY+'-v2',{ventureIds:['meadows']},{grove:'alternative'});denied(s,{...r,expectedDefaults:{grove:99}},'stale');s=run(s,r);assert.equal(s.finance.defaults.find(d=>d.ventureId==='grove')!.familyId,'alternative');assert.equal(s.finance.defaults.find(d=>d.ventureId==='meadows')!.familyId,FAMILY);
});
test('default missing requires a choice; default or unrelated Draft edits do not invalidate a reviewed plan',()=>{
  let s=alternative(setDemoMode(newState(),'finance'));const choice=planSelection(s,'grove',price(s));s=run(s,req(s,'defaults',FAMILY,VERSION,undefined,{grove:'alternative'}));assert.equal(selectionIssue(s,'grove',price(s),choice),null);
  s=run(s,req(s,'save','other',undefined,{name:'Unrelated'}));assert.equal(selectionIssue(s,'grove',price(s),choice),null);s.finance.defaults.find(d=>d.ventureId==='grove')!.familyId=null;
  assert.equal(planSelection(s,'grove',price(s)).kind,'unselected');assert.match(selectionIssue(s,'grove',price(s),planSelection(s,'grove',price(s)))!,/Choose/);
});
test('Finance failure consumes only valid attempted writes, retains records, and retry creates one history event',()=>{
  let s=setDemoMode(newState(),'finance');s.finance.nextAction='failure';s.nextPayment='failure';s.sales.nextAction='failure';s.workspace.nextSave='failure';
  denied(s,req(s,'activate','x',undefined,{name:'Incomplete'}),'validation');assert.equal(s.finance.nextAction,'failure');
  const r=req(s,'activate','alternative',undefined,fields()),out=applyFinance(s,r,NOW);assert.ok(!out.result.ok&&out.result.code==='simulated');assert.deepEqual(out.state.finance.versions,s.finance.versions);assert.deepEqual(out.state.finance.defaults,s.finance.defaults);assert.deepEqual(out.state.workspace.history,s.workspace.history);assert.equal(out.state.finance.nextAction,'success');assert.equal(out.state.nextPayment,'failure');assert.equal(out.state.sales.nextAction,'failure');assert.equal(out.state.workspace.nextSave,'failure');
  s=run(out.state,r);assert.equal(s.workspace.history.length,1);assert.equal(s.finance.operations.length,1);assert.equal(run(s,r),s);
});
test('unchanged Draft saves create no history and consume no Finance scenario',()=>{
  let s=setDemoMode(newState(),'finance');s=run(s,req(s,'save','x',undefined,fields()));s.finance.nextAction='failure';const result=run(s,req(s,'save','x','x-v1',planFields(s.finance.versions.at(-1)!)));assert.equal(result,s);assert.equal(s.workspace.history.length,1);
});
test('successful booking commits exactly one immutable schedule with the original price, payment and receipt',()=>{
  const {s,p,r}=bought();assert.ok(p.schedule);assert.equal(p.schedule.paymentId,p.paymentId);assert.equal(p.schedule.customerId,p.profileId);assert.equal(p.schedule.confirmedAt,NOW);assert.equal(p.schedule.businessDate,'2026-11-23');assert.equal(p.schedule.selection.kind,'selected');
  if(p.schedule.selection.kind!=='selected')throw Error();assert.equal(p.schedule.selection.plan.rows.reduce((a,r)=>a+r.amount,0)+p.price.booking,p.price.total);assert.deepEqual(p.schedule.dueDates,['2026-12-23','2027-01-22']);assert.equal(s.purchases.length,1);assert.equal(s.attempts.length,1);assert.equal(confirmBooking(s,r,NOW).purchase?.id,p.id);assert.deepEqual(readState(JSON.stringify(s)),s);
  s.finance.versions[0].rows[0].name='Later';assert.notEqual(p.schedule.selection.plan.rows[0].name,'Later');
});
test('failed payment, missing legacy terms and unselected choice create no accepted schedule',()=>{
  const s=newState();s.nextPayment='failure';const r=book(s);delete r.paymentPlan;const missing=confirmBooking(s,r,NOW);assert.ok(missing.quoteChanged);assert.equal(missing.state,s);assert.equal(s.nextPayment,'failure');
  const failed=confirmBooking(s,book(s),NOW);assert.ok(failed.paymentFailed);assert.equal(failed.state.purchases.length,0);assert.equal(failed.state.attempts.length,1);
  s.finance.defaults[0].familyId=null;const unselected=confirmBooking(s,book(s),NOW);assert.ok(unselected.quoteChanged);assert.equal(unselected.state,s);
});
test('retired choices and no-plan becoming configured refresh before payment and never consume its failure scenario',()=>{
  let s=newState();const r=book(s);s=noPlans(s);s.nextPayment='failure';assert.ok(confirmBooking(s,r,NOW).quoteChanged);assert.equal(s.nextPayment,'failure');assert.equal(s.purchases.length,0);
  const no=book(s);s.finance.versions[0].status='Active';s.finance.defaults[0].familyId=FAMILY;assert.ok(confirmBooking(s,no,NOW).quoteChanged);assert.equal(s.nextPayment,'failure');
});
test('positive balance without any eligible plan books explicitly without dates; zero sale balance needs no plan',()=>{
  const none=bought(noPlans(newState()));assert.equal(none.p.schedule!.selection.kind,'none');assert.deepEqual(none.p.schedule!.dueDates,[]);assert.equal(purchaseSchedule(none.p).currentlyDue,null);
  for(const total of [1,4999999,5000000]){const choice=planSelection(newState(),'grove',{total,booking:total,balance:0});assert.equal(choice.kind,'zero');assert.deepEqual(bookingPlan(choice,NOW).dueDates,[]);}
  const s=newState(),p=plot(s);p.area=1;p.rate=100;p.premium=0;delete p.sourceRecord;const zero=bought(s);assert.equal(zero.p.price.balance,0);assert.equal(zero.p.schedule!.selection.kind,'zero');assert.equal(purchaseSchedule(zero.p).currentlyDue,0);assert.equal(purchaseSchedule(zero.p).nextDue,null);
});
test('IST midnight rollover refreshes preview before payment, while committed replay preserves original anchor',()=>{
  const before='2026-11-30T18:29:59Z',after='2026-11-30T18:30:00Z',s=newState(),r=book(s,'RO-012',before);s.nextPayment='failure';const refreshed=confirmBooking(s,r,after);assert.ok(refreshed.quoteChanged);assert.equal(refreshed.state,s);assert.equal(s.nextPayment,'failure');s.nextPayment='success';
  const result=confirmBooking(s,book(s,'RO-012',after),after);assert.equal(result.purchase?.schedule?.businessDate,'2026-12-01');assert.equal(result.purchase?.schedule?.dueDates[0],'2026-12-31');
  const committed=bought(newState(),before),retired=noPlans(committed.s);assert.deepEqual(confirmBooking(retired,committed.r,'2027-02-01T12:00:00Z').purchase,committed.p);
  const changed={...committed.r,paymentPlan:bookingPlan(committed.r.paymentPlan!.selection,after)};assert.ok(confirmBooking(retired,changed,after).error);
});
test('accepted schedules remain unchanged after publishing a revised template and changing defaults',()=>{
  const {s:initial,p}=bought();let s=setDemoMode(initial,'finance');const snapshot=JSON.stringify(p);s=alternative(s);s=run(s,req(s,'revision'));s=run(s,req(s,'activate',FAMILY,FAMILY+'-v2',{rows:rules([10000],[90])},{grove:'alternative'}));assert.equal(JSON.stringify(s.purchases[0]),snapshot);assert.equal(readState(JSON.stringify(s)).purchases[0].schedule!.selection.kind,'selected');
});
test('schedule status separates payment evidence from IST timing and counts deposit once',()=>{
  const {p}=bought();let view=purchaseSchedule(p,undefined,'2026-12-22T18:30:00Z');assert.equal(view.amountPaid,p.price.booking);assert.equal(view.outstanding,p.price.balance);assert.equal(view.rows[0].paymentStatus,'Unpaid');assert.equal(view.rows[0].timing,'Due today');assert.equal(view.currentlyDue,view.rows[0].amount);assert.equal(view.nextDue!.id,view.rows[0].id);
  assert.equal(purchaseSchedule(p,undefined,'2026-12-23T18:29:59Z').rows[0].timing,'Due today');assert.equal(purchaseSchedule(p,undefined,'2026-12-23T18:30:00Z').rows[0].timing,'Overdue');
  const amount=view.rows[0].amount,evidence:PaymentEvidence={payments:[{id:'INST-1',bookingId:p.id,customerId:p.profileId,amount,status:'success',recordedAt:NOW}],allocations:[{id:'A1',bookingId:p.id,paymentId:'INST-1',rowId:view.rows[0].id,amount:1}]};
  view=purchaseSchedule(p,evidence,'2027-01-01T00:00:00Z');assert.equal(view.amountPaid,p.price.booking+amount);assert.equal(view.rows[0].paymentStatus,'Partly paid');assert.equal(view.rows[1].paid,0);
  evidence.allocations[0].amount=amount;view=purchaseSchedule(p,evidence,'2027-01-01T00:00:00Z');assert.equal(view.rows[0].paymentStatus,'Paid');assert.equal(view.rows[0].timing,null);assert.equal(view.currentlyDue,0);assert.equal(view.nextDue!.id,view.rows[1].id);
});
test('zero-rounded instalments are No amount due, excluded from overdue and next due, never Paid',()=>{
  const {p}=bought();const tiny=structuredClone(p);tiny.price={...tiny.price,total:5000001,booking:5000000,balance:1};tiny.schedule={...tiny.schedule!,...bookingPlan(planSelection(newState(),'grove',tiny.price),NOW)};
  const v=purchaseSchedule(tiny,undefined,'2030-01-01T00:00:00Z');assert.deepEqual(v.rows.map(r=>r.amount),[1,0]);assert.equal(v.rows[1].paymentStatus,'No amount due');assert.equal(v.rows[1].timing,null);assert.equal(v.currentlyDue,1);assert.equal(v.nextDue!.amount,1);
});
test('invalid allocation relationships, overpayments and booking-deposit allocation are rejected rather than capped',()=>{
  const {p}=bought(),id=p.schedule!.selection.kind==='selected'?p.schedule!.selection.plan.rows[0].id:'';
  const e:PaymentEvidence={payments:[{id:'INST',bookingId:p.id,customerId:p.profileId,amount:100,status:'success',recordedAt:NOW}],allocations:[{id:'A',bookingId:p.id,paymentId:'INST',rowId:id,amount:101}]};assert.throws(()=>purchaseSchedule(p,e));
  e.allocations[0].amount=100;e.payments[0].id=p.paymentId;e.allocations[0].paymentId=p.paymentId;assert.throws(()=>purchaseSchedule(p,e));e.payments[0].id='INST';e.allocations[0].paymentId='INST';e.allocations[0].rowId='foreign';assert.throws(()=>purchaseSchedule(p,e));e.allocations=[];e.payments[0].amount=p.price.total;assert.throws(()=>purchaseSchedule(p,e));
});
test('valid payment evidence survives refresh and no allocation is inferred from amount paid',()=>{
  const {s,p}=bought();s.paymentEvidence={payments:[{id:'INST',bookingId:p.id,customerId:p.profileId,amount:100,status:'success',recordedAt:NOW}],allocations:[]};const saved=readState(JSON.stringify(s)),view=purchaseSchedule(saved.purchases[0],saved.paymentEvidence,NOW);assert.equal(view.amountPaid,p.price.booking+100);assert.ok(view.rows.every(r=>r.paid===0));
  s.paymentEvidence.allocations.push({id:'bad',bookingId:'other',paymentId:'INST',rowId:'demo-day-30',amount:1});assert.throws(()=>readState(JSON.stringify(s)));
});
test('new quotation Draft selects default, explicit alternative is preserved when default changes, share uses Sales scenario',()=>{
  let s=alternative(setDemoMode(newState(),'finance'));s=sales(enquiry(s),'quote-generate',{planVersionId:'alternative-v1'});assert.equal(quote(s).snapshot.paymentPlan?.kind,'selected');const selected=quote(s).snapshot.paymentPlan;if(selected?.kind!=='selected')throw Error();assert.equal(selected.plan.versionId,'alternative-v1');
  s=setDemoMode(s,'finance');s=run(s,req(s,'defaults',FAMILY,VERSION,undefined,{grove:'alternative'}));s.finance.nextAction='failure';s=setDemoMode(s,'sales');s=sales(s,'quote-share',{},true);assert.equal(quote(s).status,'Shared');assert.equal(s.finance.nextAction,'failure');assert.equal(s.purchases.length,0);
});
test('retirement blocks stale Draft share; explicit refresh/select and new share preserve historical versions',()=>{
  let s=sales(enquiry(),'quote-generate');const first=structuredClone(quote(s).snapshot);s=sales(s,'quote-share',{},true);s=sales(s,'quote-generate');s=noPlans(s);s.sales.nextAction='failure';const blocked=applySales(s,salesReq(s,'quote-share',{},true),NOW);assert.ok(!blocked.result.ok&&blocked.result.code==='terms');assert.equal(blocked.state,s);assert.equal(s.sales.nextAction,'failure');assert.equal(s.sales.quotations[0].status,'Shared');
  s.sales.nextAction='success';s=sales(s,'quote-refresh',{},true);assert.equal(quote(s).snapshot.paymentPlan?.kind,'none');s=sales(s,'quote-share',{},true);assert.equal(s.sales.quotations[0].status,'Superseded');assert.deepEqual(s.sales.quotations[0].snapshot,first);assert.equal(quote(s).status,'Shared');
});
test('legacy Draft requires explicit refresh; reviewed no-plan Draft invalidates when an eligible plan appears',()=>{
  let s=sales(enquiry(),'quote-generate');delete quote(s).snapshot.paymentPlan;s.sales.nextAction='failure';assert.equal(applySales(s,salesReq(s,'quote-share',{},true),NOW).result.ok,false);assert.equal(s.sales.nextAction,'failure');s.sales.nextAction='success';s=sales(s,'quote-refresh',{},true);assert.ok(quote(s).snapshot.paymentPlan);
  s=noPlans(s);s=sales(s,'quote-refresh',{},true);s.finance.versions[0].status='Active';s.finance.defaults[0].familyId=FAMILY;s.sales.nextAction='failure';assert.equal(applySales(s,salesReq(s,'quote-share',{},true),NOW).result.ok,false);assert.equal(s.sales.nextAction,'failure');
});
test('linked booking commits schedule and conversion together; retry after plan retirement returns original outcome',()=>{
  let s=sales(enquiry(),'quote-generate');s=sales(s,'quote-share',{},true);s=setDemoMode(s,'customer');const r={...book(s),salesContext:{enquiryId:s.sales.enquiries[0].id,quotationId:quote(s).id}};s.finance.nextAction='failure';s.sales.nextAction='failure';const result=confirmBooking(s,r,NOW);assert.ok(result.purchase,result.error);assert.equal(result.state.sales.enquiries[0].progress,'Converted');assert.ok(result.purchase.schedule);assert.equal(result.state.finance.nextAction,'failure');assert.equal(result.state.sales.nextAction,'failure');
  const replay=confirmBooking(noPlans(result.state),r,'2030-01-01T00:00:00Z');assert.deepEqual(replay.purchase,result.purchase);assert.equal(replay.state.purchases.length,1);assert.equal(replay.state.sales.enquiries[0].linkedPurchaseId,result.purchase.id);
});
test('D04 migration preserves inventory, campaign, Sales records, accepted booking and shared quote; repeat is harmless',()=>{
  let s=enquiry();s=sales(s,'follow-up',{note:'Private sales note',nextAction:'Call tomorrow',followUpDate:'2026-11-25'});s=sales(s,'visit-plan',{scheduledAt:'2026-11-24T09:00:00.000Z',location:'Project entrance',instructions:'Meet here'});s=sales(s,'quote-generate');s=sales(s,'quote-share',{},true);s=setDemoMode(s,'customer');s=confirmBooking(s,book(s),NOW).state;
  s=setDemoMode(s,'staff');s=applyStaffSave(s,{requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:STAFF.id,entity:'plot',entityId:'RO-011',expectedRevision:0,changes:{rate:700001}},NOW).state;
  s=setDemoMode(s,'marketing');const campaign=campaignsIn(s.catalog)[0];s=applyMarketing(s,{requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:'marketing-team',campaignId:campaign.id,expectedRevision:campaign.revision,action:'pause',changes:{}},NOW).state;
  const legacy=JSON.parse(JSON.stringify(s));delete legacy.finance;for(const p of legacy.purchases)delete p.schedule;for(const a of legacy.attempts)delete a.request.paymentPlan;for(const q of legacy.sales.quotations)delete q.snapshot.paymentPlan;
  const once=readState(JSON.stringify(legacy)),twice=readState(JSON.stringify(once));assert.deepEqual(once,twice);for(const k of ['catalog','purchases','attempts','profiles','sales','workspace'] as const)assert.deepEqual(once[k],legacy[k]);assert.equal(once.finance.versions.length,1);assert.equal(once.purchases[0].schedule,undefined);assert.equal(quote(once).snapshot.paymentPlan,undefined);assert.equal(purchaseSchedule(once.purchases[0]).currentlyDue,null);
  const linked=sales(setDemoMode(once,'sales'),'link',{purchaseId:once.purchases[0].id});assert.equal(linked.purchases[0].schedule,undefined);assert.deepEqual(linked.purchases[0].price,once.purchases[0].price);
});
test('genuine existing accepted schedules and Shared documents remain byte-for-byte business snapshots after loading',()=>{
  let s=sales(enquiry(),'quote-generate');s=sales(s,'quote-share',{},true);const old=JSON.stringify(quote(s).snapshot);s=setDemoMode(s,'customer');s=confirmBooking(s,book(s),NOW).state;const purchase=JSON.stringify(s.purchases[0]);const loaded=readState(JSON.stringify(s));assert.equal(JSON.stringify(quote(loaded).snapshot),old);assert.deepEqual(loaded.purchases[0],JSON.parse(purchase));assert.equal(JSON.stringify(loaded.purchases[0].schedule),JSON.stringify(s.purchases[0].schedule));
  const reordered=Object.fromEntries(Object.entries(loaded.purchases[0].schedule!).reverse());assert.deepEqual(readAcceptedSchedule(reordered,loaded.purchases[0]),reordered);
});
test('unsupported saved Finance bytes are retained and retired or empty configuration is not recreated',()=>{
  const s=newState(),memory=new Memory();const raw=JSON.stringify({...s,finance:{...s.finance,version:999}});memory.raw=raw;const store=new DemoStore(memory);assert.ok(store.getSnapshot().error);assert.equal(memory.raw,raw);
  const empty=noPlans(s);empty.finance.families=[];empty.finance.versions=[];assert.equal(readState(JSON.stringify(empty)).finance.versions.length,0);assert.equal(readState(JSON.stringify(noPlans(s))).finance.versions[0].status,'Retired');
});
test('customer schedule/print reads enforce ownership and parent relationships; public choices exclude Draft/history',async()=>{
  let s=sales(enquiry(),'quote-generate');s=sales(s,'quote-share',{},true);s=sales(s,'quote-generate');s=setDemoMode(s,'customer');s=confirmBooking(s,book(s),NOW).state;const {store}=stored(s),id=s.purchases[0].id;
  const own=await readPurchaseSchedule(store,id,opts());assert.ok(own.ok);if(own.ok)assert.ok(!JSON.stringify(own.value).includes('operations'));
  assert.equal((await readPurchaseSchedule(store,id,opts(),'foreign')).ok,false);const e=s.sales.enquiries[0];assert.equal((await readQuotation(store,e.id,quote(s).id,opts())).ok,false);
  store.update(s=>({...s,profileId:'meera'}));assert.equal((await readPurchaseSchedule(store,id,opts())).ok,false);assert.equal((await readQuotation(store,e.id,s.sales.quotations[0].id,opts())).ok,false);
  store.update(s=>setDemoMode(s,'finance'));const fin=await readFinanceData(store,opts());assert.ok(fin.ok&&!JSON.stringify(fin.value).includes('Private sales note'));const draft=run(store.getSnapshot().data,req(store.getSnapshot().data,'revision'));store.update(()=>draft);store.update(s=>setDemoMode(s,'customer'));const choices=await readPlanChoices(store,'grove',opts());assert.ok(choices.ok&&choices.value.plans.every(p=>p.status==='Active'));assert.ok(choices.ok&&!JSON.stringify(choices.value).includes('history'));
});
test('retired shared plan receives a separate notice without rewriting the quotation',()=>{
  let s=sales(enquiry(),'quote-generate');s=sales(s,'quote-share',{},true);const q=structuredClone(quote(s));s=noPlans(s);assert.match(quotationNotice(s,q),/payment-plan/);assert.deepEqual(quote(s),q);
});
test('storage failure never reports optimistic success and a lost acknowledgement retries one saved outcome',async()=>{
  const s=setDemoMode(newState(),'finance'),{memory,store}=stored(s),r=req(s,'activate','alternative',undefined,fields());memory.fail=true;const failed=await financeMutation(store,r,opts());assert.ok(!failed.ok&&failed.code==='storage');assert.equal(store.getSnapshot().data.finance.versions.length,1);memory.fail=false;memory.lost=true;assert.equal((await financeMutation(store,r,opts())).ok,false);const retried=await financeMutation(store,r,opts());assert.ok(retried.ok&&retried.replayed);assert.equal(store.getSnapshot().data.finance.versions.length,2);assert.equal(store.getSnapshot().data.workspace.history.length,1);
});
test('pending Finance reads/saves reject role switches away and back and reset without recreating data',async()=>{
  for(const reset of [false,true]){const {store}=stored(setDemoMode(newState(),'finance')),s=store.getSnapshot().data,g=gate();const saving=financeMutation(store,req(s,'activate','alternative',undefined,fields()),{...opts(),delay:g.delay}),reading=readFinanceData(store,{...opts(),delay:g.delay});if(reset)store.reset();else{store.update(s=>setDemoMode(s,'customer'));store.update(s=>setDemoMode(s,'finance'));}g.release();assert.equal((await saving).ok,false);assert.equal((await reading).ok,false);assert.equal(store.getSnapshot().data.finance.versions.length,1);assert.equal(store.getSnapshot().data.workspace.history.length,0);}
});
test('competing same-family Finance actions cannot create two Active versions or consume rejected scenario',async()=>{
  const {store}=stored(setDemoMode(newState(),'finance')),s=store.getSnapshot().data,r=req(s,'activate','alternative',undefined,fields());const results=await Promise.all([financeMutation(store,r,opts()),financeMutation(store,{...r,requestId:createRequestId()},opts())]);assert.equal(results.filter(r=>r.ok).length,1);assert.equal(store.getSnapshot().data.finance.versions.filter(p=>p.familyId==='alternative'&&p.status==='Active').length,1);assert.equal(store.getSnapshot().data.workspace.history.length,1);
});
test('booking competing with retirement rechecks latest plan, and Reset cannot resurrect a pending schedule',async()=>{
  for(const reset of [false,true]){const {store}=stored(),s=store.getSnapshot().data,g=gate(),promise=simulateBooking(store,book(s),{...opts(),delay:g.delay});if(reset)store.reset();else store.update(s=>noPlans(s));g.release();const result=await promise.catch(()=>null);assert.ok(!result?.purchase);assert.equal(store.getSnapshot().data.purchases.length,0);assert.equal(store.getSnapshot().data.nextPayment,'success');}
});
test('bounded general history does not prune immutable schedule or quotation business records',()=>{
  const {s:initial,p}=bought();let s=setDemoMode(initial,'finance');s=run(s,req(s,'save','x',undefined,fields()));for(let i=0;i<55;i++)s=run(s,req(s,'save','x','x-v1',{description:'Revision '+i}));assert.equal(s.workspace.history.length,50);assert.deepEqual(s.purchases[0],p);assert.equal(s.finance.operations.length,56);assert.deepEqual(readState(JSON.stringify(s)).purchases[0],p);
});
test('reset restores one coherent seed, independent scenario settings and empty transactions',()=>{
  let s=setDemoMode(bought().s,'finance');s=alternative(s);s.finance.nextAction='failure';s.nextPayment='failure';s.sales.nextAction='failure';const {store}=stored(s);store.reset();const reset=store.getSnapshot().data;assert.equal(reset.finance.versions.length,1);assert.equal(reset.finance.nextAction,'success');assert.equal(reset.nextPayment,'success');assert.equal(reset.sales.nextAction,'success');assert.equal(reset.purchases.length,0);assert.equal(reset.sales.enquiries.length,0);assert.equal(reset.workspace.history.length,0);assert.notEqual(reset.generation,s.generation);
});
test('committed booking replay compares material schedule contents independent of object key order',()=>{
  const {s,r,p}=bought(),reordered={...r,paymentPlan:Object.fromEntries(Object.entries(r.paymentPlan!).reverse())} as BookingRequest;
  assert.deepEqual(confirmBooking(noPlans(s),reordered,'2030-01-01T00:00:00Z').purchase,p);
});
test('fully paid rows and legacy zero outstanding purchases have no next due item or fabricated dates',()=>{
  const {p}=bought(),selection=p.schedule!.selection;if(selection.kind!=='selected')throw Error();
  const evidence:PaymentEvidence={payments:[{id:'SETTLEMENT',bookingId:p.id,customerId:p.profileId,amount:p.price.balance,status:'success',recordedAt:NOW}],allocations:selection.plan.rows.filter(r=>r.amount>0).map(r=>({id:'AL-'+r.id,bookingId:p.id,paymentId:'SETTLEMENT',rowId:r.id,amount:r.amount}))};
  const full=purchaseSchedule(p,evidence,'2030-01-01T00:00:00Z');assert.equal(full.amountPaid,p.price.total);assert.equal(full.outstanding,0);assert.equal(full.nextDue,null);assert.equal(full.currentlyDue,0);assert.ok(full.rows.every(r=>r.paymentStatus==='Paid'&&r.timing===null));
  const legacy=structuredClone(p);delete legacy.schedule;evidence.allocations=[];const old=purchaseSchedule(legacy,evidence);assert.equal(old.nextDue,null);assert.equal(old.currentlyDue,0);assert.deepEqual(old.rows,[]);assert.equal(old.label,'No instalments required');
});
