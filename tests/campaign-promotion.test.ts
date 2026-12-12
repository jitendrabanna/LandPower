import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newState } from '../src/domain/booking.ts';
import { selectPromotion,eligiblePromotion } from '../src/domain/campaignPromotion.ts';
import { readPresentation } from '../src/domain/campaignPresentation.ts';
import { readState } from '../src/persistence/demoStorage.ts';
import { applyMarketing } from '../src/domain/marketing.ts';
import { setDemoMode,MARKETING } from '../src/domain/workspace.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { PromotionSession,isPromotionHome } from '../src/domain/promotionSession.ts';
import type { Campaign,DemoState } from '../src/domain/types.ts';

function fixture(){const s=newState(),c=s.catalog.marketing!.campaigns.find(c=>c.ventureId==='grove')!;return {s,c};}
test('public promotion uses canonical offer and copy, keeps only permitted fields and changes no state',()=>{
  const {s,c}=fixture(),before=structuredClone(s);c.discountBasisPoints=725;c.presentation={eyebrow:'Fictional season',headline:'A place to begin',details:'A fictional campaign',priority:12};
  const p=selectPromotion(s).promotion!;assert.notEqual(p.kind,'membership');assert.ok(p.discount);assert.equal(p.discount.basisPoints,725);assert.equal(p.discount.basis,'plot base price');assert.equal(p.headline,'A place to begin');assert.equal(p.venture.name,s.catalog.ventures[0].name);assert.equal(p.venture.href,'#projects/river-oaks-phase-ii');
  assert.doesNotMatch(JSON.stringify(p),/targetPlotIds|staff|customer|private|password|createdAt|priority/);assert.deepEqual(Object.keys(p).sort(),['applicability','details','discount','eyebrow','headline','id','message','revision','simulated','venture']);
  const saved=structuredClone(s);selectPromotion(s);assert.deepEqual(s,saved);assert.deepEqual(s.purchases,before.purchases);assert.deepEqual(s.sales,before.sales);
});
test('old campaigns need no presentation migration and fall back to their own title/message',()=>{
  const {s,c}=fixture();delete c.presentation;const p=selectPromotion(s).promotion!;assert.equal(p.headline,c.title);assert.equal(p.message,c.message);assert.equal(p.details,'');assert.equal(readState(JSON.stringify(s)).catalog.marketing!.campaigns[0].presentation,undefined);
});
test('inactive, bad relationships and no qualifying available targets never advertise',()=>{
  for(const change of [(_s:DemoState,c:Campaign)=>{c.status='Paused';},(_s:DemoState,c:Campaign)=>{c.status='Draft';},(_s:DemoState,c:Campaign)=>{c.status='Ended';},(_s:DemoState,c:Campaign)=>{c.ventureId=null;},(_s:DemoState,c:Campaign)=>{c.targetPlotIds=['missing'];},(_s:DemoState,c:Campaign)=>{c.targetPlotIds=[];},(s:DemoState,c:Campaign)=>{for(const p of s.catalog.plots.filter(p=>c.targetPlotIds.includes(p.id)))p.initialStatus='Held';}]){
    const {s,c}=fixture();change(s,c);assert.equal(eligiblePromotion(s,c),null);
  }
});
test('an Available label cannot override transaction/source allocation; no fabricated fallback photograph',()=>{
  const {s,c}=fixture(),p=s.catalog.plots.find(p=>p.sourceRecord?.status==='Booked')!;p.initialStatus='Available';c.targetPlotIds=[p.id];assert.equal(eligiblePromotion(s,c),null);
  c.ventureId='meadows';assert.equal(eligiblePromotion(s,c),null,'no public overview/photo is configured for the fictional simulation venture');
});
test('unsupported imported future/expired/range schedules and fixed amounts fail closed',()=>{
  for(const extra of [{startsAt:'2099-01-01T00:00:00Z'},{endsAt:'2000-01-01T00:00:00Z'},{startDate:'2027-02-30',endDate:'2020-01-01'},{discountType:'fixed',discountAmount:50000}]){const {s,c}=fixture();Object.assign(c,extra);assert.equal(eligiblePromotion(s,c),null);}
});
test('priority then stable ID select one campaign regardless of stored order',()=>{
  const {s,c}=fixture();c.targetPlotIds=['RO-012'];c.id='B';const other={...structuredClone(c),id:'A',targetPlotIds:['RO-011']};s.catalog.marketing!.campaigns=[c,other];
  assert.equal(selectPromotion(s).promotion?.id,'A');s.catalog.marketing!.campaigns.reverse();assert.equal(selectPromotion(s).promotion?.id,'A');c.presentation={eyebrow:'',headline:'',details:'',priority:1};assert.equal(selectPromotion(s).promotion?.id,'B');
});
test('optional presentation is bounded plain text and rejects routes, assets and unsupported values',()=>{
  assert.deepEqual(readPresentation({headline:'  Fresh copy  '}),{eyebrow:'',headline:'Fresh copy',details:'',priority:0});
  for(const value of [{headline:'<b>test</b>'},{headline:'x'.repeat(121)},{priority:1.1},{priority:1000},{image:'https://untrusted.test/a.jpg'},{href:'javascript:test'},{eyebrow:'a\nb'}])assert.throws(()=>readPresentation(value));
});
test('presentation saves use existing authority/revision/lifecycle and preserve operational terms',()=>{
  let {s,c}=fixture();s=setDemoMode(s,'marketing');c=s.catalog.marketing!.campaigns.find(x=>x.id===c.id)!;c.status='Paused';
  const request={requestId:createRequestId(),generation:s.generation,actorId:MARKETING.id,contextEpoch:s.workspace.context.epoch,campaignId:c.id,expectedRevision:c.revision,action:'save' as const,changes:{presentation:{eyebrow:' SEASON ',headline:'A fresh place',details:'Review selected plots.',priority:2}}};
  const out=applyMarketing(s,request);assert.ok(out.result.ok);const saved=readState(JSON.stringify(out.state)).catalog.marketing!.campaigns.find(x=>x.id===c.id)!;assert.equal(saved.presentation?.eyebrow,'SEASON');assert.equal(saved.discountBasisPoints,c.discountBasisPoints);assert.deepEqual(saved.targetPlotIds,[...c.targetPlotIds].sort());assert.deepEqual(out.state.purchases,s.purchases);assert.deepEqual(out.state.sales,s.sales);assert.equal(saved.status,'Paused');
  assert.equal(applyMarketing(s,{...request,actorId:'unknown'}).result.ok,false);assert.equal(applyMarketing(out.state,{...request,requestId:createRequestId()}).result.ok,false);assert.deepEqual(applyMarketing(out.state,request).state,out.state);
});
test('root/home aliases and configured base match; other routes do not',()=>{
  assert.ok(isPromotionHome(''));assert.ok(isPromotionHome('#home'));assert.ok(isPromotionHome('#home','/land/','/land/'));
  for(const h of ['#projects','#explore','#campaigns','#projects/river-oaks-phase-ii','#home?campaign=fake'])assert.equal(isPromotionHome(h),false);
  assert.equal(isPromotionHome('','/portal'),false);assert.equal(isPromotionHome('','/unknown'),false);
});
test('dismissal survives remount/refresh per campaign and revision, and storage failure is safe',()=>{
  const values=new Map<string,string>(),storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v);}};
  const a=new PromotionSession(()=>storage);assert.equal(a.used(),false);assert.equal(a.claim('A',1),true);assert.equal(a.claim('A',1),false);assert.equal(a.claim('B',1),true);assert.equal(new PromotionSession(()=>storage).claim('B',1),false);assert.equal(new PromotionSession(()=>storage).claim('B',2),true);
  const failed=new PromotionSession(()=>{throw Error('blocked');});assert.equal(failed.claim('A',1),true);assert.equal(failed.claim('A',1),false);assert.equal(failed.claim('B',1),true);
  const interrupted=new PromotionSession(()=>null);interrupted.skip();assert.equal(interrupted.claim('A',1),false,'an interrupted load must not reopen a promotion after the visitor closes their form');
});

test('legacy dismissed campaign does not suppress membership, and the new dismissal survives locale/navigation reloads',()=>{
 const values=new Map<string,string>([['land-power-promotion-session-v1',JSON.stringify({id:'old-public',revision:2})]]),storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v);}};
 assert.equal(new PromotionSession(()=>storage).claim('old-public',2),false);assert.equal(new PromotionSession(()=>storage).claim('radian-one-membership',1),true);
 for(const _locale of ['en','te','hi','or']){void _locale;assert.equal(new PromotionSession(()=>storage).claim('radian-one-membership',1),false);}
 assert.equal(values.get('land-power-promotion-session-v1'),JSON.stringify({id:'old-public',revision:2}));
});
