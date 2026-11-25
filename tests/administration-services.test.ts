import test from 'node:test';
import assert from 'node:assert/strict';
import { DemoStore } from '../src/persistence/demoStorage.ts';
import { selectStaff,currentStaff } from '../src/domain/staffAccess.ts';
import { AdministrationSession,saveAdministration,loadAdminOutcome,loadAdminRecovery,loadPublicContact,loadAdministration,loadAdminHistory } from '../src/services/mockAdministrationService.ts';
import { readWorkspaceData } from '../src/services/mockWorkspaceService.ts';
import { saveWorkspaceEntity } from '../src/services/mockWorkspaceService.ts';
import { readMarketingData } from '../src/services/mockMarketingService.ts';
import { readSalesData } from '../src/services/mockSalesService.ts';
import { readFinanceData,readPlanChoices } from '../src/services/mockFinanceService.ts';
import { readCollectionsList } from '../src/services/mockCollectionService.ts';
import { readDocumentation } from '../src/services/mockDocumentService.ts';
import { readBankList } from '../src/services/mockBankService.ts';
import { readRegistrationList } from '../src/services/mockRegistrationService.ts';
import { readSupport } from '../src/services/mockSupportService.ts';
import { supportVentures } from '../src/domain/supportReads.ts';
import { loadDemoDataset } from '../src/services/mockDatasetService.ts';
import { ManagementSession } from '../src/services/mockManagementService.ts';
import { defaultManagementQuery } from '../src/domain/managementDefinitions.ts';
import { WebsiteEditorSession,loadWebsiteAuthoring,mutateWebsite,loadWebsiteOutcome } from '../src/services/mockWebsiteService.ts';
import { validatePrintContext } from '../src/services/protectedPrint.ts';
import { runMockRequest } from '../src/services/mockRuntime.ts';
import { publicContact } from '../src/domain/administration.ts';
import { HOME,content,request } from './websiteFixture.ts';
import { setup,intent,gate,externalEdit,adminState,Memory,contacts,AT,sources } from './administrationFixture.ts';
const quick=()=>({signal:new AbortController().signal,delay:async()=>{},now:()=>AT});

test('Administration has no implicit D02–D12 department read, preview or report permission',async()=>{
 const h=setup();for(const read of [readWorkspaceData,readMarketingData,readSalesData,readFinanceData,readCollectionsList,readDocumentation,readBankList,readRegistrationList])assert.equal((await read(h.store,quick())).ok,false);
 assert.equal((await readPlanChoices(h.store,'grove',quick())).ok,false);assert.equal((await readSupport(h.store,quick(),supportVentures)).ok,false);
 const management=new ManagementSession(h.store);assert.equal((await management.capture(false,quick())).ok,false);management.close();
 assert.throws(()=>new WebsiteEditorSession(h.store,HOME));h.session.close();
});
test('each reassigned identity gets only current department reads, not original seeded capabilities',async()=>{
 const cases=[['inventory-editor',readWorkspaceData],['campaign-editor',readMarketingData],['sales-editor',readSalesData],['finance-editor',readFinanceData],['documentation-editor',readDocumentation]] as const;
 for(const [role,read] of cases){const s=externalEdit(adminState(),'support-team',{role}),store=new DemoStore(new Memory(selectStaff(s,'support-team')));assert.ok((await read(store,quick())).ok,role);assert.equal((await readSupport(store,quick(),supportVentures)).ok,false);}
});
test('all staff reads reject deactivated/stale access context and public contact remains independent',async()=>{
 const cases=[['inventory-team',readWorkspaceData],['marketing-team',readMarketingData],['sales-team',readSalesData],['finance-team',readFinanceData],['documentation-team',readDocumentation],['finance-team',readCollectionsList],['finance-team',readBankList],['documentation-team',readRegistrationList]] as const;
 for(const [id,read] of cases){const store=new DemoStore(new Memory(selectStaff(adminState(),id)));store.update(s=>externalEdit(s,id,{active:false}));assert.equal((await read(store,quick())).ok,false,id);assert.equal((await loadPublicContact(store,quick())).status,'EMPTY');}
});
test('Active-Inactive-Active and role A-B-A cancel pending read even without a profile-counter change',async()=>{
 for(const patch of [{active:false},{role:'sales-editor'}]){const store=new DemoStore(new Memory(selectStaff(adminState(),'finance-team'))),g=gate(),pending=readFinanceData(store,{...quick(),delay:g.delay});store.update(s=>externalEdit(s,'finance-team',patch));store.update(s=>externalEdit(s,'finance-team',{active:true,role:'finance-editor'}));assert.equal(currentStaff(store.getSnapshot().data),null);g.release();assert.equal((await pending).ok,false);store.update(s=>selectStaff(s,'finance-team'));assert.ok((await readFinanceData(store,quick())).ok);}
});
test('name-only and another staff access edit leave an authorized pending read and identity usable',async()=>{
 const store=new DemoStore(new Memory(selectStaff(adminState(),'finance-team'))),g=gate(),p=readFinanceData(store,{...quick(),delay:g.delay});store.update(s=>externalEdit(s,'finance-team',{name:'Current Finance Label'}));store.update(s=>externalEdit(s,'sales-team',{active:false}));g.release();assert.ok((await p).ok);assert.equal(currentStaff(store.getSnapshot().data)?.name,'Current Finance Label');
});
test('pending Inventory write uses current commit-time name; access ABA prevents the write and scenario consumption',async()=>{
 for(const kind of ['name','status','role']){
  const store=new DemoStore(new Memory(selectStaff(adminState(),'inventory-team'))),s=store.getSnapshot().data,v=s.catalog.ventures[0],g=gate();
  const r={requestId:crypto.randomUUID(),generation:s.generation,actorId:'inventory-team',contextEpoch:s.workspace.context.epoch,entity:'venture' as const,entityId:v.id,expectedRevision:v.revision??0,changes:{description:'Changed only by a currently authorized Inventory invocation'}};
  const pending=saveWorkspaceEntity(store,r,{...quick(),delay:g.delay});
  if(kind==='name')store.update(s=>externalEdit(s,'inventory-team',{name:'Latest Inventory label'}));
  else{store.update(s=>externalEdit(s,'inventory-team',kind==='status'?{active:false}:{role:'sales-editor'}));store.update(s=>externalEdit(s,'inventory-team',{active:true,role:'inventory-editor'}));store.update(s=>selectStaff(s,'inventory-team'));}
  g.release();const result=await pending;if(kind==='name'){assert.ok(result.ok);assert.equal(store.getSnapshot().data.workspace.history[0].staff.name,'Latest Inventory label');}else{assert.equal(result.ok,false);assert.equal(store.getSnapshot().data.catalog.ventures[0].description,v.description);assert.equal(store.getSnapshot().data.workspace.history.length,0);}
 }
});
test('unknown request envelope fields are rejected without changing the directory/settings/history',async()=>{
 const h=setup(),r={...intent(h.store.getSnapshot().data),permissions:['everything']},before=h.memory.raw;
 assert.equal((await saveAdministration(h.store,r,h.options)).ok,false);assert.equal(h.memory.raw,before);h.session.close();
});
test('D11 snapshot/export and protected print fail immediately on access revocation/restoration',async()=>{
 const store=new DemoStore(new Memory(selectStaff(adminState(),'management-team'))),session=new ManagementSession(store),capture=await session.capture(false,quick());assert.ok(capture.ok);const file=await session.prepareExport(capture.value.id,defaultManagementQuery('2030-02-10'),quick());assert.ok(file.ok);const before=store.getSnapshot().data;
 store.update(s=>externalEdit(s,'management-team',{active:false}));store.update(s=>externalEdit(s,'management-team',{active:true}));store.update(s=>selectStaff(s,'management-team'));assert.throws(()=>session.snapshot());assert.throws(()=>session.validateDownload(file.value));assert.throws(()=>validatePrintContext(store,before,['management']));session.close();
});
test('D12 editor and delayed write invalidated by access ABA; fresh original recovery uses current guards',async()=>{
 const store=new DemoStore(new Memory(selectStaff(adminState(),'marketing-team'))),editor=new WebsiteEditorSession(store,HOME),options={...quick(),editor},r=request(store.getSnapshot().data,'save',HOME,content()),g=gate(),pending=mutateWebsite(store,r,{...options,delay:g.delay});
 store.update(s=>externalEdit(s,'marketing-team',{role:'sales-editor'}));store.update(s=>externalEdit(s,'marketing-team',{role:'campaign-editor'}));store.update(s=>selectStaff(s,'marketing-team'));g.release();assert.equal((await pending).ok,false);assert.equal((await loadWebsiteAuthoring(store,HOME,options)).ok,false);assert.equal(store.getSnapshot().data.websiteContent!.versions.length,0);
 const fresh=new WebsiteEditorSession(store,HOME),result=await mutateWebsite(store,{...r,contextEpoch:store.getSnapshot().data.workspace.context.epoch},{...quick(),editor:fresh});assert.ok(result.ok);assert.ok((await loadWebsiteOutcome(store,r,{...quick(),editor:fresh})).ok);fresh.close();
});
test('duplicate administration clicks share an invocation, one commit/event, exact replay after later change',async()=>{
 const h=setup(),r=intent(h.store.getSnapshot().data),g=gate(),a=saveAdministration(h.store,r,{...h.options,delay:g.delay}),b=saveAdministration(h.store,r,{...h.options,delay:g.delay});assert.equal(a,b);g.release();const original=await a;assert.ok(original.ok);assert.equal(h.store.getSnapshot().data.administration!.events.length,1);
 const later=intent(h.store.getSnapshot().data,'contacts',{supportEmail:null});assert.ok((await saveAdministration(h.store,later,h.options)).ok);assert.deepEqual(await saveAdministration(h.store,r,h.options),original);assert.equal(publicContact(h.store.getSnapshot().data).supportEmail,null);assert.equal(h.store.getSnapshot().data.administration!.events.length,2);h.session.close();
});
test('lost response after persistence recovers the exact operation after refresh; no optimistic state on thrown save',async()=>{
 const h=setup(),r=intent(h.store.getSnapshot().data),original=h.memory.setItem.bind(h.memory);let lose=true;
 h.memory.setItem=(k,v)=>{original(k,v);if(lose&&JSON.parse(v).administration.events.length){lose=false;throw Error('controlled lost response');}};
 const out=await saveAdministration(h.store,r,h.options);assert.ok(!out.ok&&out.code==='uncertain');assert.equal(publicContact(h.store.getSnapshot().data).status,'EMPTY');assert.equal(JSON.parse(h.memory.raw).administration.events.length,1);h.session.close();
 const store=new DemoStore(h.memory),session=new AdministrationSession(store,'settings'),o={...quick(),session};const handles=await loadAdminRecovery(store,o);assert.ok(handles.ok);assert.equal(handles.value.length,1);const result=await loadAdminOutcome(store,r,o);assert.ok(result.ok&&result.value?.ok);assert.ok((await saveAdministration(store,r,o)).ok);assert.equal(store.getSnapshot().data.administration!.events.length,1);session.close();
});
test('save failure before durable commit preserves access/settings/history and resumes same identity',async()=>{
 for(const scope of ['settings','staff:finance-team']){const h=setup(scope),r=intent(h.store.getSnapshot().data,scope==='settings'?'contacts':'finance-team',scope==='settings'?{}:{active:false}),g=gate(),pending=saveAdministration(h.store,r,{...h.options,delay:g.delay});h.memory.failWrite=true;g.release();const result=await pending;assert.ok(!result.ok&&result.code==='uncertain');assert.equal(h.store.getSnapshot().data.administration!.events.length,0);assert.equal(h.store.getSnapshot().data.staffAccess!.staff.find(p=>p.id==='finance-team')!.active,true);assert.equal(publicContact(h.store.getSnapshot().data).status,'EMPTY');h.memory.failWrite=false;assert.ok((await saveAdministration(h.store,r,h.options)).ok);h.session.close();}
});
test('latest-state commits preserve unrelated module writes; stale target/settings requests reject without consuming Failure',async()=>{
 const h=setup(),r=intent(h.store.getSnapshot().data),g=gate(),pending=saveAdministration(h.store,r,{...h.options,delay:g.delay});h.store.update(s=>({...s,nextPayment:'failure',workspace:{...s.workspace,nextSave:'failure'}}));g.release();assert.ok((await pending).ok);assert.equal(h.store.getSnapshot().data.nextPayment,'failure');assert.equal(h.store.getSnapshot().data.workspace.nextSave,'failure');h.store.update(s=>({...s,administration:{...s.administration!,nextAction:'failure'}}));const stale={...r,operationId:crypto.randomUUID()};assert.equal((await saveAdministration(h.store,stale,h.options)).ok,false);assert.equal(h.store.getSnapshot().data.administration!.nextAction,'failure');h.session.close();
});
test('target/editor exit/re-entry, profile ABA and reset invalidate uncommitted admin saves',async()=>{
 for(const kind of ['editor','profile','reset']){const h=setup(),r=intent(h.store.getSnapshot().data),g=gate(),p=saveAdministration(h.store,r,{...h.options,delay:g.delay});if(kind==='editor'){h.session.close();const b=new AdministrationSession(h.store,'staff:finance-team');b.close();}if(kind==='profile'){h.store.update(s=>selectStaff(s,'finance-team'));h.store.update(s=>selectStaff(s,'administration-team'));}if(kind==='reset')h.store.reset();g.release();assert.equal((await p).ok,false);assert.equal(h.store.getSnapshot().data.administration!.events.length,0);assert.equal(publicContact(h.store.getSnapshot().data).status,'EMPTY');h.session.close();}
});
test('fresh restored Administration can recover original result, inactive actor cannot use old key',async()=>{
 const h=setup(),r=intent(h.store.getSnapshot().data);const saved=await saveAdministration(h.store,r,h.options);assert.ok(saved.ok);h.store.update(s=>externalEdit(s,'finance-team',{role:'administration-editor'}));
 h.store.update(s=>{const base=selectStaff(s,'finance-team');const record=base.staffAccess!.staff.find(p=>p.id==='administration-team')!;return {...base,staffAccess:{...base.staffAccess!,staff:base.staffAccess!.staff.map(p=>p.id===record.id?{...p,active:false,revision:p.revision+1,accessRevision:p.accessRevision+1}:p)}};});assert.equal((await loadAdminOutcome(h.store,r,h.options)).ok,false);
 h.store.update(s=>externalEdit({...s,staffAccess:{...s.staffAccess!,staff:s.staffAccess!.staff.map(p=>p.id==='administration-team'?{...p,active:true,accessRevision:p.accessRevision+1}:p)}},'sales-team',{name:'Unrelated'}));h.store.update(s=>selectStaff(s,'administration-team'));const fresh=new AdministrationSession(h.store,'settings'),o={...quick(),session:fresh};assert.deepEqual(await saveAdministration(h.store,r,o),saved);fresh.close();
});
test('commit preceding revocation survives while obsolete async response is suppressed',async()=>{
 const h=setup(),r=intent(h.store.getSnapshot().data);let committed=false;
 await assert.rejects(runMockRequest(h.store,quick(),async()=>{const result=await saveAdministration(h.store,r,h.options);assert.ok(result.ok);committed=true;h.store.update(s=>selectStaff(s,'finance-team'));return result;},{generation:r.generation,profileId:'aarav',contextEpoch:h.store.getSnapshot().data.workspace.context.epoch}));assert.ok(committed);assert.equal(h.store.getSnapshot().data.administration!.events.length,1);h.session.close();
});
test('public read errors and stale reset results cannot manufacture contacts; read/preserved records have no side effects',async()=>{
 const h=setup(),before=sources(h.store.getSnapshot().data);await loadAdministration(h.store,h.options);await loadAdminHistory(h.store,undefined,h.options);const publicData=await loadDemoDataset(h.store,quick());assert.equal(publicData.staffAccess,undefined);assert.equal(publicData.administration,undefined);assert.equal(publicData.contactSettings,undefined);
 h.memory.failRead=true;assert.equal((await loadPublicContact(h.store,quick())).status,'UNAVAILABLE');h.memory.failRead=false;
 const g=gate(),read=loadPublicContact(h.store,{...quick(),delay:g.delay});const r=intent(h.store.getSnapshot().data);await saveAdministration(h.store,r,h.options);g.release();assert.deepEqual((await read).supportEmail,contacts.supportEmail);assert.deepEqual(sources(h.store.getSnapshot().data),before);
 const oldGeneration=h.store.getSnapshot().data.generation,g2=gate(),old=loadPublicContact(h.store,{...quick(),delay:g2.delay});h.store.reset();g2.release();const result=await old;assert.equal(result.status,'UNAVAILABLE');assert.equal(result.generation,oldGeneration);assert.notEqual(result.generation,h.store.getSnapshot().data.generation);assert.equal(h.store.getSnapshot().data.administration!.recovery.length,0);
});
