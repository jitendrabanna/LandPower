import test from 'node:test';
import assert from 'node:assert/strict';
import { newState,confirmBooking } from '../src/domain/booking.ts';
import { newCustomerId,saveCustomer,customerIdentity,identityInput } from '../src/domain/customerDirectory.ts';
import type { CustomerSaveRequest } from '../src/domain/customerDirectory.ts';
import type { BookingRequest,DemoState } from '../src/domain/types.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { DemoStore,readState } from '../src/persistence/demoStorage.ts';
import { saveBookingCustomer } from '../src/services/mockCustomerService.ts';
import { selectStaff } from '../src/domain/staffAccess.ts';
import { reviewedPlan } from './planFixture.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { collectionAccess } from '../src/domain/collections.ts';
import { caseView } from '../src/domain/documents.ts';

const AT='2030-02-10T06:00:00.000Z';
const contact={name:'New Customer Demo',email:'new-customer@example.test',mobile:'+91 00000 00007'};
const request=(s:DemoState):CustomerSaveRequest=>({requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:s.profileId,targetId:newCustomerId(),expectedRevision:null,customer:contact,identity:{aadhaar:'0000 0000 0007',pan:''}});
const choose=(s:DemoState,id:DemoState['profileId'])=>({...s,profileId:id,workspace:{...s.workspace,context:{...s.workspace.context,epoch:s.workspace.context.epoch+1}}});
const booking=(s:DemoState):BookingRequest=>({requestId:createRequestId(),generation:s.generation,profileId:s.profileId,contextEpoch:s.workspace.context.epoch,customer:s.profiles.find(p=>p.id===s.profileId)!,ventureId:'grove',plotId:'RO-012',quote:quoteFor(s.catalog.plots.find(p=>p.id==='RO-012')!,s),paymentPlan:reviewedPlan(s,'RO-012',AT),funding:'self',bank:'Demo Bank A'});

test('new customers persist, remain selectable and book under their own stable identity',()=>{
 const s=newState(),r=request(s),saved=saveCustomer(s,r,AT);assert.ok(saved.result.ok);assert.equal(saved.state.profiles.length,3);assert.equal(saved.state.profileId,'aarav');assert.equal(saved.state.purchases.length,0);
 const loaded=readState(JSON.stringify(saved.state));assert.ok(loaded.profiles.some(p=>p.id===r.targetId));assert.deepEqual(readState(JSON.stringify(loaded)),loaded);
 const selected=choose(loaded,r.targetId),out=confirmBooking(selected,booking(selected),AT);assert.ok(out.purchase,out.error);assert.equal(out.purchase.profileId,r.targetId);
 const reopened=readState(JSON.stringify(out.state));assert.equal(reopened.profileId,r.targetId);assert.equal(collectionAccess(reopened,out.purchase.id).id,out.purchase.id);
 const c=reopened.documents.cases.find(c=>c.bookingId===out.purchase.id)!;assert.ok(caseView(reopened,c.id));
 const other=choose(reopened,'meera');assert.throws(()=>collectionAccess(other,out.purchase.id));assert.throws(()=>caseView(other,c.id));
 assert.deepEqual(Object.keys(out.purchase.customer).sort(),['email','mobile','name']);assert.ok(!JSON.stringify(out.purchase).includes('aadhaar'));assert.ok(!JSON.stringify(out.state.attempts).includes('aadhaar'));
});

test('mandatory Aadhaar and optional PAN validate without retaining full input',()=>{
 for(const input of ['', '123', '00000000000x'])assert.throws(()=>identityInput(input,''),/12 digits/);
 assert.throws(()=>identityInput('000000000007','WRONG'),/PAN/);
 const s=newState(),r={...request(s),identity:{aadhaar:'000000000007',pan:'abcde1234f'}},out=saveCustomer(s,r,AT);assert.ok(out.result.ok);
 const raw=JSON.stringify(out.state);assert.ok(!raw.includes('000000000007'));assert.ok(!raw.includes('ABCDE1234F'));assert.ok(!raw.includes('abcde1234f'));
 assert.equal(customerIdentity(out.state,r.targetId)?.aadhaarLast4,'0007');assert.equal(customerIdentity(out.state,r.targetId)?.panLast4,'234F');
 const selected=choose(out.state,r.targetId),clear={...request(selected),targetId:r.targetId,expectedRevision:1,identity:{aadhaar:'000000000007',pan:''}};
 const cleared=saveCustomer(selected,clear,AT);assert.ok(cleared.result.ok);assert.equal(customerIdentity(readState(JSON.stringify(cleared.state)),r.targetId)?.panLast4,null);
});

test('duplicate identity rejects, exact save replays after later edits and reused payload conflicts',()=>{
 const s=newState(),r=request(s),out=saveCustomer(s,r,AT);assert.ok(out.result.ok);
 const replay=saveCustomer(out.state,r,AT);assert.ok(replay.result.ok&&replay.result.replayed);assert.strictEqual(replay.state,out.state);
 const duplicate=saveCustomer(out.state,request(out.state),AT);assert.ok(!duplicate.result.ok&&duplicate.result.code==='conflict');assert.strictEqual(duplicate.state,out.state);
 const changed=saveCustomer(out.state,{...r,customer:{...contact,name:'Other'}},AT);assert.ok(!changed.result.ok&&changed.result.code==='conflict');
 const selected=choose(out.state,r.targetId),edit={...request(selected),targetId:r.targetId,expectedRevision:1,customer:{...contact,name:'Later name'},identity:'keep' as const},edited=saveCustomer(selected,edit,AT);assert.ok(edited.result.ok);
 const back=choose(edited.state,'aarav'),again=saveCustomer(back,{...r,contextEpoch:back.workspace.context.epoch},AT);assert.ok(again.result.ok&&again.result.replayed);assert.equal(again.state.profiles.find(p=>p.id===r.targetId)!.name,'Later name');
});

test('invalid input, stale revisions and foreign targets preserve controls and source evidence',()=>{
 const s=newState();s.nextPayment='failure';s.administration!.nextAction='failure';s.documents.nextAction='failure';
 const base=request(s);
 for(const r of [{...base,identity:{aadhaar:'',pan:''}},{...base,targetId:'meera' as const,expectedRevision:0},{...base,targetId:'finance-team' as never},{...base,contextEpoch:99},{...base,generation:'old'},{...base,customer:{...contact,extra:'unsupported'}},{...base,expectedRevision:9}]){const out=saveCustomer(s,r,AT);assert.equal(out.result.ok,false);assert.strictEqual(out.state,s);}
 assert.equal(saveCustomer(selectStaff(s,'sales-team'),base,AT).result.ok,false);
 const out=saveCustomer(s,base,AT);assert.ok(out.result.ok);
 assert.deepEqual({...out.state,customerDirectory:s.customerDirectory,profiles:s.profiles,revision:s.revision},s);
});

test('legacy customers are not assigned invented Aadhaar; historical bookings survive but new booking needs it',()=>{
 const s=newState(),b=confirmBooking(s,booking(s),AT);assert.ok(b.purchase);
 const old=structuredClone(b.state);delete old.customerDirectory;
 const migrated=readState(JSON.stringify(old));assert.equal(migrated.customerDirectory!.identities.length,0);assert.deepEqual(migrated.purchases,old.purchases);
 assert.ok(confirmBooking(migrated,booking(s),AT).error); // a different request cannot rebook the allocated plot
 const fresh=newState();delete fresh.customerDirectory;const newAttempt=confirmBooking(fresh,booking(fresh),AT);assert.match(newAttempt.error??'',/Aadhaar/);assert.strictEqual(newAttempt.state,fresh);
 const exact=confirmBooking(migrated,b.state.attempts[0].request,AT);assert.equal(exact.purchase?.id,b.purchase.id);
});

class Memory{raw=JSON.stringify(newState());fail=false;lost=false;getItem(){return this.raw;}setItem(_k:string,value:string){if(this.fail)throw Error('blocked');this.raw=value;if(this.lost){this.lost=false;throw Error('lost response');}}}
const options=()=>({signal:new AbortController().signal,delay:async()=>{},now:()=>AT});
test('failed storage creates no customer; lost acknowledgement recovers same save after reopening',async()=>{
 const m=new Memory(),store=new DemoStore(m),r=request(store.getSnapshot().data),before=m.raw;m.fail=true;
 const failed=await saveBookingCustomer(store,r,options());assert.ok(!failed.ok&&failed.code==='uncertain');assert.equal(m.raw,before);assert.equal(store.getSnapshot().data.profiles.length,2);
 m.fail=false;m.lost=true;const uncertain=await saveBookingCustomer(store,r,options());assert.ok(!uncertain.ok&&uncertain.code==='uncertain');assert.equal(store.getSnapshot().data.profiles.length,2);
 const reopened=new DemoStore(m),recovered=await saveBookingCustomer(reopened,r,options());assert.ok(recovered.ok&&recovered.replayed);assert.equal(reopened.getSnapshot().data.profiles.length,3);assert.equal(reopened.getSnapshot().data.customerDirectory!.operations.length,1);
});

test('concurrent duplicate calls create one customer; profile, view cancellation and reset invalidate pending saves',async()=>{
 const m=new Memory(),store=new DemoStore(m),r=request(store.getSnapshot().data);const results=await Promise.all([saveBookingCustomer(store,r,options()),saveBookingCustomer(store,r,options())]);assert.ok(results.every(r=>r.ok));assert.equal(store.getSnapshot().data.profiles.length,3);assert.equal(store.getSnapshot().data.customerDirectory!.operations.length,1);
 for(const mode of ['profile','reset','view']){
  const memory=new Memory(),st=new DemoStore(memory),req=request(st.getSnapshot().data);let release=()=>{};const delay=new Promise<void>(resolve=>{release=resolve;});const controller=new AbortController();
  const waiting=saveBookingCustomer(st,req,{...options(),signal:controller.signal,delay:()=>delay});
  if(mode==='profile'){st.update(s=>choose(s,'meera'));st.update(s=>choose(s,'aarav'));}else if(mode==='reset')st.reset();else controller.abort();
  release();await assert.rejects(waiting);assert.equal(st.getSnapshot().data.profiles.length,2);assert.equal(st.getSnapshot().data.customerDirectory!.operations.length,0);
 }
});
