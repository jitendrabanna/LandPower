import { after,before,test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes,randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import { DatabaseService } from '../service.ts';
import { AdminUsersService } from '../admin-users.ts';
import { WorkspaceService } from '../workspace.ts';
import { JourneyService } from '../journey.ts';
import { SiteVisitService } from '../site-visits.ts';
import { application } from '../http.ts';
import { grantRuntime } from '../permissions.ts';
import { ApiError,protection } from '../security.ts';
import { provisionDemoAccounts } from '../demo-accounts.ts';
import { newState } from '../../src/domain/booking.ts';
import { permissionAllowed } from '../../src/domain/accountPermissions.ts';
import type { PermissionOverrides } from '../../src/domain/accountPermissions.ts';
import type { AccountRole } from '../../src/domain/accountAccess.ts';
import type { ReportQuery,ManagementSnapshot } from '../../src/domain/managementTypes.ts';

const name='radiant_access_test_'+randomBytes(8).toString('hex'),root=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL});
const u=new URL(process.env.MIGRATION_DATABASE_URL!),v=new URL(process.env.DATABASE_URL!);u.pathname=v.pathname='/'+name;
const owner=new Pool({connectionString:u.toString()}),pool=new Pool({connectionString:v.toString()}),service=new DatabaseService(pool,protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex'))),admin=new AdminUsersService(service),work=new WorkspaceService(service);
const pass='Isolated unique staff passphrase 05B!',initial=process.env.DEMO_INITIAL_PASSWORD!;
let token='',csrf='',adminId='',server:ReturnType<typeof application>;
const deny=(p:Promise<unknown>,code:number)=>assert.rejects(p,e=>e instanceof ApiError&&e.status===code);
const signin=async(login:string,p=pass)=>service.signIn({login,password:p,entry:'employee'},randomUUID());
const list=(category='staff')=>admin.list(token,{category,page:1});
const history=()=>admin.history(token,{page:1});
const body=(username:string,role:AccountRole='sales',overrides:PermissionOverrides={})=>({operationId:randomUUID(),action:'create',values:{name:username,username,role,active:true,overrides,password:pass}});
const edit=async(id:string,patch:Record<string,unknown>={},extra:Record<string,unknown>={})=>{const a=await admin.detail(token,id);return {operationId:randomUUID(),action:a.role==='customer'?'customer-status':'edit',targetId:id,expectedRevision:a.revision,values:a.role==='customer'?{active:a.active,...patch}:{name:a.name,username:a.username,role:a.role,active:a.active,overrides:a.overrides,...patch},...extra};};
const fingerprint=async()=>{const s=(await owner.query('SELECT state FROM rt_demo_journey WHERE id=1')).rows[0].state;return JSON.stringify(s);};
before(async()=>{
  assert.equal(new URL(process.env.MIGRATION_DATABASE_URL!).pathname,'/postgres');assert.match(name,/^radiant_access_test_[a-f\d]{16}$/);await root.query(`CREATE DATABASE "${name}"`);
  for(const f of ['schema.sql','phase2.sql','customer-verification.sql','site-visits.sql','simplified-signup.sql','account-access.sql','admin-users.sql','gallery-capacity.sql','public-translations.sql','account-contacts.sql','bot-protection.sql','request-workspace.sql','sales-workspace.sql','request-integrations.sql','whatsapp.sql','whatsapp-routing.sql','website-appearance.sql','customer-access.sql','sales-hierarchy.sql'])await owner.query(readFileSync(new URL('../'+f,import.meta.url),'utf8'));
  await owner.query('UPDATE rt_website_settings SET customer_login_enabled=true WHERE id=1');
  const db=await owner.connect();try{await grantRuntime(db);}finally{db.release();}
  await owner.query('INSERT INTO rt_demo_journey(id,state) VALUES(1,$1)',[JSON.stringify(newState('admin-05b-fixture'))]);
  await provisionDemoAccounts(owner,initial);token=await signin('AdminLP',initial);const a=await service.me(token);csrf=a.csrf;adminId=a.id;
  const customer=await service.signIn({login:'AaravLP',password:initial},'preservation-fixture'),c=await service.me(customer),journey=new JourneyService(service,true),quote=await journey.quote(customer,'RO-012');
  await journey.change(customer,c.csrf,{operationId:randomUUID(),action:'book',data:{plotId:quote.plot.id,quote:quote.quote,businessDate:quote.plan.businessDate,planId:quote.plan.selection.kind==='selected'?quote.plan.selection.plan.versionId:undefined,funding:'self',bank:'Demo Bank A',acknowledge:true}});
  await new SiteVisitService(service).submitGeneral({operationId:randomUUID(),identity:'customer',ventureId:'grove',plotId:'RO-013',remarks:'Preserve this existing customer enquiry.',sourceRoute:'#explore'},customer,'preservation-fixture');
  const saved=(await owner.query('SELECT state FROM rt_demo_journey WHERE id=1')).rows[0].state;assert.equal(saved.purchases.length,1);assert.equal(saved.sales.enquiries.length,1);
  server=application(service,'http://127.0.0.1:5198',false);await new Promise<void>(r=>server.listen(5198,'127.0.0.1',r));
});
after(async()=>{if(server)await new Promise<void>(r=>server.close(()=>r()));await pool.end();await owner.end();assert.match(name,/^radiant_access_test_[a-f\d]{16}$/);await root.query(`DROP DATABASE "${name}"`);await root.end();});

test('Admin directory is a narrow canonical roster; customers and every ordinary staff role are denied',async()=>{
  const d=await list();assert.equal(d.total,8);assert.equal(d.summary.admins,1);assert.equal(new Set(d.rows.map(r=>r.id)).size,8);assert.equal((await list('customers')).total,2);assert.doesNotMatch(JSON.stringify(d),/password_hash|aadhaar|csrf|source_profile_id/);
  for(const login of ['InventoryLP','MarketingLP','SalesLP','FinanceLP','DocsLP','SupportLP','ManagementLP','AaravLP']){const t=await service.signIn({login,password:initial},randomUUID());await deny(admin.list(t,{category:'staff',page:1}),403);await deny(admin.detail(t,adminId),403);await deny(admin.history(t,{page:1}),403);await deny(admin.change(t,(await service.me(t)).csrf,body('forbidden')),403);}
  await deny(admin.list('',{category:'staff',page:1}),401);await deny(admin.list(token,{category:'staff',page:1,permissions:['admin']}),400);
});
test('new staff uses the existing secure 15–128 policy, explicit setup, unique salt, and exact terminal replay',async()=>{
  await deny(admin.change(token,csrf,{...body('short-password'),values:{...body('unused').values,password:initial}}),400);
  const before=await fingerprint(),req=body('created.staff'),r=await admin.change(token,csrf,req);assert.ok(r.ok);assert.deepEqual(await admin.change(token,csrf,req),r);
  const a=await admin.detail(token,r.id);assert.equal(a.status,'Active');assert.equal(a.revision,1);assert.equal((await service.me(await signin('CREATED.STAFF'))).id,a.id);await deny(signin('created.staff',initial),401);
  assert.equal(await fingerprint(),before);assert.equal((await history()).rows.filter(e=>e.targetId===r.id).length,1);assert.doesNotMatch(JSON.stringify(await history()),new RegExp(pass));
  await deny(admin.change(token,csrf,{...req,values:{...req.values,name:'Different'}}),409);
});
test('username collisions including simultaneous creation cannot merge or overwrite accounts',async()=>{
  const [a,b]=await Promise.allSettled([admin.change(token,csrf,body('concurrent.user')),admin.change(token,csrf,body('CONCURRENT.USER'))]);assert.equal([a,b].filter(r=>r.status==='fulfilled').length,1);assert.equal((await owner.query("SELECT count(*)::int n FROM rt_accounts WHERE login='concurrent.user'")).rows[0].n,1);
  const user=(await list()).rows.find(r=>r.username==='created.staff')!;await deny(admin.change(token,csrf,await edit(user.id,{username:'ADMINLP'})),409);
});
test('same-revision competing edits conflict; rename preserves IDs, password, ownership and pre-change actor history',async()=>{
  const before=await fingerprint(),user=(await list()).rows.find(r=>r.username==='created.staff')!,old=(await owner.query('SELECT password_hash FROM rt_accounts WHERE id=$1',[user.id])).rows[0].password_hash;
  const req=await edit(user.id,{name:'Updated Employee'}),a=await admin.change(token,csrf,req);assert.ok(a.ok);await deny(admin.change(token,csrf,{...req,operationId:randomUUID(),values:{...req.values,name:'Stale editor'}}),409);
  assert.equal((await owner.query('SELECT password_hash FROM rt_accounts WHERE id=$1',[user.id])).rows[0].password_hash,old);assert.equal(await fingerprint(),before);
  const oldAdmin=await admin.detail(token,adminId),sessionRevision=(await service.me(token)).accessRevision;
  await admin.change(token,csrf,await edit(adminId,{name:'Current Administrator'}));assert.equal((await service.me(token)).accessRevision,sessionRevision);const event=(await history()).rows.find(e=>e.targetId===adminId)!;assert.equal(event.actor.name,oldAdmin.name);assert.equal(event.after.name,'Current Administrator');
});
test('username edit reserves the old alias, stops its login, revokes sessions and never changes immutable identity',async()=>{
  const a=(await list()).rows.find(r=>r.username==='created.staff')!,oldToken=await signin(a.username);await admin.change(token,csrf,await edit(a.id,{username:'renamed.staff'}));await deny(service.me(oldToken),401);await deny(signin('created.staff'),401);assert.equal((await service.me(await signin('renamed.staff'))).id,a.id);await deny(admin.change(token,csrf,body('created.staff')),409);
});
test('permission precedence/dependencies agree with protected reads, mutations, export and administrative denial',async()=>{
  const r=await admin.change(token,csrf,body('limited.reader','inventory',{'workspace:change':'deny','management:view':'allow','management:export':'deny'}));let t=await signin('limited.reader'),me=await service.me(t);assert.deepEqual(me.modules,['workspace','management']);await work.read(t,'workspace');await deny(work.read(t,'sales'),403);
  const s=await work.read(t,'workspace');await deny(work.change(t,me.csrf,{operationId:randomUUID(),module:'workspace',action:'inventory',request:{actorId:me.id,generation:s.generation}}),403);
  const entry=randomUUID(),snap=await work.readOnly(t,{module:'management',action:'management-capture',args:{entry,explicit:false}}) as {value:ManagementSnapshot};
  const query:ReportQuery={report:'inventory',venture:'all',search:'',status:'',predicate:'',sort:'',direction:'asc',page:1,pageSize:10,start:'',end:''};await deny(work.readOnly(t,{module:'management',action:'management-export',args:{entry,snapshotId:snap.value.id,query}}),403);
  await deny(admin.change(token,csrf,await edit(r.id,{overrides:{'administration:view':'allow'}})),400);await deny(admin.change(token,csrf,await edit(r.id,{overrides:{'workspace:approve':'allow'}})),400);
  const old=t;await admin.change(token,csrf,await edit(r.id,{overrides:{'workspace:view':'deny','workspace:change':'allow'}}));await deny(service.me(old),401);t=await signin('limited.reader');me=await service.me(t);assert.equal(me.modules.length,0);await deny(work.read(t,'workspace'),403);assert.equal(permissionAllowed('inventory',{'workspace:view':'deny','workspace:change':'allow'},'workspace','change'),false);
});
test('role changes explicitly clear/replace overrides and A→B→A never restores earlier sessions',async()=>{
  const a=(await list()).rows.find(r=>r.username==='limited.reader')!,old=await signin(a.username);
  await deny(admin.change(token,csrf,await edit(a.id,{role:'sales',overrides:{}})),400);
  await admin.change(token,csrf,await edit(a.id,{role:'sales',overrides:{}},{overrideTreatment:'clear'}));const t=await signin(a.username);assert.deepEqual((await service.me(t)).modules,['sales','bank-loans']);await deny(work.read(t,'workspace'),403);await deny(service.me(old),401);
  await admin.change(token,csrf,await edit(a.id,{role:'inventory',overrides:{}},{overrideTreatment:'clear'}));await deny(service.me(t),401);await deny(service.me(old),401);
});
test('Sales View denial also protects directory, reservation and recovery services outside workspace routes',async()=>{
  const created=await admin.change(token,csrf,body('blocked.sales','sales',{'sales:view':'deny'})),t=await signin('blocked.sales');
  assert.ok(created.ok);await deny(service.customers(t,'Aa'),403);await deny(service.customerDirectory(t,'','1'),403);await deny(service.reservations(t),403);
  await deny(service.mutate(t,(await service.me(t)).csrf,'invite',{operationId:randomUUID(),data:{customerId:randomUUID()}}),403);
});
test('deactivate/reactivate preserves verifiers, business data and old outcomes without reviving sessions',async()=>{
  const r=await admin.change(token,csrf,body('lifecycle.user')),t=await signin('lifecycle.user'),before=await fingerprint(),hash=(await owner.query('SELECT password_hash FROM rt_accounts WHERE id=$1',[r.id])).rows[0].password_hash;
  await deny(admin.change(token,csrf,await edit(r.id,{active:false})),400);await admin.change(token,csrf,await edit(r.id,{active:false},{confirmAccessChange:true}));await deny(service.me(t),401);await deny(signin('lifecycle.user'),401);
  await admin.change(token,csrf,await edit(r.id,{active:true}));await deny(service.me(t),401);assert.equal((await service.me(await signin('lifecycle.user'))).id,r.id);assert.equal((await owner.query('SELECT password_hash FROM rt_accounts WHERE id=$1',[r.id])).rows[0].password_hash,hash);assert.equal(await fingerprint(),before);
});
test('no-op, invalid and conflicted requests consume no Failure; eligible failed save changes no account or successful history',async()=>{
  const a=await admin.detail(token,adminId);await work.scenario(token,csrf,{key:'administration',value:'failure'});const oldHistory=(await history()).total;
  assert.equal((await admin.change(token,csrf,await edit(a.id))).unchanged,true);await deny(admin.change(token,csrf,await edit(a.id,{role:'unknown'})),400);
  const req=await edit(a.id,{name:'Failure must not rename'}),before=(await owner.query('SELECT name,record_revision,access_revision FROM rt_accounts WHERE id=$1',[a.id])).rows[0];const result=await admin.change(token,csrf,req);assert.equal(result.ok,false);assert.deepEqual((await owner.query('SELECT name,record_revision,access_revision FROM rt_accounts WHERE id=$1',[a.id])).rows[0],before);assert.equal((await history()).total,oldHistory);
  assert.deepEqual(await admin.change(token,csrf,req),result);assert.ok((await admin.change(token,csrf,{...req,operationId:randomUUID()})).ok);
});
test('Shared Settings saves only its owned fields; no-op, failure, clears and replay preserve customer/business evidence',async()=>{
  const read=async()=>(await owner.query('SELECT state FROM rt_demo_journey WHERE id=1')).rows[0].state;
  const unrelated=(state:Record<string,unknown>)=>Object.fromEntries(Object.entries(state).filter(([k])=>!['administration','contactSettings','revision'].includes(k)));
  const before=await read(),oldHistory=(await history()).total,accounts=(await owner.query('SELECT to_jsonb(a) AS row FROM rt_accounts a ORDER BY id')).rows;
  const save=async(values:Record<string,unknown>)=>{const s=await read(),operationId=randomUUID(),request={operationId,module:'administration',action:'administration',request:{operationId:'REQ-DEMO-'+operationId,generation:s.generation,actorId:adminId,action:'settings',targetId:'contacts',expectedRevision:s.contactSettings.revision,values}};return {request,out:await work.change(token,csrf,request)};};
  const values={supportEmail:'support@land-power.example',supportPhone:null,officeHoursText:'Fictional review hours'};
  const first=await save(values);assert.equal((first.out.result as {ok:boolean}).ok,true);assert.equal((await read()).contactSettings.supportEmail,values.supportEmail);assert.equal((await history()).total,oldHistory+1);
  const unchanged=await fingerprint(),audit=(await owner.query("SELECT count(*)::int AS n FROM rt_audit WHERE action='workspace:administration'")).rows[0].n;
  assert.equal((await save(values)).out.result.value.unchanged,true);assert.equal(await fingerprint(),unchanged);assert.equal((await owner.query("SELECT count(*)::int AS n FROM rt_audit WHERE action='workspace:administration'")).rows[0].n,audit);
  await work.scenario(token,csrf,{key:'administration',value:'failure'});assert.equal((await save({...values,officeHoursText:'Failed value'})).out.result.ok,false);assert.equal((await read()).contactSettings.officeHoursText,values.officeHoursText);assert.equal((await history()).total,oldHistory+1);
  await save({supportEmail:null,supportPhone:null,officeHoursText:null});await work.change(token,csrf,first.request);assert.equal((await read()).contactSettings.supportEmail,null);
  assert.deepEqual(unrelated(await read()),unrelated(before));assert.deepEqual((await owner.query('SELECT to_jsonb(a) AS row FROM rt_accounts a ORDER BY id')).rows,accounts);assert.equal((await history()).total,oldHistory+2);
});
test('durability failure rolls back account, history and operation; same-key retry recovers a real commit once',async()=>{
  const req=body('rollback.user'),before=(await history()).total;await owner.query("CREATE FUNCTION reject_admin_fixture() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture'; END $$; CREATE TRIGGER reject_admin_fixture BEFORE INSERT ON rt_operations FOR EACH ROW EXECUTE FUNCTION reject_admin_fixture()");
  await assert.rejects(admin.change(token,csrf,req));await owner.query('DROP TRIGGER reject_admin_fixture ON rt_operations; DROP FUNCTION reject_admin_fixture()');assert.equal((await owner.query("SELECT 1 FROM rt_accounts WHERE login='rollback.user'")).rowCount,0);assert.equal((await history()).total,before);assert.equal((await owner.query('SELECT 1 FROM rt_operations WHERE id=$1',[req.operationId])).rowCount,0);
  const r=await admin.change(token,csrf,req);assert.ok(r.ok);assert.deepEqual(await admin.change(token,csrf,req),r);
});
test('replaying an earlier successful edit never reinstalls old values or consumes another scenario',async()=>{
  const a=(await owner.query("SELECT id FROM rt_accounts WHERE login='rollback.user'")).rows[0],req=await edit(a.id,{name:'Earlier name'}),r=await admin.change(token,csrf,req);await admin.change(token,csrf,await edit(a.id,{name:'Current name'}));await work.scenario(token,csrf,{key:'administration',value:'failure'});const before=await fingerprint();assert.deepEqual(await admin.change(token,csrf,req),r);assert.equal((await admin.detail(token,a.id)).name,'Current name');assert.equal(await fingerprint(),before);await work.scenario(token,csrf,{key:'administration',value:'success'});
});
test('last usable Admin cannot self-demote/deactivate; pending/inactive accounts do not satisfy invariant',async()=>{
  for(const patch of [{active:false},{role:'sales',overrides:{}}])await deny(admin.change(token,csrf,await edit(adminId,patch,{confirmAccessChange:true,overrideTreatment:'clear'})),409);
  await owner.query("INSERT INTO rt_accounts(id,login,password_hash,role,name,active) VALUES($1,'pending.admin','not-a-verifier','admin','Pending admin',true)",[randomUUID()]);await admin.change(token,csrf,{...body('inactive.admin','admin'),values:{...body('inactive.admin','admin').values,active:false}});
  await deny(admin.change(token,csrf,await edit(adminId,{active:false},{confirmAccessChange:true})),409);
});
test('another usable Admin enables confirmed self-demotion; revoked actor cannot recover old operations',async()=>{
  const r=await admin.change(token,csrf,body('second.admin','admin')),second=await signin('second.admin'),a=await service.me(second);assert.equal(a.role,'admin');await work.read(second,'management');
  const req=await edit(r.id,{role:'sales'},{confirmAccessChange:true,overrideTreatment:'clear'});const result=await admin.change(second,a.csrf,req);assert.ok(result.selfAccessChanged);await deny(service.me(second),401);await deny(admin.change(second,a.csrf,req),401);assert.equal((await service.me(await signin('second.admin'))).role,'sales');
  await admin.change(token,csrf,await edit(r.id,{role:'admin'},{overrideTreatment:'clear'}));const restored=await signin('second.admin');assert.deepEqual(await admin.change(restored,(await service.me(restored)).csrf,req),result);assert.equal((await admin.detail(token,r.id)).role,'admin');
});
test('concurrent Admin demotions serialize against latest roster and cannot remove both usable Admins',async()=>{
  const second=(await owner.query("SELECT id FROM rt_accounts WHERE login='second.admin'")).rows[0].id,t=await signin('second.admin'),a=await service.me(t);
  const firstReq=await edit(adminId,{role:'sales'},{confirmAccessChange:true,overrideTreatment:'clear'}),secondReq=await edit(second,{role:'sales'},{confirmAccessChange:true,overrideTreatment:'clear'});
  const results=await Promise.allSettled([admin.change(token,csrf,firstReq),admin.change(t,a.csrf,secondReq)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);const remaining=(await owner.query("SELECT id,login FROM rt_accounts WHERE role='admin' AND active AND password_hash LIKE 'scrypt-v1:%'")).rows;assert.equal(remaining.length,1);
  token=await signin(remaining[0].login,remaining[0].id===adminId?initial:pass);csrf=(await service.me(token)).csrf;adminId=remaining[0].id;
});
test('customer category permits status only, never staff conversion, identity documents or ownership transfer',async()=>{
  const customer=(await list('customers')).rows[0],before=(await owner.query('SELECT customer_id FROM rt_accounts WHERE id=$1',[customer.id])).rows[0];await deny(admin.change(token,csrf,{...await edit(customer.id),action:'edit',values:body('convert').values}),400);await deny(admin.change(token,csrf,{...await edit(customer.id),values:{active:false,customerId:randomUUID()}}),400);
  await admin.change(token,csrf,await edit(customer.id,{active:false},{confirmAccessChange:true}));await admin.change(token,csrf,await edit(customer.id,{active:true}));assert.deepEqual((await owner.query('SELECT customer_id FROM rt_accounts WHERE id=$1',[customer.id])).rows[0],before);assert.equal((await admin.detail(token,customer.id)).role,'customer');
});
test('list filters, stable pagination and history filters count distinct saved users/events truthfully',async()=>{
  const one=await list(),two=await admin.list(token,{category:'staff',page:2});assert.equal(one.rows.length,10);assert.ok(two.rows.length>0);assert.equal(new Set([...one.rows,...two.rows].map(r=>r.id)).size,one.rows.length+two.rows.length);
  const filtered=await admin.list(token,{category:'staff',search:'renamed.staff',page:1});assert.equal(filtered.total,1);assert.ok(filtered.summary.total>1);
  const modules=await admin.list(token,{category:'staff',module:'management',page:1});assert.ok(modules.rows.every(r=>r.modules.includes('management')));
  assert.ok((await admin.history(token,{page:1,action:'create'})).rows.every(r=>r.action==='create'));await deny(admin.history(token,{page:1,start:'2026-02-30'}),400);await deny(admin.history(token,{page:1,start:'2026-12-10',end:'2026-12-01'}),400);
  assert.doesNotMatch(JSON.stringify(await history()),/scrypt-v1|password|activation|csrf|token_hash/);
});
test('HTTP direct routes enforce active Admin, origin and CSRF; unexpected fields are rejected',async()=>{
  const origin='http://127.0.0.1:5198',cookie='radiant_local_session='+token,post=(path:string,body:unknown,c=csrf,o=origin)=>fetch(origin+'/api'+path,{method:'POST',headers:{Origin:o,'Content-Type':'application/json',Cookie:cookie,'X-CSRF-Token':c},body:JSON.stringify(body)});
  assert.equal((await post('/admin/users/list',{category:'staff',page:1})).status,200);assert.equal((await post('/admin/users/change',body('csrf.denied'),'bad')).status,403);assert.equal((await post('/admin/users/change',body('origin.denied'),csrf,'https://other.example')).status,403);assert.equal((await fetch(origin+'/api/admin/users/'+adminId)).status,401);
  assert.equal((await post('/admin/users/change',{...body('unexpected'),permissions:['admin']})).status,400);
});
test('repeated provisioning preserves renamed accounts, demotions, inactive statuses and password verifiers',async()=>{
  const before=(await owner.query('SELECT id,login,name,role,active,access_revision,record_revision,password_hash,permission_overrides FROM rt_accounts ORDER BY id')).rows;
  assert.equal((await provisionDemoAccounts(owner,initial)).alreadyCompleted,true);assert.deepEqual((await owner.query('SELECT id,login,name,role,active,access_revision,record_revision,password_hash,permission_overrides FROM rt_accounts ORDER BY id')).rows,before);
});
