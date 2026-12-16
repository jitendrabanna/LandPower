import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {palmFixture} from './palm-fixture.ts';
import {BookingApprovalService} from '../booking-approvals.ts';
import {InventoryService} from '../inventory.ts';
import {palmSpringsPlots} from '../../src/data/palmSpringsPlan.ts';
import type {InventoryPlot} from '../../src/domain/plotInventory.ts';

const palm='palm-springs';
const four={area:'220',facing:'South-East',road:'60',corner:'Yes'};
const body=(p:InventoryPlot,changes:Record<string,string>,action='publish')=>({
 operationId:randomUUID(),action,ventureId:p.ventureId,plotId:p.id,version:p.version,changes,remarks:'Private survey note'
});

test('Inventory submissions are durable, scoped, private and flagged for review after audited Admin edits',async()=>{
 const f=await palmFixture();
 try{
  const api=new InventoryService(f.service),{sessions:s,csrf:c}=f;
  const state=await f.state();
  state.catalog.plots.push(...palmSpringsPlots());
  await f.replace(state);
  const list=await api.list(s.inventory),river=await api.list(s.admin,'grove');
  assert.equal(list.capability,'submit');assert.equal(river.capability,'publish');
  assert.equal(list.plots.length,state.catalog.plots.length);
  assert.equal(river.plots.length,state.catalog.plots.filter(p=>p.ventureId==='grove').length);
  const p=river.plots.find(p=>p.number==='10')!,other=list.plots.find(q=>q.ventureId===palm&&q.number===p.number)!;
  assert.ok(other);assert.ok(!JSON.stringify(list).match(/"rate"|"premium"|"price"|Private survey/));
  const prior=await f.website.browse('grove'),submit=body(p,four,'submit');
  const send=(b:unknown,role='inventory')=>api.change(s[role],c[role],b);
  await assert.rejects(api.requests(s.inventory));
  await assert.rejects(api.list(s.customer));
  await assert.rejects(api.detail(s.inventory,palm,p.id));
  await assert.rejects(api.list(s.inventory,'unknown'));
  for(const b of [{...submit,action:'publish'},{...submit,role:'admin'},{...submit,actorId:randomUUID()},{...submit,ventureId:palm},{...submit,changes:{rate:'9'}},{...submit,directSave:true}])await assert.rejects(send(b));
  await assert.rejects(send(submit,'customer'));
  await assert.rejects(api.change(s.inventory,c.admin,submit));
  await assert.rejects(api.change(s.inventory,'',submit));
  await assert.rejects(f.service.mutate(s.inventory,c.inventory,'inventory-change',{operationId:randomUUID(),data:submit}),{status:404});
  await f.owner.query("UPDATE rt_accounts SET permission_overrides=$1 WHERE login='ps02-inventory'",[{'workspace:change':'deny'}]);
  const signIn=async()=>{
   s.inventory=await f.service.signIn({login:'ps02-inventory',password:f.password},'inventory');
   c.inventory=(await f.service.me(s.inventory)).csrf;
  };
  await assert.rejects(api.list(s.inventory),{status:401});
  await signIn();
  assert.equal((await api.list(s.inventory)).capability,'view');
  await assert.rejects(send(submit));
  await f.owner.query("UPDATE rt_accounts SET permission_overrides='{}' WHERE login='ps02-inventory'");
  await signIn();
  const [a,b]=await Promise.all([send(submit),send(submit)]);
  assert.deepEqual(a,b);assert.match(a.reference,/^INV-\d{4,}$/);
  await assert.rejects(send({...submit,remarks:'replay'}));
  await assert.rejects(send({...submit,operationId:randomUUID()}));
  const requests=await new InventoryService(f.service).requests(s.admin,'grove');
  assert.equal(requests.length,1);
  assert.equal(requests[0].version,p.version);assert.equal(requests[0].actor,'Isolated inventory');
  assert.equal(requests[0].changes.length,4);assert.equal(requests[0].remarks,submit.remarks);
  assert.equal((await api.list(s.inventory)).plots.filter(x=>x.pending).length,1);
  assert.deepEqual((await f.website.browse('grove')).plots,prior.plots);
  assert.deepEqual((await api.detail(s.admin,palm,other.id)).plot,other);
  const publish=body(p,{...four,number:'0010-A',north:'Public road',southFt:'52'});
  const result=await send(publish,'admin');
  assert.equal(result.status,'Published');assert.deepEqual(await send(publish,'admin'),result);
  const after=await api.detail(s.inventory,'grove',p.id);
  assert.equal(after.plot.number,'0010-A');assert.equal(after.plot.area,220);assert.equal(after.plot.survey?.north,'Public road');
  assert.equal(after.plot.initialStatus,p.initialStatus);assert.equal(after.plot.pending,a.reference);assert.equal(after.plot.request?.reviewRequired,true);
  assert.deepEqual(after.activity.map(r=>r.status),['Published','Pending Admin Approval']);
  assert.equal((await api.requests(s.admin))[0].reviewRequired,true);
  assert.deepEqual((await api.detail(s.inventory,palm,other.id)).plot,other);
  const pub=await f.website.browse('grove');
  assert.equal(pub.plots.find(q=>q.id===p.id)?.number,'0010-A');
  assert.equal(pub.plots.find(q=>q.id===p.id)?.survey?.corner,true);
  assert.equal(pub.plots.find(q=>q.id===p.id)?.survey?.north,undefined);
  assert.doesNotMatch(JSON.stringify(pub),/Private survey|Isolated inventory|INV-00|originalArea/);
  await assert.rejects(send(body(p,{area:'230'}),'admin'));
  assert.equal((await f.state()).purchases.length,state.purchases.length);
  assert.equal(f.sms.calls.length,0);
 }finally{await f.close();}
});

test('Only permitted changes survive validation, concurrent writes and incomplete measurements',async()=>{
 const f=await palmFixture();
 try{
  const api=new InventoryService(f.service),{sessions:s,csrf:c}=f;
  const state=await f.state();state.catalog.plots.push(...palmSpringsPlots());await f.replace(state);
  const {plots}=await api.list(s.admin),p=plots.find(x=>x.id===f.plot.id)!;
  const publish=(plot:InventoryPlot,values:Record<string,string>)=>api.change(s.admin,c.admin,body(plot,values));
  const bad:Record<string,string>[]=[{}, {number:'test-18'}, {road:'-1'}, {area:'0'}, {area:'3.0000001'}, {length:'0'}, {northFt:'51'}, {facing:'Beyond'}, {initialStatus:'Booked'}, {initialStatus:'Sold'}, {initialStatus:'Registered'}, {corner:'true'}, {north:'a'.repeat(181)}];
  for(const fields of bad)await assert.rejects(publish(p,fields));
  const race=await Promise.allSettled([publish(p,{initialStatus:'Held'}),publish(p,{initialStatus:'Held',width:'49'})]);
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  const held=(await api.detail(s.admin,palm,p.id)).plot;
  assert.equal(held.initialStatus,'Held');await assert.rejects(publish(held,{initialStatus:'Available'}));
  for(const status of ['Booked','Registered']){
   const protectedPlot=plots.find(q=>q.initialStatus===status)!;
   await assert.rejects(publish(protectedPlot,{initialStatus:'Available'}));
   await publish(protectedPlot,{west:'Corrected boundary'});
   assert.equal((await api.detail(s.admin,protectedPlot.ventureId,protectedPlot.id)).plot.initialStatus,status);
  }
  const missing=plots.find(q=>q.measurementsPending)!;assert.ok(missing);
  await publish(missing,{number:'0009A',length:'31.5'});
  const updated=(await api.detail(s.inventory,palm,missing.id)).plot;
  assert.equal(updated.area,missing.area);assert.equal(updated.dimensions,'31.5 × —');assert.deepEqual(updated.sitePlan,missing.sitePlan);
  await publish(updated,{area:'200.012',width:'61',road:'60',facing:'North-East'});
  const complete=(await api.detail(s.admin,palm,missing.id)).plot;
  assert.equal(complete.area,200.012);assert.equal(complete.measurementsPending,undefined);
  assert.deepEqual(complete.sitePlan,missing.sitePlan);
 }finally{await f.close();}
});

test('Booking approval invalidates an open editor and a pending proposal without losing customer links',async()=>{
 const f=await palmFixture();
 try{
  const {sessions:s,csrf:c}=f,inventory=new InventoryService(f.service),bookings=new BookingApprovalService(f.sales);
  const p=(await inventory.list(s.admin,'grove')).plots.find(q=>q.initialStatus==='Available'&&!q.sourceMissing)!;
  const context=await f.booking.context(s.customer,'grove',p.id);
  const {reference}=await f.booking.submit(s.customer,c.customer,{operationId:randomUUID(),ventureId:'grove',plotId:p.id,
   contextToken:context.contextToken,funding:'own',language:'en',sourceRoute:'/#explore'},randomUUID());
  const d=await f.sales.detail(s.sales,reference);
  await bookings.change(s.sales,c.sales,{reference,operationId:randomUUID(),action:'submit',language:'en',data:{
   expectedRevision:d.revision,revision:0,booking:null,plotRevision:d.approval!.plotRevision,received:true,remarks:'',
   identity:{name:'Example buyer',email:'buyer@example.invalid',mobile:'+910000000050'}}});
  await inventory.change(s.inventory,c.inventory,body(p,{road:'55'},'submit'));
  const decision=(await f.sales.detail(s.admin,reference)).approval!,last=decision.history[0];
  const approve=(plotRevision:number)=>bookings.change(s.admin,c.admin,{reference,operationId:randomUUID(),action:'approve',language:'en',data:{
   booking:last.reference,revision:last.revision,plotRevision,remarks:''}});
  const race=await Promise.allSettled([approve(decision.plotRevision),inventory.change(s.admin,c.admin,body(p,{east:'Updated survey'}))]);
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  if(race[0].status==='rejected'){
   // The survey won the lock. Review the new revision before approving.
   const fresh=(await f.sales.detail(s.admin,reference)).approval!;
   assert.notEqual(fresh.plotRevision,decision.plotRevision);
   await approve(fresh.plotRevision);
  }
  await assert.rejects(inventory.change(s.admin,c.admin,body(p,{initialStatus:'Restricted'})));
  const current=await inventory.detail(s.admin,'grove',p.id);
  assert.equal(current.plot.initialStatus,'Booked');assert.ok(current.plot.pending);
  assert.equal(current.plot.request?.reviewRequired,true);
  await assert.rejects(inventory.change(s.admin,c.admin,{operationId:randomUUID(),action:'approve',reference:current.plot.pending,
   ventureId:'grove',plotId:p.id,revision:1,version:current.plot.version,remarks:''}),{status:409});
  await inventory.change(s.admin,c.admin,body(current.plot,{road:'60'}));
  assert.equal((await f.sales.detail(s.admin,reference)).approval!.history[0].reference,last.reference);
  assert.equal((await f.website.browse('grove')).facts[p.id].status,'Booked');
 }finally{await f.close();}
});
