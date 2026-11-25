import test from 'node:test';
import assert from 'node:assert/strict';
import { newState } from '../src/domain/booking.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import { applySales } from '../src/domain/sales.ts';
import { applyBank } from '../src/domain/bank.ts';
import { applyDocument } from '../src/domain/documents.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { buildManagementSnapshot } from '../src/domain/managementSnapshot.ts';
import { managementOverview } from '../src/domain/managementReports.ts';
import { bookManagement, CAPTURE, joinedFixture } from './managementFixture.ts';
import { handoverFixture } from './handoverFixture.ts';
import { proposeHandoverSummary } from '../src/domain/handoverSummaries.ts';
import { proposeStaffHandover, proposeHandoverAcknowledgement, reviewStaffHandover } from '../src/domain/handoverCompletion.ts';
import { registrationState } from '../src/domain/registrationState.ts';
import { exportSnapshotCsv } from '../src/domain/managementCsv.ts';
import { defaultManagementQuery, REPORTS } from '../src/domain/managementDefinitions.ts';
import type { DemoState } from '../src/domain/types.ts';
const snap=(s:DemoState,at=CAPTURE)=>buildManagementSnapshot(s,at,'sources');
function enquiry(s:DemoState,campaignId:string|null=null,plotId:string|null='B-01'){
  s=setDemoMode(s,'customer');const profile=s.profiles.find(p=>p.id===s.profileId)!;const out=applySales(s,{requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:s.profileId,action:'create',fields:{customerId:s.profileId,ventureId:'meadows',plotId,contact:{name:profile.name,email:profile.email,mobile:profile.mobile},message:'Fictional enquiry',...(campaignId?{campaignId}:{})}},'2026-10-25T08:00:00.000Z');assert.ok(out.result.ok,JSON.stringify(out.result));return out.state;
}
function link(s:DemoState){s=setDemoMode(s,'sales');const e=s.sales.enquiries[0];const out=applySales(s,{requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:'sales-team',action:'link',enquiryId:e.id,expectedRevision:e.revision,fields:{purchaseId:s.purchases[0].id}},CAPTURE);assert.ok(out.result.ok,JSON.stringify(out.result));return out.state;}
function bank(s:DemoState,origin:{kind:'enquiry'|'booking';id:string}){s=setDemoMode(s,'customer');const out=applyBank(s,{contextEpoch:s.workspace.context.epoch,intent:{requestId:createRequestId(),generation:s.generation,actorId:s.profileId,action:'create',origin,fields:{bankId:'hdfc-demo',requestedAmount:1000000,note:'Fictional referral'}}},CAPTURE);assert.ok(out.result.ok,JSON.stringify(out.result));return out.state;}
test('enquiry conversion requires valid one-to-one source evidence and preserves enquiries without plots',()=>{
  let s=enquiry(newState());s=bookManagement(s,'B-01',4000000,'2026-11-01T08:00:00.000Z');assert.equal(snap(s).reports.enquiries[0].cells.status,'New');s=link(s);assert.equal(snap(s).reports.enquiries[0].cells.status,'Converted');
  const broken=structuredClone(s);broken.purchases[0].enquiryId=undefined;assert.equal(snap(broken).reports.enquiries[0].cells.status,'Needs review');assert.equal(managementOverview(snap(broken),'meadows').purchases,1);
  const empty=enquiry(newState(),null,null);assert.equal(snap(empty).reports.enquiries[0].cells.plot,'No plot selected');
});
test('acquisition A and accepted offer B stay distinct through later linking, missing/renamed/moved campaign',()=>{
  let s=newState();s.catalog.marketing!.campaigns.forEach(c=>c.status='Paused');s.catalog.marketing!.campaigns.push({id:'campaign-a',revision:1,status:'Active',title:'Captured A',message:'Fictional',ventureId:'meadows',targetPlotIds:['B-01'],discountBasisPoints:100,createdAt:'2026-10-01T00:00:00Z',updatedAt:'2026-10-01T00:00:00Z'});
  s=enquiry(s,'campaign-a');s=bookManagement(s,'B-01',4000000,'2026-11-01T08:00:00.000Z');s.purchases[0].offer={id:'offer-b',campaignId:'campaign-b',campaignRevision:2,title:'Accepted B',discountBasisPoints:0,appliesTo:'base'};
  assert.equal(snap(s).reports.marketing.find(r=>r.cells.kind==='Enquiry acquisition')!.cells.linked,0);s=link(s);
  const before=JSON.stringify(s.purchases[0].offer),c=s.catalog.marketing!.campaigns.find(c=>c.id==='campaign-a')!;c.title='Renamed A';c.ventureId='grove';c.status='Ended';
  const report=snap(s),acquisition=report.reports.marketing.find(r=>r.cells.kind==='Enquiry acquisition')!,offer=report.reports.marketing.find(r=>r.cells.kind==='Accepted booking offer')!;
  assert.match(String(acquisition.cells.source),/Captured A/);assert.equal(acquisition.ventureId,'meadows');assert.equal(acquisition.cells.linked,1);assert.match(String(offer.cells.source),/Accepted B/);assert.equal(JSON.stringify(s.purchases[0].offer),before);
  s.catalog.marketing!.campaigns=s.catalog.marketing!.campaigns.filter(c=>c.id!=='campaign-a');assert.match(String(snap(s).reports.marketing.find(r=>r.cells.kind==='Enquiry acquisition')!.cells.source),/Captured A/);assert.equal(report.reports.bookings[0].eventAt,'2026-11-01T08:00:00.000Z');
});
test('Unattributed acquisition, explicit no-offer and unknown historical offer evidence remain distinct',()=>{
  let s=enquiry(newState());s=bookManagement(s,'B-01',4000000,'2026-11-01T08:00:00.000Z');assert.match(String(snap(s).reports.marketing.find(r=>r.cells.kind==='Enquiry acquisition')!.cells.source),/Unattributed/);assert.equal(snap(s).reports.marketing.find(r=>r.cells.kind==='Accepted booking offer')!.cells.source,'No offer');Object.assign(s.purchases[0],{offer:null});assert.equal(snap(s).reports.marketing.find(r=>r.cells.kind==='Accepted booking offer')!.cells.source,'Unknown historical offer evidence');
});
test('supported same-bank alias collision preserves two referrals, while unlinked enquiry is not missing purchase',()=>{
  let s=enquiry(newState());s=bank(s,{kind:'enquiry',id:s.sales.enquiries[0].id});assert.equal(snap(s).reports.banks.length,0);assert.equal(snap(s).issues.some(i=>i.report==='banks'),false);
  s=bookManagement(s,'B-01',4000000,'2026-11-01T08:00:00.000Z');s=bank(s,{kind:'booking',id:s.purchases[0].id});s=link(s);const captured=snap(s);assert.equal(captured.reports.banks.length,2);assert.ok(captured.reports.banks.every(r=>r.issue==='Related referral conflict'));assert.equal(captured.reports.purchases.length,1);
});
test('required replacement changes current follow-up but retains registration, handover and acknowledgement evidence',()=>{
  const f=handoverFixture();let s=f.s;const d=s.registration!,scope=f.scope,caseScope={caseId:scope.caseId,bookingId:scope.bookingId,revision:0};
  d.cases.push({id:scope.caseId,bookingId:scope.bookingId,revision:0,customerId:s.profileId,ventureId:s.purchases[0].ventureId,plotId:s.purchases[0].plot.id,createdAt:CAPTURE,createdBy:'documentation-team'});d.registrations=f.registrations;
  for(const action of ['generate','share'] as const){const family=d.summaries.families[0],version=d.summaries.versions.find(v=>v.id===family?.currentDraftId);d.summaries=proposeHandoverSummary(s,d.registrations,d.summaries,scope,{requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:'documentation-team',action,expectedFamilyRevision:family?.revision??null,...(version?{versionId:version.id,expectedVersionRevision:version.revision}:{}),fields:{}},CAPTURE).summaries;}
  const reviewed=reviewStaffHandover(s,d.registrations,d.summaries,d.completions,caseScope,CAPTURE);d.completions=proposeStaffHandover(s,d.registrations,d.summaries,d.completions,caseScope,{...reviewed.terms,requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:'documentation-team',action:'record-handover',fields:{confirmed:true}},CAPTURE).completions;
  s=setDemoMode(s,'customer');const ds=registrationState(s),h=ds.completions.handovers[0];ds.completions=proposeHandoverAcknowledgement(s,ds.registrations,ds.summaries,ds.completions,caseScope,{requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:s.profileId,action:'acknowledge-handover',caseId:scope.caseId,bookingId:scope.bookingId,handoverId:h.id,handoverFingerprint:h.integrity,summaryId:h.summary.id,summaryFingerprint:h.summary.contentFingerprint,fields:{confirmed:true}},CAPTURE).completions;
  assert.deepEqual(managementOverview(snap(s),'meadows').progress.map(x=>x.count),[1,1,1,1,0]);const frozen=JSON.stringify(s.registration),c=s.documents.cases[0];const out=applyDocument(s,{requestId:createRequestId(),generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:s.profileId,action:'submit',caseId:c.id,expectedRevision:c.revision,fields:{itemId:'meadows-customer',sampleAssetId:'sample-customer-b'}},CAPTURE);assert.ok(out.result.ok);s=out.state;
  assert.deepEqual(managementOverview(snap(s),'meadows').progress.map(x=>x.count),[0,1,1,1,1]);assert.equal(JSON.stringify(s.registration),frozen);
});
test('missing checklist, invalid empty required set and unsupported completion flag never manufacture readiness',()=>{
  const s=bookManagement(newState(),'B-01',4000000,'2026-11-01T08:00:00.000Z');s.documents.cases=[];assert.equal(snap(s).reports.progress[0].cells.documents,'Not assigned');assert.equal(snap(s).reports.progress[0].cells.readiness,'Pending items');Object.assign(s.purchases[0],{registered:true});assert.match(String(snap(s).reports.progress[0].cells.issue),/Historical completion/);
  const f=handoverFixture();f.s.documents.cases[0].checklist!.requirements=[];assert.match(String(snap(f.s).reports.progress[0].cells.readiness),/unavailable/);
});
test('safe DTOs and every CSV exclude private conversations, contacts, documents, grants and technical payloads',()=>{
  const s=joinedFixture();s.support!.notes.push({id:'private-note',requestId:s.support!.requests[0].id,actor:{id:'support-team',role:'support',name:'Customer Support Team (Demo)'},at:CAPTURE,order:1000,body:'SECRET-PRIVATE-NOTE'});s.support!.messages[0].body='SECRET-PUBLIC-CONVERSATION';s.purchases[0].customer.email='secret-contact@example.test';s.bankLoans!.versions[0].content.note='SECRET-BANK-PACKET';
  const before=JSON.stringify(s),captured=snap(s);let output=JSON.stringify(captured);for(const d of REPORTS)output+=exportSnapshotCsv(captured,{...defaultManagementQuery('2026-11-24'),report:d.key},CAPTURE,'Captured').text;
  for(const secret of ['SECRET-PRIVATE-NOTE','SECRET-PUBLIC-CONVERSATION','secret-contact@example.test','SECRET-BANK-PACKET','requestFingerprint','currentSubmissions','grants'])assert.ok(!output.includes(secret),secret);assert.equal(JSON.stringify(s),before);
});

test('duplicate source identities remain one needs-review row and never inflate scoped populations',()=>{
  const s=enquiry(joinedFixture());s.sales.enquiries.push(structuredClone(s.sales.enquiries[0]));s.support!.requests.push(structuredClone(s.support!.requests[0]));s.catalog.plots.push(structuredClone(s.catalog.plots[0]));const c=s.catalog.marketing!.campaigns[0];s.catalog.marketing!.campaigns.push(structuredClone(c));
  const r=snap(s);assert.equal(r.reports.inventory.length,new Set(s.catalog.plots.map(p=>p.id)).size);assert.equal(r.reports.enquiries.length,1);assert.equal(r.reports.enquiries[0].cells.status,'Needs review');assert.equal(r.reports.enquiries[0].ventureId,null);assert.equal(r.reports.support.length,3);assert.equal(r.reports.support.find(x=>x.key===s.support!.requests[0].id)!.cells.status,'Needs review');assert.equal(r.reports.marketing.filter(x=>x.key==='campaign:'+c.id).length,1);assert.ok(r.issues.some(x=>x.label==='Duplicate plot identity'));
});

test('invalid unscoped bank parents are disclosed; corrupt historical completion cannot count Ready',()=>{
  const s=joinedFixture();s.bankLoans!.referrals[0].origin={kind:'booking',id:'missing-booking'};assert.ok(snap(s).issues.some(i=>i.report==='banks'&&i.ventureId===null));
  const f=handoverFixture();Object.assign(f.s.purchases[0],{registered:true});const r=snap(f.s);assert.equal(managementOverview(r,'meadows').progress[0].count,0);assert.match(String(r.reports.progress[0].cells.readiness),/unavailable/);
});
