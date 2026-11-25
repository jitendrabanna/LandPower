import test from 'node:test';
import assert from 'node:assert/strict';
import { newState, confirmBooking } from '../src/domain/booking.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { currentPrice } from '../src/domain/offers.ts';
import { bookingPlan, planSelection } from '../src/domain/paymentPlans.ts';
import { applyDocument, caseView, checklistFields, createDocumentCase, DOCUMENTATION, validateDocuments } from '../src/domain/documents.ts';
import { setDemoMode, applyStaffSave, STAFF } from '../src/domain/workspace.ts';
import { applyMarketing } from '../src/domain/marketing.ts';
import { campaignsIn } from '../src/domain/offers.ts';
import { applySales, SALES } from '../src/domain/sales.ts';
import type { SalesAction } from '../src/domain/salesTypes.ts';
import { DemoStore, readState } from '../src/persistence/demoStorage.ts';
import { readDocuments } from '../src/persistence/documentStorage.ts';
import { documentMutation, readDocumentation, readDocumentCase, readDocumentSubmission, readDocumentSummary, readPurchaseDocuments } from '../src/services/mockDocumentService.ts';
import { simulateBooking } from '../src/services/mockBookingService.ts';
import type { BookingRequest, DemoState, DemoMode } from '../src/domain/types.ts';
import type { DocumentAction, DocumentRequest } from '../src/domain/documentTypes.ts';

const NOW='2026-11-23T09:00:00.000Z';
function book(s:DemoState,id='RO-012'):BookingRequest{const p=s.catalog.plots.find(p=>p.id===id)!;return {requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,profileId:s.profileId,ventureId:p.ventureId,plotId:p.id,customer:{...s.profiles.find(p=>p.id===s.profileId)!},funding:'self',bank:'Demo Bank A',quote:quoteFor(p,s),paymentPlan:bookingPlan(planSelection(s,p.ventureId,currentPrice(p,s)),NOW)};}
function bought(s=newState(),id='RO-012'){const r=book(s,id),out=confirmBooking(s,r,NOW);assert.ok(out.purchase,out.error);return {s:out.state,r,p:out.purchase};}
const mode=(s:DemoState,m:DemoMode)=>setDemoMode(s,m);
const cs=(s:DemoState)=>s.documents.cases[0];
const latest=(s:DemoState)=>s.documents.summaries.at(-1)!;
function req(s:DemoState,action:DocumentAction,fields:Record<string,unknown>={},extra:Partial<DocumentRequest>={}):DocumentRequest{
  const c=cs(s),v=s.documents.checklists.find(v=>v.ventureId==='grove'&&v.status==='Draft')??s.documents.checklists.find(v=>v.ventureId==='grove'&&v.status==='Active')??s.documents.checklists[0];
  return {requestId:createRequestId(),generation:s.generation,actorId:s.workspace.context.mode==='documents'?DOCUMENTATION.id:s.profileId,contextEpoch:s.workspace.context.epoch,action,fields,...(action.startsWith('checklist-')?{versionId:v.id,expectedRevision:s.documents.families.find(f=>f.id===v.familyId)!.revision,expectedVersionRevision:v.revision,fields:{ventureId:'grove',...fields}}:c?{caseId:c.id,expectedRevision:c.revision,...(fields.summaryId?{expectedVersionRevision:s.documents.summaries.find(q=>q.id===fields.summaryId)?.revision}:{})}:{}),...extra};
}
function run(s:DemoState,r:DocumentRequest){const out=applyDocument(s,r,NOW);assert.ok(out.result.ok,JSON.stringify(out.result));validateDocuments(out.state);return out.state;}
const act=(s:DemoState,a:DocumentAction,f:Record<string,unknown>={},extra:Partial<DocumentRequest>={})=>run(s,req(s,a,f,extra));
function denied(s:DemoState,r:DocumentRequest,code?:string){const out=applyDocument(s,r,NOW);assert.ok(!out.result.ok,JSON.stringify(out.result));if(code)assert.equal(out.result.code,code);assert.equal(out.state,s);return out;}
function submit(s:DemoState,item='grove-customer',asset='sample-customer-a'){return act(mode(s,'customer'),'submit',{itemId:item,sampleAssetId:asset});}
function review(s:DemoState,decision='Accepted for demo',item='grove-customer',correction='',internalNote='Private fictional review note'){return act(mode(s,'documents'),'review',{itemId:item,submissionId:cs(s).currentSubmissions[item],decision,correction,internalNote});}
function shared(s=bought().s){s=mode(s,'documents');s=act(s,'summary-generate');return act(s,'summary-share',{summaryId:latest(s).id});}
class Memory{raw:string|null=null;fail=false;lost=false;getItem(){return this.raw;}setItem(_key:string,v:string){if(this.fail)throw Error('Full');this.raw=v;if(this.lost){this.lost=false;throw Error('Acknowledgement lost');}}}
function stored(s=newState()){const memory=new Memory();memory.raw=JSON.stringify(s);return {memory,store:new DemoStore(memory)};}
const opts=()=>({signal:new AbortController().signal,delay:async()=>{},now:()=>NOW});
function gate(){let release!:()=>void;const wait=new Promise<void>(r=>release=r);return {release,delay:()=>wait};}

test('new booking atomically creates exactly one assigned case; replay keeps original snapshot',()=>{
  const seed=newState();seed.documents.nextAction='failure';const {s,r,p}=bought(seed);assert.equal(s.documents.cases.length,1);assert.equal(cs(s).bookingId,p.id);assert.equal(cs(s).checklist?.sourceVersionId,'checklist-grove-v1');assert.equal(s.documents.nextAction,'failure');assert.equal(s.documents.submissions.length,0);assert.equal(s.documents.acknowledgements.length,0);
  const changed=structuredClone(s);changed.documents.checklists[0].status='Retired';const replay=confirmBooking(changed,r,'2027-01-01T00:00:00Z');assert.equal(replay.state,changed);assert.deepEqual(cs(replay.state),cs(s));assert.equal(replay.purchase?.id,p.id);
});
test('failed payment and seeded Booked inventory create no case; unassigned does not block booking',()=>{
  const s=newState();assert.equal(s.documents.cases.length,0);s.nextPayment='failure';const r=book(s),failed=confirmBooking(s,r,NOW);assert.equal(failed.state.documents.cases.length,0);assert.equal(failed.state.purchases.length,0);
  const unconfigured=newState();unconfigured.documents.checklists.forEach(v=>v.status='Retired');const b=bought(unconfigured);assert.equal(cs(b.s).checklist,null);assert.equal(caseView(b.s,cs(b.s).id).readiness.required,null);
});
test('only actual payment-backed booking may create a case; ownership and duplicate links are data issues',()=>{
  const {s}=bought();const bad=structuredClone(s);bad.attempts=[];assert.throws(()=>createDocumentCase(bad,s.purchases[0].id,NOW));const wrong=structuredClone(s);wrong.documents.cases[0].customerId='meera';assert.throws(()=>validateDocuments(wrong));const duplicate=structuredClone(s);duplicate.documents.cases.push({...cs(s),id:'another'});assert.throws(()=>validateDocuments(duplicate));
});
test('checklist draft save permits incomplete rows; publish rejects empty/all-optional/duplicate/invalid data',()=>{
  let s=act(mode(newState(),'documents'),'checklist-revise');
  s=act(s,'checklist-save',{name:'Work in progress',introduction:'',requirements:[]});const v=s.documents.checklists.at(-1)!;assert.equal(v.status,'Draft');
  for(const fields of [{...checklistFields(v)}, {...checklistFields(s.documents.checklists[0]),requirements:s.documents.checklists[0].requirements.map(r=>({...r,required:false}))},{...checklistFields(s.documents.checklists[0]),name:' '},{...checklistFields(s.documents.checklists[0]),requirements:s.documents.checklists[0].requirements.map((r,i)=>({...r,label:i===1?' Sample CUSTOMER details sheet ':r.label}))},{...checklistFields(s.documents.checklists[0]),requirements:[{...s.documents.checklists[0].requirements[0],category:'bank'}]}])denied(s,req(s,'checklist-publish',fields));
});
test('publication snapshots remain fixed; new booking gets v2; existing unassigned case needs explicit assignment',()=>{
  let s=bought().s;const original=structuredClone(cs(s));s=act(mode(s,'documents'),'checklist-revise');const v=s.documents.checklists.at(-1)!;s=act(s,'checklist-publish',{...checklistFields(v),name:'Updated samples'});assert.deepEqual(cs(s),original);
  s=bought(mode(s,'customer'),'RO-011').s;assert.equal(s.documents.cases[1].checklist?.number,2);assert.equal(cs(s).checklist?.number,1);
  const legacy=structuredClone(s);legacy.documents.cases[0].checklist=null;legacy.documents.cases[0].assignedAt=null;s=mode(legacy,'documents');const active=s.documents.checklists.find(v=>v.status==='Active'&&v.ventureId==='grove')!;
  s=act(s,'assign',{}, {versionId:active.id,expectedVersionRevision:active.revision});assert.equal(cs(s).checklist?.number,2);denied(s,req(s,'assign',{}, {versionId:active.id,expectedVersionRevision:active.revision}),'stale');
});
test('retiring/revising and stale publication/assignment preserve single family draft and explicit version',()=>{
  let s=mode(bought().s,'documents');s=act(s,'checklist-revise');const same=act(s,'checklist-revise');assert.equal(same,s);const stale=req(s,'checklist-publish',{...checklistFields(s.documents.checklists.at(-1)!)});s=act(s,'checklist-save',{...checklistFields(s.documents.checklists.at(-1)!),name:'New label'});denied(s,stale,'stale');
  const v=s.documents.checklists.find(v=>v.id==='checklist-grove-v1')!;s=act(s,'checklist-retire',{}, {versionId:v.id,expectedVersionRevision:v.revision});assert.equal(s.documents.checklists.filter(v=>v.ventureId==='grove'&&v.status==='Active').length,0);assert.equal(cs(s).checklist?.number,1);
});
test('submission rejects paths, URLs, unknown samples, mismatched categories and uploaded fields',()=>{
  const s=bought().s;
  for(const sampleAssetId of ['https://example.test/file','../../file','unknown','sample-address-a'])denied(s,req(s,'submit',{itemId:'grove-customer',sampleAssetId}));
  denied(s,req(s,'submit',{itemId:'grove-customer',sampleAssetId:'sample-customer-a',bytes:'abc'}));denied(s,req(s,'submit',{itemId:'foreign-item',sampleAssetId:'sample-customer-a'}));
});
test('required current acceptance derives readiness; optional missing does not block; replacement revokes readiness only',()=>{
  let s=review(submit(bought().s));s=review(submit(s,'grove-address','sample-address-a'),'Accepted for demo','grove-address');assert.deepEqual(caseView(s,cs(s).id).readiness,{label:'Ready for demo',accepted:2,required:2});
  const history=structuredClone(s.documents.reviews),purchases=structuredClone(s.purchases);s=submit(s,'grove-customer','sample-customer-b');assert.equal(caseView(s,cs(s).id).readiness.label,'In progress');assert.deepEqual(s.documents.reviews,history);assert.deepEqual(s.purchases,purchases);assert.equal(s.documents.submissions.at(-1)?.sequence,2);
});
test('correction requires public message; private note never enters public result; old correction stays with old version',()=>{
  let s=mode(submit(bought().s),'documents');denied(s,req(s,'review',{itemId:'grove-customer',submissionId:cs(s).currentSubmissions['grove-customer'],decision:'Needs correction',correction:' '}));
  s=review(s,'Needs correction','grove-customer','Choose variant B','SECRET INTERNAL');let view=caseView(mode(s,'customer'),cs(s).id);assert.ok(JSON.stringify(view).includes('Choose variant B'));assert.ok(!JSON.stringify(view).includes('SECRET INTERNAL'));s=submit(s,'grove-customer','sample-customer-b');view=caseView(s,cs(s).id);assert.equal(view.submissions.at(-1)?.review,null);assert.equal(view.submissions[0].review?.correction,'Choose variant B');
});
test('delayed/competing review cannot accept replacement or review a version twice',()=>{
  let s=mode(submit(bought().s),'documents');const r=req(s,'review',{itemId:'grove-customer',submissionId:cs(s).currentSubmissions['grove-customer'],decision:'Accepted for demo'}),r2={...r,requestId:createRequestId()};s=run(s,r);denied(s,r2,'stale');assert.equal(s.documents.reviews.length,1);
  const replaced=submit(s,'grove-customer','sample-customer-b');const staff=mode(replaced,'documents');denied(staff,{...r2,contextEpoch:staff.workspace.context.epoch,expectedRevision:cs(staff).revision},'stale');
});
test('historical review replay returns its original decision and never accepts the new submission',()=>{
  let s=mode(submit(bought().s),'documents');const r=req(s,'review',{itemId:'grove-customer',submissionId:cs(s).currentSubmissions['grove-customer'],decision:'Accepted for demo'});s=run(s,r);
  const later=submit(s,'grove-customer','sample-customer-b');later.workspace.context={...s.workspace.context};const out=applyDocument(later,r,NOW);assert.ok(out.result.ok&&out.result.replayed);assert.equal(out.state.documents.reviews.length,1);assert.equal(caseView(out.state,cs(out.state).id).readiness.accepted,0);
});
test('unassigned/malformed/missing required pointers cannot claim readiness',()=>{
  const s=bought().s;const bad=structuredClone(s);cs(bad).checklist!.requirements.forEach(r=>r.required=false);assert.throws(()=>caseView(bad,cs(bad).id));const broken=structuredClone(s);cs(broken).currentSubmissions['grove-customer']='missing';assert.throws(()=>caseView(broken,cs(broken).id));
});
test('summaries use accepted data despite current catalogue/offer/template changes; source inconsistency blocks share',()=>{
  let s=mode(bought().s,'documents');const accepted=structuredClone(s.purchases[0]);s.catalog.ventures[0].name='Different current name';s.catalog.plots.find(p=>p.id===accepted.plot.id)!.rate=900000;s.finance.versions[0].rows[0].days=35;
  s=act(s,'summary-generate');const q=latest(s);assert.equal(q.content.source.ventureName,accepted.venture.name);assert.deepEqual(q.content.source.price,accepted.price);assert.deepEqual(q.content.source.schedule,accepted.schedule);s=act(s,'summary-share',{summaryId:q.id});assert.equal(latest(s).status,'Shared');
  const other=act(mode(bought().s,'documents'),'summary-generate');other.purchases[0].customer.name='Unexpected changed accepted name';denied(other,req(other,'summary-share',{summaryId:latest(other).id}),'data');
});
test('legacy missing schedules and zero balance are distinct; corrupted finances block generation',()=>{
  let s=mode(bought().s,'documents');delete s.purchases[0].schedule;s=act(s,'summary-generate');assert.equal(latest(s).content.scheduleLabel,'Payment schedule not configured');assert.equal(latest(s).content.source.schedule,null);
  const zero=newState(),p=zero.catalog.plots.find(p=>p.id==='RO-012')!;p.rate=100;p.premium=0;let z=mode(bought(zero).s,'documents');z=act(z,'summary-generate');assert.equal(latest(z).content.scheduleLabel,'No instalments required');assert.equal(latest(z).content.source.price.balance,0);
  for(const corruption of ['price','schedule']){const bad=mode(bought().s,'documents');if(corruption==='price')bad.purchases[0].price.total++;else bad.purchases[0].schedule!.dueDates[0]='wrong';denied(bad,req(bad,'summary-generate'),'data');}
});
test('draft generation is explicit and idempotent; published commercial contents are immutable',()=>{
  let s=mode(bought().s,'documents');assert.equal(s.documents.summaries.length,0);caseView(s,cs(s).id);assert.equal(s.documents.summaries.length,0);s=act(s,'summary-generate');const same=act(s,'summary-generate');assert.equal(same,s);s=act(s,'summary-save',{summaryId:latest(s).id,note:'Fictional context'});s=act(s,'summary-share',{summaryId:latest(s).id});denied(s,req(s,'summary-save',{summaryId:latest(s).id,note:'Changed'}),'stale');
});
test('staff last activity includes draft work while customer activity and acknowledgement are explicit projections',()=>{
  const s=mode(bought().s,'documents'),at='2026-11-24T10:00:00.000Z',generated=applyDocument(s,req(s,'summary-generate'),at);assert.ok(generated.result.ok);
  assert.equal(caseView(generated.state,cs(s).id).lastActivity,at);assert.equal(caseView(mode(generated.state,'customer'),cs(s).id).lastActivity,NOW);
  const published=shared(),acknowledged=act(mode(published,'customer'),'acknowledge',{summaryId:latest(published).id,confirmed:true});
  Object.assign(acknowledged.documents.acknowledgements[0],{privateNote:'Must not project'});
  assert.ok(!JSON.stringify(caseView(acknowledged,cs(acknowledged).id)).includes('Must not project'));
});
test('share v1, acknowledge, replace v2: old content and acknowledgement survive; new version unacknowledged',()=>{
  let s=shared();const q1=structuredClone(latest(s));s=mode(s,'customer');denied(s,req(s,'acknowledge',{summaryId:q1.id,confirmed:false}));s=act(s,'acknowledge',{summaryId:q1.id,confirmed:true});s=act(mode(s,'documents'),'summary-replace');s=act(s,'summary-save',{summaryId:latest(s).id,note:'Replacement sample context'});s=act(s,'summary-share',{summaryId:latest(s).id});
  assert.equal(s.documents.summaries[0].status,'Superseded');assert.deepEqual(s.documents.summaries[0].content,q1.content);assert.equal(s.documents.acknowledgements.length,1);const view=caseView(mode(s,'customer'),cs(s).id);assert.ok(view.summaries[0].acknowledgement);assert.equal(view.summaries[1].acknowledgement,null);
});
test('share versus acknowledge both orderings preserve exact-version semantics',()=>{
  let start=shared();start=act(start,'summary-replace');const q1=start.documents.summaries[0].id,q2=latest(start).id;
  let first=mode(start,'customer');first=act(first,'acknowledge',{summaryId:q1,confirmed:true});first=act(mode(first,'documents'),'summary-share',{summaryId:q2});assert.equal(first.documents.acknowledgements[0].summaryId,q1);
  let second=act(start,'summary-share',{summaryId:q2});second=mode(second,'customer');denied(second,req(second,'acknowledge',{summaryId:q1,confirmed:true}),'stale');assert.equal(second.documents.acknowledgements.length,0);
});
test('committed share and acknowledgement replay after supersession do not reverse pointers or add events',()=>{
  let s=act(mode(bought().s,'documents'),'summary-generate');const share=req(s,'summary-share',{summaryId:latest(s).id});s=run(s,share);s=mode(s,'customer');const ack=req(s,'acknowledge',{summaryId:latest(s).id,confirmed:true});s=run(s,ack);s=act(mode(s,'documents'),'summary-replace');s=act(s,'summary-share',{summaryId:latest(s).id});const expected=structuredClone(s.documents);
  s.workspace.context={...setDemoMode(s,'documents').workspace.context,epoch:share.contextEpoch};let out=applyDocument(s,share,NOW);assert.ok(out.result.ok&&out.result.replayed);assert.deepEqual(out.state.documents,expected);
  s.workspace.context={mode:'customer',epoch:ack.contextEpoch};out=applyDocument(s,ack,NOW);assert.ok(out.result.ok&&out.result.replayed);assert.deepEqual(out.state.documents,expected);denied(s,{...ack,fields:{summaryId:latest(s).id,confirmed:true}},'stale');
});
test('already acknowledged current version returns existing record without scenario consumption',()=>{
  let s=mode(shared(),'customer');s=act(s,'acknowledge',{summaryId:latest(s).id,confirmed:true});s.documents.nextAction='failure';const unchanged=act(s,'acknowledge',{summaryId:latest(s).id,confirmed:true});assert.equal(unchanged,s);assert.equal(s.documents.acknowledgements.length,1);assert.equal(s.documents.nextAction,'failure');
});
for(const kind of ['submit','review','summary-share','acknowledge'] as const)test(`${kind} failure keeps every business record/pointer unchanged; retry succeeds once`,()=>{
  let s=bought().s;let fields:Record<string,unknown>={itemId:'grove-customer',sampleAssetId:'sample-customer-a'};
  if(kind==='review'){s=mode(submit(s),'documents');fields={itemId:'grove-customer',submissionId:cs(s).currentSubmissions['grove-customer'],decision:'Accepted for demo'};}
  if(kind==='summary-share'){s=act(mode(s,'documents'),'summary-generate');fields={summaryId:latest(s).id};}
  if(kind==='acknowledge'){s=mode(shared(s),'customer');fields={summaryId:latest(s).id,confirmed:true};}
  s.documents.nextAction='failure';s.nextPayment='failure';s.finance.nextAction='failure';s.sales.nextAction='failure';const r=req(s,kind,fields),out=applyDocument(s,r,NOW);assert.ok(!out.result.ok&&out.result.code==='simulated');assert.deepEqual(out.state,{...s,revision:s.revision+1,documents:{...s.documents,nextAction:'success'}});const success=run(out.state,r),again=applyDocument(success,r,NOW);assert.ok(again.result.ok&&again.result.replayed);assert.equal(again.state,success);assert.equal(success.nextPayment,'failure');assert.equal(success.finance.nextAction,'failure');assert.equal(success.sales.nextAction,'failure');
});
test('replacement share failure retains old Shared and new Draft',()=>{const s=act(shared(),'summary-replace');const old=cs(s).currentSummaryId;s.documents.nextAction='failure';const out=applyDocument(s,req(s,'summary-share',{summaryId:latest(s).id}),NOW);assert.equal(cs(out.state).currentSummaryId,old);assert.equal(latest(out.state).status,'Draft');});
test('validation, no-op and previews never consume document failure',async()=>{
  const s=act(mode(bought().s,'documents'),'summary-generate');s.documents.nextAction='failure';assert.equal(act(s,'summary-generate'),s);denied(s,req(s,'summary-save',{summaryId:latest(s).id,note:'x'.repeat(501)}));const {store,memory}=stored(s),before=memory.raw;await readDocumentCase(store,cs(s).id,opts());await readDocumentation(store,opts());await readDocumentSummary(store,cs(s).id,latest(s).id,opts());assert.equal(memory.raw,before);assert.equal(store.getSnapshot().data.documents.nextAction,'failure');
});
test('role boundaries and owning-customer projections apply to direct IDs, preview, print and replay',async()=>{
  let s=shared(review(submit(bought().s)));s=act(s,'summary-replace');const q=s.documents.summaries[0],draft=latest(s),sub=s.documents.submissions[0];s=mode(s,'customer');let fixture=stored(s);
  const own=await readDocumentCase(fixture.store,cs(s).id,opts());assert.ok(own.ok);assert.ok(!JSON.stringify(own).includes('Private fictional review note'));assert.ok(!JSON.stringify(own).includes(draft.id));assert.equal((await readDocumentSummary(fixture.store,cs(s).id,draft.id,opts())).ok,false);assert.equal((await readDocumentSummary(fixture.store,cs(s).id,q.id,opts())).ok,true);assert.equal((await readDocumentSubmission(fixture.store,cs(s).id,sub.itemId,sub.id,opts())).ok,true);
  for(const m of ['staff','marketing','sales','finance'] as const){const other=mode(s,m);fixture=stored(other);assert.equal((await readDocumentation(fixture.store,opts())).ok,false);assert.equal((await readDocumentCase(fixture.store,cs(s).id,opts())).ok,false);denied(other,req(other,'summary-generate'),'permission');}
  s.profileId='meera';s.workspace.context.epoch++;fixture=stored(s);assert.equal((await readDocumentCase(fixture.store,cs(s).id,opts())).ok,false);assert.equal((await readDocumentSummary(fixture.store,cs(s).id,q.id,opts())).ok,false);assert.equal((await readDocumentSubmission(fixture.store,cs(s).id,sub.itemId,sub.id,opts())).ok,false);assert.equal((await readPurchaseDocuments(fixture.store,s.purchases[0].id,opts())).ok,false);
});
test('cross-case submission and summary IDs rejected even for same customer',async()=>{
  let s=shared(submit(bought().s));s=bought(mode(s,'customer'),'RO-011').s;const c2=s.documents.cases[1],sub=s.documents.submissions[0],q=s.documents.summaries[0],{store}=stored(s);
  assert.equal((await readDocumentSummary(store,c2.id,q.id,opts())).ok,false);assert.equal((await readDocumentSubmission(store,c2.id,sub.itemId,sub.id,opts())).ok,false);denied(s,req(s,'acknowledge',{summaryId:q.id,confirmed:true},{caseId:c2.id,expectedRevision:c2.revision}),'permission');
});
test('representative D05 migration preserves business records; real-time unassigned shells; repeat harmless',()=>{
  const {s}=bought();delete s.purchases[0].schedule;delete s.attempts[0].request.paymentPlan;s.finance.nextAction='failure';s.sales.nextAction='failure';s.catalog.ventures[0].description='Saved inventory edit';const {documents:discarded,...legacy}=s;assert.ok(discarded);const migrated=readDocuments(undefined,legacy,NOW);assert.equal(migrated.cases[0].origin,'system-init');assert.equal(migrated.cases[0].createdAt,NOW);assert.equal(migrated.cases[0].checklist,null);assert.equal(migrated.events.length,0);const complete={...legacy,documents:migrated};const twice=readState(JSON.stringify(complete));assert.deepEqual(twice,complete);assert.equal(twice.purchases[0].schedule,undefined);assert.deepEqual(readState(JSON.stringify(twice)),twice);
});
test('D06 migration retains inventory/campaign history, Sales visits/shared snapshots, accepted schedules and loan evidence',()=>{
  let s=newState();
  const sales=(action:SalesAction,fields:Record<string,unknown>={},child=false)=>{
    const e=s.sales.enquiries[0],q=s.sales.quotations.at(-1);
    const result=applySales(s,{requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:s.workspace.context.mode==='sales'?SALES.id:s.profileId,action,fields,...(e?{enquiryId:e.id,expectedRevision:e.revision}:{}),...(child&&q?{childId:q.id,expectedChildRevision:q.revision}:{})},NOW);
    assert.ok(result.result.ok,JSON.stringify(result.result));s=result.state;
  };
  sales('create',{customerId:s.profileId,ventureId:'grove',plotId:'RO-012',contact:{name:'Aarav Demo',email:'aarav@example.test',mobile:'+91 00000 00001'},message:'Fictional request'});
  s=mode(s,'sales');sales('follow-up',{note:'Private retained note',nextAction:'Review sample visit',followUpDate:'2026-11-25'});
  sales('visit-plan',{scheduledAt:'2026-11-24T09:00:00.000Z',location:'Project entrance',instructions:'Fictional visit'});
  sales('quote-generate');sales('quote-share',{},true);
  s=mode(s,'customer');const purchase=confirmBooking(s,{...book(s),funding:'bank'},NOW);assert.ok(purchase.purchase);s=purchase.state;
  s=mode(s,'staff');const inventory=applyStaffSave(s,{requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:STAFF.id,entity:'plot',entityId:'RO-011',expectedRevision:s.catalog.plots.find(p=>p.id==='RO-011')!.revision!,changes:{rate:700001}},NOW);assert.ok(inventory.result.ok,JSON.stringify(inventory.result));s=inventory.state;
  s=mode(s,'marketing');const c=campaignsIn(s.catalog)[0],marketing=applyMarketing(s,{requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:'marketing-team',campaignId:c.id,expectedRevision:c.revision,action:'pause',changes:{}},NOW);assert.ok(marketing.result.ok);s=marketing.state;
  s.finance.nextAction='failure';s.sales.nextAction='failure';s.workspace.nextSave='failure';s.workspace.nextMarketing='failure';s.nextPayment='failure';
  const {documents:removed,...legacy}=s;assert.ok(removed);const before=JSON.stringify(legacy),once=readState(before),twice=readState(JSON.stringify(once));
  for(const key of ['catalog','purchases','attempts','profiles','sales','workspace','finance','nextPayment'] as const)assert.deepEqual(once[key],legacy[key]);
  assert.deepEqual(twice,once);assert.equal(JSON.stringify(legacy),before);assert.equal(once.documents.cases.length,1);assert.equal(once.documents.cases[0].checklist,null);assert.equal(once.documents.cases[0].origin,'system-init');assert.equal(once.documents.events.length,0);assert.ok(once.purchases[0].schedule);assert.equal(once.documents.submissions.length,0);assert.equal(once.documents.summaries.length,0);
});
test('retirement and unassignment remain intentional on reload; corrupt original bytes retained',()=>{
  const {s}=bought();s.documents.checklists[0].status='Retired';s.documents.checklists[0].retiredAt=NOW;cs(s).checklist=null;cs(s).assignedAt=null;const re=readState(JSON.stringify(s));assert.equal(cs(re).checklist,null);assert.equal(re.documents.checklists[0].status,'Retired');
  for(const mutate of [(s:DemoState)=>{s.documents.version=99 as 1;},(s:DemoState)=>{cs(s).currentSummaryId='missing';},(s:DemoState)=>{s.documents.cases.push({...cs(s),id:'duplicate'}); }]){const bad=structuredClone(s);mutate(bad);const memory=new Memory();memory.raw=JSON.stringify(bad);const raw=memory.raw,store=new DemoStore(memory);assert.ok(store.getSnapshot().error);assert.equal(memory.raw,raw);}
});
test('profile away-and-back and reset invalidate pending mutations and reads',async()=>{
  for(const reset of [false,true]){const s=bought().s,{store}=stored(s),g=gate(),request=req(s,'submit',{itemId:'grove-customer',sampleAssetId:'sample-customer-a'}),write=documentMutation(store,request,{signal:new AbortController().signal,delay:g.delay}),read=readPurchaseDocuments(store,s.purchases[0].id,{signal:new AbortController().signal,delay:g.delay});if(reset)store.reset();else store.update(s=>mode(mode(s,'documents'),'customer'));g.release();const [a,b]=await Promise.all([write,read]);assert.ok(!a.ok&&!b.ok);assert.equal(store.getSnapshot().data.documents.submissions.length,0);}
});
test('real storage errors publish no success; lost acknowledgement replay avoids duplicate records',async()=>{
  for(const lost of [false,true]){const {s}=bought(),{store,memory}=stored(s),r=req(s,'submit',{itemId:'grove-customer',sampleAssetId:'sample-customer-a'});memory.fail=!lost;memory.lost=lost;const out=await documentMutation(store,r,opts());assert.ok(!out.ok);assert.equal(store.getSnapshot().data.documents.submissions.length,0);memory.fail=false;const retry=await documentMutation(store,r,opts());assert.ok(retry.ok);assert.equal(store.getSnapshot().data.documents.submissions.length,1);}
});
test('competing submission/review and checklist publications commit only one current version',async()=>{
  let s=bought().s;let fixture=stored(s);const r=req(s,'submit',{itemId:'grove-customer',sampleAssetId:'sample-customer-a'});const out=await Promise.all([documentMutation(fixture.store,r,opts()),documentMutation(fixture.store,{...r,requestId:createRequestId()},opts())]);assert.equal(out.filter(x=>x.ok).length,1);assert.equal(fixture.store.getSnapshot().data.documents.submissions.length,1);
  s=act(mode(newState(),'documents'),'checklist-revise');fixture=stored(s);const p=req(s,'checklist-publish',{...checklistFields(s.documents.checklists.at(-1)!)});const publications=await Promise.all([documentMutation(fixture.store,p,opts()),documentMutation(fixture.store,{...p,requestId:createRequestId()},opts())]);assert.equal(publications.filter(x=>x.ok).length,1);assert.equal(fixture.store.getSnapshot().data.documents.checklists.filter(v=>v.ventureId==='grove'&&v.status==='Active').length,1);
});
test('reset pending successful booking cannot recreate its case',async()=>{const {store}=stored(),s=store.getSnapshot().data,g=gate();const pending=simulateBooking(store,book(s),{signal:new AbortController().signal,delay:g.delay,now:()=>NOW});store.reset();g.release();await pending.catch(()=>{});assert.equal(store.getSnapshot().data.documents.cases.length,0);assert.equal(store.getSnapshot().data.purchases.length,0);});
test('document operations never alter payment, schedule, loan, registration, allocation or sales conversion',()=>{
  let s=bought().s;const original=structuredClone({purchases:s.purchases,catalog:s.catalog,sales:s.sales,finance:s.finance,attempts:s.attempts});s=review(submit(s));s=shared(s);s=act(mode(s,'customer'),'acknowledge',{summaryId:latest(s).id,confirmed:true});assert.deepEqual({purchases:s.purchases,catalog:s.catalog,sales:s.sales,finance:s.finance,attempts:s.attempts},original);
});
