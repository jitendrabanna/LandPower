import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {palmFixture} from './palm-fixture.ts';
import {InventoryService} from '../inventory.ts';
import {palmSpringsPlots} from '../../src/data/palmSpringsPlan.ts';
import {valuesFor} from '../../src/domain/plotInventory.ts';

const proposal={area:'220',facing:'South-East',road:'60',corner:'Yes'};
async function scenario(check:(ctx:Awaited<ReturnType<typeof setup>>)=>Promise<void>){
 const f=await palmFixture();
 try{await check(await setup(f));}finally{await f.close();}
}
async function setup(f:Awaited<ReturnType<typeof palmFixture>>){
 const api=new InventoryService(f.service),{sessions:s,csrf:c}=f;
 const state=await f.state(),p=state.catalog.plots.find(q=>q.id==='RO-010')!;
 p.survey={corner:false,originalArea:p.area};p.area=213;p.road=40;p.facing='South';
 state.catalog.plots.push(...palmSpringsPlots());await f.replace(state);
 const get=async()=> (await api.detail(s.inventory,p.ventureId,p.id)).plot;
 const live=await get(),ids={ventureId:p.ventureId,plotId:p.id};
 assert.equal(live.initialStatus,'Available');
 const payload=(action:string,extras:object={})=>({...ids,action,version:live.version,operationId:randomUUID(),remarks:'Internal note',...extras});
 const send=(b:unknown,role='admin')=>api.change(s[role],c[role],b);
 const submit=()=>send(payload('submit',{changes:proposal}),'inventory');
 const promote=async(role:string)=>{
  const login='ps02-'+role;
  await f.owner.query("UPDATE rt_accounts SET role='admin' WHERE login=$1",[login]);
  s[role]=await f.service.signIn({login,password:f.password},role);c[role]=(await f.service.me(s[role])).csrf;
 };
 return {api,f,s,live,get,payload,send,submit,promote};
}

test('Approval publishes four fields once, with transactional audit and no cross-venture or public metadata leak',()=>scenario(async({api,f,s,live,get,payload,send,submit})=>{
 const other=(await api.list(s.admin,'palm-springs')).plots.find(q=>q.number==='10')!;
 const prior=await f.website.browse('grove');
 await assert.rejects(send(payload('submit',{changes:{road:'40.0'}}),'inventory'),{status:400});
 const {reference,revision}=await submit(),decision=payload('approve',{reference,revision,remarks:''});
 assert.deepEqual((await f.website.browse('grove')).plots,prior.plots);
 await assert.rejects(api.review(s.customer,reference));
 await assert.rejects(send(decision,'inventory'),{status:403});
 await assert.rejects(send({...decision,changes:proposal}),{status:400});
 await assert.rejects(send({...decision,plotId:other.id,ventureId:other.ventureId,version:other.version}));
 const before=await api.review(s.admin,reference);
 assert.equal(before.canDecide,true);assert.equal(before.request.changes.length,4);
 await f.owner.query(`CREATE FUNCTION stop_approval() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN RAISE EXCEPTION 'interrupted approval'; END $$;
  CREATE TRIGGER interrupt BEFORE INSERT ON rt_audit FOR EACH ROW WHEN (NEW.action='inventory_approve') EXECUTE FUNCTION stop_approval()`);
 await assert.rejects(send(decision),/interrupted approval/);
 assert.deepEqual(await api.review(s.admin,reference),before);
 assert.equal((await get()).version,live.version);
 await f.owner.query('DROP TRIGGER interrupt ON rt_audit');
 const [first,retry]=await Promise.all([send(decision),send(decision)]);
 assert.deepEqual(first,retry);assert.equal(first.status,'Approved');
 await assert.rejects(send({...decision,operationId:randomUUID()}),{status:409});
 const result=await get();
 assert.deepEqual(valuesFor(result),{...valuesFor(live),...proposal});
 assert.equal(result.pending,undefined);
 const pub=await f.website.browse('grove'),updated=pub.plots.find(q=>q.id===live.id)!;
 assert.deepEqual([updated.area,updated.facing,updated.road,updated.survey?.corner,pub.facts[live.id].status],[220,'South-East',60,true,'Available']);
 assert.doesNotMatch(JSON.stringify(pub),/Internal note|INV-\d|Isolated inventory/);
 assert.deepEqual((await api.detail(s.admin,other.ventureId,other.id)).plot,other);
 assert.deepEqual((await api.review(s.inventory,reference)).activity.map(e=>e.action),['submit','approve']);
 assert.equal((await f.owner.query("SELECT * FROM rt_audit WHERE action='inventory_approve'")).rowCount,1);
 assert.equal(f.sms.calls.length,0);
}));

test('Return, revise on same reference, reject obsolete decisions and approve revision two',()=>scenario(async({api,s,get,live,payload,send,submit})=>{
 const first=await submit(),{reference,revision}=first;
 const old=payload('approve',{reference,revision});
 await assert.rejects(send(payload('return',{reference,revision,remarks:'.....'})),{status:400});
 await send(payload('return',{reference,revision,remarks:'Road needs correction'}));
 assert.equal((await get()).version,live.version);
 assert.equal((await api.review(s.inventory,reference)).canCorrect,true);
 await assert.rejects(submit(),{status:409});
 const revise=payload('resubmit',{reference,revision,changes:{...proposal,road:'50'}});
 await assert.rejects(send(revise),{status:403});
 const second=await send(revise,'inventory');
 assert.deepEqual(second,{...first,revision:2});
 assert.deepEqual(await send(revise,'inventory'),second);
 await assert.rejects(send(old),{status:409});
 const queue=await api.requests(s.admin);
 assert.equal(queue.length,1);assert.equal(queue[0].revision,2);
 await send(payload('approve',{reference,revision:2}));
 assert.equal((await get()).road,50);
 const review=await api.review(s.inventory,reference);
 assert.deepEqual(review.activity.map(e=>[e.action,e.revision,e.changes.find(c=>c.field==='road')?.after]),
  [['submit',1,'60'],['return',1,'60'],['resubmit',2,'50'],['approve',2,'50']]);
}));

test('Rejection closes only the request. An independent Admin must decide after a maker role switch',()=>scenario(async({api,s,get,live,payload,send,submit,promote})=>{
 const {reference,revision}=await submit();
 await assert.rejects(send(payload('reject',{reference,revision,remarks:''})),{status:400});
 await send(payload('reject',{reference,revision,remarks:'No survey evidence'}));
 assert.equal((await get()).version,live.version);
 const review=await api.review(s.inventory,reference);
 assert.equal(review.activity.at(-1)?.remarks,'No survey evidence');assert.equal(review.canCorrect,false);
 await assert.rejects(send(payload('resubmit',{reference,revision,changes:proposal}),'inventory'),{status:409});
 const fresh=await submit();
 assert.notEqual(fresh.reference,reference);
 await promote('inventory');
 assert.equal((await api.review(s.inventory,fresh.reference)).canDecide,false);
 await assert.rejects(send(payload('approve',{revision,reference:fresh.reference}),'inventory'),{status:403});
 const results=await Promise.allSettled(['approve','reject'].map(action=>send(payload(action,{revision,reference:fresh.reference}))));
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
}));

test('Direct publication invalidates a pending proposal. Competing administrators can commit just one decision',()=>scenario(async({api,s,get,payload,send,submit,promote})=>{
 const {reference,revision}=await submit();
 await assert.rejects(send(payload('publish',{expectedRequest:null,changes:{road:'45'}})),{status:409});
 await send(payload('publish',{expectedRequest:reference+'/1',changes:{road:'45'}}));
 const {version}=await get(),stale=await api.review(s.admin,reference);
 assert.equal(stale.request.reviewRequired,true);assert.equal(stale.plot.road,45);
 assert.deepEqual(stale.request.changes.find(c=>c.field==='road'),{field:'road',before:'40',after:'60'});
 assert.equal((await api.requests(s.admin)).length,1);
 await assert.rejects(send(payload('approve',{reference,revision,version})),{status:409});
 await assert.rejects(send(payload('return',{reference,revision})),{status:409});
 await send(payload('return',{reference,revision,version}));
 await assert.rejects(send(payload('resubmit',{reference,revision,changes:proposal}),'inventory'));
 await send(payload('resubmit',{reference,revision,version,changes:{road:'50'}}),'inventory');
 await promote('finance');
 const decision={reference,revision:2,version};
 const results=await Promise.allSettled([send(payload('approve',decision)),send(payload('reject',decision),'finance')]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 const final=await api.review(s.admin,reference);
 assert.equal(final.plot.road,final.request.status==='Approved'?50:45);
 assert.equal(final.activity.length,5);
 await send(payload('publish',{version:final.plot.version,changes:{east:'Open space'}}));
 assert.equal((await api.requests(s.admin)).length,1);
 assert.equal((await get()).survey?.east,'Open space');
}));

test('Version 25 migrates v24 pending, outdated and superseded rows without losing submission evidence',async()=>{
 const f=await palmFixture();
 try{
  const db=await f.owner.connect();
  try{
   await db.query('BEGIN');
   await db.query('CREATE SCHEMA old_inventory; SET LOCAL search_path=old_inventory; CREATE TABLE rt_accounts(id uuid PRIMARY KEY)');
   const migration=(file:string)=>readFileSync(new URL('../'+file+'.sql',import.meta.url),'utf8');
   await db.query(migration('inventory-changes'));
   const maker=randomUUID();
   await db.query('INSERT INTO rt_accounts VALUES($1)',[maker]);
   const data=[['RO-009','Needs fresh review'],['RO-010','Needs fresh review'],['RO-010','Pending Admin Approval'],['RO-011','Published']];
   for(const [i,[plot,status]] of data.entries()){
    await db.query(`INSERT INTO rt_inventory_changes
     (id,reference,venture_id,plot_id,original_revision,original_version,changes,remarks,actor_id,actor_name,action,status)
     VALUES ($1,$2,'grove',$3,1,'original',$4,'original note',$5,'Maker',$6,$7)`,[randomUUID(),'INV-000'+(i+1),plot,
     JSON.stringify([{field:'road',before:'40',after:'60'}]),maker,status==='Published'?'publish':'submit',status]);
   }
   const evidence='SELECT id,reference,plot_id,original_version,changes,remarks,actor_id,created_at FROM rt_inventory_changes ORDER BY reference';
   const before=await db.query(evidence);
   await db.query(migration('inventory-approvals'));
   assert.deepEqual((await db.query(evidence)).rows,before.rows);
   assert.deepEqual((await db.query('SELECT status FROM rt_inventory_changes WHERE revision=1 ORDER BY reference')).rows.map(r=>r.status),
    ['Needs fresh review','Superseded','Pending Admin Approval','Published']);
   await db.query("UPDATE rt_inventory_changes SET status='Returned for Correction' WHERE reference='INV-0003'");
   await assert.rejects(db.query("UPDATE rt_inventory_changes SET status='Pending Admin Approval' WHERE reference='INV-0002'"),{code:'23505'});
  }finally{await db.query('ROLLBACK');db.release();}
 }finally{await f.close();}
});
