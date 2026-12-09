import { CampaignPromotionService } from '../campaign-promotion.ts';
import { before,after,test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes,randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import { DatabaseService } from '../service.ts';
import { SiteVisitService } from '../site-visits.ts';
import { WorkspaceService } from '../workspace.ts';
import { JourneyService } from '../journey.ts';
import { ApiError,passwordHash,protection } from '../security.ts';
import { grantRuntime } from '../permissions.ts';
import { readState } from '../../src/persistence/demoStorage.ts';
import { businessDate } from '../../src/domain/salesTime.ts';
import { FixtureVerification,registeredCustomer } from './verification-fixture.ts';
import { application } from '../http.ts';

const name='radiant_sitevisit_test_'+randomBytes(8).toString('hex');
const manager=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL});
const ownerURL=new URL(process.env.MIGRATION_DATABASE_URL!),runtimeURL=new URL(process.env.DATABASE_URL!);ownerURL.pathname=runtimeURL.pathname='/'+name;
const owner=new Pool({connectionString:ownerURL.toString()}),runtime=new Pool({connectionString:runtimeURL.toString()});
const secrets=protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex'));
const service=new DatabaseService(runtime,secrets,new FixtureVerification()),visits=new SiteVisitService(service),workspace=new WorkspaceService(service),journey=new JourneyService(service);
const password=randomBytes(24).toString('base64url');let sales='',admin='',customer='',marketing='',csrf='',base='';
const server=application(service,'http://site-visit.test',false);
const input=(extra={})=>({operationId:randomUUID(),name:'Isolated Visit Test',mobile:'+974 5555 0101',email:'',ventureId:null,...extra});
const denied=(p:Promise<unknown>,status:number)=>assert.rejects(p,e=>e instanceof ApiError&&e.status===status);
const state=()=>service.transaction(db=>journey.state(db));
const unrelated=(s:Awaited<ReturnType<typeof state>>)=>{const c=structuredClone(s);delete (c as Partial<typeof c>).sales;delete (c as Partial<typeof c>).revision;return c;};


before(async()=>{
  assert.match(name,/^radiant_sitevisit_test_[a-f0-9]{16}$/);await manager.query(`CREATE DATABASE "${name}"`);
  for(const file of ['schema.sql','phase2.sql','customer-verification.sql','site-visits.sql','simplified-signup.sql','account-access.sql','admin-users.sql'])await owner.query(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
  const db=await owner.connect();try{await grantRuntime(db);}finally{db.release();}
  for(const role of ['admin','sales','marketing'])await owner.query('INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,$2,$3,$4,$5)',[randomUUID(),role,await passwordHash(password),role,'Isolated Visit '+role]);
  sales=await service.signIn({login:'sales',password},'sales');admin=await service.signIn({login:'admin',password},'admin');marketing=await service.signIn({login:'marketing',password},'marketing');csrf=(await service.me(sales)).csrf;
  customer=await registeredCustomer(service,{customer:{name:'Isolated Visit Owner',email:'visit-owner@example.test',mobile:'+91 00000 00000',aadhaar:'200000000046',pan:''},password,acknowledge:true},'owner');
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+(server.address() as {port:number}).port;
});
after(async()=>{await new Promise<void>(resolve=>server.close(()=>resolve()));await runtime.end();await owner.end();assert.match(name,/^radiant_sitevisit_test_[a-f0-9]{16}$/);await manager.query(`DROP DATABASE "${name}"`);await manager.end();});
test('public options are side-effect free and expose current venture display fields only',async()=>{
  const before=await state(),options=await visits.options();assert.deepEqual(Object.keys(options).sort(),['today','ventures']);assert.equal(options.today,businessDate());assert.ok(options.ventures.some(v=>v.id==='grove'));assert.deepEqual(await state(),before);assert.equal((await owner.query('SELECT count(*) FROM rt_demo_journey')).rows[0].count,'0');
});
test('minimum guest request persists in canonical Sales with nullable identity/general venture and narrow receipt',async()=>{
  const before=await state(),accounts=(await owner.query('SELECT count(*) FROM rt_accounts')).rows[0].count;
  const request=input(),receipt=await visits.submit(request,'','minimum');assert.deepEqual(Object.keys(receipt),['reference']);assert.match(receipt.reference,/^ENQ-\d+$/);
  const s=await state(),e=s.sales.enquiries.find(e=>e.id===receipt.reference)!;
  assert.equal(e.customerId,null);assert.equal(e.ventureId,null);assert.equal(e.source.channel,'Website Site Visit');assert.equal(e.contact.email,'');assert.equal(e.contact.mobile,'+97455550101');assert.equal(e.progress,'New');assert.equal(e.siteVisitRequest?.queue,'Unassigned Sales');assert.equal(e.events.length,1);assert.equal(e.source.campaign,null);
  assert.deepEqual(unrelated(s),unrelated(before));assert.deepEqual(s.sales.visits,before.sales.visits);assert.deepEqual(s.sales.quotations,before.sales.quotations);assert.equal((await owner.query('SELECT count(*) FROM rt_accounts')).rows[0].count,accounts);assert.doesNotThrow(()=>readState(JSON.stringify(s)));
  assert.deepEqual(await visits.submit(request,'','minimum'),receipt);
});
test('preferences, multiline remarks and manual context persist; unsafe route queries are removed',async()=>{
  const preferredDate=businessDate(new Date(Date.now()+86400000*7).toISOString());
  const r=await visits.submit(input({ventureId:'grove',preferredDate,preferredTime:'Afternoon',remarks:'Isolated test requirements\nPlease discuss plot choices.',country:'Qatar',region:'Doha',device:'mobile',browser:'Test Browser',os:'Test OS',sessionReference:randomUUID(),sourceRoute:'/portal?token=SECRET',email:'TEST@EXAMPLE.TEST'}),'','context');
  const e=(await workspace.salesInbox(sales)).enquiries.find(e=>e.id===r.reference)!;
  assert.equal(e.ventureId,'grove');assert.equal(e.siteVisitRequest?.preferredDate,preferredDate);assert.equal(e.siteVisitRequest?.preferredTime,'Afternoon');assert.equal(e.siteVisitRequest?.locationSource,'manual');assert.equal(e.siteVisitRequest?.sourceRoute,'/portal');assert.equal(e.contact.email,'test@example.test');assert.match(e.messages[0].text,/\n/);const saved=await state();assert.doesNotThrow(()=>readState(JSON.stringify(saved)));
});
test('simultaneous and lost-response retries create exactly one enquiry; changed key content is rejected',async()=>{
  const request=input(),before=(await state()).sales.enquiries.length;
  const [a,b]=await Promise.all([visits.submit(request,'','race'),visits.submit(request,'','race')]);assert.deepEqual(a,b);assert.equal((await state()).sales.enquiries.length,before+1);
  await denied(visits.submit({...request,name:'Different'},'','race'),409);
  assert.equal((await state()).sales.enquiries.length,before+1);
  const genuine=await visits.submit({...request,operationId:randomUUID()},'','race');assert.notEqual(genuine.reference,a.reference);
});
test('fresh service/connection and a different Sales login read the same durable enquiry',async()=>{
  const receipt=await visits.submit(input(),'','restart');const pool=new Pool({connectionString:runtimeURL.toString()});
  try{const restarted=new DatabaseService(pool,secrets,new FixtureVerification()),freshSession=await restarted.signIn({login:'sales',password},'different-browser');const inbox=await new WorkspaceService(restarted).salesInbox(freshSession);assert.ok(inbox.enquiries.some(e=>e.id===receipt.reference));assert.equal('purchases' in inbox,false);assert.equal('documents' in inbox,false);assert.equal('profiles' in inbox,false);assert.equal('operations' in inbox,false);}finally{await pool.end();}
});
test('guest, customer and Marketing cannot read or mutate the Sales inbox; missing CSRF is denied',async()=>{
  for(const session of ['',customer,marketing])await denied(workspace.salesInbox(session),session?403:401);
  const inbox=await workspace.salesInbox(sales),e=inbox.enquiries[0];const id=randomUUID(),body={operationId:id,request:{requestId:'REQ-DEMO-'+id,generation:inbox.generation,actorId:inbox.actorId,contextEpoch:inbox.contextEpoch,action:'follow-up',enquiryId:e.id,expectedRevision:e.revision,fields:{note:'Private follow-up',nextAction:'Call',followUpDate:''}}};
  await denied(workspace.salesChange(sales,'wrong',body),403);await denied(workspace.read(sales,'documents'),403);
  const saved=await workspace.salesChange(sales,csrf,body);assert.equal((saved.result as {ok:boolean}).ok,true);assert.deepEqual(Object.keys(saved),['result']);assert.deepEqual(await workspace.salesChange(sales,csrf,body),saved);
  const stored=await state();assert.doesNotThrow(()=>readState(JSON.stringify(stored)));assert.equal(stored.sales.enquiries.find(v=>v.id===e.id)!.notes.at(-1)?.text,'Private follow-up');
  assert.ok((await workspace.read(admin,'sales')).sales.enquiries.some(v=>v.id===e.id));
});
test('session customer association never guesses ownership from contact; no preferences create an appointment',async()=>{
  const receipt=await visits.submit(input({name:'Different Contact',email:'unverified@example.test',ventureId:'grove'}),customer,'association');
  const ownerId=(await service.me(customer)).customer.id,e=(await state()).sales.enquiries.find(e=>e.id===receipt.reference)!;
  assert.equal(e.customerId,'customer-'+ownerId);const own=await journey.account(customer);assert.ok(own.enquiries.some(e=>e.id===receipt.reference));assert.doesNotMatch(JSON.stringify(own.enquiries),/sessionReference|locationSource|queue|Private follow-up/);
  const guest=await visits.submit(input({email:'visit-owner@example.test'}),'','association');assert.equal((await state()).sales.enquiries.find(e=>e.id===guest.reference)?.customerId,null);assert.equal((await state()).sales.visits.length,0);
});
test('invalid/protected payloads, past dates and unknown campaigns create no records',async()=>{
  const before=await state();
  for(const extra of [{name:'  '},{email:'bad'},{mobile:'5555'},{ventureId:'missing'},{status:'Converted'},{customerId:'aarav'},{assignment:'sales-team'},{createdAt:'2020-01-01'},{preferredDate:'2020-01-01'},{preferredDate:'2027-02-30'},{preferredTime:'Evening'},{campaignId:'missing'},{remarks:'<script>test</script>'},{name:'A\u0000B'}])await denied(visits.submit(input(extra),'','invalid'),400);
  assert.deepEqual(await state(),before);
});
test('actual persistence failure rolls back enquiry and receipt; exact retry can then succeed',async()=>{
  const before=await state(),request=input();
  await owner.query("CREATE FUNCTION fail_visit_fixture() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated persistence failure'; END $$; CREATE TRIGGER fail_visit BEFORE INSERT ON rt_site_visit_requests FOR EACH ROW EXECUTE FUNCTION fail_visit_fixture()");
  try{await assert.rejects(visits.submit(request,'','failure'));assert.deepEqual(await state(),before);assert.equal((await owner.query('SELECT count(*) FROM rt_site_visit_requests WHERE id=$1',[request.operationId])).rows[0].count,'0');}finally{await owner.query('DROP TRIGGER fail_visit ON rt_site_visit_requests; DROP FUNCTION fail_visit_fixture()');}
  const receipt=await visits.submit(request,'','failure');assert.deepEqual(await visits.submit(request,'','failure'),receipt);
});
test('HTTP enforces origin/JSON boundaries, receipt-only POST and no guest enquiry reads',async()=>{
  const request=input();const post=(headers:Record<string,string>,body=request)=>fetch(base+'/api/site-visits',{method:'POST',headers,body:JSON.stringify(body)});
  assert.equal((await post({'Content-Type':'application/json',Origin:'https://untrusted.test'})).status,403);
  assert.equal((await post({'Content-Type':'text/plain',Origin:'http://site-visit.test'})).status,415);
  assert.equal((await fetch(base+'/api/site-visits')).status,404);assert.equal((await fetch(base+'/api/sales/enquiries')).status,401);
  const out=await post({'Content-Type':'application/json',Origin:'http://site-visit.test'});assert.equal(out.status,200);assert.deepEqual(Object.keys(await out.json()),['reference']);
});

// Enhancement 02: the same isolated database, canonical campaigns and visit workflow.
test('public campaign endpoint is a safe read; arbitrary preview/redirect fields and public mutation fail',async()=>{
  const before=await state(),promotion=new CampaignPromotionService(service);
  const data=await promotion.read();assert.ok(data.promotion);assert.equal(data.promotion.discount.basisPoints,200);
  assert.doesNotMatch(JSON.stringify(data),/targetPlotIds|privateHistory|password|customerId|staffAccess/);
  assert.deepEqual(await state(),before);
  const response=await fetch(base+'/api/campaign-promotion');assert.equal(response.status,200);assert.deepEqual(await response.json(),data);
  assert.equal((await fetch(base+'/api/campaign-promotion?preview=true')).status,400);
  assert.equal((await fetch(base+'/api/campaign-promotion?id=missing')).status,200);
  assert.equal((await fetch(base+'/api/campaign-promotion',{method:'POST',headers:{Origin:'http://site-visit.test','Content-Type':'application/json'},body:'{}'})).status,404);
  await workspace.read(marketing,'campaigns'); // Current Marketing role owns campaigns and gallery.
});
test('shared browse snapshot and selected-plot visit remain public-safe, exact-parent checked and persistent',async()=>{
  const original=await state(),v=await journey.venture('grove'),plot=v.plots.find(p=>v.facts[p.id].bookable)!;
  const http=await fetch(base+'/api/ventures/grove');assert.equal(http.status,200);
  const publicData=await http.json() as typeof v;assert.deepEqual(publicData.facts,v.facts);
  assert.doesNotMatch(JSON.stringify(publicData),/"customer"|"documentNo"|"registrationDate"|"profiles"|"notes"|"purchases"|aadhaar/);
  assert.deepEqual(await state(),original);
  for(const extra of [{ventureId:'meadows',plotId:plot.id},{ventureId:null,plotId:plot.id},{ventureId:'grove',plotId:v.plots.find(p=>p.sourceMissing)!.id},{ventureId:'grove',plotId:'missing'}])await denied(visits.submit(input(extra),'','invalid-selected-plot'),400);
  const body=input({ventureId:'grove',plotId:plot.id,sourceRoute:'/#explore?plot='+plot.id});
  const [a,b]=await Promise.all([visits.submit(body,'','selected-plot'),visits.submit(body,'','selected-plot')]);assert.deepEqual(a,b);
  const reloaded=readState(JSON.stringify(await state())),e=reloaded.sales.enquiries.find(e=>e.id===a.reference)!;
  assert.equal(e.plotId,plot.id);assert.equal(e.ventureId,'grove');assert.equal(e.source.campaign,null);assert.equal(e.siteVisitRequest?.type,'Site Visit');
  assert.equal((await workspace.salesInbox(sales)).enquiries.find(e=>e.id===a.reference)?.plotId,plot.id);
  assert.deepEqual(unrelated(reloaded),unrelated(original));assert.deepEqual(reloaded.sales.visits,original.sales.visits);
});

test('normal authenticated campaign edit persists creative copy; shared visit attribution is atomic and historical replay survives pause',async()=>{
  const original=await state(),originalVisits=original.sales.visits.length,originalPurchases=original.purchases.length;
  const promotions=new CampaignPromotionService(service),id=(await promotions.read()).promotion!.id,adminCsrf=(await service.me(admin)).csrf;
  const act=async(action:string,changes:Record<string,unknown>={})=>{
    const context=await workspace.read(admin,'campaigns'),campaign=context.catalog.marketing!.campaigns.find(c=>c.id===id)!;
    const operationId=randomUUID();const result=await workspace.change(admin,adminCsrf,{operationId,module:'campaigns',action:'marketing',request:{requestId:'REQ-'+operationId,campaignId:id,expectedRevision:campaign.revision,generation:context.generation,actorId:(await service.me(admin)).id,contextEpoch:context.workspace.context.epoch,action,changes}});
    assert.equal((result.result as {ok:boolean}).ok,true,JSON.stringify(result.result));
  };
  try{
    await act('pause');await act('save',{presentation:{eyebrow:'ISOLATED REVIEW',headline:'A place to begin',details:'Fictional review of selected plots.',priority:9}});await act('resume');
    const publicData=await promotions.read(id);assert.equal(publicData.promotion?.headline,'A place to begin');
    const inputValue=input({ventureId:'grove',campaignId:id,sourceRoute:'/#home'});
    const [a,b]=await Promise.all([visits.submit(inputValue,'','campaign-visit'),visits.submit(inputValue,'','campaign-visit')]);assert.deepEqual(a,b);
    const visible=(await workspace.salesInbox(sales)).enquiries.find(e=>e.id===a.reference)!;
    assert.equal(visible.source.campaign?.id,id);assert.equal(visible.source.campaign?.revision,publicData.promotion?.revision);assert.equal(visible.source.channel,'Website Site Visit');assert.equal(visible.siteVisitRequest?.sourceRoute,'/#home');
    await act('pause');assert.equal((await promotions.read(id)).promotion,null);assert.deepEqual(await visits.submit(inputValue,'','campaign-visit'),a);
    const before=await state();await denied(visits.submit(input({ventureId:'grove',campaignId:id}),'','stale-campaign'),409);assert.deepEqual(await state(),before);
    assert.equal(before.sales.visits.length,originalVisits);assert.equal(before.purchases.length,originalPurchases);assert.deepEqual(before.catalog.plots,original.catalog.plots);
  }finally{await owner.query('UPDATE rt_demo_journey SET state=$1 WHERE id=1',[JSON.stringify(original)]);}
});

