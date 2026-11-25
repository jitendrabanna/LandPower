import test from 'node:test';
import assert from 'node:assert/strict';
import { newState } from '../src/domain/booking.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import { DemoStore, readState } from '../src/persistence/demoStorage.ts';
import { ManagementSession } from '../src/services/mockManagementService.ts';
import { defaultManagementQuery } from '../src/domain/managementDefinitions.ts';
import { CAPTURE, bookManagement } from './managementFixture.ts';
import type { DemoMode, DemoState } from '../src/domain/types.ts';
class Memory {raw:string|null;reads=0;writes=0;failRead=false;failWrite=false;constructor(s:DemoState){this.raw=JSON.stringify(s);}getItem(){this.reads++;if(this.failRead)throw Error('Read unavailable');return this.raw;}setItem(_k:string,v:string){if(this.failWrite)throw Error('Write unavailable');this.raw=v;this.writes++;}}
function setup(){const s=setDemoMode(bookManagement(newState(),'B-01',100000000,'2026-11-01T06:00:00.000Z'),'management');const memory=new Memory(s),store=new DemoStore(memory),session=new ManagementSession(store);return {memory,store,session};}
const quick={delay:async()=>{},now:()=>CAPTURE};
function deferred(){let release=()=>{};const promise=new Promise<void>(resolve=>{release=resolve;});return {release,options:{delay:()=>promise,now:()=>CAPTURE}};}
const q=()=>defaultManagementQuery('2026-11-24');
const business=(s:DemoState)=>{const copy=structuredClone(s);delete copy.management;return copy;};

test('invalid explicit refresh before first capture preserves Failure; valid failure leaves no invented snapshot',async()=>{
  const {store,session}=setup();store.update(s=>({...s,management:{...s.management!,nextRefresh:'failure'}}));const bad=await session.capture(true,quick,{...q(),report:'bookings',start:'2026-02-30'});assert.ok(!bad.ok&&bad.code==='filter');assert.equal(store.getSnapshot().data.management!.nextRefresh,'failure');assert.throws(()=>session.snapshot());const failed=await session.capture(true,quick,q());assert.ok(!failed.ok&&failed.code==='simulated');assert.equal(store.getSnapshot().data.management!.nextRefresh,'success');assert.throws(()=>session.snapshot());session.close();
});

test('explicit refresh with missing saved storage cannot silently reseed or persist a report',async()=>{
  const {memory,session}=setup();const first=await session.capture(false,quick);assert.ok(first.ok);memory.raw=null;const writes=memory.writes;const result=await session.capture(true,quick);assert.ok(!result.ok&&result.code==='unavailable');assert.equal(memory.raw,null);assert.equal(memory.writes,writes);assert.equal(session.snapshot().id,first.value.id);session.close();
});

test('only Management can capture; all other roles reject before reading or consuming',async()=>{
  for(const mode of ['customer','staff','marketing','sales','finance','documents','support'] as DemoMode[]){const {store,memory,session}=setup();session.close();store.update(s=>setDemoMode(s,mode));const before=memory.raw,reads=memory.reads,other=new ManagementSession(store);const r=await other.capture(true,quick);assert.ok(!r.ok&&r.code==='permission');assert.equal(memory.raw,before);assert.equal(memory.reads,reads);other.close();}
});
test('capture reads saved state once; queries, detail and export never reread or mutate it',async()=>{
  const {memory,store,session}=setup(),before=business(store.getSnapshot().data),reads=memory.reads,writes=memory.writes;
  const r=await session.capture(false,quick);assert.ok(r.ok);assert.equal(memory.reads,reads+1);const snap=r.value;
  const report=session.derive(snap.id,{...q(),report:'purchases'});assert.equal(report.count,1);
  assert.ok((await session.detail(snap.id,{...q(),report:'purchases'},report.rows[0].key,quick)).ok);
  const csv=await session.prepareExport(snap.id,q(),quick);assert.ok(csv.ok);session.validateDownload(csv.value);
  assert.equal(memory.reads,reads+1);assert.equal(memory.writes,writes);assert.deepEqual(business(store.getSnapshot().data),before);session.close();
});
test('failure retains old snapshot/time; only explicit refresh consumes its setting; duplicate refresh shares result',async()=>{
  const {store,memory,session}=setup();store.update(s=>({...s,management:{...s.management!,nextRefresh:'failure'}}));const before=business(store.getSnapshot().data);
  const first=await session.capture(false,quick);assert.ok(first.ok);assert.equal(store.getSnapshot().data.management!.nextRefresh,'failure');
  const d=deferred(),a=session.capture(true,d.options),b=session.capture(true,d.options);assert.equal(a,b);const writes=memory.writes;d.release();const failed=await a;assert.ok(!failed.ok&&failed.code==='simulated');assert.equal(memory.writes,writes+1);assert.equal(session.snapshot().id,first.value.id);assert.equal(session.snapshot().capturedAt,CAPTURE);assert.equal(store.getSnapshot().data.management!.nextRefresh,'success');
  const exported=await session.prepareExport(first.value.id,{...q(),venture:'meadows'},quick);assert.ok(exported.ok);assert.match(exported.value.text,/Refresh failed/);
  assert.deepEqual(business(store.getSnapshot().data),before);
  const next=await session.capture(true,{...quick,now:()=> '2026-11-25T10:00:00.000Z'});assert.ok(next.ok);assert.notEqual(next.value.id,first.value.id);assert.throws(()=>session.snapshot(first.value.id));session.close();
});
test('source changes never mix newer cards, rows or export; a successful refresh replaces them',async()=>{
  const {store,session}=setup(),r=await session.capture(false,quick);assert.ok(r.ok);const old=session.derive(r.value.id,q()).rows.find(r=>r.key==='B-02')!;
  store.update(s=>({...s,revision:s.revision+1,catalog:{...s.catalog,plots:s.catalog.plots.map(p=>p.id==='B-02'?{...p,initialStatus:'Held' as const}:p)}}));
  assert.equal(session.derive(r.value.id,q()).rows.find(r=>r.key==='B-02')!.cells.status,old.cells.status);
  const csv=await session.prepareExport(r.value.id,{...q(),search:'B-02'},quick);assert.ok(csv.ok);assert.match(session.staleLabel(CAPTURE),/changed/);
  const refreshed=await session.capture(true,quick);assert.ok(refreshed.ok);assert.equal(session.derive(refreshed.value.id,q()).rows.find(r=>r.key==='B-02')!.cells.status,'Held');session.close();
});
test('A-B-A view changes cancel obsolete refresh without consuming Failure and retain global snapshot',async()=>{
  const {session,store}=setup();const r=await session.capture(false,quick);assert.ok(r.ok);store.update(s=>({...s,management:{...s.management!,nextRefresh:'failure'}}));const d=deferred(),pending=session.capture(true,d.options);session.advanceView();session.advanceView();d.release();const result=await pending;assert.ok(!result.ok&&result.code==='stale');assert.equal(store.getSnapshot().data.management!.nextRefresh,'failure');assert.equal(session.snapshot().id,r.value.id);assert.equal(session.derive(r.value.id,{...q(),venture:'grove'}).rows.every(r=>r.ventureId==='grove'),true);session.close();
});
test('obsolete initial capture can restart normally without consuming the refresh scenario',async()=>{
  const {session,store}=setup();store.update(s=>({...s,management:{...s.management!,nextRefresh:'failure'}}));const d=deferred(),old=session.capture(false,d.options);session.advanceView();d.release();assert.ok(!(await old).ok);const current=await session.capture(false,quick);assert.ok(current.ok);assert.equal(store.getSnapshot().data.management!.nextRefresh,'failure');session.close();
});
test('profile away/back, reset and Management exit invalidate snapshots and pending downloads',async()=>{
  for(const kind of ['profile','reset','exit']){const {session,store}=setup(),r=await session.capture(false,quick);assert.ok(r.ok);const file=await session.prepareExport(r.value.id,q(),quick);assert.ok(file.ok);const d=deferred(),pending=session.prepareExport(r.value.id,q(),d.options);
    if(kind==='profile'){store.update(s=>setDemoMode(s,'finance'));store.update(s=>setDemoMode(s,'management'));}else if(kind==='reset')store.reset();else session.close();d.release();assert.ok(!(await pending).ok);assert.throws(()=>session.validateDownload(file.value));assert.throws(()=>session.snapshot(r.value.id));}
});
test('successful intervening snapshot replacement and filter changes cancel prepared exports',async()=>{
  const {session}=setup();const r=await session.capture(false,quick);assert.ok(r.ok);const file=await session.prepareExport(r.value.id,q(),quick);assert.ok(file.ok);session.advanceView();assert.throws(()=>session.validateDownload(file.value));
  const file2=await session.prepareExport(r.value.id,q(),quick);assert.ok(file2.ok);await session.capture(true,quick);assert.throws(()=>session.validateDownload(file2.value));session.close();
});
test('wrong snapshot, row, scope and invalid period are denied without scenario consumption',async()=>{
  const {session,store}=setup();const r=await session.capture(false,quick);assert.ok(r.ok);store.update(s=>({...s,management:{...s.management!,nextRefresh:'failure'}}));
  assert.throws(()=>session.derive('guessed',q()));assert.throws(()=>session.derive(r.value.id,{...q(),venture:'unknown'}));
  assert.ok(!(await session.detail(r.value.id,{...q(),venture:'grove'},'B-01',quick)).ok);
  const invalid=await session.capture(true,quick,{...q(),report:'bookings',start:'2026-12-01',end:'2026-11-01'});assert.ok(!invalid.ok&&invalid.code==='filter');assert.equal(store.getSnapshot().data.management!.nextRefresh,'failure');session.close();
});
test('read/write failures neither reseed nor publish success; no-prior capture stays unavailable',async()=>{
  const {session,store,memory}=setup();const prior=memory.raw;memory.failRead=true;const first=await session.capture(false,quick);assert.ok(!first.ok&&first.code==='unavailable');assert.throws(()=>session.snapshot());assert.equal(memory.raw,prior);memory.failRead=false;const good=await session.capture(false,quick);assert.ok(good.ok);
  store.update(s=>({...s,management:{...s.management!,nextRefresh:'failure'}}));const before=memory.raw;memory.failWrite=true;const failed=await session.capture(true,quick);assert.ok(!failed.ok&&failed.code==='unavailable');assert.equal(memory.raw,before);assert.equal(session.snapshot().id,good.value.id);assert.equal(store.getSnapshot().data.management!.nextRefresh,'failure');memory.failWrite=false;memory.raw=null;const missing=await session.capture(false,quick);assert.ok(!missing.ok);assert.equal(memory.raw,null);session.close();
});
test('repeated migration adds only role/control and preserves D10 data and edited settings',()=>{
  const s=bookManagement(newState(),'B-01',4000000,'2026-11-01T06:00:00.000Z');delete s.management;const once=readState(JSON.stringify(s)),twice=readState(JSON.stringify(once));assert.deepEqual(once,twice);assert.deepEqual(business(once),business(s));once.management!.nextRefresh='failure';assert.equal(readState(JSON.stringify(once)).management!.nextRefresh,'failure');
});
test('all reporting operations preserve prior business records and independent controls',async()=>{
  const {session,store,memory}=setup();store.update(s=>({...s,nextPayment:'failure',workspace:{...s.workspace,nextSave:'failure'},documents:{...s.documents,nextAction:'failure'},management:{...s.management!,nextRefresh:'failure'}}));const before=business(store.getSnapshot().data);const r=await session.capture(false,quick);assert.ok(r.ok);session.derive(r.value.id,q());await session.detail(r.value.id,q(),r.value.reports.inventory[0].key,quick);await session.prepareExport(r.value.id,q(),quick);await session.capture(true,quick);await session.capture(true,quick);assert.deepEqual(business(readState(memory.raw!)),before);session.close();
});
