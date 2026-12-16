import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import { provisionDemoAccounts,DEMO_ACCOUNT_MAP } from '../demo-accounts.ts';
import { DatabaseService } from '../service.ts';
import { WorkspaceService } from '../workspace.ts';
import { JourneyService } from '../journey.ts';
import { SiteVisitService } from '../site-visits.ts';
import { application } from '../http.ts';
import { ApiError,password,passwordHash,protection,storedPasswordVerifier } from '../security.ts';
import { grantRuntime } from '../permissions.ts';
import { canOpenModule } from '../../src/domain/accountAccess.ts';
import { WORKSPACE_MODULES } from '../../src/domain/workspaceModules.ts';
import { newState } from '../../src/domain/booking.ts';
import { readState } from '../../src/persistence/demoStorage.ts';
import type { DemoState } from '../../src/domain/types.ts';
import type { ManagementSnapshot,ReportQuery } from '../../src/domain/managementTypes.ts';

const name='radiant_access_test_'+randomBytes(8).toString('hex'),root=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL});
const u=new URL(process.env.MIGRATION_DATABASE_URL!),v=new URL(process.env.DATABASE_URL!);u.pathname=v.pathname='/'+name;
const owner=new Pool({connectionString:u.toString()}),pool=new Pool({connectionString:v.toString()}),service=new DatabaseService(pool,protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex'))),work=new WorkspaceService(service),journey=new JourneyService(service,true),visits=new SiteVisitService(service);
const initial=process.env.DEMO_INITIAL_PASSWORD!,sessions=new Map<string,string>(),originalAccount=randomUUID(),originalCustomer=randomUUID();
const deny=(p:Promise<unknown>,status:number)=>assert.rejects(p,e=>e instanceof ApiError&&e.status===status);
const session=(login:string)=>sessions.get(login)!;
const state=async()=>readState(JSON.stringify((await owner.query('SELECT state FROM rt_demo_journey WHERE id=1')).rows[0].state));
const business=(s:DemoState)=>JSON.stringify({purchases:s.purchases,attempts:s.attempts,sales:s.sales,documents:s.documents,collections:s.collections,bank:s.bankLoans,registration:s.registration,support:s.support,website:s.websiteContent,plots:s.catalog.plots,finance:s.finance});
let priorBusiness='',mapping:Awaited<ReturnType<typeof provisionDemoAccounts>>,server:ReturnType<typeof application>,origin='';
before(async()=>{
  assert.ok(initial?.length===12,'Set DEMO_INITIAL_PASSWORD in the ignored server test configuration.');
  assert.match(name,/^radiant_access_test_[a-f\d]{16}$/);assert.equal(new URL(process.env.MIGRATION_DATABASE_URL!).pathname,'/postgres');await root.query(`CREATE DATABASE "${name}"`);
  for(const file of ['schema.sql','phase2.sql','customer-verification.sql','site-visits.sql','simplified-signup.sql','account-access.sql','admin-users.sql','gallery-capacity.sql','public-translations.sql','account-contacts.sql','bot-protection.sql','request-workspace.sql','sales-workspace.sql','request-integrations.sql','whatsapp.sql','whatsapp-routing.sql','website-appearance.sql','customer-access.sql'])await owner.query(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
  await owner.query('UPDATE rt_website_settings SET customer_login_enabled=true WHERE id=1');
  const db=await owner.connect();try{await grantRuntime(db);}finally{db.release();}
  const s=newState('access-fixture-v1'),c=s.profiles.find(p=>p.id==='aarav')!;
  await owner.query('INSERT INTO rt_demo_journey(id,state) VALUES(1,$1)',[JSON.stringify(s)]);
  await owner.query("INSERT INTO rt_customers(id,name,email,mobile,source_profile_id) VALUES($1,$2,$3,$4,'aarav')",[originalCustomer,c.name,c.email,c.mobile]);
  await owner.query("INSERT INTO rt_accounts(id,login,password_hash,role,name,customer_id,source_profile_id) VALUES($1,'trusted-aarav-alias',$2,'customer',$3,$4,'aarav')",[originalAccount,await passwordHash(randomBytes(24).toString('hex')),c.name,originalCustomer]);
  await visits.submit({operationId:randomUUID(),name:'Earlier guest',mobile:'+919111111111',ventureId:'grove',remarks:'Preserved visit request'},'','before');priorBusiness=business(await state());
  mapping=await provisionDemoAccounts(owner,initial);
  server=application(service,'http://access.test',false);await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});origin='http://127.0.0.1:'+(server.address() as {port:number}).port;
});
after(async()=>{if(server)await new Promise<void>(r=>server.close(()=>r()));await pool.end();await owner.end();assert.match(name,/^radiant_access_test_[a-f\d]{16}$/);await root.query(`DROP DATABASE "${name}"`);await root.end();});

test('explicit mapping preserves existing UUID, source profiles, trusted alias and every preexisting business record',async()=>{
  assert.equal(business(await state()),priorBusiness);assert.equal(mapping.alreadyCompleted,false);
  assert.equal((await owner.query("SELECT id,customer_id FROM rt_accounts WHERE login='aaravlp'")).rows[0].id,originalAccount);
  assert.equal((await owner.query("SELECT id FROM rt_customers WHERE source_profile_id='aarav'")).rows[0].id,originalCustomer);
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM rt_customers')).rows[0].n,2);
  assert.equal((await state()).profiles.length,2);assert.equal((await owner.query('SELECT count(*)::int AS n FROM rt_customers WHERE email_verified_at IS NOT NULL OR phone_verified_at IS NOT NULL')).rows[0].n,0);
  const alias=await service.signIn({login:'TRUSTED-AARAV-ALIAS',password:initial},'alias');assert.equal((await service.me(alias)).id,originalAccount);
});
test('all ten mapped accounts authenticate using independently salted hashes and case-normalized usernames',async()=>{
  for(const a of DEMO_ACCOUNT_MAP){const token=await service.signIn({login:' '+a.login.toUpperCase()+' ',password:initial,entry:a.role==='customer'?'customer':'employee'},a.login);sessions.set(a.login,token);const me=await service.me(token);assert.equal(me.role,a.role);assert.equal(me.name,a.role==='customer'?a.profile==='aarav'?'Aarav Demo':'Meera Demo':a.login);assert.equal(JSON.stringify(me).includes(initial),false);}
  const hashes=(await owner.query('SELECT password_hash FROM rt_accounts')).rows.map(r=>r.password_hash);assert.equal(new Set(hashes).size,10);assert.ok(hashes.every(h=>h.startsWith('scrypt-v1:')));
  assert.throws(()=>password(initial));await deny(service.signIn({login:'AaravLP',password:initial,entry:'employee'},'wrong-entry'),403);await deny(service.signIn({login:'AdminLP',password:initial,entry:'customer'},'wrong-entry2'),403);
  await deny(service.signIn({login:'AaravLP',password:initial+' '},'not-trimmed'),401);await deny(service.signIn({login:'AdminLP',password:initial},'replace',session('AaravLP')),409);
});
test('every role opens only assigned module projections; Admin retains its real account across all modules',async()=>{
  for(const a of DEMO_ACCOUNT_MAP)for(const m of WORKSPACE_MODULES){
    if(canOpenModule(a.role,m.id)){const s=await work.read(session(a.login),m.id);assert.equal(s.workspace.context.staffId,(await service.me(session(a.login))).id);assert.equal((await service.me(session(a.login))).role,a.role);if(a.role!=='admin'){assert.equal(s.customerDirectory?.identities.length,0);assert.equal(s.administration?.events.length,0);if(m.id==='management'||m.id==='bank-loans')assert.equal(s.purchases.length,0);}}
    else await deny(work.read(session(a.login),m.id),403);
  }
  await deny(work.read('','administration'),401);await deny(service.customers(session('ManagementLP'),'Aa'),403);await deny(service.reservations(session('InventoryLP')),403);
});
test('customer booking requires explicit commit, current quote and exact owned purchase access',async()=>{
  const a=session('AaravLP'),m=session('MeeraLP'),before=business(await state()),q=await journey.quote(a,'RO-012');assert.equal(business(await state()),before);
  await deny(journey.quote(a,'RO-012',undefined,'meadows'),400);await deny(journey.quote(a,'RO-999'),404);await deny(journey.quote(session('AdminLP'),'RO-012'),403);
  const body={operationId:randomUUID(),action:'book',data:{plotId:q.plot.id,quote:q.quote,businessDate:q.plan.businessDate,planId:q.plan.selection.kind==='selected'?q.plan.selection.plan.versionId:undefined,funding:'self',bank:'Demo Bank A',acknowledge:true}};
  const me=await service.me(a),out=await journey.change(a,me.csrf,body) as {purchaseId:string};assert.ok(out.purchaseId);
  const replay=await journey.change(a,me.csrf,body);assert.deepEqual(replay,out);await deny(journey.quote(m,'RO-012'),409);
  const owned=await journey.account(a,out.purchaseId);assert.equal(owned.purchases[0].profileId,'aarav');assert.equal((await journey.account(m)).purchases.length,0);
  await deny(journey.account(m,out.purchaseId),404);await deny(service.outcome(m,body.operationId),404);
  await deny(journey.change(m,(await service.me(m)).csrf,{operationId:randomUUID(),action:'pay',data:{purchaseId:out.purchaseId,review:{}}}),404);
});
const enquiry=(identity='guest')=>({operationId:randomUUID(),identity,name:'Guest contact',mobile:'+919222222222',email:'',ventureId:'grove',plotId:'RO-013',remarks:'Please explain the plot access.',sourceRoute:'#explore'});
test('guest and authenticated enquiries share canonical Sales, remain distinct from visits and replay once',async()=>{
  const before=await state(),g=enquiry(),[one,two]=await Promise.all([visits.submitGeneral(g,'','general1'),visits.submitGeneral(g,'','general1')]);assert.deepEqual(one,two);
  const a=session('AaravLP'),req={...enquiry('customer'),name:'Forged name',email:'forged@example.test'},saved=await visits.submitGeneral(req,a,'general2');
  const current=await state(),guest=current.sales.enquiries.find(e=>e.reference===one.reference)!,owned=current.sales.enquiries.find(e=>e.reference===saved.reference)!;
  assert.equal(current.sales.enquiries.length,before.sales.enquiries.length+2);assert.equal(guest.customerId,null);assert.equal(guest.siteVisitRequest,undefined);assert.equal(guest.source.channel,'Website enquiry');assert.equal(owned.customerId,'aarav');assert.equal(owned.contact.name,'Aarav Demo');assert.notEqual(owned.contact.email,req.email);
  assert.deepEqual(current.sales.visits,before.sales.visits);assert.equal((await owner.query('SELECT count(*)::int AS n FROM rt_customers')).rows[0].n,2);
  assert.ok((await work.salesInbox(session('SalesLP'))).enquiries.some(e=>e.reference===saved.reference));assert.ok((await journey.account(a)).enquiries.some(e=>e.reference===saved.reference));assert.ok(!(await journey.account(session('MeeraLP'))).enquiries.some(e=>e.reference===saved.reference));
  await deny(visits.submitGeneral({...g,remarks:'changed'},'','general3'),409);await deny(visits.submitGeneral({...enquiry(),role:'admin'},'','general4'),400);await deny(visits.submitGeneral({...enquiry(),ventureId:'meadows'},'','general5'),400);
});
test('expired customer enquiry cannot fall back to guest; explicit fresh guest context works',async()=>{
  const t=await service.signIn({login:'MeeraLP',password:initial},'expire');await service.signOut(t,(await service.me(t)).csrf);
  await deny(visits.submitGeneral(enquiry('customer'),t,'expired'),401);await deny(visits.submitGeneral(enquiry(),t,'stale-cookie'),401);assert.ok((await visits.submitGeneral(enquiry(),'','explicit-guest')).reference);
});
test('an actual enquiry persistence failure rolls back business state and same request can recover',async()=>{
  const before=business(await state()),req=enquiry();await owner.query("CREATE FUNCTION access_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture'; END $$; CREATE TRIGGER access_failure BEFORE INSERT ON rt_public_enquiry_requests FOR EACH ROW EXECUTE FUNCTION access_fail();");
  await assert.rejects(visits.submitGeneral(req,'','failed'));assert.equal(business(await state()),before);await owner.query('DROP TRIGGER access_failure ON rt_public_enquiry_requests; DROP FUNCTION access_fail()');assert.ok((await visits.submitGeneral(req,'','recovered')).reference);
});
test('Admin business actions retain Admin SQL identity; assigned employee operation cannot spoof an actor',async()=>{
  const originalStaff=(await state()).staffAccess!.staff.map(p=>p.id),originalContext=(await state()).workspace.context;
  const token=session('AdminLP'),a=await service.me(token),s=await work.read(token,'administration'),operationId=randomUUID();
  const request={operationId:'REQ-DEMO-'+operationId,generation:s.generation,actorId:a.id,action:'settings',targetId:'contacts',expectedRevision:s.contactSettings!.revision,values:{supportEmail:'local-review@example.test',supportPhone:null,officeHoursText:'Fictional review hours'}};
  const out=await work.change(token,a.csrf,{operationId,module:'administration',action:'administration',request});assert.ok((out.result as {ok:boolean}).ok);assert.equal(out.state.administration?.events.at(-1)?.actor.id,a.id);
  const audit=(await owner.query('SELECT actor_id,actor_role FROM rt_audit WHERE target_id=$1',[operationId])).rows[0];assert.equal(audit.actor_id,a.id);assert.equal(audit.actor_role,'admin');
  assert.deepEqual((await state()).staffAccess!.staff.map(p=>p.id),originalStaff);assert.deepEqual((await state()).workspace.context,originalContext);
  assert.equal(out.state.serverView?.transientStaffId,a.id);
  await deny(work.change(session('SalesLP'),(await service.me(session('SalesLP'))).csrf,{operationId:randomUUID(),module:'administration',action:'administration',request}),403);
  await deny(work.change(token,a.csrf,{operationId:randomUUID(),module:'administration',action:'administration',request:{...request,actorId:'administration-team'}}),403);
});
test('Management snapshots/export enforce account, entry, access revision and current accepted snapshot',async()=>{
  const t=session('ManagementLP'),entry=randomUUID(),r=await work.readOnly(t,{module:'management',action:'management-capture',args:{entry,explicit:false}}) as {ok:true;value:ManagementSnapshot};assert.ok(r.ok);assert.ok(r.value.reports.purchases.length);
  const query:ReportQuery={report:'inventory',venture:'grove',search:'',status:'',predicate:'',sort:'',direction:'asc',page:1,pageSize:10,start:'',end:''};
  const args={entry,snapshotId:r.value.id,query};const csv=await work.readOnly(t,{module:'management',action:'management-export',args}) as {text:string};assert.match(csv.text,/Report data/);assert.doesNotMatch(JSON.stringify(r),/aadhaarDigest|password_hash|csrf|privateHistory/);
  await deny(work.readOnly(session('AdminLP'),{module:'management',action:'management-export',args}),403);await deny(work.readOnly(t,{module:'management',action:'management-export',args:{...args,entry:randomUUID()}}),403);
  await work.readOnly(t,{module:'management',action:'management-capture',args:{entry,explicit:false}});await deny(work.readOnly(t,{module:'management',action:'management-validate',args}),403);
});
test('current access revision revokes old sessions after role A→B→A and deactivation/reactivation; names alone do not',async()=>{
  const t=session('InventoryLP'),a=await service.me(t);await owner.query('UPDATE rt_accounts SET name=$2 WHERE id=$1',[a.id,'Inventory Current']);assert.equal((await service.me(t)).accessRevision,a.accessRevision);
  await owner.query("UPDATE rt_accounts SET role='sales' WHERE id=$1",[a.id]);await deny(work.read(t,'workspace'),401);await owner.query("UPDATE rt_accounts SET role='inventory' WHERE id=$1",[a.id]);await deny(work.read(t,'workspace'),401);
  const next=await service.signIn({login:'InventoryLP',password:initial},'restored');assert.equal((await service.me(next)).accessRevision,a.accessRevision+2);
  await owner.query('UPDATE rt_accounts SET active=false WHERE id=$1',[a.id]);await deny(service.me(next),401);await deny(service.signIn({login:'InventoryLP',password:initial},'inactive'),401);await owner.query('UPDATE rt_accounts SET active=true WHERE id=$1',[a.id]);await deny(service.me(next),401);
});
test('Admin alone can set simulation controls; admin inventory failure/retry and replay preserve unrelated business data',async()=>{
  const originalStaff=(await state()).staffAccess!.staff.map(p=>p.id);
  const admin=session('AdminLP'),a=await service.me(admin),inv=await service.signIn({login:'InventoryLP',password:initial},'inventory-action'),i=await service.me(inv);
  for(const key of ['booking','inventory','marketing','sales','finance','documents','collections','bank','registration','support','management','website','administration']){
    await deny(work.scenario(session('ManagementLP'),(await service.me(session('ManagementLP'))).csrf,{key,value:'failure'}),403);
    const before=await state();await work.scenario(admin,a.csrf,{key,value:'failure'});await work.scenario(admin,a.csrf,{key,value:'success'});assert.equal(business(await state()),business(before));
  }
  const s=await work.read(admin,'workspace'),p=s.catalog.plots.find(p=>p.id==='RO-013')!,id=randomUUID();
  const body={operationId:id,module:'workspace',action:'inventory',request:{requestId:'REQ-DEMO-'+id,generation:s.generation,actorId:a.id,contextEpoch:s.workspace.context.epoch,entity:'plot',entityId:p.id,expectedRevision:p.revision??0,changes:{premium:p.premium+100},reason:'Isolated access fixture'}};
  await deny(work.change(inv,i.csrf,{...body,request:{...body.request,actorId:i.id}}),403);
  await work.scenario(admin,a.csrf,{key:'inventory',value:'failure'});const before=business(await state()),failed=await work.change(admin,a.csrf,body);assert.equal((failed.result as {ok:boolean}).ok,false);assert.equal(business(await state()),before);
  const fresh=randomUUID(),saved=await work.change(admin,a.csrf,{...body,operationId:fresh,request:{...body.request,requestId:'REQ-DEMO-'+fresh}});assert.equal((saved.result as {ok:boolean}).ok,true);assert.equal(saved.state.catalog.plots.find(x=>x.id===p.id)?.premium,p.premium+100);
  const after=business(await state());assert.deepEqual((await work.change(admin,a.csrf,body)).result,failed.result);assert.equal(business(await state()),after);
  const audit=(await owner.query('SELECT actor_id,actor_role FROM rt_audit WHERE target_id=$1',[fresh])).rows[0];assert.equal(audit.actor_id,a.id);assert.equal(audit.actor_role,'admin');
  assert.deepEqual((await state()).staffAccess!.staff.map(p=>p.id),originalStaff);
});
test('module projections with saved bookings/enquiries exclude unrelated departments and identity material',async()=>{
  const before=business(await state());
  for(const [login,module] of [['InventoryLP','workspace'],['MarketingLP','website-content'],['DocsLP','documents'],['FinanceLP','collections'],['SupportLP','support'],['ManagementLP','management']] as const){
    const t=login==='InventoryLP'?await service.signIn({login,password:initial},'projection-restored'):session(login),s=await work.read(t,module);
    assert.equal(s.sales.enquiries.length,0);assert.equal(s.customerDirectory?.identities.length,0);assert.equal(s.administration?.events.length,0);
    assert.doesNotMatch(JSON.stringify(s),/aadhaarDigest|aadhaar_lookup|password_hash|PRIVATE PORTAL/);
    if(['workspace','website-content','support','management'].includes(module))assert.equal(s.purchases.length,0);
  }
  assert.equal(business(await state()),before);
});
test('tracked repeat provisioning preserves changed password, disabled access and history',async()=>{
  const a=await service.me(session('AaravLP')),m=await service.me(session('MarketingLP')),replacement=randomBytes(24).toString('hex');await owner.query('UPDATE rt_accounts SET password_hash=$2 WHERE id=$1',[a.id,await passwordHash(replacement)]);await owner.query('UPDATE rt_accounts SET active=false WHERE id=$1',[m.id]);await owner.query("UPDATE rt_accounts SET role='inventory' WHERE login='financelp'");
  const before=business(await state()),rows=(await owner.query('SELECT id,password_hash,role,active,access_revision FROM rt_accounts ORDER BY id')).rows;assert.equal((await provisionDemoAccounts(owner,initial)).alreadyCompleted,true);assert.deepEqual((await owner.query('SELECT id,password_hash,role,active,access_revision FROM rt_accounts ORDER BY id')).rows,rows);assert.equal(business(await state()),before);
  await deny(service.signIn({login:'AaravLP',password:initial},'old'),401);assert.equal((await service.me(await service.signIn({login:'AaravLP',password:replacement},'new'))).id,a.id);await deny(work.read(session('MarketingLP'),'campaigns'),401);
});
test('unrelated username collision rolls back first provisioning completely; completion prevents recreation',async()=>{
  // Separate empty fixture resets only this test database, never an application database.
  const backup=await owner.query('SELECT * FROM rt_demo_provisioning');await owner.query('DELETE FROM rt_demo_provisioning');await owner.query("UPDATE rt_accounts SET source_profile_id=NULL WHERE login='aaravlp'");
  const rows=(await owner.query('SELECT id,password_hash,active FROM rt_accounts ORDER BY id')).rows;await assert.rejects(provisionDemoAccounts(owner,initial),/username belongs to an unrelated account/);assert.deepEqual((await owner.query('SELECT id,password_hash,active FROM rt_accounts ORDER BY id')).rows,rows);
  await owner.query('INSERT INTO rt_demo_provisioning(key,mapping,completed_at) VALUES($1,$2,$3)',[backup.rows[0].key,JSON.stringify(backup.rows[0].mapping),backup.rows[0].completed_at]);await owner.query("DELETE FROM rt_sessions WHERE account_id=(SELECT id FROM rt_accounts WHERE login='docslp')");await owner.query("DELETE FROM rt_login_aliases WHERE account_id=(SELECT id FROM rt_accounts WHERE login='docslp')");await owner.query("DELETE FROM rt_accounts WHERE login='docslp'");assert.equal((await provisionDemoAccounts(owner,initial)).alreadyCompleted,true);assert.equal((await owner.query("SELECT id FROM rt_accounts WHERE login='docslp'")).rowCount,0);
});
test('HTTP headers, wrong-entry UI contract, server logout and direct protected URL denial',async()=>{
  const post=(path:string,b:unknown,cookie='',csrf='')=>fetch(origin+'/api'+path,{method:'POST',headers:{Origin:'http://access.test','Content-Type':'application/json',Cookie:cookie,'X-CSRF-Token':csrf},body:JSON.stringify(b)});
  const r=await post('/signin',{login:'MeeraLP',password:initial,entry:'customer'});assert.equal(r.status,200);const header=r.headers.get('set-cookie')!;assert.match(header,/HttpOnly/);assert.match(header,/SameSite=Strict/);const cookie=header.split(';')[0],me=await (await fetch(origin+'/api/session',{headers:{Cookie:cookie}})).json();assert.equal(me.role,'customer');
  assert.equal((await fetch(origin+'/api/workspace?module=administration',{headers:{Cookie:cookie}})).status,403);assert.equal((await post('/signout',{},cookie,me.csrf)).status,200);assert.equal((await fetch(origin+'/api/session',{headers:{Cookie:cookie}})).status,401);
  assert.equal((await post('/signin',{login:'MeeraLP',password:initial,role:'admin'})).status,400);assert.equal((await fetch(origin+'/api/workspace?module=sales&profile=SalesLP')).status,401);
});
test('login throttling remains enforced for short provisioned credentials',async()=>{
  for(let i=0;i<12;i++)await deny(service.signIn({login:'unknown-access-account',password:initial},'throttle'),401);await deny(service.signIn({login:'unknown-access-account',password:initial},'throttle'),429);
  // The low-level verifier is server-only and does not alter ordinary creation policy.
  assert.ok((await storedPasswordVerifier(initial)).startsWith('scrypt-v1:'));
});
