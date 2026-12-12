import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {palmFixture} from './palm-fixture.ts';
import {CampaignPromotionService} from '../campaign-promotion.ts';
import {radianOneFields,RADIAN_ONE_ID} from '../content/radian-one.ts';
import {campaignOffer,offerForPlot} from '../../src/domain/offers.ts';
import {requestCampaign} from '../booking-requests.ts';
import {readCampaign} from '../../src/persistence/marketingStorage.ts';
import {monetaryText} from '../../src/domain/websitePresentation.ts';
import {ApiError} from '../security.ts';
import type {DemoState} from '../../src/domain/types.ts';
let f:Awaited<ReturnType<typeof palmFixture>>,service:CampaignPromotionService,beforeState:DemoState,base:string;
const denied=(p:Promise<unknown>,status:number)=>assert.rejects(p,e=>e instanceof ApiError&&e.status===status);
const expected=async()=>{const s=await f.state();return Object.fromEntries(s.catalog.marketing!.campaigns.filter(c=>!c.legacyOfferId&&(c.status==='Active'||c.id===RADIAN_ONE_ID)).map(c=>[c.id,c.revision]).concat(s.catalog.marketing!.campaigns.some(c=>c.id===RADIAN_ONE_ID)?[]:[[RADIAN_ONE_ID,null]] as unknown as [string,number][]));};
const switchInput=async()=>({operationId:randomUUID(),campaignId:RADIAN_ONE_ID,fields:radianOneFields(),expected:await expected()});
const change=async(action:'pause'|'resume',role='marketing')=>{const d=await service.authoring(f.sessions[role]),c=d.campaigns.find(c=>c.id===RADIAN_ONE_ID)!,operationId=randomUUID();return service.change(f.sessions[role],f.csrf[role],{operationId,request:{requestId:operationId,campaignId:c.id,expectedRevision:c.revision,generation:d.generation,actorId:d.actorId,contextEpoch:d.contextEpoch,action,changes:{}}});};
before(async()=>{f=await palmFixture();service=new CampaignPromotionService(f.service);const s=await f.state(),old=s.catalog.marketing!.campaigns.find(c=>c.ventureId==='grove')!;delete old.legacyOfferId;old.id='old-public-one';old.targetPlotIds=['RO-012'];s.catalog.marketing!.campaigns.push({...structuredClone(old),id:'old-public-two',targetPlotIds:['RO-011']},{...structuredClone(old),id:'untouched-draft',status:'Draft',targetPlotIds:[]});await f.replace(s);beforeState=await f.state();base=await f.start();});
after(async()=>{if(f)await f.close();});
test('switch rejects unauthorised actors, stale scope and invalid benefit content without partial publication',async()=>{
 const b=await switchInput();await denied(service.switch(f.sessions.customer,f.csrf.customer,b),403);await denied(service.switch(f.sessions.sales,f.csrf.sales,b),403);
 await denied(service.switch(f.sessions.admin,f.csrf.admin,{...b,expected:{[RADIAN_ONE_ID]:null}}),409);
 const bad=structuredClone(b);bad.fields.membership!.benefits[0].percentage=100;await denied(service.switch(f.sessions.admin,f.csrf.admin,bad),409);
 const injection=structuredClone(b);injection.fields.discountBasisPoints=3000;await denied(service.switch(f.sessions.admin,f.csrf.admin,injection),409);
 const amount=structuredClone(b);amount.fields.membership!.support='Credit INR 5000';await denied(service.switch(f.sessions.admin,f.csrf.admin,amount),400);
 assert.deepEqual(await f.state(),beforeState);
 const failed=structuredClone(beforeState);failed.workspace.nextMarketing='failure';await f.replace(failed);await denied(service.switch(f.sessions.admin,f.csrf.admin,b),409);assert.deepEqual(await f.state(),failed);await f.replace(beforeState);
});
test('atomic switch pauses every public promotion, preserves other state and replays one committed publication',async()=>{
 const b=await switchInput(),out=await service.switch(f.sessions.admin,f.csrf.admin,b);assert.deepEqual(out.replaced.sort(),['old-public-one','old-public-two']);assert.deepEqual(await service.switch(f.sessions.admin,f.csrf.admin,b),out);
 const s=await f.state();assert.equal(s.catalog.marketing!.campaigns.find(c=>c.id===RADIAN_ONE_ID)?.status,'Active');for(const id of out.replaced)assert.equal(s.catalog.marketing!.campaigns.find(c=>c.id===id)?.status,'Paused');
 assert.deepEqual(s.catalog.marketing!.protectedOffers,beforeState.catalog.marketing!.protectedOffers);
 for(const key of ['purchases','sales','finance','collections','registration','bankLoans','attempts','profiles'] as const)assert.deepEqual(s[key],beforeState[key]);assert.deepEqual(s.catalog.plots,beforeState.catalog.plots);assert.deepEqual(s.catalog.ventures,beforeState.catalog.ventures);
 for(const c of beforeState.catalog.marketing!.campaigns.filter(c=>c.legacyOfferId||c.status==='Draft'))assert.deepEqual(s.catalog.marketing!.campaigns.find(v=>v.id===c.id),c);
 const fresh=await switchInput();assert.equal((await service.switch(f.sessions.admin,f.csrf.admin,fresh)).unchanged,true);assert.deepEqual(await f.state(),s);assert.equal((await f.owner.query("select count(*)::int n from rt_audit where action='campaign:publication-switch'")).rows[0].n,1);
});
test('public readback uses one membership identity, exact content, correct languages, and no financial fields',async()=>{
 const response=await fetch(base+'/api/campaign-promotion');assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');const payload=await response.json(),p=payload.promotion;
 assert.equal(p.id,RADIAN_ONE_ID);assert.equal(p.kind,'membership');assert.equal(p.venture.id,'palm-springs');assert.equal(p.venture.href,'#projects/palm-springs');assert.deepEqual(p.membership,radianOneFields().membership);assert.equal(p.discount,undefined);assert.equal(p.applicability,undefined);assert.equal(p.simulated,false);assert.deepEqual(Object.keys(p.translations).sort(),['hi','or','te']);assert.equal(monetaryText.test(JSON.stringify(payload)),false);assert.doesNotMatch(JSON.stringify(payload),/discountBasisPoints|targetPlotIds|"rate"|"premium"|987654|12345/);
 assert.equal((await f.website.browse('palm-springs')).campaigns[0].id,p.id);assert.equal((await f.website.browse('grove')).campaigns.length,0);
 for(const id of ['old-public-one','old-public-two']){const old=await f.website.promotion(id);assert.equal(old.promotion,null);assert.equal(old.status,'Paused');assert.equal(old.venture?.id,'grove');}
 assert.equal((await f.website.promotion('missing')).status,'missing');
});
test('membership works without verified inventory and cannot enter plot pricing or booking snapshots',async()=>{
 const s=await f.state(),campaign=s.catalog.marketing!.campaigns.find(c=>c.id===RADIAN_ONE_ID)!;
 assert.equal(campaignOffer(campaign).campaignId,undefined);assert.equal(offerForPlot(f.plot,s.catalog,s.purchases).campaignId,undefined);assert.equal(requestCampaign(s,f.plot),null);
 assert.throws(()=>readCampaign({...campaign,discountBasisPoints:3000}));assert.throws(()=>readCampaign({...campaign,targetPlotIds:[f.plot.id]}));
 const noPlots=structuredClone(s);noPlots.catalog.plots=noPlots.catalog.plots.filter(p=>p.ventureId!=='palm-springs');await f.replace(noPlots);assert.equal((await f.website.browse('palm-springs')).plots.length,0);assert.equal((await f.website.promotion()).promotion?.id,RADIAN_ONE_ID);await f.replace(s);
 const context=await f.booking.context(f.sessions.customer,'palm-springs',f.plot.id);assert.equal(context.campaign,null);
 const body={operationId:randomUUID(),ventureId:'palm-springs',plotId:f.plot.id,funding:'own',contextToken:context.contextToken,language:'en',sourceRoute:'/#projects/palm-springs',campaignId:RADIAN_ONE_ID};
 const receipt=await f.booking.submit(f.sessions.customer,f.csrf.customer,body,'membership-test');assert.equal(receipt.campaign,null);const saved=await f.state(),e=saved.sales.enquiries.find(e=>e.id===receipt.reference)!;assert.equal(e.source.campaign?.id,RADIAN_ONE_ID);assert.equal(e.bookingRequest?.campaign,null);assert.deepEqual(saved.purchases,s.purchases);
 await change('pause');assert.deepEqual(await f.booking.submit(f.sessions.customer,f.csrf.customer,body,'membership-retry'),receipt);await change('resume');
});
test('new attribution is venture-bound, stale requests can continue without it, and lost-response retries retain the original source',async()=>{
 const common={operationId:randomUUID(),requestVersion:2,identity:'guest',name:'Isolated Membership Guest',mobile:'+910000000020',callingCode:'+91',email:'',ventureId:'palm-springs',remarks:'Please arrange a callback.',sourceRoute:'/#projects/palm-springs',language:'or',campaignId:RADIAN_ONE_ID};
 await denied(f.visits.submitGeneral({...common,ventureId:'grove'},'','wrong-venture'),400);
 const first=await f.visits.submitGeneral(common,'','membership-enquiry');const source=(await f.state()).sales.enquiries.find(e=>e.id===first.reference)!.source;
 await change('pause');await denied(f.visits.submitGeneral({...common,operationId:randomUUID()},'','stale-new'),409);assert.deepEqual(await f.visits.submitGeneral(common,'','lost-response'),first);
 const {campaignId:_campaign,...without}=common;void _campaign;const ordinary=await f.visits.submitGeneral({...without,operationId:randomUUID()},'','ordinary');const s=await f.state();assert.deepEqual(s.sales.enquiries.find(e=>e.id===first.reference)!.source,source);assert.equal(s.sales.enquiries.find(e=>e.id===ordinary.reference)!.source.campaign,null);assert.equal(f.sms.calls.length,0);assert.equal(f.bank.calls.length,0);await change('resume');
});
test('Marketing authoring is amount-free, permission-scoped and rejects stale edits without changing history',async()=>{
 const d=await service.authoring(f.sessions.marketing);assert.ok(d.campaigns.some(c=>c.id===RADIAN_ONE_ID));assert.doesNotMatch(JSON.stringify(d),/987654|12345|"rate"|"premium"|password/);await denied(service.authoring(f.sessions.sales),403);await denied(service.authoring(f.sessions.customer),403);
 await change('pause');const data=await service.authoring(f.sessions.marketing),c=data.campaigns.find(c=>c.id===RADIAN_ONE_ID)!,id=randomUUID();const b={operationId:id,request:{requestId:id,campaignId:c.id,expectedRevision:c.revision-1,generation:data.generation,actorId:data.actorId,contextEpoch:data.contextEpoch,action:'save',changes:{title:'Changed'}}};const before=await f.state();assert.equal((await service.change(f.sessions.marketing,f.csrf.marketing,b)).result.ok,false);assert.deepEqual(await f.state(),before);await change('resume');
});

test('authorised membership edits retain identity and invalidate stale translations until reviewed',async()=>{
 await change('pause');const data=await service.authoring(f.sessions.marketing),c=data.campaigns.find(c=>c.id===RADIAN_ONE_ID)!,operationId=randomUUID();
 const membership=structuredClone(c.membership!);membership.benefits[0].percentage=24;
 const b={operationId,request:{requestId:operationId,campaignId:c.id,expectedRevision:c.revision,generation:data.generation,actorId:data.actorId,contextEpoch:data.contextEpoch,action:'save',changes:{membership}}};
 const out=await service.change(f.sessions.marketing,f.csrf.marketing,b);assert.ok(out.result.ok);assert.deepEqual(await service.change(f.sessions.marketing,f.csrf.marketing,b),out);await change('resume');
 const p=(await f.website.promotion()).promotion!;assert.equal(p.id,RADIAN_ONE_ID);assert.equal(p.kind,'membership');assert.equal(p.membership?.benefits[0].percentage,24);assert.equal(p.translations,undefined);assert.equal(p.discount,undefined);assert.equal((await f.state()).catalog.marketing!.campaigns.filter(c=>c.id===RADIAN_ONE_ID).length,1);
});
