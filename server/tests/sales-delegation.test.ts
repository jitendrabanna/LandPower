import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {delegationFixture} from './sales-delegation-fixture.ts';

test('Sales delegation uses the hierarchy, the existing ownership journal and personal queues',async t=>{
 const f=await delegationFixture();
 try{
  const {ids,sessions,csrf,sales,change,team,detail,owner}=f;
  const ref='ENQ-0122',other='ENQ-0120',closed='ENQ-0119';
  const history=async(reference=ref)=>(await sales.activity(sessions.a,reference)).items.flatMap(i=>i.ownership??[]);
  const mine=(key:string,reference=ref)=>sales.queue(sessions[key],{q:reference,mine:true,page:1,size:10},csrf[key]);
  await t.test('Scope, Sales change access, lifecycle and direct reports only',async()=>{
   assert.deepEqual(new Set((await team(ref)).agents.map(a=>a.id)),new Set([ids.x,ids.y]));
   assert.equal(new Set((await team(ref)).agents.map(a=>a.username)).size,2);
   for(const key of ['x','y','empty','plain','reader','admin']){
    const d=await detail(ref,key);
    assert.equal(d.canDelegate,false);assert.equal(d.canAssignSelf,!['reader','admin'].includes(key));
    await assert.rejects(team(ref,key),{status:403});
    if(key!=='admin')await assert.rejects(change(key,ref,'x'),{status:403});
   }
   await assert.rejects(sales.agents(sessions.a,ref),{status:403});
   await assert.rejects(change('reader',ref),{status:403});
   for(const key of ['a','b','plain','inactive','reader','admin','z',randomUUID()])await assert.rejects(change('a',ref,key),{status:409});
   await assert.rejects(sales.change(sessions.a,csrf.a,{reference:ref,operationId:randomUUID(),language:'en',action:'reassign',
    data:{agentId:ids.x,expectedAssignment:null,leadId:ids.a}}),{status:400});
   for(const key of ['management','other']){
    await assert.rejects(team(ref,key));await assert.rejects(sales.activity(sessions[key],ref));
   }
   assert.equal((await detail(closed)).canDelegate,false);
   await assert.rejects(team(closed),{status:409});await assert.rejects(change('a',closed,'x'),{status:409});
   assert.equal((await history()).length,0);
  });
  await t.test('Unassigned to X, X to Y, Y to lead and lead to X, without workflow side effects',async()=>{
   const before=await f.state(),id=randomUUID();
   const direct=()=>change('a',ref,'x',null,id);
   const [a,b]=await Promise.all([direct(),direct()]);assert.deepEqual(a,b);
   assert.equal((await history()).length,1);assert.deepEqual((await team(ref)).agents.map(a=>a.id),[ids.a,ids.y]);
   assert.equal((await detail(ref)).assignment,'Dev Example (@grid-second)');
   assert.equal((await detail(ref,'b')).assignment,'Dev Example');
   await change('a',ref,'x',id);assert.equal((await history()).length,1);
   await assert.rejects(change('y',ref),{status:409});await assert.rejects(change('b',ref,'z',id),{status:403});
   assert.equal((await detail(ref,'b')).canDelegate,false);
   for(const [from,to] of [['x','y'],['y','a'],['a','x']]){
    const d=await detail(ref);assert.equal(d.ownerId,ids[from]);
    assert.equal((await mine(from)).total,1);
    await change('a',ref,to,d.assignmentVersion);
    assert.equal((await mine(from)).total,0);assert.equal((await mine(to)).counts.open,1);
    assert.equal((await detail(ref,to)).ownerId,ids[to]);
   }
   await direct();assert.equal((await history()).length,4);
   assert.deepEqual((await history()).reverse().map(e=>[e.enquiryId,e.actor.id,e.previous?.id,e.owner.id]),
    [[ref,ids.a,undefined,ids.x],[ref,ids.a,ids.x,ids.y],[ref,ids.a,ids.y,ids.a],[ref,ids.a,ids.a,ids.x]]);
   const after=await f.state();delete after.sales.enquiries.find(e=>e.id===ref)!.salesAssignments;
   assert.deepEqual(after,{...before,revision:before.revision+4});
  });
  await t.test('Claim and delegation race, competing transfers, stale decisions and rollback',async()=>{
   const race=async(a:Promise<unknown>,b:Promise<unknown>)=>{
    const results=await Promise.allSettled([a,b]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
    assert.equal(results.find(r=>r.status==='rejected')?.reason.status,409);
   };
   await race(change('a',other,'x'),change('y',other));
   const d=await detail(other);assert.equal((await history(other)).length,1);
   const key=d.ownerId===ids.x?'y':'x';
   await race(change('a',other,key,d.assignmentVersion),change('a',other,'a',d.assignmentVersion));
   assert.equal((await history(other)).length,2);
   const state=await f.state();
   await owner.query("CREATE FUNCTION fail_delegation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test failure'; END $$; CREATE TRIGGER fail_assignment BEFORE INSERT ON rt_audit FOR EACH ROW EXECUTE FUNCTION fail_delegation()");
   try{await assert.rejects(change('a','ENQ-0118','x'),/test failure/);assert.deepEqual(await f.state(),state);}
   finally{await owner.query('DROP TRIGGER fail_assignment ON rt_audit; DROP FUNCTION fail_delegation()');}
  });
  await t.test('Closing an enquiry after selection blocks delegation without an event',async()=>{
   const reference='ENQ-0106';
   const {version}=await team(reference);
   await sales.change(sessions.y,csrf.y,{operationId:randomUUID(),action:'close',language:'en',reference,
    data:{expectedRevision:(await detail(reference,'y')).revision,outcome:'notProceeding',canonicalReference:null,noteId:null,followupDisposition:'retain'}});
   await assert.rejects(change('a',reference,'x',version),{status:409,code:'sales_closed'});
   assert.equal((await detail(reference)).ownerId,null);assert.equal((await history(reference)).length,0);
  });
  await t.test('Stale team membership, ineligible owners, retained history and authorised Admin exception',async()=>{
   const before=await history(),v=(await team(ref)).version;
   const fresh='ENQ-0118';await team(fresh);
   await f.remap('x','b');
   assert.equal((await detail(ref)).ownerId,ids.x);
   await assert.rejects(change('a',ref,'y',v),{status:403});
   await assert.rejects(change('a',fresh,'x'),{status:409});
   assert.deepEqual((await team(fresh)).agents.map(a=>a.id),[ids.y]);
   assert.equal((await detail(ref,'b')).canDelegate,true);
   await owner.query("UPDATE rt_accounts SET active=false,name='Changed Name' WHERE id=$1",[ids.x]);
   assert.deepEqual(await history(),before);
   await assert.rejects(change('b',ref,'z',v),{status:403});
   await change('admin',ref,'y',v);assert.equal((await detail(ref)).ownerId,ids.y);
   for(const [key,id] of [['a','ENQ-0118'],['plain','ENQ-0116'],['y','ENQ-0114'],['empty','ENQ-0110']]){
    await change(key,id);assert.equal((await history(id))[0].kind,'assign-self');assert.equal((await detail(id)).ownerId,ids[key]);
   }
  });
  await t.test('An exact timestamp tie keeps journal order, including a historic personal claim',async()=>{
   const id='ENQ-0118';
   await change('a',id,'y',(await detail(id)).assignmentVersion);
   const snapshot=await f.state(),journal=snapshot.sales.enquiries.find(e=>e.id===id)!.salesAssignments!;
   journal[1].at=journal[0].at;
   await f.replace(snapshot);
   assert.deepEqual((await history(id)).map(e=>e.id),[journal[1].id,journal[0].id]);
  });
 }finally{await f.close();}
});
