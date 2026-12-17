import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {palmFixture} from './palm-fixture.ts';
import {teamFixture,lead,agent} from './sales-hierarchy-fixture.ts';
import {unconfigured} from '../../src/domain/salesHierarchy.ts';

test('Sales hierarchy preserves legacy logins, uses real Sales membership and counts the full staff roster',async()=>{
 const f=await teamFixture();
 try{
  const {ids:i,sessions,csrf,users,edit,create,detail,prepare,list,history,reports}=f;
  assert.equal((await detail(f.legacy.id)).reporting?.level,null);
  assert.equal((await detail(f.account.id)).reporting,null);
  assert.ok((await list({module:'sales',role:'admin'})).total>=2);
  assert.equal((await list()).leads.length,0);
  assert.equal((await history()).total,0);
  const invalid=await prepare(i.x,agent(i.a));
  for(const role of ['sales','x','finance','management','customer']){
   await assert.rejects(users.list(sessions[role],{category:'staff',page:1}),{status:403});
   await assert.rejects(users.detail(sessions[role],i.x),{status:403});
   await assert.rejects(users.change(sessions[role],csrf[role],invalid),{status:403});
  }
  await assert.rejects(reports(sessions.admin),{status:403});
  await assert.rejects(edit(f.account.id,lead),{status:400});
  await assert.rejects(edit((await f.service.me(sessions.finance)).id,lead),{status:400});
  await assert.rejects(create('invalid-agent',{level:'L2',leadId:null}),{status:400});
  await assert.rejects(edit(i.x,agent(i.x)),{status:400});
  await edit(i.a,lead);await edit(i.b,lead);
  await edit(i.inactive,lead,{active:false});
  await edit(i.denied,lead,{overrides:{'sales:change':'deny'}});
  for(const id of [i.inactive,i.denied,i.z,f.account.id,randomUUID()])await assert.rejects(edit(i.x,agent(id)),{status:409});
  const isolated=await palmFixture();
  try{
   const outside=await isolated.service.me(isolated.sessions.sales);
   await isolated.owner.query("UPDATE rt_accounts SET sales_level='L1' WHERE id=$1",[outside.id]);
   await assert.rejects(edit(i.x,agent(outside.id)),{status:409});
   await assert.rejects(reports(isolated.sessions.sales),{status:401});
   assert.ok(!(await list()).leads.some(person=>person.id===outside.id));
  }finally{await isolated.close();}
  const a=(await list({module:'sales'}));
  assert.ok(!a.rows.some(r=>r.id===i.a));
  assert.deepEqual(a.leads.filter(r=>r.eligible).map(r=>r.username).sort(),['team.a','team.b']);
  await edit(i.x,agent(i.a));await edit(i.y,agent(i.a));await edit(i.z,agent(i.b));
  const current=await detail(i.x);
  await assert.rejects(edit(i.y,agent(i.x)),{status:409});
  assert.equal((await detail(i.a)).reporting?.count,2);
  assert.equal((await detail(i.b)).reporting?.count,1);
  await edit(i.paused,agent(i.a),{active:false});
  assert.equal((await detail(i.a)).team?.find(r=>r.id===i.paused)?.status,'Inactive');
  assert.deepEqual((await reports(sessions.a)).map(r=>r.id).sort(),[i.x,i.y].sort());
  assert.deepEqual(await reports(sessions.x),[]);
  const q={level:'L2',leadId:i.a,role:'sales',module:'sales',status:'Active',search:'TEAM.',page:9};
  const filtered=await list(q);assert.equal(filtered.total,2);assert.equal(filtered.page,1);
  assert.equal((await list({level:'unconfigured',role:'admin'})).total,0);
  assert.ok((await list({level:'unconfigured'})).total>=10);
  const events=(await history()).total;
  await edit(i.x,undefined,{name:'Renamed example'});
  assert.equal((await detail(i.x)).reporting?.leadId,i.a);
  assert.equal((await edit(i.x,agent(i.a))).unchanged,true);
  assert.equal((await history()).total,events);
  assert.equal((await f.service.me(sessions.x)).accessRevision,current.accessRevision);
  const newLead=await create('new.lead',lead),newAgent=await create('new.agent',agent(newLead.id));
  assert.equal((await detail(newLead.id)).team?.[0].id,newAgent.id);
  assert.equal((await detail(newAgent.id)).revision,1);
  await assert.rejects(f.owner.query("UPDATE rt_accounts SET sales_lead_id=id WHERE id=$1",[i.x]),{code:'23514'});
  await assert.rejects(f.owner.query("UPDATE rt_accounts SET sales_level='L2',sales_lead_id=$1 WHERE id=$2",[i.x,i.a]),{code:'23514'});
 }finally{await f.close();}
});

test('Transfer is atomic, audited once, revision checked and independent of enquiries and notifications',async()=>{
 const f=await teamFixture();
 try{
  const {ids:i,users,sessions,csrf,history,prepare,edit,reports,detail,service,owner}=f;
  const snapshot=async()=>({state:await f.state(),events:(await owner.query(`SELECT
   (SELECT count(*) FROM rt_outbound_operations) outbound,(SELECT count(*) FROM rt_sales_workflow_events) activity,
   (SELECT count(*) FROM rt_outbound_attempts) attempts`)).rows});
  const start=await snapshot(),access=await service.me(sessions.x);
  await edit(i.a,lead);await edit(i.b,lead);
  await edit(i.x,agent(i.a));await edit(i.y,agent(i.a));await edit(i.z,agent(i.b));
  const move=await prepare(i.x,agent(i.b));
  const commit=()=>users.change(sessions.admin,csrf.admin,move);
  const done=await commit();assert.deepEqual(await commit(),done);assert.equal(done.revision,move.expectedRevision+1);
  await assert.rejects(users.change(sessions.other,csrf.other,{...move,operationId:randomUUID(),hierarchy:unconfigured}),{status:409});
  assert.equal((await history()).total,6);
  const event=(await history()).rows[0];
  assert.equal(event.actor.id,f.account.id);assert.equal(event.targetId,i.x);
  assert.equal(event.before.reportingTo.id,i.a);assert.equal(event.after.reportingTo.id,i.b);
  assert.equal(event.before.salesLevel,'L2');assert.equal(event.after.salesLevel,'L2');
  assert.doesNotMatch(JSON.stringify(event),/password|csrf|contact_email|contact_mobile/i);
  assert.deepEqual((await reports(sessions.a)).map(a=>a.id),[i.y]);
  assert.deepEqual((await reports(sessions.b)).map(a=>a.id).sort(),[i.x,i.z].sort());
  const fresh=await f.login('ps02-admin');
  assert.equal((await users.detail(fresh,i.a)).reporting?.count,1);
  assert.equal((await users.detail(fresh,i.b)).reporting?.count,2);
  assert.equal((await users.detail(fresh,i.x)).reporting?.leadId,i.b);
  assert.deepEqual(await snapshot(),start);
  assert.deepEqual(await service.me(sessions.x),access);
  await assert.rejects(edit(i.a,agent(i.b)),{status:409});
  await assert.rejects(edit(i.a,unconfigured),{status:409});
  await edit(i.y,agent(i.b));await edit(i.a,agent(i.b));
  await edit(i.a,lead);assert.equal((await detail(i.a)).reporting?.leadId,null);
  await edit(i.y,unconfigured);assert.equal((await detail(i.y)).reporting?.leadId,null);
  const count=(await history()).total;
  const before=await detail(i.x);
  await owner.query(`CREATE FUNCTION test_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Rollback test'; END $$;
    CREATE TRIGGER fail_operation BEFORE INSERT ON rt_operations FOR EACH ROW EXECUTE FUNCTION test_fail()`);
  await assert.rejects(edit(i.x,agent(i.a),{name:'Unsaved example'}),/Rollback test/);
  assert.deepEqual(await detail(i.x),before);assert.equal((await history()).total,count);
 }finally{await f.close();}
});

test('Revoking access disables delegation immediately, preserves history and allows deliberate remapping',async()=>{
 const f=await teamFixture();
 try{
  const {ids:i,sessions,csrf,users,edit,reports,prepare,detail,history}=f;
  await edit(i.a,lead);await edit(i.b,lead);await edit(i.x,agent(i.a));
  const stale=await prepare(i.y,agent(i.a));
  await edit(i.a,undefined,{active:false,name:'Changed former lead'});
  await assert.rejects(users.change(sessions.admin,csrf.admin,stale),{status:409});
  await assert.rejects(reports(sessions.a),{status:401});
  assert.equal((await detail(i.x)).reporting?.lead?.eligible,false);
  assert.equal((await history()).rows[0].after.reportingTo.name,'Taylor Sample');
  assert.equal((await detail(i.a)).reporting?.count,1);
  await edit(i.x,agent(i.b));await edit(i.x,undefined,{overrides:{'sales:view':'deny'}});
  assert.deepEqual(await reports(sessions.b),[]);
  await edit(i.b,undefined,{overrides:{'sales:change':'deny'}});
  assert.equal((await detail(i.x)).reporting?.lead?.eligible,false);
  await assert.rejects(reports(await f.login('team.b')),{status:403});
  await edit(i.b,undefined,{role:'support',overrides:{}});
  assert.equal((await detail(i.b)).reporting,null);
  assert.equal((await detail(i.x)).reporting?.lead?.eligible,false);
  assert.equal((await detail(i.x)).reporting?.leadId,i.b);
  await edit(i.x,unconfigured);assert.equal((await detail(i.x)).reporting?.leadId,null);
 }finally{await f.close();}
});
