import { FixtureVerification, registeredCustomer } from './verification-fixture.ts';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import { DatabaseService } from '../service.ts';
import { WorkspaceService } from '../workspace.ts';
import { JourneyService } from '../journey.ts';
import { grantRuntime } from '../permissions.ts';
import { ApiError, passwordHash, protection } from '../security.ts';
import { WORKSPACE_MODULES } from '../../src/domain/workspaceModules.ts';
import { canOpenModule } from '../../src/domain/accountAccess.ts';
import { currentStaff } from '../../src/domain/staffAccess.ts';
import { DemoStore, readState } from '../../src/persistence/demoStorage.ts';
import type { DemoState } from '../../src/domain/types.ts';
import type { SalesResult, SalesOutcome } from '../../src/domain/salesTypes.ts';

const name='radiant_phase3_test_'+randomBytes(8).toString('hex');
const management=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL});
const owner=new URL(process.env.MIGRATION_DATABASE_URL!),runtime=new URL(process.env.DATABASE_URL!);owner.pathname=runtime.pathname='/'+name;
const pool=new Pool({connectionString:owner.toString()}),runtimePool=new Pool({connectionString:runtime.toString()});
const service=new DatabaseService(runtimePool,protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex')),new FixtureVerification()),workspace=new WorkspaceService(service),journey=new JourneyService(service);
const password=randomBytes(24).toString('base64url'),adminId:string=randomUUID();
let admin='',csrf='',customer='',customerId='',sales='',marketing='';
const denied=(p:Promise<unknown>,status:number)=>assert.rejects(p,e=>e instanceof ApiError&&e.status===status);
before(async()=>{
  assert.match(name,/^radiant_phase3_test_[a-f0-9]{16}$/);await management.query(`CREATE DATABASE "${name}"`);
  for(const file of ['schema.sql','phase2.sql','customer-verification.sql','simplified-signup.sql','account-access.sql','admin-users.sql','gallery-capacity.sql','public-translations.sql','account-contacts.sql','bot-protection.sql','request-workspace.sql','sales-workspace.sql','request-integrations.sql','whatsapp.sql','whatsapp-routing.sql','website-appearance.sql','customer-access.sql'])await pool.query(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
  await pool.query('UPDATE rt_website_settings SET customer_login_enabled=true WHERE id=1');
  const db=await pool.connect();try{await grantRuntime(db);}finally{db.release();}
  for(const role of ['admin','sales','marketing'])await pool.query('INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,$2,$3,$4,$5)',[role==='admin'?adminId:randomUUID(),role,await passwordHash(password),role,'Phase Three '+role]);
  admin=await service.signIn({login:'admin',password},'admin');csrf=(await service.me(admin)).csrf;
  sales=await service.signIn({login:'sales',password},'sales');marketing=await service.signIn({login:'marketing',password},'marketing');
  customer=await registeredCustomer(service,{customer:{name:'Isolated Phase Three Customer',email:'phase3@example.test',mobile:'+91 00000 00000',aadhaar:'200000000037',pan:''},password,acknowledge:true},'customer');customerId=(await service.me(customer)).customer.id;
});
after(async()=>{await runtimePool.end();await pool.end();assert.match(name,/^radiant_phase3_test_[a-f0-9]{16}$/);await management.query(`DROP DATABASE "${name}"`);await management.end();});
test('all 12 implemented workspaces retain the authenticated administrator and survive existing state validation',async()=>{
  for(const module of WORKSPACE_MODULES){
    const s=await workspace.read(admin,module.id);assert.equal(currentStaff(s)?.id,adminId);assert.equal(currentStaff(s)?.name,'Phase Three admin');assert.equal(s.workspace.context.mode,module.mode);
    // Validate the complete stored journey separately from the role-scoped portal response.
    readState(JSON.stringify(await service.transaction(db=>journey.state(db))));
    let raw=JSON.stringify(s);const store=new DemoStore({getItem:()=>raw,setItem:(_k,v)=>{raw=v;}},true);assert.equal(store.getSnapshot().error,'');assert.equal(currentStaff(store.getSnapshot().data)?.id,adminId);
    assert.equal((await service.me(admin)).role,'admin');assert.equal((await service.me(admin)).id,adminId);
    await denied(workspace.read('',module.id),401);for(const session of [sales,marketing,customer]){const who=await service.me(session);if(canOpenModule(who.role,module.id))await workspace.read(session,module.id);else await denied(workspace.read(session,module.id),403);}
  }
});
function request(s:DemoState,action:string,fields:Record<string,unknown>,extra={}){return {requestId:'REQ-DEMO-'+randomUUID(),generation:s.generation,actorId:adminId,contextEpoch:s.workspace.context.epoch,action,fields,...extra};}
const change=(_s:DemoState,r:ReturnType<typeof request>,id=randomUUID())=>workspace.change(admin,csrf,{operationId:id,module:'sales',action:'sales',request:r}) as Promise<{result:SalesResult<SalesOutcome>;state:DemoState}>;
test('assisted enquiry uses a real customer, preserves master data and creates no booking, visit or bank event',async()=>{
  const s=await workspace.read(admin,'sales');
  const fields={customerId:'customer-'+customerId,ventureId:'grove',plotId:null,contact:{name:'Enquiry-only correction',email:'corrected@example.test',mobile:'+91 00000 00001'},message:'Please explain the available plots.'};
  const r=request(s,'create',fields),id=randomUUID();const out=await change(s,r,id);assert.ok(out.result.ok,JSON.stringify(out.result));
  const replay=await change(s,r,id);assert.deepEqual(replay.result,out.result);assert.equal(out.state.sales.enquiries.length,1);assert.equal(out.state.purchases.length,s.purchases.length);assert.equal(out.state.sales.visits.length,0);assert.equal(out.state.sales.quotations.length,0);assert.deepEqual(out.state.bankLoans,s.bankLoans);
  assert.equal((await service.me(customer)).customer.name,'Isolated Phase Three Customer');
  assert.equal(out.state.workspace.history.at(-1)?.staff.id,adminId);
  const audit=(await pool.query('SELECT actor_id FROM rt_audit WHERE target_id=$1',[id])).rows[0];assert.equal(audit.actor_id,adminId);
  const fresh=await workspace.read(admin,'sales');assert.equal(fresh.sales.enquiries[0].id,out.result.value.enquiryId);
  const duplicate=await change(fresh,request(fresh,'create',fields));assert.ok(duplicate.result.ok&&duplicate.result.value.duplicate);assert.equal(duplicate.state.sales.enquiries.length,1);
});
test('saved follow-up stays private while customer conversation reaches only its owner',async()=>{
  let s=await workspace.read(admin,'sales'),e=s.sales.enquiries[0];
  const follow=await change(s,request(s,'follow-up',{note:'PRIVATE SALES NOTE',nextAction:'Call to discuss options',followUpDate:'2027-01-10'},{enquiryId:e.id,expectedRevision:e.revision}));assert.ok(follow.result.ok,JSON.stringify(follow.result));
  s=follow.state;e=s.sales.enquiries[0];const msg=await change(s,request(s,'message',{message:'PUBLIC PORTAL REPLY'},{enquiryId:e.id,expectedRevision:e.revision}));assert.ok(msg.result.ok,JSON.stringify(msg.result));
  const view=await journey.account(customer);assert.match(JSON.stringify(view.enquiries),/PUBLIC PORTAL REPLY/);assert.doesNotMatch(JSON.stringify(view),/PRIVATE SALES NOTE|Call to discuss options/);
  await denied(journey.account(admin),403);
  const another=await registeredCustomer(service,{customer:{name:'Another Customer',email:'other3@example.test',mobile:'+91 00000 00002',aadhaar:'200000000038',pan:''},password,acknowledge:true},'other');assert.equal((await journey.account(another)).enquiries.length,0);
});
test('actor, CSRF, module and prepared-profile escalation are rejected without bypassing customer consent',async()=>{
  const s=await workspace.read(admin,'sales'),r=request(s,'create',{customerId:'aarav',ventureId:'grove',plotId:null,contact:{name:'Demo',email:'demo@example.test',mobile:'0000000000'},message:'Forbidden prepared account'});
  await denied(change(s,r),400);await denied(change(s,{...r,actorId:'sales-team'}),403);
  await denied(workspace.change(admin,'bad',{operationId:randomUUID(),module:'sales',action:'sales',request:r}),403);
  await denied(workspace.change(admin,csrf,{operationId:randomUUID(),module:'management',action:'sales',request:r}),403);
  await denied(journey.change(admin,csrf,{operationId:randomUUID(),action:'book',data:{}}),403);
  const f=await workspace.read(admin,'bank-loans');const result=await workspace.change(admin,csrf,{operationId:randomUUID(),module:'bank-loans',action:'bank',request:{intent:{requestId:'REQ-DEMO-'+randomUUID(),generation:f.generation,actorId:adminId,action:'authorise',referralId:'unavailable'},contextEpoch:f.workspace.context.epoch}});
  assert.equal((result.result as {ok:boolean}).ok,false);
});
test('administrator contact-settings save uses its own identity and account revocation closes every module',async()=>{
  const s=await workspace.read(admin,'administration'),out=await workspace.change(admin,csrf,{operationId:randomUUID(),module:'administration',action:'administration',request:{operationId:'REQ-DEMO-'+randomUUID(),generation:s.generation,actorId:adminId,action:'settings',targetId:'contacts',expectedRevision:s.contactSettings!.revision,values:{supportEmail:'review@example.test',supportPhone:'+91 00000 00000',officeHoursText:'Review hours'}}});
  assert.equal((out.result as {ok:boolean}).ok,true,JSON.stringify(out.result));assert.equal(out.state.administration?.events.at(-1)?.actor.id,adminId);assert.equal(out.state.administration?.recovery.length,0);
  await pool.query('UPDATE rt_accounts SET active=false WHERE id=$1',[adminId]);for(const m of WORKSPACE_MODULES)await denied(workspace.read(admin,m.id),401);
});

test('administrator setup reruns preserve identity, credentials, other accounts and deliberate deactivation',async()=>{
  const before=(await pool.query('SELECT id,login,password_hash,role,name,active,access_revision FROM rt_accounts ORDER BY id')).rows;
  const run=()=>promisify(execFile)(process.execPath,['server/admin-setup.ts'],{cwd:process.cwd(),env:{...process.env,MIGRATION_DATABASE_URL:owner.toString(),APP_ORIGIN:'http://127.0.0.1:5183'}});
  const first=JSON.parse((await run()).stdout),second=JSON.parse((await run()).stdout);
  assert.equal(first.created,false);assert.equal(second.id,adminId);assert.equal(second.active,false);
  assert.deepEqual((await pool.query('SELECT id,login,password_hash,role,name,active,access_revision FROM rt_accounts ORDER BY id')).rows,before);
});
