import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {palmFixture} from './palm-fixture.ts';
import {CampaignPromotionService} from '../campaign-promotion.ts';
import {recoverRadianOne} from '../campaign-recovery.ts';
import {RADIAN_ONE_ID,radianOneFields} from '../../src/config/radianOne.ts';
import type {MarketingAction,CampaignFields,Campaign} from '../../src/domain/types.ts';

test('campaign restoration preserves original state and history; publication uses the existing protected lifecycle',async()=>{
 const f=await palmFixture();try{
  const service=new CampaignPromotionService(f.service),target=await f.state();
  const missing=recoverRadianOne(target,null);assert.equal(missing.campaign.status,'Draft');assert.equal(missing.mode,'reconstructed-draft');
  const first=await service.switch(f.sessions.admin,f.csrf.admin,{operationId:randomUUID(),campaignId:RADIAN_ONE_ID,fields:radianOneFields(),expected:{[RADIAN_ONE_ID]:null}});
  assert.equal(first.after.find((c:Campaign)=>c.id===RADIAN_ONE_ID)?.status,'Active');
  const source=await f.state(),recovered=recoverRadianOne(target,source);
  assert.equal(recovered.mode,'original-record');assert.deepEqual(recovered.campaign,source.catalog.marketing!.campaigns.find(c=>c.id===RADIAN_ONE_ID));
  assert.deepEqual(recovered.state.catalog.marketing!.campaigns.filter(c=>c.id!==RADIAN_ONE_ID),target.catalog.marketing!.campaigns);
  assert.equal(recovered.state.workspace.history.filter(h=>h.entityId===RADIAN_ONE_ID).length,source.workspace.history.filter(h=>h.entityId===RADIAN_ONE_ID).length);
  assert.equal(recoverRadianOne(recovered.state,source).changed,false);await f.replace(recovered.state);
  const authoring=await service.authoring(f.sessions.admin),record=authoring.records.find(c=>c.id===RADIAN_ONE_ID)!;
  assert.equal(record.title,'Radian One Membership');assert.equal(record.ventureName,'Palm Springs');assert.equal(record.selected,true);assert.equal(record.preview?.kind,'membership');
  assert.ok(authoring.restricted.every(c=>c.title==='Community Preview'));
  assert.equal(authoring.records.find(c=>c.restricted)?.canActivate,false);
  const beforePreview=await f.state();await service.authoring(f.sessions.admin);assert.deepEqual((await f.state()).catalog.marketing,beforePreview.catalog.marketing);
  const change=async(action:MarketingAction,changes:Partial<CampaignFields>={},role='admin')=>{
   const a=await service.authoring(f.sessions[role]),campaign=a.campaigns.find(c=>c.id===RADIAN_ONE_ID)!,operationId=randomUUID();
   return service.change(f.sessions[role],f.csrf[role],{operationId,request:{requestId:operationId,campaignId:RADIAN_ONE_ID,expectedRevision:campaign.revision,generation:a.generation,actorId:a.actorId,contextEpoch:a.contextEpoch,action,changes}});
  };
  const activeEdit=await change('save',{message:'Should not be saved'});assert.equal(activeEdit.result.ok,false);
  assert.ok((await change('pause')).result.ok);assert.equal((await service.read(RADIAN_ONE_ID)).promotion,null);
  const edited=await change('save',{message:'One iconic lifetime card for you and your family.'});assert.ok(edited.result.ok);assert.equal((await service.authoring(f.sessions.admin)).campaigns.find(c=>c.id===RADIAN_ONE_ID)?.status,'Paused');
  const paused=await f.state();assert.equal(recoverRadianOne(paused,source).campaign.status,'Paused');
  assert.ok((await change('resume',{},'marketing')).result.ok);assert.equal((await service.read()).promotion?.id,RADIAN_ONE_ID);
  await assert.rejects(()=>service.authoring(f.sessions.sales),/permission|access|allowed|authorised/i);
  await assert.rejects(()=>service.change(f.sessions.sales,f.csrf.sales,{operationId:randomUUID(),request:{}}));
  await assert.rejects(()=>service.change(f.sessions.customer,f.csrf.customer,{operationId:randomUUID(),request:{}}));
 }finally{await f.close();}
});
