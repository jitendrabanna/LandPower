import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { harness,intent,book,business,earlier,NOW } from './supportFixture.ts';
import { getProjectUpdateHistory,getProjectUpdateVersion,listProjectUpdates } from '../src/domain/supportReads.ts';
import { supportTargetDate } from '../src/utils/supportFormat.ts';
import { calendarDate } from '../src/domain/supportState.ts';

test('D10 multiple update families per venture, atomic publication, one Draft and Published, correction history and successful replay',()=>{
  const h=harness(),a=h.update(),b=h.update();assert.notEqual(a.familyId,b.familyId);const createCount=h.s.support!.families.length;
  const publish=h.version('update-publish',a.familyId!);h.ok(publish);const old=structuredClone(h.s.support!.versions[0]);
  h.mode('customer');assert.equal(listProjectUpdates(h.s,'grove',h.s.purchases[0].id).rows.length,1);h.mode('support');
  const correction=h.version('update-correct',a.familyId!);const draft=h.ok(correction);h.ok({...correction,operationId:crypto.randomUUID()});assert.equal(h.s.support!.versions.filter(v=>v.familyId===a.familyId&&v.state==='Draft').length,1);
  h.mode('customer');assert.equal(listProjectUpdates(h.s,'grove',h.s.purchases[0].id).rows[0].id,old.id);assert.throws(()=>getProjectUpdateVersion(h.s,a.familyId!,draft.versionId!,h.s.purchases[0].id));h.mode('support');
  assert.equal(h.run(h.version('update-publish',a.familyId!)).ok,false);
  h.ok(h.version('update-save',a.familyId!,{title:'Corrected public update',body:'Corrected fictional information',targetDate:'',correctionReason:'Corrected the illustrative target date.'}));
  const replacement=h.version('update-publish',a.familyId!);h.ok(replacement);assert.deepEqual(h.s.support!.versions.find(v=>v.id===old.id),{...old,state:'Superseded'});const before=structuredClone(h.s.support);h.ok({...publish,contextEpoch:h.s.workspace.context.epoch});assert.deepEqual(h.s.support,before);assert.equal(h.s.support!.families.length,createCount);
  h.mode('customer');const history=getProjectUpdateHistory(h.s,a.familyId!,h.s.purchases[0].id);assert.equal(history.length,2);assert.equal(history[0].targetDate,'');assert.equal(history[1].targetDate,'2020-02-29');assert.equal(listProjectUpdates(h.s,'grove',h.s.purchases[0].id).rows[0].title,'Corrected public update');
});
test('D10 update publish/discard failure is atomic and independent, stale editor cannot overwrite newer Draft',()=>{
  const h=harness(),a=h.update();h.ok(h.version('update-publish',a.familyId!));h.ok(h.version('update-correct',a.familyId!));const stale=h.version('update-save',a.familyId!,{title:'Stale',body:'stale',targetDate:'',correctionReason:'Reason'});h.ok(h.version('update-save',a.familyId!,{title:'Latest',body:'Latest text',targetDate:'2027-01-01',correctionReason:'Public reason'}));assert.equal(h.run(stale).ok,false);
  for(const action of ['update-publish','update-discard'] as const){const r=h.version(action,a.familyId!,action==='update-discard'?{confirmed:true}:{}),before=business(h.s),source=earlier(h.s);h.s.support!.nextAction='failure';assert.equal(h.run(r).ok,false);assert.deepEqual(business(h.s),before);assert.deepEqual(earlier(h.s),source);assert.equal(h.s.support!.nextAction,'success');}
  h.ok(h.version('update-discard',a.familyId!,{confirmed:true}));assert.equal(h.s.support!.versions[1].state,'Discarded');assert.equal(h.s.support!.families[0].publishedId,h.s.support!.versions[0].id);h.mode('customer');assert.throws(()=>getProjectUpdateVersion(h.s,a.familyId!,h.s.support!.versions[1].id,h.s.purchases[0].id));
});
test('D10 competing publications and correction preparations preserve unique current versions; no-op returns consume nothing',()=>{
  const h=harness(),a=h.update(),p1=h.version('update-publish',a.familyId!),p2=h.version('update-publish',a.familyId!);h.ok(p1);h.s.support!.nextAction='failure';assert.equal(h.run(p2).ok,false);assert.equal(h.s.support!.nextAction,'failure');h.s.support!.nextAction='success';
  h.ok(h.version('update-correct',a.familyId!));const before=structuredClone(h.s.support);h.s.support!.nextAction='failure';const existing=h.ok(h.version('update-correct',a.familyId!));assert.equal(existing.unchanged,true);assert.equal(h.s.support!.versions.length,before!.versions.length);assert.equal(h.s.support!.nextAction,'failure');
  const v=h.s.support!.versions[1];const noOp=h.ok(h.version('update-save',a.familyId!,{title:v.title,body:v.body,targetDate:v.targetDate,correctionReason:v.correctionReason}));assert.equal(noOp.unchanged,true);assert.equal(h.s.support!.nextAction,'failure');
});
test('D10 update membership uses stable venture and exact selected purchase; pre-booking publications and aggregate dedup work',()=>{
  const h=harness(),a=h.update('meadows');h.ok(h.version('update-publish',a.familyId!));h.mode('customer');assert.throws(()=>getProjectUpdateVersion(h.s,a.familyId!,a.versionId!,h.s.purchases[0].id));
  h.s=book(h.s,'B-01');h.s=book(h.s,'B-02');const id=h.s.purchases[1].id;
  // A legitimate later purchase sees already-published history without recipient records.
  assert.equal(getProjectUpdateVersion(h.s,a.familyId!,a.versionId!,id).title,'Fictional venture information');assert.equal(listProjectUpdates(h.s).rows.length,1);assert.throws(()=>getProjectUpdateHistory(h.s,a.familyId!,h.s.purchases[0].id));
  h.s={...h.s,profileId:'meera'};assert.throws(()=>getProjectUpdateVersion(h.s,a.familyId!,a.versionId!));assert.equal(listProjectUpdates(h.s).rows.length,0);
  h.mode('support');const move=intent(h.s,'update-correct',{familyId:a.familyId!,ventureId:'grove'},{familyRevision:h.s.support!.families[0].revision},{});assert.equal(h.run(move).ok,false);
});
test('D10 publishing status labels alone cannot expose an unshared Draft or mismatched parent',()=>{
  const h=harness(),a=h.update(),b=h.update();h.s.support!.versions[0].state='Published';h.s.support!.families[0].draftId=null;h.s.support!.families[0].publishedId=a.versionId!;h.mode('customer');assert.throws(()=>getProjectUpdateVersion(h.s,a.familyId!,a.versionId!,h.s.purchases[0].id));assert.throws(()=>getProjectUpdateVersion(h.s,b.familyId!,a.versionId!,h.s.purchases[0].id));assert.match(listProjectUpdates(h.s,'grove').issue,/review/);
});
test('D10 target dates validate leap/calendar dates and render identically in UTC, Los Angeles and Auckland',()=>{
  for(const value of ['','2020-02-29','2030-01-01','1990-12-31'])assert.ok(calendarDate(value));for(const value of ['2027-02-29','2030-04-31','2026-13-01','0000-01-01','2026-01-01T10:00'])assert.equal(calendarDate(value),false);
  assert.equal(supportTargetDate(''),'No target date');const outputs=['UTC','America/Los_Angeles','Pacific/Auckland'].map(TZ=>{const r=spawnSync(process.execPath,['--input-type=module','-e',"import {supportTargetDate} from './src/utils/supportFormat.ts'; console.log(supportTargetDate('2020-02-29'));"],{cwd:process.cwd(),encoding:'utf8',env:{...process.env,TZ}});assert.equal(r.status,0,r.stderr);return r.stdout.trim();});assert.equal(new Set(outputs).size,1);
});
test('D10 reads and date passage have no side effects, Draft edits do not reorder customer publication feed',()=>{
  const h=harness(),a=h.update(),b=h.update();h.ok(h.version('update-publish',a.familyId!),NOW);h.ok(h.version('update-publish',b.familyId!),NOW);h.mode('customer');const before=structuredClone(h.s);assert.deepEqual(listProjectUpdates(h.s).rows.map(v=>v.familyId),[b.familyId,a.familyId]);getProjectUpdateHistory(h.s,a.familyId!);getProjectUpdateVersion(h.s,b.familyId!,b.versionId!);assert.deepEqual(h.s,before);h.mode('support');h.ok(h.version('update-correct',a.familyId!));h.ok(h.version('update-save',a.familyId!,{title:'Unpublished changes',body:'Still private',targetDate:'',correctionReason:'Reason'}));h.mode('customer');assert.deepEqual(listProjectUpdates(h.s).rows.map(v=>v.familyId),[b.familyId,a.familyId]);
});
test('D10 failed first update creation replays through venture; save and category no-op do not consume controls',()=>{
  const h=harness();h.mode('support');const r=intent(h.s,'update-create',{ventureId:'grove'},{},{title:'Draft',body:'Text',targetDate:'',correctionReason:''});h.s.support!.nextAction='failure';const failed=h.run(r);assert.equal(failed.ok,false);assert.equal(h.s.support!.families.length,0);assert.deepEqual(h.run(r),failed);const c=h.s.support!.categories[0];h.s.support!.nextAction='failure';assert.equal(h.ok(intent(h.s,'category-save',{categoryId:c.id},{categoryRevision:c.revision},{name:c.name,description:c.description,active:c.active})).unchanged,true);assert.equal(h.s.support!.nextAction,'failure');
});
