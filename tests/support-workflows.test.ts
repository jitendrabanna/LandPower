import test from 'node:test';
import assert from 'node:assert/strict';
import { harness, intent, book, earlier, business, NOW } from './supportFixture.ts';
import { supportState } from '../src/domain/supportState.ts';
import { getSupportRequest, getSupportNotes, getSupportChild, getSupportPurchaseContext, listSupportRequests, listSupportCategories } from '../src/domain/supportReads.ts';
import { applySupport } from '../src/domain/supportMutations.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import type { SupportAction } from '../src/domain/supportTypes.ts';

test('D10 contradictory historical transitions and resolution heads are preserved and flagged',()=>{
  const h=harness(),{out}=h.create(),id=out.requestId!;h.mode('support');h.ok(h.act('resolve',id));h.mode('customer');h.ok(h.act('reopen',id));h.mode('support');h.ok(h.act('resolve',id));
  const good=structuredClone(h.s),bookingId=good.purchases[0].id;
  h.s.support!.requests[0].currentResolutionId=h.s.support!.resolutions[0].id;
  assert.throws(()=>getSupportRequest(h.s,bookingId,id),/latest cycle/);
  h.s=structuredClone(good);h.s.support!.events[1].status='In progress';assert.throws(()=>getSupportRequest(h.s,bookingId,id),/unsupported transition/);
  h.s=structuredClone(good);h.s.support!.resolutions[1].reviewedRevision=1;assert.throws(()=>getSupportRequest(h.s,bookingId,id),/cycle evidence/);
  h.s=structuredClone(good);h.s.support!.messages[1].kind='reply';assert.throws(()=>getSupportRequest(h.s,bookingId,id),/Resolution evidence|Message kind/);
});

test('D10 intake: confirmed owner, pending/unavailable ancillary data, immutable snapshots, independent genuine submissions and replay',()=>{
  const h=harness(),preserved=earlier(h.s),{r,out}=h.create(),id=out.requestId!;
  assert.equal(out.reference,'DEMO-SUP-00001');assert.equal(h.s.support!.messages.length,1);assert.equal(h.s.support!.events.length,1);assert.equal(h.s.support!.requests[0].initialMessageId,h.s.support!.messages[0].id);
  const replay=h.ok(r);assert.deepEqual(replay,out);assert.equal(h.s.support!.requests.length,1);
  assert.equal(h.run({...r,fields:{...r.fields,description:'Changed'}}).ok,false);h.create();assert.equal(h.s.support!.requests.length,2);
  h.s.collections!.revisions[h.s.purchases[0].id]=99;
  const ctx=getSupportPurchaseContext(h.s,h.s.purchases[0].id,id,NOW);assert.equal(ctx.financial.available,false);assert.equal(ctx.financial.outstanding,null);h.create();
  delete h.s.collections!.revisions[h.s.purchases[0].id];assert.deepEqual(earlier(h.s),preserved);
  const invalid={...r,operationId:crypto.randomUUID(),target:{...r.target,bookingId:'seeded-booked-only'}};assert.equal(h.run(invalid).ok,false);
  h.s={...h.s,profileId:'meera'};const wrong=intent(h.s,'request-create',r.target,r.expected,r.fields);assert.equal(h.run(wrong).ok,false);
});
test('D10 role boundaries deny every earlier staff role and prohibit customer impersonation',()=>{
  const h=harness(),{out}=h.create(),id=out.requestId!;
  for(const mode of ['staff','marketing','sales','finance','documents'] as const){h.mode(mode);assert.equal(h.run(h.act('reply',id)).ok,false);assert.throws(()=>getSupportRequest(h.s,h.s.purchases[0].id,id));}
  h.mode('customer');for(const action of ['start','ask','resolve','note'] as const)assert.equal(h.run(h.act(action,id)).ok,false);
  h.mode('support');for(const action of ['close','reopen'] as const)assert.equal(h.run(h.act(action,id)).ok,false);
  const c=h.s.support!.categories[0];assert.equal(h.run(intent(h.s,'request-create',{bookingId:h.s.purchases[0].id,categoryId:c.id},{categoryRevision:c.revision},{subject:'Staff cannot submit',description:'No impersonation'})).ok,false);
});
test('D10 categories: normalised duplicates including inactive, length validation, exact revision, historical labels and missing live category',()=>{
  const h=harness(),{out}=h.create(),id=out.requestId!,snapshot=structuredClone(h.s.support!.requests[0].category);h.mode('support');const c=h.s.support!.categories[0];
  h.ok(intent(h.s,'category-save',{categoryId:c.id},{categoryRevision:c.revision},{name:'  Documents renamed  ',description:'Updated public help',active:false}));
  assert.equal(h.run(intent(h.s,'category-create',{}, {},{name:'documents   RENAMED',description:'',active:true})).ok,false);
  for(const fields of [{name:' ',description:'',active:true},{name:'x'.repeat(61),description:'',active:true},{name:'New',description:'x'.repeat(241),active:true}])assert.equal(h.run(intent(h.s,'category-create',{}, {},fields)).ok,false);
  assert.deepEqual(h.s.support!.requests[0].category,snapshot);h.ok(h.act('ask',id));h.mode('customer');h.ok(h.act('reply',id));h.mode('support');h.ok(h.act('resolve',id));
  h.s.support!.categories=h.s.support!.categories.filter(x=>x.id!==c.id);h.mode('customer');h.ok(h.act('reopen',id));h.mode('support');h.ok(h.act('resolve',id));h.mode('customer');h.ok(h.act('close',id));
  assert.equal(getSupportRequest(h.s,h.s.purchases[0].id,id).category.name,snapshot.name);
});
test('D10 category review conflicts consume no scenario and all-inactive choices do not invent a fallback',()=>{
  const h=harness(),c=h.s.support!.categories[0],r=intent(h.s,'request-create',{bookingId:h.s.purchases[0].id,categoryId:c.id},{categoryRevision:c.revision},{subject:'Retain my subject',description:'Retain my text'});h.mode('support');
  h.ok(intent(h.s,'category-save',{categoryId:c.id},{categoryRevision:c.revision},{name:c.name,description:'Changed',active:true}));h.mode('customer');h.s.support!.nextAction='failure';
  const result=h.run({...r,contextEpoch:h.s.workspace.context.epoch});assert.equal(result.ok,false);assert.equal(h.s.support!.nextAction,'failure');assert.equal(r.fields.description,'Retain my text');
  h.s.support!.categories.forEach(c=>c.active=false);assert.deepEqual(listSupportCategories(h.s),[]);assert.equal(h.run({...r,contextEpoch:h.s.workspace.context.epoch}).ok,false);
});
test('D10 direct first staff reply/question/resolution performs its transition without Start work',()=>{
  for(const [action,status] of [['reply','In progress'],['ask','Awaiting customer'],['resolve','Resolved']] as const){const h=harness(),{out}=h.create();h.mode('support');h.ok(h.act(action,out.requestId!));assert.equal(h.s.support!.requests[0].status,status);assert.equal(h.s.support!.messages.length,2);assert.equal(getSupportRequest(h.s,h.s.purchases[0].id,out.requestId!).timeline.length,2);}
});
test('D10 replies preserve New/In progress, owner resumes waiting, staff reply stays waiting; private notes never transition',()=>{
  const h=harness(),{out}=h.create(),id=out.requestId!;h.ok(h.act('reply',id));assert.equal(h.s.support!.requests[0].status,'New');h.mode('support');h.ok(h.act('note',id,'PRIVATE'));assert.equal(h.s.support!.requests[0].status,'New');h.ok(h.act('ask',id));h.ok(h.act('reply',id));assert.equal(h.s.support!.requests[0].status,'Awaiting customer');h.mode('customer');h.ok(h.act('reply',id));assert.equal(h.s.support!.requests[0].status,'In progress');h.ok(h.act('reply',id));assert.equal(h.s.support!.requests[0].status,'In progress');
});
test('D10 two immutable resolution cycles, exact owner closure, terminal Closed and no private-note invalidation',()=>{
  const h=harness(),{out}=h.create(),id=out.requestId!;h.mode('support');const resolve=h.act('resolve',id,'First resolution');h.ok(resolve);h.mode('customer');const oldClose=h.act('close',id);h.ok(h.act('reopen',id,'Still need help'));assert.equal(h.s.support!.requests[0].currentResolutionId,null);
  h.mode('support');h.ok({...resolve,contextEpoch:h.s.workspace.context.epoch});assert.equal(h.s.support!.requests[0].status,'In progress');assert.equal(h.s.support!.resolutions.length,1);
  h.ok(h.act('resolve',id,'Second resolution'));h.mode('customer');assert.equal(h.run({...oldClose,contextEpoch:h.s.workspace.context.epoch}).ok,false);const close=h.act('close',id),revision=h.s.support!.requests[0].publicRevision,at=h.s.support!.requests[0].lastPublicAt;
  h.mode('support');h.ok(h.act('note',id,'PRIVATE after resolution'));assert.equal(h.s.support!.requests[0].publicRevision,revision);assert.equal(h.s.support!.requests[0].lastPublicAt,at);h.mode('customer');h.ok({...close,contextEpoch:h.s.workspace.context.epoch});
  assert.equal(h.s.support!.closures[0].resolutionId,h.s.support!.resolutions[1].id);assert.equal(h.s.support!.resolutions[0].messageId,h.s.support!.reopenings[0].resolutionId.replace('SUP-RES-','SUP-MSG-'));
  for(const role of ['customer','support'] as const){h.mode(role);for(const action of ['reply','note','start','ask','resolve','reopen','close'] as SupportAction[])assert.equal(h.run(h.act(action,id)).ok,false);}
});
test('D10 public concurrency rejects stale resolution/reply and permits independent private appends',()=>{
  const h=harness(),{out}=h.create(),id=out.requestId!;h.mode('support');const resolve=h.act('resolve',id),reply=h.act('reply',id);h.ok(h.act('reply',id,'New information'));assert.equal(h.run(resolve).ok,false);assert.equal(h.run(reply).ok,false);
  const n1=h.act('note',id,'one'),n2=h.act('note',id,'two');h.ok(n1);h.ok(n2);assert.equal(h.s.support!.notes.length,2);
  const stale=h.act('reply',id);h.ok(h.act('resolve',id));assert.equal(h.run(stale).ok,false);h.mode('customer');const close=h.act('close',id),reopen=h.act('reopen',id);h.ok(close);assert.equal(h.run(reopen).ok,false);
});
test('D10 follow-ups have exact Closed parent/booking, separate histories and multiple genuine children',()=>{
  const h=harness(),{out}=h.create(),id=out.requestId!;h.mode('support');h.ok(h.act('note',id,'PRIVATE parent'));h.ok(h.act('resolve',id));h.mode('customer');h.ok(h.act('close',id));const parent=structuredClone(getSupportRequest(h.s,h.s.purchases[0].id,id));
  const a=h.create(undefined,{relatedClosedRequestId:id}),b=h.create(undefined,{relatedClosedRequestId:id});assert.notEqual(a.out.requestId,b.out.requestId);
  const after=getSupportRequest(h.s,h.s.purchases[0].id,id);assert.deepEqual(after.timeline,parent.timeline);assert.equal(after.related.length,2);assert.equal(getSupportRequest(h.s,h.s.purchases[0].id,a.out.requestId!).timeline.length,1);
  h.s=book(h.s,'RO-011');const c=h.s.support!.categories[0];assert.equal(h.run(intent(h.s,'request-create',{bookingId:h.s.purchases[1].id,categoryId:c.id},{categoryRevision:c.revision},{subject:'Wrong parent',description:'Same owner, wrong purchase',relatedClosedRequestId:id})).ok,false);
});
test('D10 exact child permissions and public projections omit private notes and technical outcomes',()=>{
  const h=harness(),{out}=h.create(),id=out.requestId!,other=h.create().out.requestId!;h.mode('support');h.ok(h.act('note',id,'PRIVATE SECRET'));h.ok(h.act('resolve',id));const note=h.s.support!.notes[0];assert.equal(getSupportNotes(h.s,h.s.purchases[0].id,id)[0].body,'PRIVATE SECRET');h.mode('customer');
  const view=getSupportRequest(h.s,h.s.purchases[0].id,id);assert.ok(!JSON.stringify(view).includes('PRIVATE'));assert.ok(!JSON.stringify(view).includes('operationId'));assert.throws(()=>getSupportChild(h.s,h.s.purchases[0].id,id,'note',note.id));assert.throws(()=>getSupportChild(h.s,h.s.purchases[0].id,other,'message',h.s.support!.messages[0].id));assert.throws(()=>getSupportChild(h.s,h.s.purchases[0].id,other,'resolution',h.s.support!.resolutions[0].id));
  h.s={...h.s,profileId:'meera'};assert.throws(()=>getSupportRequest(h.s,h.s.purchases[0].id,id));assert.equal(listSupportRequests(h.s).rows.length,0);
});
test('D10 chronology uses ordered equal instants and rejects backwards prerequisites without consuming failure',()=>{
  const h=harness(),{out}=h.create();h.mode('support');h.ok(h.act('reply',out.requestId!));h.ok(h.act('ask',out.requestId!));const t=getSupportRequest(h.s,h.s.purchases[0].id,out.requestId!).timeline;assert.equal(new Set(t.map(e=>e.at)).size,1);assert.deepEqual(t.map(e=>e.order),[1,2,3]);h.s.support!.nextAction='failure';assert.equal(h.run(h.act('resolve',out.requestId!),'2029-01-01T00:00:00.000Z').ok,false);assert.equal(h.s.support!.nextAction,'failure');
});
test('D10 all conversation failure outcomes are atomic; exact failure replay and fresh retry are independent',()=>{
  for(const action of ['start','reply','ask','resolve','note','close','reopen'] as const){const h=harness(),{out}=h.create(),id=out.requestId!;h.mode('support');if(['close','reopen'].includes(action)){h.ok(h.act('resolve',id));h.mode('customer');}const r=h.act(action,id),before=business(h.s),source=earlier(h.s);h.s.support!.nextAction='failure';const failed=h.run(r);assert.equal(failed.ok,false);assert.deepEqual(business(h.s),before);assert.deepEqual(earlier(h.s),source);assert.equal(h.s.support!.nextAction,'success');assert.deepEqual(h.run(r),failed);h.ok({...r,operationId:crypto.randomUUID()});}
});
test('D10 failed first request creation is replayable through its parent with no nonexistent request',()=>{
  const h=harness(),c=h.s.support!.categories[0],r=intent(h.s,'request-create',{bookingId:h.s.purchases[0].id,categoryId:c.id},{categoryRevision:c.revision},{subject:'Failure',description:'Keep entered text'});h.s.support!.nextAction='failure';const f=h.run(r);assert.equal(f.ok,false);assert.equal(h.s.support!.requests.length,0);assert.deepEqual(h.run(r),f);assert.equal(h.s.support!.operations.length,1);assert.equal(h.run({...r,fields:{...r.fields,subject:'changed'}}).ok,false);h.ok({...r,operationId:crypto.randomUUID()});
});
test('D10 intake replay survives closure and inactive category without changing current history',()=>{
  const h=harness(),{r,out}=h.create(),id=out.requestId!;h.mode('support');h.ok(h.act('resolve',id));const c=h.s.support!.categories[0];h.ok(intent(h.s,'category-save',{categoryId:c.id},{categoryRevision:c.revision},{name:c.name,description:'',active:false}));h.mode('customer');h.ok(h.act('close',id));const before=structuredClone(h.s.support);h.ok({...r,contextEpoch:h.s.workspace.context.epoch});assert.deepEqual(h.s.support,before);
});
test('D10 unsupported fields, HTML, file paths, author/time overrides and immutable request changes are rejected',()=>{
  const h=harness(),{out}=h.create();h.mode('support');const r=h.act('reply',out.requestId!);for(const fields of [{body:'<script>bad</script>'},{body:'file:///private'},{body:'hello',author:'meera'},{body:'hello',at:NOW},{body:'hello',subject:'overwrite'}])assert.equal(h.run({...r,fields}).ok,false);assert.equal(applySupport(setDemoMode(h.s,'customer'),r,NOW).result.ok,false);assert.equal(supportState(h.s).messages.length,1);
});
