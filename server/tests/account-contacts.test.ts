// Reserved fictional contact values: never publish personal account contacts in fixtures.
Object.assign(process.env,{CONTACT_BATCH_ADMIN_EMAIL:'admin-contact@example.test',CONTACT_BATCH_ADMIN_MOBILE:'+12025550111',CONTACT_BATCH_SHARED_EMAIL:'shared-contact@example.test',CONTACT_BATCH_SHARED_MOBILE:'+12025550112'});
import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {palmFixture} from './palm-fixture.ts';
import {FixtureVerification,registeredCustomer} from './verification-fixture.ts';
import {requestPdf} from './request-fixtures.ts';
import {DatabaseService} from '../service.ts';
import {ContactBatch,requestedContact} from '../contact-batch.ts';
import type {ContactScope} from '../contact-batch.ts';
import {currentAccountContact} from '../account-contacts.ts';
import {AdminUsersService} from '../admin-users.ts';
import {ApiError,canonical,hash,passwordHash} from '../security.ts';
let f:Awaited<ReturnType<typeof palmFixture>>,batch:ContactBatch,scope:ContactScope[],baseline:string,contacts:unknown,base:string,ref:string,otherRef:string,provider:FixtureVerification;
const deny=(p:Promise<unknown>,status:number)=>assert.rejects(p,e=>e instanceof ApiError&&e.status===status);
const identity=async()=>hash(canonical((await f.owner.query("SELECT to_jsonb(a)-'last_sign_in_at'-'contact_email'-'contact_mobile'-'contact_email_verified_at'-'contact_mobile_verified_at'-'contact_revision' value FROM rt_accounts a WHERE id=ANY($1::uuid[]) ORDER BY id",[scope.map(s=>s.id)])).rows));
const run=()=>batch.run(f.sessions.admin,f.csrf.admin,scope,{environment:'isolated-test'});
const booking=async(role='customer')=>f.booking.submit(f.sessions[role],f.csrf[role],{operationId:randomUUID(),ventureId:'palm-springs',plotId:f.plot.id,contextToken:(await f.booking.context(f.sessions[role],'palm-springs',f.plot.id)).contextToken,funding:'own',language:'en',sourceRoute:'/#projects/palm-springs'},randomUUID());
before(async()=>{
 f=await palmFixture();base=await f.start();provider=f.service.activation.provider as FixtureVerification;
 for(const [key,login] of [['admin','adminlp'],['sales','saleslp'],['customer','aaravlp'],['other','meeralp']]){const id=(await f.service.me(f.sessions[key])).id;await f.owner.query('UPDATE rt_accounts SET login=$2 WHERE id=$1',[id,login]);f.sessions[key]=await f.service.signIn({login,password:f.password},randomUUID());f.csrf[key]=(await f.service.me(f.sessions[key])).csrf;}
 await f.owner.query("INSERT INTO rt_accounts(id,login,password_hash,role,name,active) VALUES($1,'additional-admin',$2,'admin','Other administrator',false)",[randomUUID(),await passwordHash(randomBytes(24).toString('hex'))]);
 scope=(await f.owner.query('SELECT id,login,role,active,customer_id,source_profile_id FROM rt_accounts ORDER BY id')).rows;
 // Give one account an already-correct contact, retaining independent identity metadata.
 await f.owner.query("UPDATE rt_accounts SET contact_email=$1,contact_mobile=$2 WHERE login='ps02-finance'",Object.values(requestedContact('ps02-finance')));
 baseline=await identity();contacts=(await f.owner.query('SELECT id,contact_email,contact_mobile,contact_email_verified_at,contact_mobile_verified_at FROM rt_accounts ORDER BY id')).rows;
 const ownerService=new DatabaseService(f.owner,f.service.secrets,provider,{});batch=new ContactBatch(ownerService);
 f.sms.configured=true;
 ref=(await booking()).reference;otherRef=(await booking('other')).reference;
});
after(async()=>{if(f)await f.close();});
test('invalid scope or a customer actor cannot partially update contacts',async()=>{
 await deny(batch.run(f.sessions.customer,f.csrf.customer,scope,{}),403);
 await deny(batch.run(f.sessions.admin,f.csrf.admin,[...scope,{...scope[0],id:randomUUID()}],{}),409);
 await deny(batch.run(f.sessions.admin,f.csrf.admin,scope.map((s,i)=>i? s:{...s,login:'changed'}),{}),409);
 assert.equal((await f.owner.query('SELECT count(*) n FROM rt_contact_batches')).rows[0].n,'0');assert.equal(await identity(),baseline);
});
test('atomic mapping preserves identities, verification bindings and every historical request',async()=>{
 const historical=(await f.owner.query('SELECT state FROM rt_demo_journey WHERE id=1')).rows[0].state;
 const original=(await f.owner.query('SELECT to_jsonb(c) value FROM rt_customers c ORDER BY id')).rows,deliveries=provider.deliveries.length;
 const result=await run();assert.equal(result.targeted,scope.length);assert.equal(result.updated,scope.length-1);assert.equal(result.alreadyCorrect,1);
 for(const a of scope){const c=await f.service.transaction(db=>currentAccountContact(db,a.id)),expected=requestedContact(a.login);assert.equal(c.email,expected.email);assert.equal(c.mobile,expected.mobile);assert.equal(c.emailVerifiedAt,null);assert.equal(c.phoneVerifiedAt,null);}
 assert.equal(await identity(),baseline);assert.deepEqual((await f.owner.query('SELECT to_jsonb(c) value FROM rt_customers c ORDER BY id')).rows,original);
 assert.deepEqual((await f.owner.query('SELECT state FROM rt_demo_journey WHERE id=1')).rows[0].state,historical);assert.equal(provider.deliveries.length,deliveries);assert.equal(f.sms.calls.length,0);assert.equal(f.bank.calls.length,0);
 const ledger=(await f.owner.query('SELECT * FROM rt_contact_batches')).rows[0];assert.match(ledger.before_cipher,/^v1[.]/);assert.ok(!ledger.before_cipher.includes('@example.test'));assert.equal(ledger.actor_id,(await f.service.me(f.sessions.admin)).id);
 await assert.rejects(f.runtime.query('SELECT before_cipher FROM rt_contact_batches'),/permission denied/);
});
test('queued old-recipient work is held after an unverified contact change',async()=>{
 await f.worker.runOnce();await f.worker.runOnce();assert.equal(f.sms.calls.length,0);for(const reference of [ref,otherRef])assert.equal((await f.integrations.detail(reference===ref?f.sessions.customer:f.sessions.other,reference)).sms[0].reason,'contact');f.sms.configured=false;
});
test('persisted contacts, session, admin detail/list and booking prefill agree; four logins stay separate',async()=>{
 const admin=new AdminUsersService(f.service);
 for(const username of ['adminlp','saleslp','aaravlp','meeralp']){const session=await f.service.signIn({login:username,password:f.password},randomUUID()),me=await f.service.me(session),a=scope.find(a=>a.login===username)!;assert.equal(me.id,a.id);assert.equal(me.contact.email,requestedContact(username).email);const detail=await admin.detail(f.sessions.admin,a.id);assert.equal(detail.email,me.contact.email);assert.equal(detail.mobile,me.contact.mobile);const res=await fetch(base+'/api/session',{headers:{Cookie:'radiant_local_session='+session}});const body=await res.json();assert.equal(body.contact.mobile,me.contact.mobile);if(me.customer){assert.equal(body.customer.email,me.contact.email);assert.equal(body.customer.emailVerifiedAt,null);assert.equal((await f.booking.context(session,'palm-springs',f.plot.id)).customer.mobile,me.contact.mobile);}await f.service.signOut(session,me.csrf);}
 const rows=await admin.list(f.sessions.admin,{category:'customers',search:'shared-contact@example.test',page:1});assert.equal(rows.total,2);assert.notEqual(rows.rows[0].id,rows.rows[1].id);
 for(const shared of ['shared-contact@example.test','+12025550112','admin-contact@example.test','+12025550111'])await deny(f.service.signIn({login:shared,password:f.password},randomUUID()),401);
 await deny(f.service.signIn({login:'additional-admin',password:f.password},randomUUID()),401);
 await deny(admin.detail(f.sessions.customer,scope[0].id),403);
 // /recover is authenticated operation recovery, never password or contact recovery.
 assert.equal((await fetch(base+'/api/recover',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({username:'meeralp',mobile:'+12025550112'})})).status>=400,true);
});
test('shared contacts never grant request, message, document or department access',async()=>{
 const sales=(action:string,data:unknown,role='sales')=>f.requests.change(f.sessions[role],f.csrf[role],{operationId:randomUUID(),reference:ref,action,data,language:'en'});
 await sales('request-documents',{types:['pan'],instruction:'clear'});const doc=(await f.requests.detail(f.sessions.customer,ref)).documents.find(d=>d.type==='pan')!;
 await sales('upload',{documentId:doc.id,expectedRevision:doc.revision,filename:'test.pdf',mime:'application/pdf',base64:requestPdf().toString('base64')},'customer');
 const current=(await f.requests.detail(f.sessions.customer,ref)).documents.find(d=>d.id===doc.id)!.current!;
 await deny(f.requests.originalForReview(f.sessions.other,ref,current.id),404);
 for(const [role,reference] of [['other',ref],['customer',otherRef]]){for(const route of ['detail','messages','activity','acknowledgement'])assert.equal((await fetch(base+'/api/request-workspace/'+route+'?reference='+reference,{headers:{Cookie:'radiant_local_session='+f.sessions[role]}})).status,404);await deny(f.requests.change(f.sessions[role],f.csrf[role],{operationId:randomUUID(),reference,action:'message',language:'en',data:{templateId:'customer-update'}}),404);}
 await deny(sales('upload',{documentId:doc.id,expectedRevision:doc.revision,filename:'test.pdf',mime:'application/pdf',base64:requestPdf().toString('base64')},'other'),404);
 await deny(f.requests.detail(f.sessions.marketing,ref),403);assert.equal((await f.requests.detail(f.sessions.sales,ref)).summary.reference,ref);
 const guest=await f.visits.submitGeneral({operationId:randomUUID(),identity:'guest',name:'Shared contact guest',mobile:'+12025550112',email:'shared-contact@example.test',ventureId:'palm-springs',remarks:'Please contact me.',sourceRoute:'/#projects/palm-springs'},'',randomUUID());assert.equal((await f.state()).sales.enquiries.find(e=>e.reference===guest.reference)!.customerId,null);await deny(f.requests.detail(f.sessions.customer,guest.reference),404);
 const fresh=await booking();assert.notEqual(fresh.reference,ref);assert.equal((await f.integrations.detail(f.sessions.customer,fresh.reference)).sms[0].reason,'contact');assert.equal(f.sms.calls.length,0);
});
test('rerun is silent, leaves later edits alone and never discovers newly registered customers',async()=>{
 const count=async()=>(await f.owner.query("SELECT count(*) n FROM rt_audit WHERE action LIKE 'contacts:B3-01%'")).rows[0].n;const before=await count(),first=await run();assert.equal(first.updated,0);assert.equal(await count(),before);
 const session=await registeredCustomer(f.service,{customer:{name:'New after batch',email:'after-batch@example.test',mobile:'+919111111113',aadhaar:'400000000051',pan:''},password:f.password,acknowledge:true},randomUUID()),me=await f.service.me(session);assert.equal(me.contact.email,'after-batch@example.test');assert.ok(me.contact.emailVerifiedAt);
 const edited=scope.find(a=>a.login==='saleslp')!;await f.owner.query("UPDATE rt_accounts SET contact_email='later-legitimate@example.test' WHERE id=$1",[edited.id]);const rerun=await run();assert.equal(rerun.targeted,scope.length);assert.equal(rerun.updated,0);assert.ok('skippedLaterEdits' in rerun&&rerun.skippedLaterEdits===1);assert.equal((await f.service.me(f.sessions.sales)).contact.email,'later-legitimate@example.test');assert.equal((await f.service.me(session)).contact.mobile,'+919111111113');assert.equal(await count(),before);
 await deny(batch.run(f.sessions.admin,f.csrf.admin,scope,{},true),409);assert.equal((await f.service.me(f.sessions.customer)).contact.mobile,'+12025550112');assert.equal(await identity(),baseline);
});
test('rollback restores only changed fields and verification in an independent disposable fixture',async()=>{
 const isolated=await palmFixture();try{const db=new DatabaseService(isolated.owner,isolated.service.secrets,isolated.service.activation.provider,{}),b=new ContactBatch(db),s=(await isolated.owner.query('SELECT id,login,role,active,customer_id,source_profile_id FROM rt_accounts ORDER BY id')).rows;const fields='id,contact_email,contact_mobile,contact_email_verified_at,contact_mobile_verified_at',prior=(await isolated.owner.query('SELECT '+fields+' FROM rt_accounts ORDER BY id')).rows;await b.run(isolated.sessions.admin,isolated.csrf.admin,s,{});await isolated.owner.query("UPDATE rt_accounts SET name='Unrelated later name' WHERE id=$1",[s[0].id]);const r=await b.run(isolated.sessions.admin,isolated.csrf.admin,[],{},true);assert.equal(r.state,'rolled-back');assert.deepEqual((await isolated.owner.query('SELECT '+fields+' FROM rt_accounts ORDER BY id')).rows,prior);assert.equal((await isolated.owner.query('SELECT name FROM rt_accounts WHERE id=$1',[s[0].id])).rows[0].name,'Unrelated later name');assert.equal((await b.run(isolated.sessions.admin,isolated.csrf.admin,s,{})).updated,0);}finally{await isolated.close();}
 assert.ok(contacts);
});
