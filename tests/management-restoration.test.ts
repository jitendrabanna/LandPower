import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {numericFixture,CAPTURE} from './managementFixture.ts';
import {buildManagementSnapshot} from '../src/domain/managementSnapshot.ts';
import {managementActivity,managementRequests,managementOverview,deriveManagementReport,managementDetail} from '../src/domain/managementReports.ts';
import {managementCharts} from '../src/domain/managementCharts.ts';
import {defaultManagementQuery} from '../src/domain/managementDefinitions.ts';
import {exportSnapshotCsv} from '../src/domain/managementCsv.ts';
import type {Enquiry} from '../src/domain/salesTypes.ts';

function requests(){
 const s=numericFixture(),operationId=randomUUID();
 const e:Enquiry={id:'guest-booking',reference:'ENQ-9021',revision:0,customerId:null,ventureId:'meadows',plotId:'B-05',contact:{name:'A customer test in name',email:'',mobile:'+910000000010'},context:{venture:'Grove',location:'Visakhapatnam',plot:'05'},createdAt:'2026-10-31T18:30:00.000Z',source:{channel:'Customer website',campaign:null},progress:'New',messages:[],events:[],notes:[],nextAction:'',followUpDate:'',privateHistory:[],linkedPurchaseId:null,linkedAt:null,linkedQuotationId:null,
 bookingRequest:{version:1,intent:'booking-request',identity:'guest',funding:'own',preferredBank:null,campaign:null,language:'en',sourceRoute:'/',operationId,accountId:null,customerId:null,queue:'Unassigned Sales',notification:{id:'booking-request:'+operationId,channel:'sms',state:'recorded',template:'booking-request-v1',language:'en',body:'Recorded'}}};
 s.sales.enquiries=[e,{...structuredClone(e),id:'closed',reference:'ENQ-9022',progress:'Closed',createdAt:'2026-10-20T10:00:00.000Z',events:[{id:'close-one',kind:'closed',at:'2026-11-01T10:00:00.000Z'}]},{...structuredClone(e),id:'unknown',reference:'ENQ-9023',progress:'Closed',createdAt:'invalid'}];return s;
}
test('guest categories, original receipt dates and actual closure dates are distinct from purchases; unknown dates stay unknown',()=>{
 const s=requests(),snap=buildManagementSnapshot(s,CAPTURE,'restored','server'),q={...defaultManagementQuery('2026-11-24'),report:'requestActivity' as const};
 assert.deepEqual(managementRequests(snap,'meadows'),{open:1,closed:2,bookings:3,visits:0});
 assert.equal(managementOverview(snap,'meadows').purchases,3);
 assert.equal(snap.reports.enquiries[0].cells.category,'Booking');assert.ok(snap.reports.enquiries.every(r=>!r.issue));
 const activity=managementActivity(snap,q);assert.equal(activity.received,1);assert.equal(activity.closed,1);assert.equal(activity.bookings,1);assert.equal(activity.undated,2);
 assert.equal(deriveManagementReport(snap,{...q,venture:'grove',predicate:'booking-request',status:'Received'}).count,0);
 const csv=exportSnapshotCsv(snap,q,CAPTURE,'Captured');assert.match(csv.text,/Period · requests received","1/);assert.match(csv.text,/Asia\/Kolkata/);assert.match(csv.text,/simulated purchase/);assert.match(csv.text,/unavailable: 2/);
});
test('same cohort ring, bookable bars, historical details and CSV reconcile without current asking prices',()=>{
 const s=requests();s.purchases[2].profileId='customer-missing';const snap=buildManagementSnapshot(s,CAPTURE,'partial');
 const o=managementOverview(snap,'meadows'),c=managementCharts(snap,'meadows');
 assert.equal(c.availability.reduce((n,v)=>n+v.count,0),o.bookable);assert.equal(c.ring,true);assert.equal(c.collection.sale.sum!,c.collection.collected.sum!+c.collection.outstanding.sum!);
 assert.equal(snap.reports.purchaseRecords.length,3);assert.equal(o.purchases,2);
 const q={...defaultManagementQuery('2026-11-24'),report:'purchaseRecords' as const,venture:'meadows'};
 assert.equal(managementDetail(snap,q,s.purchases[2].id).cells.status,'Needs review');
 assert.throws(()=>managementDetail(snap,{...q,venture:'grove'},s.purchases[2].id));
 const csv=exportSnapshotCsv(snap,q,CAPTURE,'Captured');assert.match(csv.text,new RegExp('Current position · confirmed purchases","'+o.purchases));assert.match(csv.text,/coverage 1\/2/);
});
