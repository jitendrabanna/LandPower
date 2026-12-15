import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {appearanceFixture} from './appearance-fixture.ts';
import {WebsiteAppearanceService} from '../website-appearance.ts';
import {application} from '../http.ts';
import {ApiError} from '../security.ts';
let f:Awaited<ReturnType<typeof appearanceFixture>>,appearance:WebsiteAppearanceService,server:ReturnType<typeof application>,base:string;
const deny=(request:Promise<unknown>,status:number)=>assert.rejects(request,e=>e instanceof ApiError&&e.status===status);
const request=async(enabled:boolean)=>({operationId:randomUUID(),homeHeroAnimationEnabled:enabled,expectedRevision:(await appearance.read()).revision});
const save=(body:unknown)=>appearance.change(f.token,f.session.csrf,body);
before(async()=>{f=await appearanceFixture();appearance=new WebsiteAppearanceService(f.service);server=application(f.service,'http://127.0.0.1',false);await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+(server.address() as {port:number}).port;});
after(async()=>{if(server)await new Promise<void>(r=>server.close(()=>r()));if(f)await f.close();});

test('migration defaults On once; Off survives repeated real migrations, new service and new session without changing business data',async()=>{
  assert.deepEqual(await appearance.read(),{homeHeroAnimationEnabled:true,revision:0});
  const before=(await f.owner.query('SELECT state FROM rt_demo_journey WHERE id=1')).rows[0];
  const off=await save(await request(false));f.migrate();f.migrate();
  assert.deepEqual(await new WebsiteAppearanceService(f.service).read(),off);
  const fresh=await f.service.signIn({login:'AdminLP',password:f.password,entry:'employee'},'new-session');
  assert.deepEqual(await appearance.adminRead(fresh),off);
  assert.deepEqual((await f.owner.query('SELECT state FROM rt_demo_journey WHERE id=1')).rows[0],before);
  assert.equal((await f.owner.query('SELECT count(*)::int n FROM rt_website_settings')).rows[0].n,1);
});
test('public GET exposes only the confirmed boolean and revision; no private administration fields',async()=>{
  const response=await fetch(base+'/api/public/appearance');assert.equal(response.status,200);
  assert.deepEqual(Object.keys(await response.json()).sort(),['homeHeroAnimationEnabled','revision']);
  assert.match(response.headers.get('cache-control')??'',/no-store/);
});
test('guest, customer and every non-Admin staff role cannot read private settings or write',async()=>{
  await deny(appearance.adminRead(''),401);await deny(appearance.change('','',await request(true)),401);
  await f.owner.query('UPDATE rt_website_settings SET customer_login_enabled=true');
  for(const login of ['AaravLP','SalesLP','MarketingLP','InventoryLP','FinanceLP','DocsLP','SupportLP','ManagementLP']){
    const token=await f.service.signIn({login,password:f.password},login),session=await f.service.me(token);
    await deny(appearance.adminRead(token),403);await deny(appearance.change(token,session.csrf,await request(true)),403);
    const reply=await fetch(base+'/api/admin/appearance',{method:'POST',headers:{Origin:'http://127.0.0.1','Content-Type':'application/json',Cookie:'radiant_local_session='+token,'X-CSRF-Token':session.csrf},body:JSON.stringify(await request(true))});assert.equal(reply.status,403);
  }
});
test('direct HTTP rejects unauthenticated, forged CSRF, cross-origin, invalid booleans and extra fields',async()=>{
  const post=(body:unknown,token=f.token,csrf=f.session.csrf,origin='http://127.0.0.1')=>fetch(base+'/api/admin/appearance',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:'radiant_local_session='+token,'X-CSRF-Token':csrf},body:JSON.stringify(body)});
  assert.equal((await post(await request(true),'')).status,401);
  assert.equal((await post(await request(true),f.token,'invalid')).status,403);
  assert.equal((await post(await request(true),f.token,f.session.csrf,'https://other.example')).status,403);
  for(const value of ['false',1,0,null,[],{}])assert.equal((await post({...await request(true),homeHeroAnimationEnabled:value})).status,400);
  assert.equal((await post({...await request(true),role:'admin'})).status,400);
  assert.equal((await post(await request(true))).status,200);
});
test('duplicates serialize; exact replay cannot overwrite a later edit; stale/conflicting material requests fail',async()=>{
  const input=await request(false),results=await Promise.all([save(input),save(input)]);assert.deepEqual(results[0],results[1]);
  const on=await save(await request(true));assert.deepEqual(await save(input),results[0]);assert.deepEqual(await appearance.read(),on);
  await deny(save({...input,homeHeroAnimationEnabled:true}),409);await deny(save({...input,operationId:randomUUID()}),409);
  assert.equal((await f.owner.query('SELECT count(*)::int n FROM rt_operations WHERE id=$1',[input.operationId])).rows[0].n,1);
});
test('revocation and role reassignment reject old sessions, including replay, after restoration',async()=>{
  const input=await request(false);await save(input);
  await f.owner.query('UPDATE rt_accounts SET active=false,access_revision=access_revision+1 WHERE id=$1',[f.session.id]);await deny(save(input),401);
  await f.owner.query('UPDATE rt_accounts SET active=true,access_revision=access_revision+1 WHERE id=$1',[f.session.id]);await deny(save(input),401);
  f.token=await f.service.signIn({login:'AdminLP',password:f.password},'restored');f.session=await f.service.me(f.token);
  await f.owner.query("UPDATE rt_accounts SET role='sales',access_revision=access_revision+1 WHERE id=$1",[f.session.id]);await deny(save(input),401);
  const sales=await f.service.signIn({login:'AdminLP',password:f.password},'reassigned');await deny(appearance.change(sales,(await f.service.me(sales)).csrf,input),403);
  await f.owner.query("UPDATE rt_accounts SET role='admin',access_revision=access_revision+1 WHERE id=$1",[f.session.id]);
  f.token=await f.service.signIn({login:'AdminLP',password:f.password},'restored-admin');f.session=await f.service.me(f.token);
  assert.equal((await save(input)).homeHeroAnimationEnabled,false);
});
test('a failed durable write leaves both setting and operation unchanged; same original request can retry',async()=>{
  const before=await appearance.read(),input=await request(!before.homeHeroAnimationEnabled);
  await f.owner.query("CREATE FUNCTION reject_appearance() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated failure'; END $$; CREATE TRIGGER fail_appearance BEFORE UPDATE ON rt_website_settings FOR EACH ROW EXECUTE FUNCTION reject_appearance()");
  await assert.rejects(save(input));assert.deepEqual(await appearance.read(),before);
  assert.equal((await f.owner.query('SELECT count(*)::int n FROM rt_operations WHERE id=$1',[input.operationId])).rows[0].n,0);
  await f.owner.query('DROP TRIGGER fail_appearance ON rt_website_settings');assert.equal((await save(input)).homeHeroAnimationEnabled,!before.homeHeroAnimationEnabled);
});
test('missing upgraded setting stays unavailable and migration never silently repairs it',async()=>{
  await f.owner.query('DELETE FROM rt_website_settings');await deny(appearance.read(),503);f.migrate();await deny(appearance.read(),503);
  const result=await fetch(base+'/api/public/appearance');assert.equal(result.status,503);
});
