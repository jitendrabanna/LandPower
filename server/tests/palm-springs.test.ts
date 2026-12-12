import {WorkspaceService} from '../workspace.ts';
import {palmSpringsPlots} from '../../src/data/palmSpringsPlan.ts';
import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {palmFixture} from './palm-fixture.ts';
import {requestPdf} from './request-fixtures.ts';
import {ApiError} from '../security.ts';
import {BookingRequestService} from '../booking-requests.ts';
import type {BookingRequestInput} from '../../src/domain/bookingRequest.ts';
import type {RequestAction} from '../../src/domain/requestWorkspace.ts';
import {businessDate} from '../../src/domain/salesTime.ts';
let f:Awaited<ReturnType<typeof palmFixture>>,ref='',campaigns:unknown,base='';
const denied=(p:Promise<unknown>,status:number)=>assert.rejects(p,e=>e instanceof ApiError&&e.status===status);
before(async()=>{f=await palmFixture();campaigns=(await f.state()).catalog.campaigns;base=await f.start();});
after(async()=>{if(f){assert.deepEqual((await f.state()).catalog.campaigns,campaigns);await f.close();}});
const input=async(extra:Partial<BookingRequestInput>={}):Promise<BookingRequestInput>=>({operationId:randomUUID(),ventureId:'palm-springs',plotId:f.plot.id,contextToken:(await f.booking.context(f.sessions.customer,'palm-springs',f.plot.id)).contextToken,funding:'bank',bankId:'hdfc',language:'te',sourceRoute:'/#projects/palm-springs',...extra});
const act=(action:RequestAction['action'],data:Record<string,unknown>,role='sales')=>f.requests.change(f.sessions[role],f.csrf[role],{operationId:randomUUID(),reference:ref,action,data,language:'en'});
const salesAct=async(action:string,data:Record<string,unknown>={})=>f.sales.change(f.sessions.sales,f.csrf.sales,{operationId:randomUUID(),reference:ref,action,language:'en',data:{expectedRevision:(await f.sales.detail(f.sessions.sales,ref)).revision,...data}});
test('verified Palm list inventory is amount-free without image hotspots, and River Oaks remains valid',async()=>{
 const b=await f.website.browse('palm-springs');assert.equal(b.plots.length,3);assert.equal(b.facts[f.plot.id].bookable,true);assert.equal(b.facts['PS-TEST-18'].bookable,false);assert.equal(b.facts['PS-TEST-19'].bookable,false);assert.doesNotMatch(JSON.stringify(b),/987654|12345|"rate"|"premium"/);assert.equal(b.plots[0].sitePlan,undefined);
 assert.ok((await f.website.browse('grove')).plots.length);await denied(f.booking.context(f.sessions.customer,'grove',f.plot.id),404);await denied(f.booking.context(f.sessions.customer,'palm-springs','RO-095'),404);
});
test('one durable Palm reference survives concurrent submit and lost-response retry without allocation',async()=>{
 const before=await f.state(),body=await input(),results=await Promise.all([f.booking.submit(f.sessions.customer,f.csrf.customer,body,'palm'),f.booking.submit(f.sessions.customer,f.csrf.customer,body,'palm')]);assert.deepEqual(results[0],results[1]);ref=results[0].reference;
 await denied(f.booking.submit(f.sessions.other,f.csrf.other,body,'cross-owner'),403);await denied(f.booking.submit(f.sessions.customer,f.csrf.customer,{...body,language:'hi'},'changed'),409);
 const saved=await f.state(),e=saved.sales.enquiries.find(x=>x.id===ref)!;assert.equal(e.ventureId,'palm-springs');assert.equal(e.plotId,f.plot.id);assert.equal(e.bookingRequest?.language,'te');
 for(const key of ['purchases','attempts','finance','collections','registration','bankLoans'] as const)assert.deepEqual(saved[key],before[key]);assert.deepEqual(saved.catalog,before.catalog);
 const changed=await f.state();changed.catalog.plots.find(p=>p.id===f.plot.id)!.initialStatus='Restricted';await f.replace(changed);assert.deepEqual(await new BookingRequestService(f.service).submit(f.sessions.customer,f.csrf.customer,body,'recovered'),results[0]);changed.catalog.plots.find(p=>p.id===f.plot.id)!.initialStatus='Available';await f.replace(changed);
 const sms=(await f.owner.query('SELECT payload,status,reason FROM rt_outbound_operations WHERE id=$1',[body.operationId])).rows[0];assert.equal(sms.payload.language,'te');assert.ok(sms.payload.body.includes(ref));assert.equal(sms.status,'held');assert.equal(sms.reason,'configuration');assert.equal(f.sms.calls.length,0);assert.equal(f.bank.calls.length,0);
 await denied(f.booking.submit(f.sessions.customer,f.csrf.customer,await input({funding:'own'}),'stale-bank'),400);
});
test('customer and Sales read the same persisted Palm request with scoped deep endpoints',async()=>{
 const c=await f.requests.detail(f.sessions.customer,ref),s=await f.requests.detail(f.sessions.sales,ref);assert.deepEqual(c.summary,s.summary);assert.equal(c.summary.venture.id,'palm-springs');assert.equal(c.summary.language,'te');assert.equal((await f.requests.acknowledgement(f.sessions.customer,ref)).venture,'Palm Springs');
 for(const role of ['other','marketing','finance','documentation'])await denied(f.requests.detail(f.sessions[role],ref),role==='other'?404:403);
 for(const path of ['detail','messages','activity','acknowledgement']){const response=await fetch(base+'/api/request-workspace/'+path+'?reference='+ref,{headers:{Cookie:'radiant_local_session='+f.sessions.other}});assert.equal(response.status,404);}
 const fresh=await f.service.signIn({login:'ps02-owner@example.test',password:f.password},'fresh');assert.equal((await f.requests.detail(fresh,ref)).summary.reference,ref);
 await act('message',{templateId:'sales-received'});await act('message',{templateId:'customer-update'},'customer');assert.deepEqual(await f.requests.messages(f.sessions.customer,ref),await f.requests.messages(f.sessions.sales,ref));
});
test('Palm originals stay private; only exact approved copies display and replacement resets approval',async()=>{
 await act('request-documents',{types:['pan','supporting'],instruction:'clear'});let doc=(await f.requests.detail(f.sessions.customer,ref)).documents.find(x=>x.type==='pan')!;
 const upload=()=>act('upload',{documentId:doc.id,expectedRevision:doc.revision,filename:'private-INR-987654.pdf',mime:'application/pdf',base64:requestPdf(['Private amount INR 987654']).toString('base64')},'customer');await upload();doc=(await f.requests.detail(f.sessions.customer,ref)).documents.find(x=>x.id===doc.id)!;assert.equal(doc.current?.preview,null);
 const original=await f.requests.originalForReview(f.sessions.sales,ref,doc.current!.id),copy=await f.requests.offsite(f.sessions.sales,f.csrf.sales,{operationId:randomUUID(),reference:ref,action:'publish-copy',data:{versionId:doc.current!.id,sourceChecksum:original.checksum,expectedPublicationRevision:0,filename:'site-visit-note.pdf',mime:'application/pdf',base64:requestPdf().toString('base64'),attestation:'reviewed-amount-free'}});
 const path=base+'/api/request-workspace/copies/'+copy.id+'?reference='+ref;for(const role of ['customer','sales'])assert.equal((await fetch(path,{headers:{Cookie:'radiant_local_session='+f.sessions[role]}})).status,200);assert.equal((await fetch(path,{headers:{Cookie:'radiant_local_session='+f.sessions.other}})).status,404);
 await act('review',{documentId:doc.id,versionId:doc.current!.id,expectedRevision:doc.revision,decision:'Under review'});doc=(await f.requests.detail(f.sessions.customer,ref)).documents.find(x=>x.id===doc.id)!;await upload();doc=(await f.requests.detail(f.sessions.customer,ref)).documents.find(x=>x.id===doc.id)!;assert.equal(doc.current?.number,2);assert.equal(doc.current?.preview,null);assert.equal(doc.state,'Received');assert.doesNotMatch(JSON.stringify(await f.requests.detail(f.sessions.sales,ref)),/987654|private-INR|base64/);
});
test('Palm bank preference is not consent; missing configuration blocks dispatch and the isolated adapter sees Palm scope',async()=>{
 let d=await f.integrations.detail(f.sessions.customer,ref);assert.equal(d.bank?.authorisation,null);assert.equal(d.bank?.submissions.length,0);await salesAct('prepare-bank',{versions:[]});d=await f.integrations.detail(f.sessions.customer,ref);assert.ok(d.bank?.scope);
 const body={operationId:randomUUID(),reference:ref,action:'authorise',language:'en',data:{expectedRevision:d.revision,scope:d.bank!.scope}};await denied(f.integrations.change(f.sessions.sales,f.csrf.sales,body),403);await f.integrations.change(f.sessions.customer,f.csrf.customer,body);
 const staff=await f.integrations.detail(f.sessions.sales,ref),send={operationId:randomUUID(),reference:ref,action:'send-bank',language:'en',data:{expectedRevision:staff.revision,scope:staff.bank!.scope}};await denied(f.integrations.change(f.sessions.sales,f.csrf.sales,send),409);assert.equal(f.bank.calls.length,0);assert.equal((await f.integrations.detail(f.sessions.customer,ref)).bank!.submissions.length,0);f.bank.configured=true;f.bank.check=async dispatch=>JSON.stringify(dispatch.payload).includes('palm-springs');await f.integrations.change(f.sessions.sales,f.csrf.sales,send);await f.worker.runOnce();d=await f.integrations.detail(f.sessions.customer,ref);assert.equal(d.bank!.submissions[0].status,'acknowledged');assert.equal(d.bank!.submissions[0].testOnly,true);assert.equal(f.bank.calls.length,1);assert.match(JSON.stringify(f.bank.calls[0].payload),/palm-springs/);assert.equal(f.sms.calls.length,0);f.bank.configured=false;
});
test('guest Palm enquiry and pickup visit reach Sales without claiming a customer account',async()=>{
 const common={operationId:randomUUID(),requestVersion:2,identity:'guest',name:'Isolated Palm Guest',mobile:'+910000000010',callingCode:'+91',email:'ps02-owner@example.test',ventureId:'palm-springs',remarks:'Please arrange a callback.',sourceRoute:'/#projects/palm-springs',language:'hi'};
 const general=await f.visits.submitGeneral(common,'','palm-guest'),visit=await f.visits.submit({...common,operationId:randomUUID(),preferredDate:businessDate(new Date(Date.now()+86400000*3).toISOString()),preferredTime:'Morning',visitMode:'pickup',pickup:{address:'Isolated pickup location',mapsUrl:'',position:null}},'','palm-visit');
 for(const r of [general,visit]){const e=(await f.state()).sales.enquiries.find(x=>x.id===r.reference)!;assert.equal(e.ventureId,'palm-springs');assert.equal(e.customerId,null);assert.equal((await f.requests.detail(f.sessions.sales,r.reference)).summary.language,'hi');await denied(f.requests.detail(f.sessions.customer,r.reference),404);}
 const rows=await f.sales.queue(f.sessions.sales,{venture:'palm-springs'});assert.ok(JSON.stringify(rows).includes(visit.reference));assert.equal((await f.state()).sales.enquiries.find(x=>x.id===visit.reference)!.siteVisitRequest?.pickup?.address,'Isolated pickup location');
});
test('department filters preserve permissions, show Palm counts and no private amounts',async()=>{
 const management=await f.website.workspace(f.sessions.management,'management','palm-springs');assert.equal(management.selectedVenture,'palm-springs');assert.ok(management.requestCounts!.total>=3);assert.equal(management.ventures?.find(v=>v.id==='palm-springs')?.href,'#projects/palm-springs');
 const inventory=await f.website.workspace(f.sessions.inventory,'workspace','palm-springs');assert.equal(inventory.records.length,3);assert.ok(inventory.records.every(r=>r.ventureId==='palm-springs'));for(const v of [management,inventory,await f.website.workspace(f.sessions.finance,'finance','palm-springs'),await f.website.workspace(f.sessions.documentation,'documents','palm-springs')])assert.doesNotMatch(JSON.stringify(v),/987654|12345|private-INR|ps02-owner/);
 await denied(f.website.workspace(f.sessions.marketing,'finance','palm-springs'),403);await denied(f.website.workspace(f.sessions.admin,'workspace','unknown'),400);
});
test('Sales follow-up and closure preserve history while final booking remains unavailable',async()=>{
 await salesAct('follow-up',{channel:'Phone call',outcome:'Contacted',contactAt:new Date(Date.now()-86400000).toISOString(),nextAt:new Date(Date.now()+86400000).toISOString(),noteId:null,mode:'record',supersedes:null});await denied(salesAct('confirm-booking'),409);const before=await f.state();await salesAct('close',{outcome:'notProceeding',canonicalReference:null,noteId:null,followupDisposition:'retain'});assert.equal((await f.requests.detail(f.sessions.customer,ref)).summary.progress,'Closed');const after=await f.state();assert.deepEqual(after.purchases,before.purchases);assert.deepEqual(after.catalog,before.catalog);assert.ok((await f.requests.messages(f.sessions.customer,ref)).items.length>=2);
});

test('numbered Palm plots support customer requests and staff availability without guessed measurements',async()=>{
 const before=await f.state();try{
  const state=structuredClone(before);state.catalog.plots.push(...palmSpringsPlots());await f.replace(state);
  const browse=await f.website.browse('palm-springs');assert.equal(browse.plots.filter(p=>p.sitePlan?.source==='palm-springs-numbered-v1').length,339);assert.equal(browse.facts['PS-095'].bookable,true);
  const context=await f.booking.context(f.sessions.customer,'palm-springs','PS-095');assert.equal(context.eligible,true);assert.equal(context.plot.area,0);assert.equal(context.plot.facing,'Not recorded');assert.equal(context.plot.measurementsPending,true);
  const body:BookingRequestInput={operationId:randomUUID(),ventureId:'palm-springs',plotId:'PS-095',contextToken:context.contextToken,funding:'own',language:'en',sourceRoute:'/#projects/palm-springs'};
  const receipt=await f.booking.submit(f.sessions.customer,f.csrf.customer,body,'numbered-palm');assert.equal(receipt.plot.number,'95');
  assert.equal((await f.requests.detail(f.sessions.customer,receipt.reference)).plotFacts?.area,0);assert.equal((await f.sales.detail(f.sessions.sales,receipt.reference)).plot?.area,0);
  const inventory=await f.website.workspace(f.sessions.inventory,'workspace','palm-springs');assert.equal(inventory.records.length,342);
  const workspace=new WorkspaceService(f.service),view=await workspace.read(f.sessions.inventory,'workspace'),me=await f.service.me(f.sessions.inventory),op=randomUUID(),plot=view.catalog.plots.find(p=>p.id==='PS-095')!;
  const saved=await workspace.change(f.sessions.inventory,me.csrf,{operationId:op,module:'workspace',action:'inventory',request:{requestId:'REQ-DEMO-'+op,generation:view.generation,actorId:me.id,contextEpoch:view.workspace.context.epoch,entity:'plot',entityId:plot.id,expectedRevision:plot.revision??0,changes:{initialStatus:'Held'},reason:'Availability review'}});assert.equal(saved.result.ok,true);
  assert.equal((await f.booking.context(f.sessions.customer,'palm-springs','PS-095')).eligible,false);
  assert.equal(f.sms.calls.length,0);assert.equal((await f.state()).purchases.length,before.purchases.length);
 }finally{await f.replace(before);}
});
