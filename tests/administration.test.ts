import test from 'node:test';
import assert from 'node:assert/strict';
import { newState } from '../src/domain/booking.ts';
import { readState } from '../src/persistence/demoStorage.ts';
import { STAFF_ROLES,STAFF_SEEDS,currentStaff,selectStaff,activeStaffChoices,permits } from '../src/domain/staffAccess.ts';
import { publicContact,canonicalContact,readAdministration,readAdminHistory,administrationTerminal } from '../src/domain/administration.ts';
import { applyStaffSave } from '../src/domain/workspace.ts';
import { applyMarketing } from '../src/domain/marketing.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { harness,sourceData,HOME,content,request, NOW } from './websiteFixture.ts';
import { readWebsitePreview, readWebsiteAuthoring } from '../src/domain/websiteReads.ts';
import { applyWebsite } from '../src/domain/websiteMutations.ts';
import { handoverFixture } from './handoverFixture.ts';
import { adminState,intent,apply,changed,sources,contacts,AT } from './administrationFixture.ts';

test('canonical matrix and active choices contain eight fixed roles, minimal fields and stable IDs',()=>{
 const s=adminState();assert.equal(STAFF_ROLES.length,8);assert.equal(new Set(STAFF_SEEDS.map(x=>x.id)).size,8);
 for(const choice of activeStaffChoices(s)){assert.deepEqual(Object.keys(choice).sort(),['id','label','name','role']);const selected=selectStaff(s,choice.id);for(const r of STAFF_ROLES)for(const cap of r.capabilities)assert.equal(permits(selected,cap),r.id===choice.role);}
});
test('only Administration can read/edit directory/history; forged mode and customer targets reject',()=>{
 for(const p of STAFF_SEEDS.filter(p=>p.role!=='administration-editor')){const s=selectStaff(adminState(),p.id);assert.throws(()=>readAdministration(s));assert.throws(()=>readAdminHistory(s));assert.equal(apply(s,intent(s)).result.ok,false);}
 const s=adminState(),r=intent(s);for(const id of ['aarav','missing'])assert.equal(apply(s,{...r,targetId:id,action:'staff'}).result.ok,false);
 s.workspace.context.mode='finance';assert.equal(currentStaff(s),null);assert.throws(()=>readAdministration(s));
});
test('compound staff edits and immutable pre-change actor history; self rename keeps access',()=>{
 let s=adminState();const old=structuredClone(s.staffAccess!.staff[0]);s=changed(s,old.id,{name:'  नई टीम Ω  ',role:'sales-editor',active:false});const p=s.staffAccess!.staff[0];assert.deepEqual(p,{...old,name:'नई टीम Ω',role:'sales-editor',active:false,revision:1,accessRevision:1});
 const e=s.administration!.events[0];assert.deepEqual(e.before,{name:old.name,role:old.role,active:true});assert.equal(e.at,AT);assert.equal(e.actor.name,'Administration Team (Demo)');
 s=changed(s,'administration-team',{name:'New administrator label'});assert.equal(s.administration!.events[1].actor.name,'Administration Team (Demo)');assert.equal(currentStaff(s)!.accessRevision,0);s=changed(s,'contacts',{});assert.equal(s.administration!.events[2].actor.name,'New administrator label');
});
test('bad names/roles/types/extra fields reject atomically without scenario consumption',()=>{
 const s=adminState();s.administration!.nextAction='failure';
 for(const patch of [{name:''},{name:'x'.repeat(81)},{name:'x\ny'},{name:42},{role:'customer'},{role:['sales-editor','finance-editor']},{role:'unknown'},{active:'true'},{permissions:['all']},{email:'private@example.test'}]){const out=apply(s,intent(s,'finance-team',patch));assert.equal(out.result.ok,false);assert.deepEqual(out.state,s);}
});
test('self-lockout and serialized competing administrator edits preserve an active administrator',()=>{
 let s=adminState();for(const patch of [{active:false},{role:'finance-editor'}])assert.equal(apply(s,intent(s,'administration-team',patch)).result.ok,false);
 s=changed(s,'finance-team',{role:'administration-editor'});const first=intent(s,'finance-team',{active:false});const other=selectStaff(s,'finance-team'),second=intent(other,'administration-team',{active:false});s=apply(s,first).state;
 const stale={...s,workspace:{...s.workspace,context:other.workspace.context}};assert.equal(apply(stale,second).result.ok,false);assert.equal(s.staffAccess!.staff.filter(p=>p.active&&p.role==='administration-editor').length,1);
});
test('reassignment/empty department persists, inactive selection fails, restoration advances access revision',()=>{
 let s=changed(adminState(),'finance-team',{role:'sales-editor'});assert.equal(activeStaffChoices(s).some(p=>p.role==='finance-editor'),false);let selected=selectStaff(s,'finance-team');assert.equal(selected.workspace.context.mode,'sales');assert.equal(permits(selected,'plans'),false);
 s=changed(s,'finance-team',{active:false});assert.throws(()=>selectStaff(s,'finance-team'));s=changed(s,'finance-team',{active:true,role:'finance-editor'});assert.equal(s.staffAccess!.staff.find(p=>p.id==='finance-team')!.accessRevision,3);
 selected=readState(JSON.stringify(selectStaff(s,'finance-team')));assert.equal(currentStaff(selected)?.role,'finance-editor');assert.deepEqual(selected.staffAccess,s.staffAccess);
});
test('reassigned Inventory and Marketing writes use current stable identity and frozen action-time names',()=>{
 let s=changed(adminState(),'finance-team',{role:'inventory-editor',name:'Prepared inventory specialist'});s=selectStaff(s,'finance-team');const v=s.catalog.ventures[0];
 const a=applyStaffSave(s,{requestId:createRequestId(),generation:s.generation,actorId:'finance-team',contextEpoch:s.workspace.context.epoch,entity:'venture',entityId:v.id,expectedRevision:v.revision??0,changes:{description:'Fictional updated description'}},AT);
 assert.ok(a.result.ok,JSON.stringify(a.result));s=a.state;assert.equal(s.workspace.history[0].staff.name,'Prepared inventory specialist');const history=structuredClone(s.workspace.history);
 s=changed(selectStaff(s,'administration-team'),'finance-team',{name:'Renamed later',role:'campaign-editor'});assert.deepEqual(s.workspace.history,history);assert.deepEqual(readState(JSON.stringify(s)).workspace.history,history);
 s=selectStaff(s,'finance-team');const out=applyMarketing(s,{requestId:createRequestId(),generation:s.generation,actorId:'finance-team',contextEpoch:s.workspace.context.epoch,action:'save',campaignId:'D13-campaign',expectedRevision:null,changes:{title:'Fictional presentation',message:'A fictional presentation change'}},AT);
 assert.ok(out.result.ok,JSON.stringify(out.result));assert.equal(out.state.workspace.history[0].staff.id,'finance-team');assert.equal(out.state.workspace.history[0].staff.name,'Renamed later');
});
test('contact canonicalization, limits and unknown-field rejection; no links or external validation',()=>{
 assert.deepEqual(canonicalContact({supportEmail:'  ',supportPhone:'',officeHoursText:null}),{supportEmail:null,supportPhone:null,officeHoursText:null});assert.deepEqual(canonicalContact(contacts),contacts);
 for(const patch of [{supportEmail:'two@example.test other@example.test'},{supportEmail:'x'.repeat(255)},{supportPhone:'1234567'},{supportPhone:'+12+34567890'},{supportPhone:'1234567890123456'},{officeHoursText:'x'.repeat(161)},{officeHoursText:'a\u0000b'},{url:'https://example.test'}])assert.throws(()=>canonicalContact({...contacts,...patch}));
});
test('contact DTO has only current allowlisted fields; nulls survive repeated load and corrupt settings unavailable',()=>{
 let s=changed(adminState(),'contacts',{});assert.equal(publicContact(s).status,'READY');assert.deepEqual(Object.keys(publicContact(s)).sort(),['generation','officeHoursText','revision','status','supportEmail','supportPhone']);
 s=changed(s,'contacts',{supportEmail:null,supportPhone:null,officeHoursText:null});s=readState(JSON.stringify(readState(JSON.stringify(s))));assert.equal(publicContact(s).status,'EMPTY');
 for(const corrupt of [undefined,{...s.contactSettings,supportEmail:'bad'},{...s.contactSettings,revision:-1}]){const c=structuredClone(s);c.contactSettings=corrupt as typeof c.contactSettings;assert.equal(publicContact(readState(JSON.stringify(c))).status,'UNAVAILABLE');assert.equal(c.catalog.ventures.length,s.catalog.ventures.length);}
});
test('scope revisions and no-op saves do not consume Failure; two stale edits cannot overwrite',()=>{
 let s=adminState();s.administration!.nextAction='failure';const old=intent(s,'finance-team',{name:'Different'});const noop=apply(s,intent(s,'finance-team'));assert.deepEqual(noop.state,s);assert.ok(noop.result.ok&&noop.result.value.unchanged);
 s.administration!.nextAction='success';s=changed(s,'finance-team',{name:'Saved winner'});const out=apply(s,old);assert.equal(out.result.ok,false);assert.deepEqual(out.state,s);const before=sources(s);s=changed(s,'contacts',{});assert.deepEqual(sources(s),before);
});
test('independent simulated failures preserve both business targets and history; exact failures and changed-key conflicts',()=>{
 for(const target of ['contacts','finance-team']){let s=adminState();s.administration!.nextAction='failure';const r=intent(s,target,{...(target==='contacts'?{}:{active:false})}),out=apply(s,r);assert.ok(!out.result.ok&&out.result.code==='simulated');assert.deepEqual(out.state.staffAccess,s.staffAccess);assert.deepEqual(out.state.contactSettings,s.contactSettings);assert.equal(out.state.administration!.events.length,0);assert.equal(out.state.administration!.nextAction,'success');s=out.state;s.administration!.nextAction='failure';assert.deepEqual(apply(s,r).state,s);assert.deepEqual(apply(s,r).result,out.result);assert.equal(apply(s,{...r,values:{...r.values,extra:'changed'}}).result.ok,false);s.administration!.nextAction='success';assert.ok(apply(s,{...r,operationId:createRequestId()}).result.ok);}
});

test('exhausted revisions reject before either scenario and preserve all records and outcomes',()=>{
 for(const scenario of ['success','failure'] as const)for(const boundary of ['staff','settings','access','dataset'] as const){
  const s=adminState();s.administration!.nextAction=scenario;
  const target=s.staffAccess!.staff.find(p=>p.id==='finance-team')!;
  if(boundary==='staff')target.revision=Number.MAX_SAFE_INTEGER;
  if(boundary==='settings')s.contactSettings!.revision=Number.MAX_SAFE_INTEGER;
  if(boundary==='access')target.accessRevision=Number.MAX_SAFE_INTEGER;
  if(boundary==='dataset')s.revision=Number.MAX_SAFE_INTEGER;
  const before=structuredClone(s),r=boundary==='settings'?intent(s):intent(s,target.id,{active:false});
  const out=apply(s,r);assert.ok(!out.result.ok&&out.result.code==='unavailable');
  assert.deepEqual(out.state,before);assert.deepEqual(s,before);
 }
});

test('name-only saves do not require an unused access revision increment',()=>{
 for(const scenario of ['success','failure'] as const){
  const s=adminState(),target=s.staffAccess!.staff.find(p=>p.id==='finance-team')!;
  target.accessRevision=Number.MAX_SAFE_INTEGER;s.administration!.nextAction=scenario;
  const r=intent(s,target.id,{name:'Updated presentation name'}),out=apply(s,r);
  assert.equal(out.state.staffAccess!.staff.find(p=>p.id===target.id)!.accessRevision,Number.MAX_SAFE_INTEGER);
  assert.equal(out.state.administration!.nextAction,'success');
  if(scenario==='success'){assert.ok(out.result.ok);assert.equal(out.state.staffAccess!.staff.find(p=>p.id===target.id)!.name,'Updated presentation name');}
  else{assert.ok(!out.result.ok&&out.result.code==='simulated');assert.deepEqual(out.state.staffAccess,s.staffAccess);assert.equal(out.state.administration!.events.length,0);}
  assert.deepEqual(apply(out.state,r).state,out.state);
 }
});
test('old successful operation replays original evidence without restoring earlier role/name/contacts',()=>{
 for(const target of ['contacts','finance-team']){let s=adminState();const r=intent(s,target,target==='contacts'?{}:{name:'First name',role:'sales-editor'}),out=apply(s,r);assert.ok(out.result.ok);s=changed(out.state,target,target==='contacts'?{supportEmail:null}:{name:'Newer',role:'finance-editor'});const frozen=structuredClone(s);assert.deepEqual(apply(s,r).result,out.result);assert.deepEqual(apply(s,r).state,frozen);s=selectStaff(s,'finance-team');assert.throws(()=>administrationTerminal(s,r));}
});
test('contact changes do not invalidate saved CMS review; publish/replay retains latest contacts and earlier publications',()=>{
 const h=harness();h.save();const review=h.preview().review,r=request(h.s,'publish',HOME,undefined,review),ctx=h.s.workspace.context;let s=changed(selectStaff(h.s,'administration-team'),'contacts',{});s.workspace.context=ctx;
 const out=applyWebsite(s,r,NOW);assert.ok(out.result.ok,JSON.stringify(out.result));assert.deepEqual(out.state.contactSettings,s.contactSettings);const frozen=structuredClone(out.state.websiteContent!.versions);s=changed(selectStaff(out.state,'administration-team'),'contacts',{supportEmail:null});assert.deepEqual(s.websiteContent!.versions,frozen);
 s.workspace.context=ctx;assert.ok(applyWebsite(s,r,NOW).result.ok);assert.equal(applyWebsite(s,r,NOW).state.contactSettings!.supportEmail,null);
});
test('reassigned Marketing can author CMS; publication remains valid after publisher deactivation',()=>{
 let s=changed(adminState(),'finance-team',{role:'campaign-editor'});s=selectStaff(s,'finance-team');const r={...request(s,'save',HOME,content()),actorId:'finance-team'};let out=applyWebsite(s,r,NOW);assert.ok(out.result.ok);s=out.state;const a=readWebsiteAuthoring(s,HOME),preview=readWebsitePreview(s,HOME,a.basis.draftId!,a.basis.draftRevision!);out=applyWebsite(s,{...request(s,'publish',HOME,undefined,preview.review),actorId:'finance-team'},NOW);assert.ok(out.result.ok);s=changed(selectStaff(out.state,'administration-team'),'finance-team',{active:false});assert.equal(readState(JSON.stringify(s)).websiteContent!.versions[0].publication!.actor.id,'finance-team');
});
test('supported first migration preserves identities and source evidence, repeated migration never reseeds roles or nulls',()=>{
 const s=handoverFixture().s,raw=structuredClone(s);delete raw.administrationSchema;delete raw.staffAccess;delete raw.contactSettings;delete raw.administration;
 raw.workspace.staff={...raw.workspace.staff,name:'Legacy edited identity'};const once=readState(JSON.stringify(raw));assert.equal(once.staffAccess!.staff[0].name,'Legacy edited identity');assert.equal(once.administration!.events.length,0);assert.deepEqual(sources(once),sources(raw));
 let edited=changed(selectStaff(once,'administration-team'),'finance-team',{active:false,role:'sales-editor'});edited=changed(edited,'contacts',{supportEmail:null,supportPhone:null,officeHoursText:null});assert.deepEqual(readState(JSON.stringify(readState(JSON.stringify(edited)))),edited);
 const broken=structuredClone(edited);delete broken.staffAccess;const loaded=readState(JSON.stringify(broken));assert.equal(activeStaffChoices(loaded).length,0);assert.equal(publicContact(loaded).status,'EMPTY');assert.deepEqual(sources(loaded),sources(edited));
});
test('D13 actions preserve populated D01–D12 records and controls; reset seeds are independent immutable copies',()=>{
 let s=selectStaff(handoverFixture().s,'administration-team');s.nextPayment='failure';s.documents.nextAction='failure';s.websiteContent!.nextAction='failure';const before=sources(s);s=changed(s,'contacts',{});s=changed(s,'marketing-team',{name:'Different current name',active:false});assert.deepEqual(sources(s),before);
 const fresh=newState();assert.notEqual(fresh.staffAccess,s.staffAccess);assert.equal(fresh.staffAccess!.staff.find(p=>p.id==='marketing-team')!.active,true);assert.equal(publicContact(fresh).status,'EMPTY');assert.equal(fresh.administration!.events.length,0);assert.deepEqual(sourceData(fresh).staffAccess!.staff.map(({id,name,role})=>({id,name,role})),STAFF_SEEDS);
});
