import test from 'node:test';
import assert from 'node:assert/strict';
import { completedFoundation } from './administrationPreservationFixture.ts';
import { harness as supportHarness } from './supportFixture.ts';
import { harness as websiteHarness } from './websiteFixture.ts';
import { selectStaff } from '../src/domain/staffAccess.ts';
import { changed, sources, AT, Memory } from './administrationFixture.ts';
import { DemoStore, readState } from '../src/persistence/demoStorage.ts';
import { buildManagementSnapshot } from '../src/domain/managementSnapshot.ts';
import { readAdminHistory, publicContact } from '../src/domain/administration.ts';
import { collectionProjection } from '../src/domain/collections.ts';
import { getProjectUpdateHistory } from '../src/domain/supportReads.ts';

test('populated D01–D12 evidence, published content and reporting populations survive staff deactivation and settings saves',()=>{
 const support=supportHarness(completedFoundation()),request=support.create();support.mode('support');support.ok(support.act('note',request.out.requestId!,'Private support note'));support.ok(support.act('resolve',request.out.requestId!));support.mode('customer');support.ok(support.act('close',request.out.requestId!));
 const update=support.update();support.ok(support.version('update-publish',update.familyId!));
 const website=websiteHarness(selectStaff(support.s,'marketing-team'));website.save();website.publish();website.save();website.publish();
 let s=selectStaff(website.s,'administration-team');
 s.nextPayment='failure';s.workspace.nextSave='failure';s.workspace.nextMarketing='failure';s.sales.nextAction='failure';s.finance.nextAction='failure';s.documents.nextAction='failure';s.collections!.nextPayment='failure';s.bankLoans!.nextRequest='failure';s.registration!.nextAction='failure';s.support!.nextAction='failure';s.management!.nextRefresh='failure';s.websiteContent!.nextAction='failure';
 const before=sources(s),reports=buildManagementSnapshot(s,AT,'same').reports,financial=collectionProjection(s,s.purchases[0].id,AT);
 for(const id of ['inventory-team','marketing-team','sales-team','finance-team','documentation-team','support-team','management-team'])s=changed(s,id,{name:'Renamed '+id,active:false});
 s=changed(s,'contacts',{});s=changed(s,'contacts',{supportEmail:null,supportPhone:null,officeHoursText:null});readAdminHistory(s);publicContact(s);
 assert.deepEqual(sources(s),before);const reload=readState(JSON.stringify(readState(JSON.stringify(s))));assert.deepEqual(sources(reload),before);assert.deepEqual(buildManagementSnapshot(reload,AT,'same').reports,reports);assert.deepEqual(collectionProjection(reload,s.purchases[0].id,AT),financial);
 const owner={...reload,workspace:{...reload.workspace,context:{mode:'customer' as const,epoch:reload.workspace.context.epoch+1}}};assert.equal(getProjectUpdateHistory(owner,update.familyId!,owner.purchases[0].id).length,1);
 assert.equal(reload.registration!.completions.acknowledgements.length,1);assert.equal(reload.collections!.receipts.length,2);assert.equal(reload.bankLoans!.referrals[0].stage,'Sanctioned');assert.equal(reload.websiteContent!.versions.filter(v=>v.state==='Published').length,1);assert.equal(reload.support!.requests[0].status,'Closed');
 const memory=new Memory(reload),store=new DemoStore(memory);store.reset();assert.notEqual(store.getSnapshot().data.generation,reload.generation);assert.equal(store.getSnapshot().data.administration!.events.length,0);assert.equal(store.getSnapshot().data.staffAccess!.staff.every(p=>p.active),true);assert.equal(publicContact(store.getSnapshot().data).status,'EMPTY');assert.deepEqual(sources(reload),before);
});
