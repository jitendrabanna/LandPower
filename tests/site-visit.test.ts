import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newState } from '../src/domain/booking.ts';
import type { Enquiry } from '../src/domain/salesTypes.ts';
import { validSiteVisitRequest,safeSourceRoute } from '../src/domain/siteVisitRequest.ts';
import { readState } from '../src/persistence/demoStorage.ts';
import { buildManagementSnapshot } from '../src/domain/managementSnapshot.ts';
import { sourceSnapshot } from '../src/domain/bankAccess.ts';
import { applySales } from '../src/domain/sales.ts';
const at='2026-12-08T06:00:00.000Z';
function fixture(){
  const s=newState(),e:Enquiry={id:'ENQ-0001',reference:'ENQ-0001',revision:0,customerId:null,ventureId:null,plotId:null,contact:{name:'Fictional Visitor',email:'',mobile:'+97455550101'},context:{venture:'Help me choose',location:'Venture not selected',plot:null},createdAt:at,source:{channel:'Website Site Visit',campaign:null},siteVisitRequest:{type:'Site Visit',queue:'Unassigned Sales',preferredDate:'2026-12-09',preferredTime:'Morning',country:null,region:null,locationSource:'unavailable',device:'unknown',browser:null,os:null,sessionReference:null,sourceRoute:'/#projects'},progress:'New',messages:[{id:'message-1',at,text:'Fictional request'}],events:[{id:'event-1',at,kind:'received'}],notes:[],nextAction:'',followUpDate:'',privateHistory:[],linkedPurchaseId:null,linkedAt:null,linkedQuotationId:null};s.sales.enquiries.push(e);s.sales.sequence=1;return {s,e};
}
test('source context preserves supported public routes and strips query tokens, paths and external URLs',()=>{
  for(const path of ['/#projects/river-oaks-phase-ii','/#services/open-plots','/#company/leadership','/#developments/upcoming','/portal'])assert.equal(safeSourceRoute(path+'?token=secret&email=private'),path);
  for(const path of ['https://untrusted.test','/portal/customer/secret','/#token/secret','javascript:alert(1)',null])assert.equal(safeSourceRoute(path),'/');
});
test('guest/general evidence survives reload without a fake customer or venture; corrupted metadata is rejected',()=>{
  const {s,e}=fixture();assert.ok(validSiteVisitRequest(e));assert.equal(readState(JSON.stringify(s)).sales.enquiries[0].customerId,null);
  e.siteVisitRequest!.preferredDate='2020-01-01';assert.ok(validSiteVisitRequest(e),'past saved preferences remain historical evidence');
  e.siteVisitRequest!.locationSource='manual';assert.throws(()=>readState(JSON.stringify(s)));
  e.siteVisitRequest!.locationSource='unavailable';delete e.siteVisitRequest;assert.throws(()=>readState(JSON.stringify(s)),'legacy records cannot acquire nullable ownership without the new evidence');
});
test('guest/general enquiries report as enquiries, expose no request context, and create no purchases',()=>{
  const {s}=fixture(),report=buildManagementSnapshot(s,at,'site-visit-test');
  assert.equal(report.reports.enquiries.length,1);assert.equal(report.reports.enquiries[0].cells.status,'New');assert.equal(report.reports.enquiries[0].ventureId,null);assert.equal(report.reports.purchases.length,0);assert.doesNotMatch(JSON.stringify(report),/sessionReference|locationSource|55550101|Fictional request/);
});
test('guest enquiries do not bypass customer/venture prerequisites for quotations, visits or bank coordination',()=>{
  const {s,e}=fixture();s.workspace.context={mode:'sales',staffId:'sales-team',accessRevision:0,epoch:1};
  for(const action of ['quote-generate','visit-plan'] as const){const r=applySales(s,{requestId:'REQ-DEMO-12345678-1234-4123-8123-123456789012',actorId:'sales-team',generation:s.generation,contextEpoch:1,action,enquiryId:e.id,expectedRevision:0,fields:{}},at);assert.equal(r.result.ok,false);assert.deepEqual(r.state,s);}
  assert.throws(()=>sourceSnapshot(s,{kind:'enquiry',id:e.id}));
});
