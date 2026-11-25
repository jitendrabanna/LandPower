import { reviewedPlan } from './planFixture.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { newState, confirmBooking } from '../src/domain/booking.ts';
import { applySales, bookable, customerEnquiry, eligibleBookings, quotationNotice, SALES } from '../src/domain/sales.ts';
import { businessDate, istTimestamp, istInput, visitTime } from '../src/domain/salesTime.ts';
import { applyStaffSave, setDemoMode, STAFF } from '../src/domain/workspace.ts';
import { applyMarketing, } from '../src/domain/marketing.ts';
import { campaignsIn, currentPrice } from '../src/domain/offers.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { DemoStore, readState } from '../src/persistence/demoStorage.ts';
import { salesMutation, readSalesData, readCustomerEnquiries, readCustomerEnquiry, readCustomerVisit, readQuotation } from '../src/services/mockSalesService.ts';
import { simulateBooking } from '../src/services/mockBookingService.ts';
import { readWorkspaceData } from '../src/services/mockWorkspaceService.ts';
import { readMarketingData } from '../src/services/mockMarketingService.ts';
import { loadDemoDataset } from '../src/services/mockDatasetService.ts';
import type { BookingRequest, DemoState } from '../src/domain/types.ts';
import type { SalesAction, SalesRequest } from '../src/domain/salesTypes.ts';

const NOW='2026-11-23T09:00:00.000Z',FUTURE='2026-11-24T09:00:00.000Z';
class Memory {raw:string|null=null;fail=false;lost=false;writes=0;getItem(){return this.raw;}setItem(_key:string,v:string){if(this.fail)throw Error('Full');this.raw=v;this.writes++;if(this.lost){this.lost=false;throw Error('Lost acknowledgment');}}}
const opts=()=>({signal:new AbortController().signal,delay:async()=>{},now:()=>NOW});
const enquiry=(s:DemoState)=>s.sales.enquiries[0];
const quote=(s:DemoState)=>s.sales.quotations.at(-1)!;
const plot=(s:DemoState,id='RO-012')=>s.catalog.plots.find(p=>p.id===id)!;
function request(s:DemoState,action:SalesAction,fields:Record<string,unknown>={},id=enquiry(s)?.id,child?:{id:string;revision:number}):SalesRequest {
  return {requestId:createRequestId(),generation:s.generation,actorId:s.workspace.context.mode==='sales'?SALES.id:s.profileId,contextEpoch:s.workspace.context.epoch,action,fields,...(id?{enquiryId:id,expectedRevision:s.sales.enquiries.find(e=>e.id===id)!.revision}:{}),...(child?{childId:child.id,expectedChildRevision:child.revision}:{})};
}
const intake=(s:DemoState,plotId:string|null='RO-012')=>({customerId:s.profileId,ventureId:'grove',plotId,contact:{name:'Aarav Enquiry',email:'enquiry@example.test',mobile:'+91 00000 00001'},message:'Please arrange a visit.'});
function perform(s:DemoState,action:SalesAction,fields:Record<string,unknown>={},child?:{id:string;revision:number},at=NOW){const result=applySales(s,request(s,action,fields,undefined,child),at);assert.ok(result.result.ok,JSON.stringify(result.result));return result.state;}
function setup(venture=false){const s=newState();return setDemoMode(perform(s,'create',intake(s,venture?null:'RO-012')),'sales');}
function shared(){let s=perform(setup(),'quote-generate');s=perform(s,'quote-share',{},quote(s));return s;}
function booking(s:DemoState,linked=true,id='RO-012'):BookingRequest {return {paymentPlan:reviewedPlan(s,id,NOW),requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,profileId:s.profileId,ventureId:plot(s,id).ventureId,plotId:id,customer:{...s.profiles.find(p=>p.id===s.profileId)!},quote:quoteFor(plot(s,id),s),funding:'bank',bank:'Demo Bank A',...(linked?{salesContext:{enquiryId:enquiry(s).id,...(quote(s)?.status==='Shared'?{quotationId:quote(s).id}:{})}}:{})};}
function fail(s:DemoState,r:SalesRequest,code?:string){const out=applySales(s,r,NOW);assert.equal(out.result.ok,false);if(!out.result.ok&&code)assert.equal(out.result.code,code);assert.equal(out.state,s);return out;}
function gate(){let release!:()=>void;const wait=new Promise<void>(r=>release=r);return {release,delay:()=>wait};}

test('D04 migration adds empty sales records and preserves edited D03 data and accepted bookings twice',()=>{
  let s=newState();s=confirmBooking(s,booking(s,false),NOW).state;
  s=setDemoMode(s,'staff');s=applyStaffSave(s,{requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:STAFF.id,entity:'plot',entityId:'RO-011',expectedRevision:0,changes:{rate:710001}},NOW).state;
  s=setDemoMode(s,'marketing');const c=campaignsIn(s.catalog)[0];s=applyMarketing(s,{requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:'marketing-team',campaignId:c.id,expectedRevision:c.revision,action:'pause',changes:{}},NOW).state;
  const raw=JSON.parse(JSON.stringify(s));delete raw.sales;
  const once=readState(JSON.stringify(raw)),twice=readState(JSON.stringify(once));
  assert.deepEqual(once,twice);assert.deepEqual(once.sales.enquiries,[]);assert.deepEqual(once.sales.quotations,[]);
  for(const key of ['catalog','purchases','attempts','profiles','workspace'] as const)assert.deepEqual(once[key],s[key]);
});
test('customer enquiry snapshot corrections do not change identity or shared profile; no inventory/transactions',()=>{
  const s=newState(),r=request(s,'create',intake(s)),out=applySales(s,r,NOW);assert.ok(out.result.ok);const n=out.state;
  assert.equal(enquiry(n).customerId,s.profileId);assert.equal(enquiry(n).contact.name,'Aarav Enquiry');assert.deepEqual(n.profiles,s.profiles);assert.deepEqual(n.catalog,s.catalog);assert.deepEqual(n.purchases,[]);assert.equal(enquiry(n).source.channel,'Customer website');assert.equal(enquiry(n).source.campaign,null);
  assert.deepEqual(readState(JSON.stringify(n)),n);
});
test('duplicate intake returns existing open reference without consuming failure or overwriting text; explicit messages append',()=>{
  let s=setup();s.sales.nextAction='failure';const r=request(s,'create',{...intake(s),message:'New unsaved text'});const out=applySales(s,r,NOW);assert.ok(out.result.ok&&out.result.value.duplicate);assert.equal(out.state,s);assert.equal(enquiry(s).messages.length,1);
  s.sales.nextAction='success';s=perform(s,'message',{message:'New explicit message'});assert.equal(enquiry(s).messages.length,2);assert.equal(enquiry(s).notes.length,0);assert.equal(enquiry(s).progress,'New');
});
test('committed intake replay survives close, but changed same request ID conflicts; closed interests permit a new enquiry',()=>{
  let s=newState();const r=request(s,'create',intake(s));s=applySales(s,r,NOW).state;s=setDemoMode(s,'sales');s=perform(s,'close',{reason:'No further interest'});s=setDemoMode(s,'customer');
  const replay=applySales(s,r,NOW);assert.ok(replay.result.ok&&replay.result.replayed);assert.equal(replay.state,s);fail(s,{...r,fields:{...r.fields,message:'Changed'}},'stale');
  s=perform(s,'create',intake(s));assert.equal(s.sales.enquiries.length,2);
});
test('staff capture requires an explicit prepared customer and never becomes the owner; foreign fields and plot mismatch reject',()=>{
  const s=setDemoMode(newState(),'sales');
  for(const fields of [{...intake(s),customerId:''},{...intake(s),customerId:'sales-team'},{...intake(s),plotId:'B-12'},{...intake(s),progress:'Converted'},{...intake(s),contact:{name:'x',email:'bad',mobile:'1'}},{...intake(s),message:'x'.repeat(1001)}])fail(s,request(s,'create',fields),'validation');
  const n=perform(s,'create',{...intake(s),customerId:'meera'});assert.equal(enquiry(n).customerId,'meera');assert.equal(enquiry(n).source.channel,'Sales entry');assert.equal(n.profileId,'aarav');
});
test('sales role and customer ownership/allowed fields apply to direct mutations',()=>{
  const s=setup();
  for(const mode of ['staff','marketing','customer'] as const)fail(setDemoMode(s,mode),request(setDemoMode(s,mode),'follow-up',{note:'Private'}),'permission');
  const customer=setDemoMode(s,'customer');customer.profileId='meera';fail(customer,request(customer,'message',{message:'Intrusion'}),'permission');
  fail(s,{...request(s,'follow-up',{rate:1}),actorId:'inventory-team'},'permission');fail(s,request(s,'follow-up',{rate:1}),'validation');
  fail(s,request(s,'follow-up',{followUpDate:'2026-02-30'}),'validation');
});
test('only successful changed sales activity advances New; no-op/customer message/failure does not',()=>{
  let s=setup();const unchanged=applySales(s,request(s,'follow-up',{}),NOW);assert.equal(unchanged.state,s);
  s.sales.nextAction='failure';const failed=applySales(s,request(s,'follow-up',{note:'Private'}),NOW);assert.equal(enquiry(failed.state).progress,'New');assert.equal(enquiry(failed.state).notes.length,0);
  s=perform(failed.state,'follow-up',{note:'Private one',nextAction:'Call after visit',followUpDate:'2026-11-24'});s=perform(s,'follow-up',{note:'Private two',nextAction:'Review',followUpDate:'2026-11-25'});
  assert.equal(enquiry(s).progress,'In progress');assert.equal(enquiry(s).notes.length,2);
});
test('IST input and display do not depend on host timezone; dates validate leap days and business date',()=>{
  const old=process.env.TZ;
  try{for(const tz of ['America/Los_Angeles','UTC','Asia/Tokyo']){process.env.TZ=tz;assert.equal(istTimestamp('2026-11-24T14:30'),FUTURE);assert.equal(istInput(FUTURE),'2026-11-24T14:30');assert.match(visitTime(FUTURE),/2:30/);assert.equal(businessDate('2026-11-23T19:00:00Z'),'2026-11-24');}}
  finally{if(old===undefined)delete process.env.TZ;else process.env.TZ=old;}
  assert.equal(istTimestamp('2026-02-30T14:30'),null);assert.equal(istTimestamp('2026-11-24T25:10'),null);assert.ok(istTimestamp('2028-02-29T14:30'));
});
test('one Planned visit, future scheduling and controlled completion timing with retained history',()=>{
  let s=setup();fail(s,request(s,'visit-plan',{scheduledAt:NOW,location:'Gate',instructions:''}),'validation');
  s=perform(s,'visit-plan',{scheduledAt:FUTURE,location:'Main gate',instructions:'Meet the demo representative.'});
  fail(s,request(s,'visit-plan',{scheduledAt:FUTURE,location:'Gate'}),'stale');
  let v=s.sales.visits[0];fail(s,request(s,'visit-complete',{},undefined,v),'validation');
  s=perform(s,'visit-reschedule',{scheduledAt:'2026-11-24T10:00:00.000Z',location:'North gate',instructions:'Bring water.'},v);
  v=s.sales.visits[0];s=perform(s,'visit-complete',{},v,'2026-11-24T10:00:00.000Z');assert.equal(s.sales.visits[0].status,'Completed');assert.equal(s.sales.visits[0].history.length,3);
  s=perform(s,'visit-plan',{scheduledAt:'2026-11-26T10:00:00.000Z',location:'Gate'},undefined,'2026-11-25T10:00:00.000Z');assert.equal(s.sales.visits.length,2);
});
test('Close atomically cancels planned visit and clears tasks; Reopen restores neither and Converted cannot be selected',()=>{
  let s=perform(setup(),'follow-up',{nextAction:'Private task',followUpDate:'2026-11-25',note:'Secret'});
  s=perform(s,'visit-plan',{scheduledAt:FUTURE,location:'Gate'});s=perform(s,'close',{reason:'Private closure'});
  assert.equal(enquiry(s).progress,'Closed');assert.equal(s.sales.visits[0].status,'Cancelled');assert.equal(enquiry(s).nextAction,'');assert.equal(enquiry(s).privateHistory.at(-1)!.previousAction,'Private task');
  for(const action of ['quote-generate','visit-plan','link'] as const)assert.equal(applySales(s,request(s,action,{}),NOW).result.ok,false);
  s=perform(s,'reopen');assert.equal(enquiry(s).progress,'In progress');assert.equal(enquiry(s).nextAction,'');assert.equal(s.sales.visits[0].status,'Cancelled');assert.deepEqual(readState(JSON.stringify(s)),s);
});
test('quotation uses canonical source SUDA price; no allocation or transactions, single Draft and immutable shared versions',()=>{
  let s=setup();const catalog=structuredClone(s.catalog);s=perform(s,'quote-generate');const q=quote(s);
  assert.deepEqual(q.snapshot.price,currentPrice(plot(s),s));assert.equal(q.snapshot.plot.area,146.664254);assert.equal(q.snapshot.plot.sourceRecord?.customer,'');assert.equal(q.snapshot.price.booking,5000000);
  s=perform(s,'quote-generate');assert.equal(s.sales.quotations.length,1);
  s=perform(s,'quote-share',{},q);const accepted=structuredClone(quote(s).snapshot);
  s=perform(s,'quote-generate');assert.equal(s.sales.quotations.length,2);assert.equal(s.sales.quotations[0].status,'Shared');
  s=perform(s,'quote-share',{},quote(s));assert.equal(s.sales.quotations[0].status,'Superseded');assert.equal(quote(s).status,'Shared');assert.deepEqual(s.sales.quotations[0].snapshot,accepted);
  assert.deepEqual(s.catalog,catalog);assert.deepEqual(s.purchases,[]);assert.deepEqual(readState(JSON.stringify(s)),s);
});
test('stale draft share and unavailable plot block before failure consumption; explicit refresh allows later share',()=>{
  let s=perform(setup(),'quote-generate');s.catalog.plots.find(p=>p.id==='RO-012')!.rate+=1;s.sales.nextAction='failure';
  fail(s,request(s,'quote-share',{},undefined,quote(s)),'terms');assert.equal(s.sales.nextAction,'failure');assert.equal(quote(s).status,'Draft');
  s.sales.nextAction='success';s=perform(s,'quote-refresh',{},quote(s));s=perform(s,'quote-share',{},quote(s));
  assert.equal(quote(s).status,'Shared');s=perform(s,'quote-generate');plot(s).initialStatus='Held';fail(s,request(s,'quote-share',{},undefined,quote(s)),'unavailable');
});
test('seeded and transaction-linked allocated plots cannot generate quotes despite false Available flag',()=>{
  let s=setup();plot(s).sourceRecord!.status='Booked';assert.equal(bookable(plot(s),s),false);fail(s,request(s,'quote-generate'),'unavailable');
  s=setup();s=setDemoMode(s,'customer');s=confirmBooking(s,booking(s,false),NOW).state;s=setDemoMode(s,'sales');plot(s).initialStatus='Available';fail(s,request(s,'quote-generate'),'unavailable');
});
test('venture-level quotations choose one belonging plot; plot-specific enquiries reject different plots',()=>{
  let s=setup(true);s=perform(s,'quote-generate',{plotId:'RO-011'});assert.equal(quote(s).plotId,'RO-011');
  const fixed=setup();fail(fixed,request(fixed,'quote-generate',{plotId:'RO-011'}),'validation');
  s=setup();fail(s,request(s,'quote-generate',{plotId:'B-12'}),'validation');
});
test('customer-safe services verify ownership, parent-child IDs, publication records and print access',async()=>{
  let s=perform(setup(),'follow-up',{note:'TOP SECRET',nextAction:'PRIVATE TASK',followUpDate:'2026-11-24'});s=perform(s,'visit-plan',{scheduledAt:FUTURE,location:'Public gate',instructions:'Public meeting'});s=perform(s,'quote-generate');s=perform(s,'quote-share',{},quote(s));const published=quote(s);s=perform(s,'quote-generate');const draft=quote(s);
  s=perform(s,'create',intake(s,'RO-011'));const second=s.sales.enquiries[1];
  const memory=new Memory();memory.raw=JSON.stringify(setDemoMode(s,'customer'));const store=new DemoStore(memory);assert.equal(store.getSnapshot().error,'');
  const result=await readCustomerEnquiry(store,enquiry(s).id,opts());assert.ok(result.ok);assert.ok(!JSON.stringify(result).includes('TOP SECRET'));assert.ok(!JSON.stringify(result).includes('PRIVATE TASK'));assert.ok(!JSON.stringify(result).includes(draft.id));
  assert.equal((await readQuotation(store,enquiry(s).id,published.id,opts())).ok,true);assert.equal((await readQuotation(store,enquiry(s).id,draft.id,opts())).ok,false);
  assert.equal((await readQuotation(store,second.id,published.id,opts())).ok,false);assert.equal((await readCustomerVisit(store,second.id,s.sales.visits[0].id,opts())).ok,false);
  store.update(s=>({...s,profileId:'meera'}));assert.equal((await readCustomerEnquiry(store,enquiry(s).id,opts())).ok,false);assert.equal((await readQuotation(store,enquiry(s).id,published.id,opts())).ok,false);const list=await readCustomerEnquiries(store,opts());assert.ok(list.ok&&list.value.length===0);
  store.update(s=>setDemoMode(s,'staff'));assert.equal((await readSalesData(store,opts())).ok,false);assert.equal((await readQuotation(store,enquiry(s).id,published.id,opts())).ok,false);
  const corrupt=structuredClone(s);quote(corrupt).status='Superseded';const projected=customerEnquiry(setDemoMode(corrupt,'customer'),enquiry(s).id);assert.ok(projected.ok&&!projected.value.quotations.some(q=>q.id===draft.id));
});
test('source attribution is explicit, valid, stable and independent of later current offers',()=>{
  let s=newState();const campaign=campaignsIn(s.catalog).find(c=>c.ventureId==='grove')!;
  fail(s,request(s,'create',{...intake(s),campaignId:'unknown'}),'validation');
  s=perform(s,'create',{...intake(s),campaignId:campaign.id});const source=structuredClone(enquiry(s).source);
  s.catalog.marketing!.campaigns.find(c=>c.id===campaign.id)!.status='Paused';s=setDemoMode(s,'sales');s=perform(s,'quote-generate');
  assert.deepEqual(enquiry(s).source,source);assert.equal(quote(s).snapshot.offer.discountBasisPoints,0);
});
test('current-price linked booking atomically converts once while keeping a Planned visit and truthful stages',()=>{
  let s=shared();s=perform(s,'follow-up',{nextAction:'Private task',followUpDate:'2026-11-25'});s=perform(s,'visit-plan',{scheduledAt:FUTURE,location:'Gate'});const saved=structuredClone(quote(s).snapshot);
  plot(s).rate+=100;s=setDemoMode(s,'customer');assert.match(quotationNotice(s,quote(s)),/changed/);
  s.sales.nextAction='failure';const r=booking(s),result=confirmBooking(s,r,NOW);assert.ok(result.purchase);s=result.state;
  assert.equal(s.purchases.length,1);assert.equal(enquiry(s).progress,'Converted');assert.equal(enquiry(s).linkedPurchaseId,result.purchase!.id);assert.equal(result.purchase!.enquiryId,enquiry(s).id);assert.equal(s.sales.visits[0].status,'Planned');assert.equal(s.sales.nextAction,'failure');assert.equal(enquiry(s).nextAction,'');
  assert.notEqual(result.purchase!.price.total,saved.price.total);assert.deepEqual(quote(s).snapshot,saved);assert.equal(result.purchase!.loanRequest!.status,'Pending');
  s.catalog.marketing!.campaigns.forEach(c=>c.status='Ended');const replay=confirmBooking(s,r);assert.equal(replay.purchase!.id,result.purchase!.id);assert.equal(replay.state,s);assert.equal(enquiry(s).events.filter(e=>e.kind==='converted').length,1);assert.deepEqual(readState(JSON.stringify(s)),s);
  assert.ok(confirmBooking(s,{...r,salesContext:{enquiryId:'other'}}).error);
});
test('closed/superseded/invalid enquiry context rejects before payment; stale quote consumes no scenario',()=>{
  let s=shared();const r=booking(setDemoMode(s,'customer'));s=perform(s,'quote-generate');s=perform(s,'quote-share',{},quote(s));s=setDemoMode(s,'customer');s.nextPayment='failure';
  const stale=confirmBooking(s,{...r,contextEpoch:s.workspace.context.epoch});assert.ok(stale.error);assert.equal(stale.state,s);assert.equal(s.nextPayment,'failure');
  const fresh=booking(s);plot(s).rate++;assert.equal(confirmBooking(s,fresh).quoteChanged,true);assert.equal(s.nextPayment,'failure');
  s=setDemoMode(s,'sales');s=perform(s,'close',{reason:'Customer paused'});s=setDemoMode(s,'customer');assert.ok(confirmBooking(s,booking(s)).error);assert.equal(s.purchases.length,0);
});
test('Converted planned visit can reschedule, complete or cancel; no new visits/reopen/close/follow-up/quote',()=>{
  let s=perform(shared(),'visit-plan',{scheduledAt:FUTURE,location:'Gate'});s=setDemoMode(s,'customer');s=confirmBooking(s,booking(s),NOW).state;s=setDemoMode(s,'sales');
  for(const action of ['visit-plan','reopen','close','follow-up','quote-generate'] as const)assert.equal(applySales(s,request(s,action,{reason:'Valid reason'}),NOW).result.ok,false);
  s=perform(s,'visit-reschedule',{scheduledAt:'2026-11-25T09:00:00.000Z',location:'Gate two'},s.sales.visits[0]);s=perform(s,'visit-complete',{},s.sales.visits[0],'2026-11-25T09:00:00.000Z');assert.equal(enquiry(s).progress,'Converted');
});
test('manual linking requires an eligible payment-backed booking; both sides are exclusive, accepted amounts unchanged',()=>{
  let s=setup();s=setDemoMode(s,'customer');s=confirmBooking(s,booking(s,false),NOW).state;const accepted=structuredClone(s.purchases[0]);s=setDemoMode(s,'sales');
  assert.equal(eligibleBookings(s,enquiry(s)).length,1);fail(s,request(s,'link',{purchaseId:'seeded-booked'}),'validation');
  const r=request(s,'link',{purchaseId:accepted.id});s=applySales(s,r,NOW).state;assert.equal(enquiry(s).progress,'Converted');assert.equal(s.purchases.length,1);assert.deepEqual(s.purchases[0].price,accepted.price);assert.deepEqual(s.purchases[0].plot,accepted.plot);assert.equal(eligibleBookings(s,enquiry(s)).length,0);
  assert.ok(applySales(s,r,NOW).result.ok);assert.deepEqual(readState(JSON.stringify(s)),s);
});
test('manual linking rejects different customer, venture, fixed plot, missing successful attempt and already claimed records',()=>{
  for(const mutation of [(s:DemoState)=>{s.purchases[0].profileId='meera';},(s:DemoState)=>{s.purchases[0].ventureId='meadows';},(s:DemoState)=>{enquiry(s).plotId='RO-011';},(s:DemoState)=>{s.attempts=[];},(s:DemoState)=>{s.purchases[0].enquiryId='another';}]){
    let s=setup();s=setDemoMode(s,'customer');s=confirmBooking(s,booking(s,false),NOW).state;s=setDemoMode(s,'sales');mutation(s);fail(s,request(s,'link',{purchaseId:s.purchases[0].id}),'validation');
  }
});
test('failed sales action only consumes sales flag, retry and duplicate save create one business result/history',()=>{
  let s=setup();s.sales.nextAction='failure';s.nextPayment='failure';s.workspace.nextSave='failure';s.workspace.nextMarketing='failure';
  const r=request(s,'follow-up',{note:'Save once'}),out=applySales(s,r,NOW);assert.equal(out.result.ok,false);assert.deepEqual(out.state.sales.enquiries,s.sales.enquiries);assert.deepEqual(out.state.workspace.history,s.workspace.history);
  s=applySales(out.state,r,NOW).state;assert.equal(enquiry(s).notes.length,1);assert.equal(s.sales.nextAction,'success');assert.equal(s.nextPayment,'failure');assert.equal(s.workspace.nextSave,'failure');assert.equal(s.workspace.nextMarketing,'failure');
  const replay=applySales(s,r,NOW);assert.equal(replay.state,s);assert.ok(replay.result.ok&&replay.result.replayed);fail(s,{...r,fields:{note:'Different'}},'stale');
});
test('share replay runs before current transition checks and never consumes a fresh failure',()=>{
  let s=perform(setup(),'quote-generate');const r=request(s,'quote-share',{},undefined,quote(s));s=applySales(s,r,NOW).state;s=perform(s,'close',{reason:'Later closure'});s.sales.nextAction='failure';
  const result=applySales(s,r,NOW);assert.ok(result.result.ok&&result.result.replayed);assert.equal(result.state,s);assert.equal(s.sales.nextAction,'failure');
});
test('malformed sales state is retained rather than reset; business records outlive bounded history',()=>{
  let s=setup();for(let i=0;i<55;i++)s=perform(s,'follow-up',{note:'Note '+i});
  assert.equal(s.workspace.history.length,50);assert.equal(enquiry(s).notes.length,55);assert.deepEqual(readState(JSON.stringify(s)),s);
  for(const change of [(s:DemoState)=>{s.sales.version=2 as 1;},(s:DemoState)=>{s.sales.enquiries[0].customerId='foreign' as 'aarav';},(s:DemoState)=>{enquiry(s).events.push({id:'bad',at:NOW,kind:'private-note' as 'received'});}]){
    const corrupt=structuredClone(s);change(corrupt);const m=new Memory();m.raw=JSON.stringify(corrupt);const raw=m.raw;const store=new DemoStore(m);assert.ok(store.getSnapshot().error);assert.equal(m.raw,raw);assert.equal(m.writes,0);
  }
});
test('concurrent generation and sharing recheck parent revision so only one Draft/current Shared commits',async()=>{
  const m=new Memory();m.raw=JSON.stringify(setup());const store=new DemoStore(m),s=store.getSnapshot().data;
  const results=await Promise.all([salesMutation(store,request(s,'quote-generate'),opts()),salesMutation(store,request(s,'quote-generate'),opts())]);assert.equal(results.filter(r=>r.ok).length,1);assert.equal(store.getSnapshot().data.sales.quotations.length,1);
  const n=store.getSnapshot().data,q=quote(n);const shares=await Promise.all([salesMutation(store,request(n,'quote-share',{},undefined,q),opts()),salesMutation(store,request(n,'quote-share',{},undefined,q),opts())]);assert.equal(shares.filter(r=>r.ok).length,1);assert.equal(store.getSnapshot().data.sales.quotations.filter(q=>q.status==='Shared').length,1);
});
test('role/profile switches, reset and stale revision cancel delayed saves without resurrection',async()=>{
  for(const change of ['role','profile','reset','revision']){
    const m=new Memory();m.raw=JSON.stringify(setup());const store=new DemoStore(m),s=store.getSnapshot().data,g=gate();
    const pending=salesMutation(store,request(s,'follow-up',{note:'Never commit'}),{...opts(),delay:g.delay});
    if(change==='role')store.update(s=>setDemoMode(s,'marketing'));else if(change==='profile')store.update(s=>({...s,profileId:'meera',workspace:{...s.workspace,context:{...s.workspace.context,epoch:s.workspace.context.epoch+1}}}));else if(change==='reset')store.reset();else store.update(s=>perform(s,'follow-up',{note:'Newer'}));
    g.release();const result=await pending;assert.equal(result.ok,false);assert.ok(!JSON.stringify(store.getSnapshot().data.sales.enquiries).includes('Never commit'));if(change==='reset')assert.equal(store.getSnapshot().data.sales.enquiries.length,0);
  }
});
test('real storage error has no optimistic business change; lost acknowledgment safely replays same operation',async()=>{
  const m=new Memory();m.raw=JSON.stringify(setup());const store=new DemoStore(m),r=request(store.getSnapshot().data,'quote-generate');m.fail=true;assert.equal((await salesMutation(store,r,opts())).ok,false);assert.equal(store.getSnapshot().data.sales.quotations.length,0);
  m.fail=false;m.lost=true;assert.equal((await salesMutation(store,r,opts())).ok,false);const replay=await salesMutation(store,r,opts());assert.ok(replay.ok&&replay.replayed);assert.equal(store.getSnapshot().data.sales.quotations.length,1);
});
test('reset invalidates pending linked booking and owned reads; all four failure controls restore independently',async()=>{
  const m=new Memory();m.raw=JSON.stringify(setDemoMode(shared(),'customer'));const store=new DemoStore(m),s=store.getSnapshot().data,g=gate();
  const pending=simulateBooking(store,booking(s),{...opts(),delay:g.delay});const read=readCustomerEnquiry(store,enquiry(s).id,{...opts(),delay:g.delay});store.reset();g.release();await assert.rejects(pending);assert.equal((await read).ok,false);
  const n=store.getSnapshot().data;assert.equal(n.sales.enquiries.length,0);assert.equal(n.purchases.length,0);assert.equal(n.sales.nextAction,'success');assert.equal(n.sales.staff.id,SALES.id);
});
test('inventory, marketing and bootstrap reads do not expose sales notes or records',async()=>{
  const m=new Memory();m.raw=JSON.stringify(perform(setup(),'follow-up',{note:'PRIVATE SALES NOTE'}));const store=new DemoStore(m);
  for(const mode of ['staff','marketing'] as const){
    store.update(s=>setDemoMode(s,mode));
    const r=mode==='staff'?await readWorkspaceData(store,opts()):await readMarketingData(store,opts());
    assert.ok(r.ok);assert.ok(!JSON.stringify(r).includes('PRIVATE SALES NOTE'));if(r.ok)assert.deepEqual(r.value.sales.enquiries,[]);
  }
  assert.ok(!JSON.stringify(await loadDemoDataset(store,opts())).includes('PRIVATE SALES NOTE'));
  assert.equal(store.getSnapshot().data.sales.enquiries[0].notes[0].text,'PRIVATE SALES NOTE');
});
test('failed replacement sharing preserves previous publication and immutable snapshot, then retries exactly once',()=>{
  let s=shared();const original=structuredClone(quote(s));s=perform(s,'quote-generate');s.sales.nextAction='failure';
  const r=request(s,'quote-share',{},undefined,quote(s)),out=applySales(s,r,NOW);
  assert.equal(out.result.ok,false);assert.deepEqual(out.state.sales.quotations,s.sales.quotations);
  s=applySales(out.state,r,NOW).state;assert.equal(s.sales.quotations[0].status,'Superseded');assert.deepEqual(s.sales.quotations[0].snapshot,original.snapshot);assert.equal(s.sales.quotations.filter(q=>q.status==='Shared').length,1);
  assert.equal(applySales(s,r,NOW).state,s);
});
test('two enquiries cannot claim the same booking when manual links compete',async()=>{
  let s=setup(true);s=perform(s,'create',intake(s));s=setDemoMode(s,'customer');s=confirmBooking(s,booking(s,false),NOW).state;s=setDemoMode(s,'sales');
  const m=new Memory();m.raw=JSON.stringify(s);const store=new DemoStore(m),fields={purchaseId:s.purchases[0].id};
  const results=await Promise.all(s.sales.enquiries.map(e=>salesMutation(store,request(s,'link',fields,e.id),opts())));
  assert.equal(results.filter(r=>r.ok).length,1);assert.equal(store.getSnapshot().data.sales.enquiries.filter(e=>e.progress==='Converted').length,1);assert.equal(store.getSnapshot().data.purchases.length,1);
});
test('failed linked payment leaves enquiry open and unlinked; fresh retry converts once',()=>{
  let s=setDemoMode(shared(),'customer');s.nextPayment='failure';const first=booking(s),out=confirmBooking(s,first,NOW);assert.equal(out.paymentFailed,true);s=out.state;
  assert.equal(enquiry(s).progress,'In progress');assert.equal(enquiry(s).linkedPurchaseId,null);assert.equal(s.purchases.length,0);assert.equal(confirmBooking(s,first).paymentFailed,true);
  const ok=confirmBooking(s,{...first,requestId:createRequestId()},NOW);assert.ok(ok.purchase);assert.equal(ok.state.sales.enquiries[0].progress,'Converted');
});
test('quotation deposit cap and base-only discount use the exact canonical calculation',()=>{
  let s=setup();plot(s).rate=100;plot(s).premium=1000;s=perform(s,'quote-generate');
  const price=quote(s).snapshot.price;assert.equal(price.booking,price.total);assert.equal(price.balance,0);assert.equal(price.total,price.base-price.discount+1000);assert.deepEqual(price,currentPrice(plot(s),s));
});
test('stale child revisions and parent changes do not consume sales failures or replace snapshots',()=>{
  let s=perform(setup(),'quote-generate');const r=request(s,'quote-refresh',{},undefined,quote(s));s=perform(s,'follow-up',{note:'Newer edit'});s.sales.nextAction='failure';fail(s,r,'stale');
  fail(s,{...request(s,'quote-share',{},undefined,quote(s)),expectedChildRevision:99},'stale');assert.equal(s.sales.nextAction,'failure');
});
test('customer projection uses explicit nested fields rather than spreading unknown private fields',()=>{
  const s=setDemoMode(shared(),'customer');
  Object.assign(enquiry(s).contact,{internalNote:'SECRET CONTACT'});Object.assign(enquiry(s).context,{privateReason:'SECRET CONTEXT'});Object.assign(quote(s).snapshot.venture,{privateReason:'SECRET VENTURE'});
  const r=customerEnquiry(s,enquiry(s).id);assert.ok(r.ok);assert.ok(!JSON.stringify(r).includes('SECRET'));
});
test('D04 linked records cannot be silently downgraded by removing sales collections',()=>{
  let s=setDemoMode(shared(),'customer');s=confirmBooking(s,booking(s),NOW).state;
  const raw=JSON.parse(JSON.stringify(s));delete raw.sales;
  assert.throws(()=>readState(JSON.stringify(raw)),/sales data could not be read/);
});
test('partial follow-up and reschedule mutations preserve unspecified fields',()=>{
  let s=perform(setup(),'follow-up',{nextAction:'Keep this task',followUpDate:'2026-11-26'});
  s=perform(s,'follow-up',{note:'Append only'});assert.equal(enquiry(s).nextAction,'Keep this task');assert.equal(enquiry(s).followUpDate,'2026-11-26');
  s=perform(s,'visit-plan',{scheduledAt:FUTURE,location:'Original gate',instructions:'Public directions'});
  s=perform(s,'visit-reschedule',{scheduledAt:'2026-11-25T09:00:00.000Z'},s.sales.visits[0]);assert.equal(s.sales.visits[0].location,'Original gate');assert.equal(s.sales.visits[0].instructions,'Public directions');
});
