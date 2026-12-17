import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {AdminUsersService} from '../admin-users.ts';
import {gridFixture} from './sales-grid-fixture.ts';
import {workspaceDefault} from '../../src/domain/accountAccess.ts';
import type {PermissionOverrides} from '../../src/domain/accountPermissions.ts';

async function edit(f:Awaited<ReturnType<typeof gridFixture>>,id:string,overrides:PermissionOverrides,active=true){
 const users=new AdminUsersService(f.service),before=await users.detail(f.sessions.admin,id);
 const {name,username,role,revision}=before;
 const result=await users.change(f.sessions.admin,f.csrf.admin,{operationId:randomUUID(),action:'edit',targetId:id,
  expectedRevision:revision,values:{name,username,role,active,overrides},confirmAccessChange:true});
 const saved=await users.detail(f.sessions.admin,id);
 assert.equal(saved.revision,result.revision);
 assert.deepEqual(saved.overrides,overrides);
 return saved;
}

for(const variant of ['inherit','deny'])test('Employee login and Sales View with changes '+variant,async t=>{
 const f=await gridFixture();
 try{
  const old=await f.service.me(f.sessions.management);
  const saved=await edit(f,old.id,{'sales:view':'allow',...(variant==='deny'?{'sales:change':'deny'}:{})});
  const base=await f.start();
  let cookie='',csrf='',seq=0;
  async function request(label:string,path:string,body?:unknown){
   const start=performance.now(),response=await fetch(base+'/api/'+path,{method:body?'POST':'GET',
    headers:{Origin:'http://127.0.0.1',Cookie:cookie,'Content-Type':'application/json','X-CSRF-Token':csrf},
    body:JSON.stringify(body)});
   t.diagnostic([variant+'-'+(++seq),label,response.status,Math.round(performance.now()-start)+'ms'].join(' '));
   if(label==='signin')cookie=response.headers.get('set-cookie')?.split(';')[0]??'';
   return {status:response.status,data:await response.json()};
  }
  const login=()=>request('signin','signin',{login:saved.username,password:f.password,entry:'employee'});
  assert.equal((await login()).status,200);
  assert.ok(cookie.startsWith('radiant_local_session='));
  const session=await request('session','session');
  assert.equal(session.status,200);
  const me=session.data;
  csrf=me.csrf;
  assert.equal(me.role,'management');
  assert.equal(me.id,old.id);
  assert.equal(me.accessRevision,saved.accessRevision);
  assert.deepEqual(me.permissions,saved.permissions);
  assert.deepEqual(me.modules,saved.modules);
  assert.ok(['management:view','management:export','sales:view'].every(p=>me.permissions.includes(p)));
  assert.ok(!me.permissions.includes('sales:change'));
  const before=async()=>createHash('sha256').update(JSON.stringify([await f.state(),(await f.owner.query(`
   SELECT (SELECT count(*) FROM rt_operations) operations,(SELECT count(*) FROM rt_sales_document_versions) documents,
   (SELECT count(*) FROM rt_sales_workflow_events) history,(SELECT count(*) FROM rt_request_activity) activity,
   (SELECT count(*) FROM rt_booking_submissions) bookings,(SELECT count(*) FROM rt_outbound_operations) outbound
  `)).rows])).digest('hex');
  const initial=await before();
  const home=workspaceDefault(me);
  t.diagnostic('default '+home);
  const queue=await request('queue','sales-workspace/queue');
  const detail=await request('detail','sales-workspace/detail?reference=ENQ-0123');
  const refreshed=await request('session-refresh','session');
  assert.deepEqual([home,queue.status,detail.status,refreshed.status],['management',200,200,200]);
  assert.equal(queue.data.total,123);
  assert.equal(detail.data.canChange,false);
  assert.equal(detail.data.canViewDocuments,false);
  assert.equal(detail.data.canPrepareBank,false);
  assert.equal(detail.data.documents.length,0);
  assert.equal(detail.data.bank,null);
  assert.equal(detail.data.approval,undefined);
  assert.ok(!/\d{4}/.test(detail.data.contact.mobile)&&!detail.data.contact.email.includes('example'));
  assert.ok(queue.data.items.every((v:{canAssignSelf:boolean;canDelegate:boolean;canReassign:boolean})=>!v.canAssignSelf&&!v.canDelegate&&!v.canReassign));
  const filter={q:'ENQ-',progress:'',venture:'',quick:'',type:'booking-request',mine:false,page:2,size:10};
  const filtered=await request('filtered','sales-workspace/queue',filter);
  assert.equal(filtered.status,200);
  assert.equal(filtered.data.page,2);
  assert.equal(filtered.data.total,f.expected.filter(e=>e.type==='booking-request').length);
  assert.equal(filtered.data.counts.open+filtered.data.counts.closed,filtered.data.total);
  const ref='ENQ-0123',query='?reference='+ref;
  assert.equal((await request('history','sales-workspace/activity'+query)).status,200);
  for(const path of ['customer-directory','reservations','sales/enquiries','website/workspace?module=sales','request-workspace/detail'+query,'request-workspace/messages'+query,
   'request-integrations/detail'+query,'sales-workspace/team'+query,'sales-workspace/agents'+query,
   'sales-workspace/preview'+query+'&document='+randomUUID()+'&version='+randomUUID()]){
   const label=path.split('?')[0];
   assert.equal((await request(label,path)).status,403,label);
  }
  const writes:[string,string,object][]=[
   ...['assign-self','reassign','correct-contact','follow-up','schedule','close','prepare-bank','confirm-booking'].map(action=>['sales-workspace',action,{}] as [string,string,object]),
   ['request-workspace','sales-message',{}],['request-workspace','request-documents',{}],
   ['request-integrations','send-bank',{}],['request-integrations','release-sms',{}],
   ['sales-approvals','submit',{received:true}],['sales-documents','upload',{type:'supporting'}],
   ['sales-documents','remove',{type:'supporting',documentId:randomUUID(),versionId:randomUUID()}],
  ];
  for(const [area,action,data] of writes){
   const result=await request(action,area+'/change',{reference:ref,language:'en',operationId:randomUUID(),action,data});
   assert.equal(result.status,403,action);
  }
  assert.equal(await before(),initial);
  assert.equal((await request('after-denials','session')).status,200);
  const revoked=await edit(f,me.id,{'sales:view':'deny','sales:change':'allow'});
  assert.ok(revoked.accessRevision>me.accessRevision);
  assert.equal((await request('old-session','session')).status,401);
  assert.equal((await login()).status,200);
  assert.equal((await request('revoked-view','sales-workspace/queue')).status,403);
  assert.equal((await request('management','workspace?module=management')).status,200);
  const oldCookie=cookie;
  await edit(f,me.id,{},false);
  assert.equal((await request('disabled','session')).status,401);
  assert.equal((await login()).status,401);
  await edit(f,me.id,{});
  cookie=oldCookie;
  assert.equal((await request('reactivated-old','session')).status,401);
  assert.equal((await login()).status,200);
  assert.deepEqual((await request('reactivated-fresh','session')).data.modules,['management']);
 }finally{await f.close();}
});

test('A department view grant does not bypass plot masking or give a customer employee access',async()=>{
 const f=await gridFixture();
 try{
  const me=await f.service.me(f.sessions.finance);
  await edit(f,me.id,{'sales:view':'allow','sales:change':'deny'});
  const session=await f.service.signIn({login:'ps02-finance',password:f.password,entry:'employee'},'finance-extra');
  assert.equal(workspaceDefault(await f.service.me(session)),'finance');
  assert.equal((await f.sales.detail(session,'ENQ-0120')).canChange,false);
  assert.equal((await f.website.plotRecord(session,'grove','RO-053')).privateDetails,false);
  const customer=f.sessions.customer;
  assert.equal(workspaceDefault(await f.service.me(customer)),null);
  await assert.rejects(f.sales.queue(customer,{}),{status:403});
  await assert.rejects(f.sales.detail(customer,'ENQ-0120'),{status:403});
  await assert.rejects(f.sales.activity(customer,'ENQ-0120'),{status:403});
  await assert.rejects(f.sales.detail(f.sessions.other,'ENQ-0120'),{status:404});
 }finally{await f.close();}
});
