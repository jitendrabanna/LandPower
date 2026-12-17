import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {delegationFixture} from './sales-delegation-fixture.ts';
import {BookingApprovalService} from '../booking-approvals.ts';
import {CURRENT_RESPONSES,SALES_RESPONSES} from '../../src/domain/salesWorkspace.ts';
import {SALES_MESSAGES} from '../../src/domain/requestWorkspace.ts';

test('Enquiry changes preserve ownership, private history, independent schedules and booking receipt evidence',async()=>{
 const f=await delegationFixture();
 try{
  const {owner,sales,detail,sessions:s,csrf:c}=f,requests=sales.requests;
  const guest='ENQ-0123',registered='ENQ-0120',visit='ENQ-0122',general='ENQ-0121';
  const action=(reference:string,action:string,data:Record<string,unknown>,operationId=randomUUID())=>({reference,operationId,action,data,language:'en'});
  const command=async(ref:string,key:string,fields:Record<string,unknown>)=>action(ref,key,{expectedRevision:(await detail(ref)).revision,...fields});
  const run=(b:ReturnType<typeof action>,actor='a')=>sales.change(s[actor],c[actor],b);
  const events=async(ref=guest)=>(await sales.activity(s.a,ref)).items;
  const counts=async()=>(await sales.queue(s.a,{q:guest,page:1})).counts;
  assert.equal((await counts()).due,1);
  assert.equal((await detail(guest)).followup,null);
  const time=new Date(Date.now()+7*86400000).toISOString();
  const plan=await command(guest,'schedule',{nextAt:time});
  await assert.rejects(run(plan,'reader'));
  await assert.rejects(run(await command(guest,'schedule',{nextAt:new Date(0).toISOString()})));
  await Promise.all([run(plan),run(plan)]);
  await assert.rejects(run({...plan,operationId:randomUUID()}));
  assert.equal((await counts()).due,0);
  assert.equal((await detail(guest)).followup,null);
  assert.equal((await events()).filter(e=>e.kind==='reschedule').length,1);
  assert.equal((await detail(guest)).scheduledNext,time);
  for(const ref of [guest,visit,general]){
   const before=await requests.messages(s.a,ref);
   for(const responseCode of Object.keys(CURRENT_RESPONSES)){
    const value=await command(ref,'follow-up',{mode:'record',supersedes:null,channel:'Phone call',contactAt:new Date(Date.now()-60000).toISOString(),
     responseCode,remarks:responseCode==='other'?'Private response':'',schedule:'keep'});
    await run(value);await run(value);
   }
   const d=await detail(ref);
   assert.equal(d.scheduledNext,ref===guest?time:null);
   assert.equal(d.lastInteraction?.remarks,'Private response');
   assert.equal((await events(ref)).filter(e=>e.kind==='follow-up').length,4);
   assert.deepEqual(await requests.messages(s.a,ref),before);
  }
  const old=(await detail(guest)).followup;
  await run(await command(guest,'schedule',{nextAt:null}));
  assert.deepEqual((await detail(guest)).followup,old);
  assert.equal((await detail(guest)).scheduledNext,null);
  // A response written before the new chooser remains readable.
  await owner.query("UPDATE rt_sales_workflow_events SET details=details||jsonb_build_object('responseCode','interested') WHERE id=$1",[old!.id]);
  const history=(await events()).find(e=>e.id===old!.id)!;
  assert.equal(SALES_RESPONSES[history.responseCode!].label,'Customer contacted and interested');
  const before=await f.state(),other=await detail('ENQ-0114');
  assert.equal((await detail(registered)).canCorrectContact,false);
  await f.change('a',registered);
  const change=async(changes:Record<string,unknown>)=>command(registered,'correct-contact',{changes});
  const linked=await owner.query('SELECT email FROM rt_current_customer_contacts WHERE email IS NOT NULL AND email<>$1 LIMIT 1',['']);
  assert.ok(linked.rowCount);
  await assert.rejects(run(await command(guest,'correct-contact',{changes:{email:linked.rows[0].email}})),/already in use/);
  await assert.rejects(run(await command('ENQ-0119','correct-contact',{changes:{name:'Closed'}})));
  const correction=await change({name:'Corrected Example',email:'',mobile:'+910000009999'});
  for(const user of ['x','b','reader','customer'])await assert.rejects(run(correction,user));
  for(const invalid of [{name:'*••'},{email:'x***@example.test'},{mobile:'xxxx'},{name:(await detail(registered)).contact.name},{account:'test'}])
   await assert.rejects(run(await change(invalid)));
  const conflict=await change({name:'Later'});
  await Promise.all([run(correction),run(correction)]);
  await assert.rejects(run(conflict));
  const now=await detail(registered);
  assert.equal(now.contact.email,'');
  assert.equal((await sales.queue(s.a,{q:'Corrected Example'})).items[0].summary.reference,registered);
  assert.deepEqual((await detail('ENQ-0114')).contact,other.contact);
  assert.deepEqual((await f.state()).profiles,before.profiles);
  const journal=await events(registered);
  assert.equal(journal.filter(v=>v.kind==='contact-corrected').length,1);
  assert.deepEqual(journal[0].fields,['name','mobile','email']);
  assert.ok(journal.some(e=>e.ownership));
  assert.doesNotMatch(JSON.stringify([journal,await requests.activity(s.customer,registered),
   (await owner.query('SELECT * FROM rt_audit')).rows]),/Corrected Example|910000009999|Private response/);

  const target=async(ref=registered)=>(await requests.detail(s.a,ref)).manualMessaging!;
  const message=async(templateId:string,ref=registered)=>action(ref,'sales-message',{templateId,expectedRevision:(await target(ref)).revision});
  const send=(b:ReturnType<typeof action>,actor='a')=>requests.change(s[actor],c[actor],b);
  const receipt='sales-booking-receipt',steps='sales-next-steps';
  assert.equal((await target()).available,true);
  assert.equal((await target()).receipt,false);
  await assert.rejects(send(await message(steps,guest)));
  await assert.rejects(send(await message('sales-contact')));
  await assert.rejects(send(await message(steps),'reader'));
  await assert.rejects(send(await message(receipt)));
  await assert.rejects(send(action(registered,'message',{templateId:receipt})));
  await owner.query('UPDATE rt_website_settings SET customer_login_enabled=false');
  await assert.rejects(send(await message(steps)));
  await owner.query('UPDATE rt_website_settings SET customer_login_enabled=true');
  const approval=new BookingApprovalService(sales);
  const submit=action(registered,'submit',{identity:{name:now.contact.name},booking:null,revision:0,expectedRevision:now.revision,
   received:true,remarks:'Private booking',plotRevision:now.approval!.plotRevision});
  await approval.change(s.a,c.a,submit);
  assert.equal((await detail(registered)).canCorrectContact,false);
  await assert.rejects(run(await change({name:'Too late'})));
  assert.equal((await target()).receipt,true);
  for(const template of [receipt,steps] as const){
   const call=await message(template);
   const [first,second]=await Promise.all([send(call),send(call)]);
   assert.deepEqual(first,second);
   await assert.rejects(send({...call,operationId:randomUUID()}));
   const published=(await requests.messages(s.customer,registered)).items.filter(m=>m.id===call.operationId);
   assert.equal(published.length,1);
   assert.equal(published[0].body,SALES_MESSAGES[template].text);
  }
  const pending=(await detail(registered)).approval!;
  await approval.change(s.admin,c.admin,action(registered,'return',{booking:pending.history[0].reference,revision:1,
   plotRevision:pending.plotRevision,remarks:'Check identity'}));
  assert.equal((await target()).receipt,false);
  await assert.rejects(send(await message(receipt)));
  assert.equal((await requests.detail(s.customer,registered)).manualMessaging,undefined);
  assert.doesNotMatch(JSON.stringify(await requests.messages(s.customer,registered)),/Private booking|Private response/);
 }finally{await f.close();}
});
