import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {palmFixture} from './palm-fixture.ts';
import {CampaignPromotionService} from '../campaign-promotion.ts';
import {radianOneFields,RADIAN_ONE_ID} from '../content/radian-one.ts';
import {ApiError} from '../security.ts';

test('create-only publication is transactional, retryable and distinct from staff status',async t=>{
 const f=await palmFixture();
 t.after(()=>f.close());
 const svc=new CampaignPromotionService(f.service);
 const authoring=()=>svc.authoring(f.sessions.marketing);
 const original=await authoring();
 const prior=(await f.state()).catalog.marketing!.campaigns;
 const request={operationId:randomUUID(),campaignId:RADIAN_ONE_ID,fields:radianOneFields(),expected:{[RADIAN_ONE_ID]:null}};
 const publish=(role='admin',body=request)=>svc.switch(f.sessions[role],f.csrf[role],body);
 const status=(code:number)=>(error:unknown)=>error instanceof ApiError&&error.status===code;
 for(const role of ['sales','management','customer']) {
  await assert.rejects(svc.authoring(f.sessions[role]),status(403));
  await assert.rejects(publish(role),status(403));
 }
 // Exercise the real UPDATE returning zero rows without removing the source during binding.
 await f.owner.query(`CREATE FUNCTION skip_save() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NULL; END $$;
   CREATE TRIGGER skip_save BEFORE UPDATE ON rt_demo_journey FOR EACH ROW EXECUTE FUNCTION skip_save()`);
 await assert.rejects(publish(),status(409));
 assert.equal((await f.owner.query('SELECT id FROM rt_operations WHERE id=$1',[request.operationId])).rowCount,0);
 assert.deepEqual((await authoring()).records,original.records);
 await f.owner.query('DROP TRIGGER skip_save ON rt_demo_journey');
 const result=await publish();
 assert.equal(result.newlyCreated,true);
 assert.deepEqual(result.replaced,[]);
 assert.deepEqual(await publish(),result);
 await assert.rejects(publish('admin',{...request,operationId:randomUUID()}),status(409));
 const saved=await authoring();
 assert.deepEqual((await f.state()).catalog.marketing!.campaigns.filter(r=>r.id!==RADIAN_ONE_ID),prior);
 const [record]=saved.records.filter(r=>r.id===RADIAN_ONE_ID);
 assert.equal(record.eligible,true);
 assert.ok(saved.records.some(r=>r.status==='Active'&&r.restricted&&!r.selected));
 const members=saved.campaigns.filter(c=>c.id===RADIAN_ONE_ID);
 assert.equal(members.length,1);
 assert.equal(members[0].discountBasisPoints,null);
 assert.deepEqual(members[0].targetPlotIds,[]);
 const {promotion}=await f.website.promotion();
 assert.equal(promotion?.id,record.id);
 assert.equal(promotion?.revision,record.revision);
});
