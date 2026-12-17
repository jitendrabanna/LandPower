import test from 'node:test';
import {Pool} from 'pg';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {palmFixture} from './palm-fixture.ts';
import {BookingApprovalService} from '../booking-approvals.ts';

test('Booking approval protects the submitted snapshot and books exactly one plot atomically',async()=>{
 const f=await palmFixture();
 try {
  const api=new BookingApprovalService(f.sales),{sessions:s,csrf:c,owner}=f;
  const palm='palm-springs',grove=await f.website.browse('grove');
  const river=grove.plots.find(p=>grove.facts[p.id].bookable)!;
  const state=await f.state(),id='PS-'+river.number;
  state.catalog.plots.push({...f.plot,id,number:river.number});
  await f.replace(state);
  const registered=await f.booking.submit(s.customer,c.customer,{operationId:randomUUID(),ventureId:'grove',plotId:river.id,
   contextToken:(await f.booking.context(s.customer,'grove',river.id)).contextToken,funding:'own',language:'en',sourceRoute:'/#explore'},randomUUID());
  await owner.query('UPDATE rt_website_settings SET customer_login_enabled=false');
  const guest=async(n:number,plotId=id)=>(await f.booking.submitGuest({operationId:randomUUID(),ventureId:palm,plotId,
   contextToken:(await f.booking.guestContext(palm,plotId)).contextToken,funding:'bank',language:'en',sourceRoute:'/',
   name:'Sample guest '+n,mobile:'+91000000001'+n,callingCode:'+91',email:''},randomUUID())).reference;
  const a=await guest(1),b=await guest(2),held=await guest(3,f.plot.id);
  const submission=async(reference:string,name:string,received=true)=>{
   const d=await f.sales.detail(s.sales,reference),approval=d.approval!,last=approval.history[0];
   assert.ok(approval.canSubmit);
   return {reference,operationId:randomUUID(),action:'submit',language:'en',data:{
    expectedRevision:d.revision,revision:last?.revision??0,booking:last?.reference??null,plotRevision:approval.plotRevision,
    received,remarks:'Confidential note',identity:{name}}};
  };
  const decide=async(reference:string,action='approve',remarks='')=>{
   const d=(await f.sales.detail(s.admin,reference)).approval!,last=d.history[0];
   return {reference,operationId:randomUUID(),action,language:'en',data:{booking:last.reference,revision:last.revision,plotRevision:d.plotRevision,remarks}};
  };
  const change=(body:unknown,who='admin')=>api.change(s[who],c[who],body);
  const queue=(q={})=>api.queue(s.admin,c.admin,q);
  const before=await f.state(),one=await submission(a,'Edited guest');
  assert.equal((await queue()).total,0);
  await assert.rejects(change(one));
  await assert.rejects(change({...one,actor:'sales'},'sales'));
  await assert.rejects(change(await submission(a,'Edited guest',false),'sales'),/receipt/);
  await assert.rejects(change({...one,data:{...one.data,identity:{name:'Edited guest',mobile:'+910000000050'}}},'sales'));
  const result=await change(one,'sales');
  assert.deepEqual(await change(one,'sales'),result);
  await assert.rejects(change({...one,operationId:randomUUID()},'sales'));
  const booking=result.booking;
  assert.equal(booking,'BKG-0001');
  assert.deepEqual((await f.service.recover(s.sales,c.sales,{operationId:one.operationId})).result,result);
  assert.deepEqual(await f.state(),before);
  assert.ok((await f.website.browse(palm)).facts[id].bookable);
  const d=await api.review(s.admin,booking),v=d.approval!.history[0];
  assert.equal(v.identity.name,'Edited guest');assert.equal(d.contact.name,'Sample guest 1');
  assert.equal(v.received,true);assert.equal(v.identity.email,d.contact.email);assert.equal(v.identity.mobile,d.contact.mobile);assert.deepEqual(v.versions,[]);assert.equal(v.funding,'bank');
  const stale=await decide(a);
  for(const who of ['sales','management','customer','marketing']){
   await assert.rejects(api.review(s[who],booking));await assert.rejects(api.queue(s[who],c[who],{}));
   await assert.rejects(change(stale,who));
  }
  await assert.rejects(change(await decide(a,'return','  ')));
  await change(await decide(a,'return','Correct name'));
  assert.equal((await queue({status:'Returned for Correction'})).total,1);
  const two=await change(await submission(a,'Corrected guest'),'sales');
  assert.equal(two.booking,booking);assert.equal(two.revision,2);
  await assert.rejects(change(stale));
  const history=(await api.review(s.admin,booking)).approval!.history;
  assert.equal(history[1].decision?.reason,'Correct name');assert.equal(history[1].identity.name,'Edited guest');
  await change(await submission(b,'Competing guest'),'sales');
  await change(await submission(held,'Unavailable guest'),'sales');
  await change(await submission(registered.reference,'Registered buyer',true),'sales');
  assert.equal((await queue()).total,4);
  for(const search of [a,booking,'Corrected',String(river.number)])assert.equal((await queue({search,venture:palm})).items[0].reference,booking);
  assert.equal((await queue({venture:'grove'})).total,1);
  const blocked=await f.state();blocked.catalog.plots.find(p=>p.id===f.plot.id)!.initialStatus='Held';
  await f.replace(blocked);
  await assert.rejects(change(await decide(held)));
  await assert.rejects(change(await decide(held,'reject')));
  await change(await decide(held,'reject','Unavailable'));
  assert.equal((await f.website.browse(palm)).facts[f.plot.id].status,'Held');
  assert.equal((await f.sales.detail(s.sales,held)).approval!.canSubmit,false);
  const win=await decide(a),other=await decide(b);
  await owner.query("UPDATE rt_accounts SET role='admin' WHERE login='ps02-sales'");
  const switched=await f.service.signIn({login:'ps02-sales',password:f.password},'role-change');
  assert.equal((await api.review(switched,booking)).approval!.canDecide,false);
  await assert.rejects(api.change(switched,(await f.service.me(switched)).csrf,win),/different administrator/);
  await owner.query("UPDATE rt_accounts SET role='sales' WHERE login='ps02-sales'");
  s.sales=await f.service.signIn({login:'ps02-sales',password:f.password},'return-sales');
  c.sales=(await f.service.me(s.sales)).csrf;
  await owner.query(`CREATE FUNCTION fail_test_approval() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'test rollback'; END $$;
    CREATE TRIGGER test_rollback BEFORE INSERT ON rt_audit FOR EACH ROW WHEN (NEW.action='booking_approve') EXECUTE FUNCTION fail_test_approval()`);
  await assert.rejects(change(win),/test rollback/);
  assert.deepEqual(await f.state(),blocked);assert.equal((await queue()).total,3);
  assert.equal((await owner.query('SELECT * FROM rt_confirmed_bookings')).rowCount,0);
  await owner.query('DROP TRIGGER test_rollback ON rt_audit');
  const race=await Promise.allSettled([change(win),change({...win,operationId:randomUUID()}),change(other)]);
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  const winner=race[2].status==='fulfilled'?other:win,loser=winner===win?other:win;
  const saved=await change(winner);
  assert.equal(saved.booking,winner.data.booking);
  assert.equal((await owner.query("SELECT * FROM rt_audit WHERE action='booking_approve'")).rowCount,1);
  assert.equal((await owner.query('SELECT * FROM rt_confirmed_bookings')).rowCount,1);
  assert.equal((await f.sales.detail(s.sales,winner.reference)).summary.bookingConfirmed,true);
  assert.ok(!(await f.sales.detail(s.sales,loser.reference)).summary.bookingConfirmed);
  assert.equal((await api.review(s.admin,loser.data.booking)).approval!.availability,'Booked');
  await change(await decide(loser.reference,'reject','Another approval won'));
  const publicView=await f.website.browse(palm);
  assert.equal(publicView.facts[id].status,'Booked');assert.equal(publicView.facts[id].bookable,false);
  assert.doesNotMatch(JSON.stringify(publicView),/Confidential note|edited@example|Corrected guest|Competing guest|BKG-000/);
  assert.ok((await f.website.browse('grove')).facts[river.id].bookable);
  const own=await decide(registered.reference);
  assert.equal((await api.review(s.admin,own.data.booking)).approval!.history[0].received,true);
  await change(own);
  assert.equal((await f.website.browse('grove')).facts[river.id].status,'Booked');
  const rows=(await owner.query(`SELECT customer_id,identity->>'name' AS name FROM rt_confirmed_bookings
    JOIN rt_booking_approvals USING(reference) JOIN rt_booking_submissions USING(reference,revision) ORDER BY reference`)).rows;
  assert.equal(rows[0].customer_id,null);assert.equal(rows[0].name,winner===win?'Corrected guest':'Competing guest');
  assert.ok(rows[1].customer_id);assert.equal(rows[1].name,'Registered buyer');
  assert.deepEqual((await f.state()).purchases,before.purchases);
  await owner.query('UPDATE rt_website_settings SET customer_login_enabled=true');
  const personal=await f.requests.detail(s.customer,registered.reference);
  assert.equal(personal.summary.bookingConfirmed,true);
  assert.equal(personal.plotFacts?.availability,'Booked');
  assert.doesNotMatch(JSON.stringify(personal),/Confidential note|edited@example|Registered buyer|BKG-000/);
  await assert.rejects(f.requests.detail(s.other,registered.reference));
  assert.equal((await api.review(s.admin,winner.data.booking)).approval!.nearby?.find(p=>p.selected)?.id,id);
  assert.deepEqual((await queue()).counts,{'Pending Admin Approval':0,Approved:2,Rejected:2,'Returned for Correction':0});
  assert.equal((await f.sales.activity(s.sales,a)).items.filter(i=>i.booking).length,4);
 }finally{await f.close();}
});

test('the migration runner installs and rechecks v23 through v26 on a disposable local database',async()=>{
 const owner=new URL(process.env.MIGRATION_DATABASE_URL!),app=new URL(process.env.DATABASE_URL!);
 for(const url of [owner,app])assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
 const name='radiant_integration_test_'+randomUUID().replaceAll('-','');
 const manager=new Pool({connectionString:owner.toString()});
 owner.pathname=app.pathname='/'+name;
 const run=()=>promisify(execFile)(process.execPath,['server/migrate.ts'],{
  env:{...process.env,MIGRATION_DATABASE_URL:owner.toString(),DATABASE_URL:app.toString()}});
 try{
  await manager.query('CREATE DATABASE "'+name+'"');
  const db=new Pool({connectionString:owner.toString()});
  try{
   await run();
   const versions=await db.query('SELECT version,checksum,applied_at FROM rt_schema ORDER BY version');
   assert.ok(versions.rows.some(r=>r.version===23));
   assert.ok(versions.rows.some(r=>r.version===24));
   assert.ok(versions.rows.some(r=>r.version===25));
   assert.ok(versions.rows.some(r=>r.version===26));
   await run();
   assert.deepEqual((await db.query('SELECT version,checksum,applied_at FROM rt_schema ORDER BY version')).rows,versions.rows);
   for(const table of ['rt_inventory_actions','rt_booking_approvals','rt_booking_submissions','rt_booking_files','rt_booking_decisions','rt_confirmed_bookings']){
    const privileges=(await db.query("SELECT privilege_type FROM information_schema.role_table_grants WHERE grantee='radiant_app' AND table_name=$1 ORDER BY privilege_type",[table])).rows;
    assert.deepEqual(privileges.map(p=>p.privilege_type),['INSERT','SELECT']);
   }
  }finally{
   await db.end();
   assert.match(name,/^radiant_integration_test_[0-9a-f]{32}$/);
   await manager.query('DROP DATABASE "'+name+'"');
  }
 }finally{await manager.end();}
});

test('queue pagination, counts and order use current revisions across multiple enquiries',async()=>{
 const f=await palmFixture();
 try{
  const api=new BookingApprovalService(f.sales),{sessions,csrf}=f;
  await f.owner.query('UPDATE rt_website_settings SET customer_login_enabled=false');
  const ventureId=f.plot.ventureId,plotId=f.plot.id,refs:string[]=[];
  for(let n=0;n<11;n++){
   const identity={name:'Queue buyer '+n,mobile:'+9100000000'+(20+n),email:''};
   const {reference}=await f.booking.submitGuest({operationId:randomUUID(),ventureId,plotId,...identity,
    contextToken:(await f.booking.guestContext(ventureId,plotId)).contextToken,funding:'own',language:'en',sourceRoute:'/',callingCode:'+91'},randomUUID());
   const d=await f.sales.detail(sessions.sales,reference);
   const result=await api.change(sessions.sales,csrf.sales,{reference,action:'submit',operationId:randomUUID(),language:'en',
    data:{identity:{name:identity.name},booking:null,revision:0,expectedRevision:d.revision,received:true,remarks:'',plotRevision:d.approval!.plotRevision}});
   refs.push(result.booking);
  }
  const page=(page:number)=>api.queue(sessions.admin,csrf.admin,{page,venture:ventureId,search:'queue buyer'});
  const first=await page(1),last=await page(2);
  assert.equal(first.counts['Pending Admin Approval'],11);
  assert.equal(first.pages,2);assert.equal(first.items.length,10);assert.equal(last.items.length,1);
  assert.deepEqual([...first.items,...last.items].map(r=>r.reference),refs);
 }finally{await f.close();}
});
