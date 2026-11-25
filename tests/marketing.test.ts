import { reviewedPlan } from './planFixture.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { newState, confirmBooking } from '../src/domain/booking.ts';
import { applyMarketing, campaignCounts, campaignConflicts, percentInput, unallocatedTargets } from '../src/domain/marketing.ts';
import { campaignOffer, campaignsIn, currentPrice, offerForPlot, pricedPlot } from '../src/domain/offers.ts';
import { applyStaffSave, MARKETING, setDemoMode, STAFF } from '../src/domain/workspace.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { priceFor } from '../src/domain/pricing.ts';
import { statusFor } from '../src/domain/inventory.ts';
import { DemoStore, readState } from '../src/persistence/demoStorage.ts';
import { readMarketingData, saveMarketing } from '../src/services/mockMarketingService.ts';
import { readWorkspaceData, saveWorkspaceEntity } from '../src/services/mockWorkspaceService.ts';
import { simulateBooking } from '../src/services/mockBookingService.ts';
import type { CampaignFields, DemoState, MarketingAction, MarketingRequest, Plot, BookingRequest, StaffSaveRequest } from '../src/domain/types.ts';

class Memory {raw:string|null=null;writes=0;fail=false;loseAck=false;getItem(){return this.raw;}setItem(_key:string,value:string){if(this.fail)throw new Error('Storage full');this.raw=value;this.writes++;if(this.loseAck){this.loseAck=false;throw new Error('Lost acknowledgement');}}}
const options=()=>({signal:new AbortController().signal,delay:async()=>{},now:()=> '2026-11-23T09:00:00.000Z'});
const plot=(s:DemoState,id='RO-012')=>s.catalog.plots.find(p=>p.id===id)!;
const first=(s:DemoState)=>campaignsIn(s.catalog).find(c=>c.ventureId==='grove')!;
const get=(s:DemoState,id:string)=>campaignsIn(s.catalog).find(c=>c.id===id)!;
const req=(s:DemoState,action:MarketingAction,changes:Partial<CampaignFields>={},id=first(s).id):MarketingRequest=>({requestId:createRequestId(),campaignId:id,expectedRevision:get(s,id)?.revision??null,generation:s.generation,actorId:MARKETING.id,contextEpoch:s.workspace.context.epoch,action,changes});
function perform(s:DemoState,action:MarketingAction,changes:Partial<CampaignFields>={},id=first(s).id){const result=applyMarketing(s,req(s,action,changes,id),'2026-11-23T09:00:00.000Z');assert.ok(result.result.ok,JSON.stringify(result.result));return result.state;}
function marketing(){return setDemoMode(newState(),'marketing');}
function clearRiver(){return perform(marketing(),'pause');}
const fields=(ids=['RO-012'],discount=500):CampaignFields=>({title:'Selected spaces',message:'A sample offer for your next chapter.',ventureId:'grove',targetPlotIds:ids,discountBasisPoints:discount});
const booking=(s:DemoState,id='RO-012'):BookingRequest=>({paymentPlan:reviewedPlan(s,id),requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,quote:quoteFor(plot(s,id),s),ventureId:plot(s,id).ventureId,plotId:id,profileId:s.profileId,customer:{...s.profiles.find(p=>p.id===s.profileId)!},funding:'bank',bank:'Demo Bank A'});
function setup(){const memory=new Memory(),store=new DemoStore(memory);store.update(s=>setDemoMode(s,'marketing'));return {memory,store};}
function gate(){let release!:()=>void;const promise=new Promise<void>(r=>{release=r;});return {release,delay:()=>promise};}
function failure(result:ReturnType<typeof applyMarketing>,code?:string){assert.equal(result.result.ok,false);if(!result.result.ok&&code)assert.equal(result.result.code,code);}

test('D03 converts D02 once with edited inventory, history and accepted legacy references intact',()=>{
  let s=newState();s=confirmBooking(s,booking(s)).state;s=setDemoMode(s,'staff');
  const edit:StaffSaveRequest={requestId:createRequestId(),generation:s.generation,actorId:STAFF.id,contextEpoch:s.workspace.context.epoch,entity:'plot',entityId:'RO-011',expectedRevision:0,changes:{rate:700001,premium:12345,initialStatus:'Held'},reason:'Inventory review'};
  s=applyStaffSave(s,edit).state;
  const raw=JSON.parse(JSON.stringify(s));delete raw.catalog.marketing;delete raw.workspace.marketingStaff;delete raw.workspace.nextMarketing;delete raw.workspace.marketingSaves;
  raw.purchases[0].offer={id:'offer-base-02',discountBasisPoints:200,appliesTo:'base'};
  const memory=new Memory();memory.raw=JSON.stringify(raw);const store=new DemoStore(memory);assert.equal(store.getSnapshot().error,'');const after=store.getSnapshot().data;
  assert.deepEqual(after.catalog.plots,raw.catalog.plots);assert.deepEqual(after.catalog.ventures,raw.catalog.ventures);
  assert.deepEqual(after.purchases,raw.purchases);assert.deepEqual(after.attempts,raw.attempts);assert.deepEqual(after.workspace.history,raw.workspace.history);assert.deepEqual(after.profiles,raw.profiles);
  assert.equal(campaignsIn(after.catalog).length,2);assert.equal(first(after).legacyOfferId,'offer-base-02');assert.equal(first(after).status,'Active');
  assert.ok(!first(after).targetPlotIds.includes('RO-012'));assert.ok(first(after).targetPlotIds.includes('RO-011'));
  for(const p of after.catalog.plots)assert.deepEqual(currentPrice(p,after),after.purchases.find(b=>b.plot.id===p.id)?.price??priceFor(p,raw.catalog.offers[0]));
  const once=memory.raw,writes=memory.writes;new DemoStore(memory);assert.equal(memory.raw,once);assert.equal(memory.writes,writes);
});
test('unsupported or unmappable campaign data retains original bytes without reset',()=>{
  const changes=[(s:DemoState)=>{s.catalog.marketing!.version=2 as 1;},(s:DemoState)=>{first(s).targetPlotIds.push('foreign');},(s:DemoState)=>{first(s).targetPlotIds.push(first(s).targetPlotIds[0]);},(s:DemoState)=>{delete s.catalog.marketing;s.catalog.offers[0].discountBasisPoints=0;},(s:DemoState)=>{s.catalog.marketing!.campaigns.push({...first(s),id:'duplicate-scope'});}];
  for(const change of changes){const s=newState();change(s);const memory=new Memory();memory.raw=JSON.stringify(s);const original=memory.raw;const snapshot=new DemoStore(memory).getSnapshot();assert.ok(snapshot.error);assert.equal(memory.raw,original);assert.equal(memory.writes,0);}
});
test('new seeds and reset resolve the original offer through explicit converted campaigns',()=>{
  const {store}=setup();store.update(s=>perform(s,'pause'));store.reset();const s=store.getSnapshot().data;
  assert.equal(campaignsIn(s.catalog).length,2);assert.equal(first(s).status,'Active');assert.equal(first(s).targetPlotIds.length,102);assert.deepEqual(campaignCounts(first(s),s),{targets:102,available:99});
  assert.equal(currentPrice(plot(s),s).total,103425130);assert.equal(s.workspace.nextMarketing,'success');assert.equal(s.workspace.context.mode,'customer');assert.deepEqual(s.workspace.history,[]);
});
test('marketing and inventory view/mutation roles cannot be bypassed by direct services',async()=>{
  const {store}=setup();const s=store.getSnapshot().data;
  assert.equal((await readMarketingData(store,options())).ok,true);assert.equal((await readWorkspaceData(store,options())).ok,false);
  const inv:StaffSaveRequest={requestId:createRequestId(),generation:s.generation,actorId:STAFF.id,contextEpoch:s.workspace.context.epoch,entity:'plot',entityId:'RO-012',expectedRevision:0,changes:{rate:1}};
  assert.equal((await saveWorkspaceEntity(store,inv,options())).ok,false);
  for(const mode of ['staff','customer'] as const){store.update(s=>setDemoMode(s,mode));assert.equal((await readMarketingData(store,options())).ok,false);const result=await saveMarketing(store,req(store.getSnapshot().data,'pause'),options());assert.equal(result.ok,false);}
  failure(applyMarketing(s,{...req(s,'pause'),actorId:STAFF.id}),'permission');assert.equal(s.profileId,'aarav');assert.equal(s.workspace.marketingStaff.id,'marketing-team');
});
test('incomplete drafts and paused edits require a title but accept missing activation requirements',()=>{
  let s=clearRiver();s=perform(s,'save',{title:'  Work in progress  '},'new-draft');const c=get(s,'new-draft');assert.equal(c.title,'Work in progress');assert.equal(c.ventureId,null);assert.equal(c.discountBasisPoints,null);
  assert.equal(currentPrice(plot(s),s).discount,0);failure(applyMarketing(s,req(s,'activate',{},c.id)),'validation');
  s=perform(s,'activate',fields(),c.id);s=perform(s,'pause',{},c.id);s=perform(s,'save',{message:'',discountBasisPoints:null,targetPlotIds:[],ventureId:null},c.id);assert.equal(get(s,c.id).status,'Paused');failure(applyMarketing(s,req(s,'resume',{},c.id)),'validation');
});
test('percentage parser and supplied fields reject invalid values without partial writes or scenario consumption',()=>{
  for(const text of ['0','100','-1','5.555','NaN','Infinity','1e2','five',''])assert.equal(percentInput(text),null,text);
  assert.equal(percentInput('5.25'),525);assert.equal(percentInput('0.01'),1);assert.equal(percentInput('99.99'),9999);
  const s=clearRiver();s.workspace.nextMarketing='failure';
  for(const patch of [{title:''},{title:'x'.repeat(101)},{message:'x'.repeat(401)},{discountBasisPoints:0},{discountBasisPoints:10000},{discountBasisPoints:500.1},{discountBasisPoints:Infinity},{targetPlotIds:['B-01']},{targetPlotIds:['RO-012','RO-012']},{targetPlotIds:['missing']},{targetPlotIds:['RO-001']},{ventureId:'unknown'},{rate:500},{status:'Active'},{customer:{name:'Wrong'}}]){
    const r=applyMarketing(s,req(s,'save',{...fields(),...patch} as Partial<CampaignFields>,'bad-draft'));failure(r,'validation');assert.equal(r.state,s);assert.equal(s.workspace.nextMarketing,'failure');
  }
});
test('exact lifecycle saves and activates new drafts atomically, pauses, edits, resumes and ends',()=>{
  let s=clearRiver();const before=s.workspace.history.length;s=perform(s,'activate',fields(),'five-percent');assert.equal(get(s,'five-percent').status,'Active');assert.equal(s.workspace.history.length,before+1);
  assert.equal(currentPrice(plot(s),s).total,100565177);s=perform(s,'pause',{},'five-percent');assert.equal(currentPrice(plot(s),s).discount,0);
  s=perform(s,'save',{discountBasisPoints:700},'five-percent');assert.equal(currentPrice(plot(s),s).discount,0);s=perform(s,'resume',{},'five-percent');assert.equal(currentPrice(plot(s),s).total,98658541);
  s=perform(s,'end',{},'five-percent');assert.equal(get(s,'five-percent').status,'Ended');assert.equal(currentPrice(plot(s),s).discount,0);
  for(const action of ['save','activate','pause','resume','end'] as const)failure(applyMarketing(s,req(s,action,{},'five-percent')),'transition');
});
test('Active configuration and invalid transitions are protected; Paused can End',()=>{
  let s=marketing();failure(applyMarketing(s,req(s,'save',{title:'Changed'})),'transition');failure(applyMarketing(s,req(s,'activate')),'transition');failure(applyMarketing(s,req(s,'pause',{message:'Changed'})),'validation');
  s=perform(s,'pause');s=perform(s,'end');assert.equal(first(s).status,'Ended');
  s=perform(s,'save',{title:'Draft'},'draft');failure(applyMarketing(s,req(s,'end',{},'draft')),'transition');failure(applyMarketing(s,req(s,'resume',{},'draft')),'transition');
});
test('activation requires an Available unallocated target; Held and Restricted targets can remain drafts',()=>{
  const s=clearRiver();plot(s,'RO-011').initialStatus='Held';plot(s,'RO-125').initialStatus='Restricted';
  for(const ids of [[],['RO-011'],['RO-125']]){const draft=perform(s,'save',fields(ids),'unavailable');failure(applyMarketing(draft,req(draft,'activate',{},'unavailable')),'validation');}
  const mixed=perform(s,'activate',fields(['RO-012','RO-011','RO-125']),'mixed');assert.deepEqual(campaignCounts(get(mixed,'mixed'),mixed),{targets:3,available:1});
  assert.equal(offerForPlot(plot(mixed,'RO-125'),mixed.catalog,mixed.purchases).discountBasisPoints,500);assert.equal(statusFor(plot(mixed,'RO-125'),mixed),'Restricted');
});
test('overlap checks include Held/Restricted targets and identify campaign names and plot numbers',()=>{
  let s=clearRiver();s=perform(s,'activate',fields(['RO-012','RO-125']),'first-offer');s=perform(s,'save',{...fields(['RO-011','RO-125']),title:'Second offer'},'second-offer');s.workspace.nextMarketing='failure';
  const result=applyMarketing(s,req(s,'activate',{},'second-offer'));failure(result,'overlap');if(!result.result.ok)assert.match(result.result.message,/Selected spaces: plots 125/);assert.equal(result.state,s);assert.equal(s.workspace.nextMarketing,'failure');
  assert.deepEqual(campaignConflicts(get(s,'second-offer'),'second-offer',s),['Selected spaces: plots 125']);
});
test('disjoint active campaigns coexist, paused targets do not reserve scope and resume rechecks conflicts',()=>{
  let s=clearRiver();s=perform(s,'activate',fields(),'one');s=perform(s,'activate',fields(['RO-011'],700),'two');
  assert.equal(offerForPlot(plot(s),s.catalog).discountBasisPoints,500);assert.equal(offerForPlot(plot(s,'RO-011'),s.catalog).discountBasisPoints,700);assert.equal(offerForPlot(plot(s,'RO-013'),s.catalog).discountBasisPoints,0);
  s=perform(s,'pause',{},'one');s=perform(s,'activate',fields(),'replacement');failure(applyMarketing(s,req(s,'resume',{},'one')),'overlap');assert.equal(get(s,'one').status,'Paused');
});
test('target references remain explicit and active zero-availability campaigns are not automatically paused',()=>{
  let s=clearRiver();s=perform(s,'activate',fields(),'one');plot(s).initialStatus='Held';assert.equal(get(s,'one').status,'Active');assert.equal(campaignCounts(get(s,'one'),s).available,0);
  assert.equal(offerForPlot(plot(s),s.catalog).discountBasisPoints,500);plot(s).initialStatus='Available';assert.equal(campaignCounts(get(s,'one'),s).available,1);
  assert.equal(offerForPlot(plot(s,'RO-011'),s.catalog).discountBasisPoints,0);assert.deepEqual(get(s,'one').targetPlotIds,['RO-012']);
});
test('booked references are retained but excluded from preview/coverage and cannot be newly selected',()=>{
  let s=clearRiver();s=perform(s,'activate',fields(),'one');s=setDemoMode(s,'customer');const accepted=confirmBooking(s,booking(s));s=setDemoMode(accepted.state,'marketing');
  assert.deepEqual(get(s,'one').targetPlotIds,['RO-012']);assert.equal(campaignCounts(get(s,'one'),s).available,0);assert.equal(unallocatedTargets(get(s,'one'),s).length,0);
  failure(applyMarketing(s,req(s,'save',fields(),'new-target')),'validation');plot(s).initialStatus='Available';failure(applyMarketing(s,req(s,'save',fields(),'false-available')),'validation');
  s=perform(s,'pause',{},'one');s=perform(s,'save',{targetPlotIds:[]},'one');assert.deepEqual(s.purchases,accepted.state.purchases);assert.deepEqual(get(s,'one').targetPlotIds,[]);
});
test('preview uses the candidate alone with exact base-only rounding and capped deposit, without side effects',()=>{
  const s=marketing();s.workspace.nextMarketing='failure';s.nextPayment='failure';const before=JSON.stringify(s);
  const candidate={...first(s),...fields(['RO-012'],525)};const p=plot(s);assert.equal(priceFor(p,campaignOffer(candidate)).discount,5004918);assert.equal(currentPrice(p,s).discount,1906635);
  const tiny:Plot={...p,area:1,rate:1,premium:0};const result=priceFor(tiny,campaignOffer({...candidate,discountBasisPoints:5000}));assert.equal(result.discount,1);assert.equal(result.booking,0);
  const capped=priceFor({...tiny,rate:4000000},campaignOffer(candidate));assert.equal(capped.booking,capped.total);assert.equal(capped.balance,0);assert.equal(JSON.stringify(s),before);
});
test('activation rejects zero sale and unsafe monetary amounts without saving',()=>{
  const s=clearRiver();Object.assign(plot(s),{area:1,dimensions:'3 × 3',rate:1,premium:0});failure(applyMarketing(s,req(s,'activate',fields(['RO-012'],9999),'zero')),'validation');
  plot(s).rate=Number.MAX_SAFE_INTEGER;plot(s).area=200;failure(applyMarketing(s,req(s,'activate',fields(),'unsafe')),'validation');
});
test('Pause and End remove current discounts with no legacy fallback while protected seed values remain',()=>{
  let s=marketing();const booked=plot(s,'RO-001'),protectedPrice=currentPrice(booked,s);s=perform(s,'pause');assert.equal(currentPrice(plot(s),s).discount,0);assert.deepEqual(currentPrice(booked,s),protectedPrice);
  s.catalog.offers[0].discountBasisPoints=5000;assert.equal(currentPrice(plot(s),s).discount,0);s=perform(s,'end');assert.deepEqual(currentPrice(booked,s),protectedPrice);
});
test('campaign-only changes refresh stale quotes without transactions or payment scenario consumption',()=>{
  for(const action of ['pause','end'] as const){let s=newState();const old=booking(s);s=perform(setDemoMode(s,'marketing'),action);s=setDemoMode(s,'customer');old.contextEpoch=s.workspace.context.epoch;s.nextPayment='failure';const result=confirmBooking(s,old);assert.equal(result.quoteChanged,true);assert.equal(result.state.nextPayment,'failure');assert.equal(result.state.purchases.length,0);assert.equal(result.state.attempts.length,0);}
  let s=setDemoMode(clearRiver(),'customer');const noOffer=booking(s);s=perform(setDemoMode(s,'marketing'),'activate',fields(),'new');s=setDemoMode(s,'customer');noOffer.contextEpoch=s.workspace.context.epoch;assert.equal(confirmBooking(s,noOffer).quoteChanged,true);
  const refreshed=booking(s);assert.ok(confirmBooking(s,refreshed).purchase);
});
test('unrelated draft edits do not invalidate quote identity; resumed message/terms do',()=>{
  let s=newState();const before=quoteFor(plot(s),s);s=perform(setDemoMode(s,'marketing'),'save',{title:'Unrelated draft'},'unrelated');assert.equal(quoteFor(plot(s),s),before);
  s=perform(s,'pause');s=perform(s,'resume',{message:'Updated terms'});assert.notEqual(quoteFor(plot(s),s),before);
});
test('a committed booking replay returns its original snapshot after End, including service role round-trip',async()=>{
  const memory=new Memory(),store=new DemoStore(memory),initial=store.getSnapshot().data,clock=options();
  const request={...booking(initial),paymentPlan:reviewedPlan(initial,'RO-012',clock.now())};
  const committed=await simulateBooking(store,request,clock);assert.ok(committed.purchase,committed.error);const accepted=committed.purchase;
  store.update(s=>perform(setDemoMode(s,'marketing'),'end'));store.update(s=>setDemoMode(s,'customer'));const before=store.getSnapshot().data;
  const replay=await simulateBooking(store,request,options());assert.deepEqual(replay.purchase,accepted);assert.equal(replay.state.purchases.length,1);assert.deepEqual(replay.state.purchases,before.purchases);assert.deepEqual(readState(memory.raw).purchases,[accepted]);
  assert.deepEqual(currentPrice(plot(before),before),accepted.price);assert.deepEqual(pricedPlot(plot(before),before),accepted.plot);
  assert.ok(confirmBooking(before,{...request,customer:{...request.customer,name:'Different'}}).error);assert.ok(confirmBooking({...before,profileId:'meera'},request).error);
  assert.ok(confirmBooking(before,{...request,quote:undefined}).error);assert.ok(confirmBooking(before,{...request,contextEpoch:undefined}).error);
});
test('duplicate marketing requests replay the original result after later transitions, without history/scenario changes',()=>{
  let s=clearRiver();const request=req(s,'activate',fields(),'one');const firstResult=applyMarketing(s,request);assert.ok(firstResult.result.ok);s=firstResult.state;s=perform(s,'pause',{},'one');s.workspace.nextMarketing='failure';
  const replay=applyMarketing(s,request);assert.ok(replay.result.ok);if(replay.result.ok){assert.equal(replay.result.replayed,true);assert.equal(replay.result.value.status,'Active');}assert.equal(replay.state,s);assert.equal(get(s,'one').status,'Paused');
  failure(applyMarketing(s,{...request,changes:{...fields(),title:'Different'}}),'validation');
});
test('unchanged saves and stale edits do not consume failures; reload can compare latest separately',()=>{
  let s=clearRiver();s=perform(s,'save',fields(),'draft');const old=req(s,'save',{title:'Old draft'},'draft');s=perform(s,'save',{title:'New title'},'draft');s.workspace.nextMarketing='failure';
  const stale=applyMarketing(s,old);failure(stale,'stale');assert.equal(stale.state,s);const unchanged=applyMarketing(s,req(s,'save',{},'draft'));assert.equal(unchanged.result.ok,true);assert.equal(unchanged.state,s);assert.equal(s.workspace.nextMarketing,'failure');
});
test('failed saves, activation and resume consume only marketing scenario and preserve business data',()=>{
  for(const action of ['save','activate','resume'] as const){let s=clearRiver();s=perform(s,'save',fields(),'draft');if(action==='resume'){s=perform(s,'activate',{},'draft');s=perform(s,'pause',{},'draft');}
    s.workspace.nextMarketing='failure';s.workspace.nextSave='failure';s.nextPayment='failure';const request=req(s,action,{title:'Changed'},'draft'),before=structuredClone(s);const failed=applyMarketing(s,request);failure(failed,'simulated');
    const expected={...before,revision:before.revision+1,workspace:{...before.workspace,nextMarketing:'success'}};assert.deepEqual(failed.state,expected);const retry=applyMarketing(failed.state,request);assert.ok(retry.result.ok);assert.equal(retry.state.workspace.history.length,s.workspace.history.length+1);
  }
});
test('real storage errors publish no optimistic success; uncertain acknowledged retries stay idempotent',async()=>{
  const {store,memory}=setup();store.update(s=>perform(s,'pause'));const request=req(store.getSnapshot().data,'activate',fields(),'storage');const before=store.getSnapshot().data;
  memory.fail=true;const failed=await saveMarketing(store,request,options());assert.equal(failed.ok,false);assert.deepEqual(store.getSnapshot().data,before);memory.fail=false;memory.loseAck=true;
  const uncertain=await saveMarketing(store,request,options());assert.equal(uncertain.ok,false);const replay=await saveMarketing(store,request,options());assert.ok(replay.ok);if(replay.ok)assert.ok(replay.replayed);assert.equal(store.getSnapshot().data.workspace.history.filter(h=>h.entityId==='storage').length,1);
});
test('two competing activations recheck latest state after delay and only one overlapping campaign wins',async()=>{
  const {store}=setup();store.update(s=>perform(s,'pause'));const start=store.getSnapshot().data,g=gate();const one=saveMarketing(store,req(start,'activate',fields(),'one'),{...options(),delay:g.delay});const two=saveMarketing(store,req(start,'activate',fields(),'two'),{...options(),delay:g.delay});g.release();const results=await Promise.all([one,two]);assert.equal(results.filter(r=>r.ok).length,1);assert.ok(results.some(r=>!r.ok&&r.code==='overlap'));assert.equal(campaignsIn(store.getSnapshot().data.catalog).filter(c=>c.ventureId==='grove'&&c.status==='Active').length,1);
});
test('activation rechecks a booking completed since draft selection and cannot target its allocation',()=>{
  let s=clearRiver();s=perform(s,'save',fields(),'pending');const open=req(s,'activate',{},'pending');s=setDemoMode(s,'customer');s=confirmBooking(s,booking(s)).state;s=setDemoMode(s,'marketing');
  failure(applyMarketing(s,{...open,contextEpoch:s.workspace.context.epoch}),'validation');assert.equal(s.purchases.length,1);assert.equal(get(s,'pending').status,'Draft');
});
test('role switching away/back, customer changes and reset cancel delayed marketing reads and mutations',async()=>{
  for(const operation of ['role','customer','reset'] as const){const {store}=setup();const g=gate(),request=req(store.getSnapshot().data,'pause');const pending=saveMarketing(store,request,{...options(),delay:g.delay});const read=readMarketingData(store,{...options(),delay:g.delay});
    if(operation==='role'){store.update(s=>setDemoMode(s,'staff'));store.update(s=>setDemoMode(s,'marketing'));}else if(operation==='customer')store.update(s=>({...s,profileId:'meera'}));else store.reset();
    g.release();assert.equal((await pending).ok,false);assert.equal((await read).ok,false);assert.equal(first(store.getSnapshot().data).status,'Active');assert.equal(store.getSnapshot().data.workspace.history.length,0);
  }
});
test('pending marketing save rereads unseen persisted role/reset changes before committing',async()=>{
  for(const change of ['role','reset'] as const){const {store,memory}=setup(),other=new DemoStore(memory),g=gate();const pending=saveMarketing(store,req(store.getSnapshot().data,'pause'),{...options(),delay:g.delay});if(change==='role')other.update(s=>setDemoMode(s,'staff'));else other.reset();g.release();assert.equal((await pending).ok,false);assert.equal(first(new DemoStore(memory).getSnapshot().data).status,'Active');}
});
test('mixed grouped history is bounded and campaigns/history persist on repeat loading',()=>{
  let s=clearRiver();s=perform(s,'save',{title:'Draft'},'history');for(let i=0;i<55;i++)s=perform(s,'save',{title:`Draft ${i}`},'history');assert.equal(s.workspace.history.length,50);const memory=new Memory();memory.raw=JSON.stringify(s);const firstLoad=new DemoStore(memory).getSnapshot();assert.equal(firstLoad.error,'');assert.deepEqual(firstLoad.data.workspace.history,s.workspace.history);const raw=memory.raw,writes=memory.writes;new DemoStore(memory);assert.equal(memory.raw,raw);assert.equal(memory.writes,writes);assert.ok(s.workspace.history.every(h=>!JSON.stringify(h).includes('@')));
});

test('inventory price and availability edits update campaign coverage without changing marketing configuration',()=>{
  let s=clearRiver();s=perform(s,'activate',fields(['RO-012','RO-125']),'coverage');const configuration=structuredClone(s.catalog.marketing!.campaigns);s=setDemoMode(s,'staff');
  const change=(id:string,changes:StaffSaveRequest['changes'],reason?:string)=>{const request:StaffSaveRequest={requestId:createRequestId(),generation:s.generation,actorId:STAFF.id,contextEpoch:s.workspace.context.epoch,entity:'plot',entityId:id,expectedRevision:plot(s,id).revision??0,changes,reason};const result=applyStaffSave(s,request);assert.ok(result.result.ok);s=result.state;};
  change('RO-012',{rate:700001,premium:150001});assert.deepEqual(currentPrice(plot(s),s),priceFor(plot(s),campaignOffer(get(s,'coverage'))));
  change('RO-125',{initialStatus:'Restricted'},'Inventory review');change('RO-125',{initialStatus:'Available'},'Inventory release');assert.equal(campaignCounts(get(s,'coverage'),s).available,2);
  change('RO-012',{initialStatus:'Held'},'Inventory hold');assert.equal(campaignCounts(get(s,'coverage'),s).available,1);assert.deepEqual(s.catalog.marketing!.campaigns,configuration);
});
test('operation IDs cannot be reused across inventory and marketing history',()=>{
  let s=clearRiver();const used=s.workspace.history[0].requestId;s=setDemoMode(s,'staff');const edit:StaffSaveRequest={requestId:used,generation:s.generation,actorId:STAFF.id,contextEpoch:s.workspace.context.epoch,entity:'plot',entityId:'RO-012',expectedRevision:plot(s).revision??0,changes:{premium:12345}};
  assert.equal(applyStaffSave(s,edit).result.ok,false);const inventory=applyStaffSave(s,{...edit,requestId:createRequestId()});assert.ok(inventory.result.ok);s=setDemoMode(inventory.state,'marketing');failure(applyMarketing(s,{...req(s,'save',{title:'Draft'},'draft'),requestId:s.workspace.history[0].requestId}),'validation');
});
test('concurrent duplicate marketing saves persist one campaign and one grouped event',async()=>{
  const {store}=setup();const request=req(store.getSnapshot().data,'save',{title:'One draft'},'duplicate'),g=gate();const first=saveMarketing(store,request,{...options(),delay:g.delay}),second=saveMarketing(store,request,{...options(),delay:g.delay});g.release();const results=await Promise.all([first,second]);assert.ok(results.every(r=>r.ok));assert.equal(results.filter(r=>r.ok&&r.replayed).length,1);assert.equal(store.getSnapshot().data.workspace.history.length,1);assert.equal(campaignsIn(store.getSnapshot().data.catalog).filter(c=>c.id==='duplicate').length,1);
});
test('migration preserves distinct legacy venture offers and never substitutes the seed percentage',()=>{
  const s=newState();delete s.catalog.marketing;s.catalog.offers=[{id:'custom-river',discountBasisPoints:375,appliesTo:'base'},{id:'custom-meadows',discountBasisPoints:650,appliesTo:'base'}];s.catalog.campaigns=[{id:'old-river',name:'River promotion',headline:'River message',offerId:'custom-river',ventureIds:['grove']},{id:'old-meadows',name:'Meadows promotion',headline:'Meadows message',offerId:'custom-meadows',ventureIds:['meadows']}];const migrated=readState(JSON.stringify(s));assert.equal(offerForPlot(plot(migrated),migrated.catalog).discountBasisPoints,375);assert.equal(offerForPlot(plot(migrated,'B-01'),migrated.catalog).discountBasisPoints,650);assert.equal(first(migrated).legacyOfferId,'custom-river');assert.deepEqual(readState(JSON.stringify(migrated)),migrated);
});
