/** Synthetic records for PS-02 tests only; never imported into the development catalogue. */
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Pool} from 'pg';
import {DatabaseService} from '../service.ts';
import {JourneyService} from '../journey.ts';
import {WebsiteViewService} from '../website-views.ts';
import {VentureContentService} from '../venture-content.ts';
import {BookingRequestService} from '../booking-requests.ts';
import {RequestWorkspaceService} from '../request-workspace.ts';
import {SalesWorkspaceService} from '../sales-workspace.ts';
import {SiteVisitService} from '../site-visits.ts';
import {RequestIntegrationService} from '../request-integrations.ts';
import {OutboundWorker} from '../outbound-worker.ts';
import {LocalOutboundFixture} from './outbound-fixture.ts';
import {grantRuntime} from '../permissions.ts';
import {passwordHash,protection} from '../security.ts';
import {FixtureVerification,registeredCustomer} from './verification-fixture.ts';
import {application} from '../http.ts';
import type {DemoState,Plot} from '../../src/domain/types.ts';
import {readState} from '../../src/persistence/demoStorage.ts';
export async function palmFixture(review=false,includeHierarchy=true){
 const name='radiant_integration_'+(review?'review':'test')+'_'+randomBytes(8).toString('hex');
 assert.match(name,/^radiant_integration_(test|review)_[a-f0-9]{16}$/);
 const manager=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL}),ownerURL=new URL(process.env.MIGRATION_DATABASE_URL!),runtimeURL=new URL(process.env.DATABASE_URL!);ownerURL.pathname=runtimeURL.pathname='/'+name;
 await manager.query('CREATE DATABASE "'+name+'"');
 const owner=new Pool({connectionString:ownerURL.toString()}),runtime=new Pool({connectionString:runtimeURL.toString()});
 try {
 for(const file of ['schema.sql','phase2.sql','customer-verification.sql','site-visits.sql','simplified-signup.sql','account-access.sql','admin-users.sql','gallery-capacity.sql','public-translations.sql','account-contacts.sql','bot-protection.sql','request-workspace.sql','sales-workspace.sql','sales-documents.sql','booking-approvals.sql','inventory-changes.sql','inventory-approvals.sql','sales-responses.sql','request-integrations.sql','venture-content.sql','whatsapp.sql','whatsapp-routing.sql'])await owner.query(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
 for(const file of ['website-appearance.sql','portfolio-metadata.sql','customer-access.sql'])await owner.query(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
 if(includeHierarchy)await owner.query(readFileSync(new URL('../sales-hierarchy.sql',import.meta.url),'utf8'));
 // These legacy integration scenarios explicitly exercise authenticated customer journeys.
 await owner.query('UPDATE rt_website_settings SET customer_login_enabled=true');
 const db=await owner.connect();try{await grantRuntime(db);}finally{db.release();}
 const sms=new LocalOutboundFixture('sms'),bank=new LocalOutboundFixture('bank');sms.configured=bank.configured=false;
 const service=new DatabaseService(runtime,protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex')),new FixtureVerification(),{sms,bank});
 const journey=new JourneyService(service),website=new WebsiteViewService(service),content=new VentureContentService(service),booking=new BookingRequestService(service),requests=new RequestWorkspaceService(service),sales=new SalesWorkspaceService(service),visits=new SiteVisitService(service),integrations=new RequestIntegrationService(service),worker=new OutboundWorker(service);
 const password=review?process.env.DEMO_INITIAL_PASSWORD+'-PS02-fixture':randomBytes(24).toString('base64url');assert.ok(password);
 const sessions:Record<string,string>={},csrf:Record<string,string>={};
 for(const role of ['sales','admin','marketing','management','finance','inventory','documentation']){await owner.query('INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,$2,$3,$4,$5)',[randomUUID(),'ps02-'+role,await passwordHash(password),role,'Isolated '+role]);sessions[role]=await service.signIn({login:'ps02-'+role,password},role);csrf[role]=(await service.me(sessions[role])).csrf;}
 for(const [key,mail,mobile,identity] of [['customer','ps02-owner@example.test','+91 00000 00000','200000000046'],['other','ps02-other@example.test','+91 00000 00001','300000000050']]){sessions[key]=await registeredCustomer(service,{customer:{name:key==='customer'?'Isolated Palm Customer':'Isolated Other Customer',email:mail,mobile,aadhaar:identity,pan:''},password,acknowledge:true},key);csrf[key]=(await service.me(sessions[key])).csrf;}
 const state=()=>service.transaction(async db=>readState(JSON.stringify(await journey.state(db))));
 const replace=async(s:DemoState)=>{readState(JSON.stringify(s));await owner.query('INSERT INTO rt_demo_journey(id,state) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET state=EXCLUDED.state',[JSON.stringify(s)]);};
 const s=await state();s.catalog.ventures.push({id:'palm-springs',name:'Palm Springs',location:'Bhogapuram',region:'Andhra Pradesh',kind:'real',inventoryMode:'reference-only',layoutImage:'/assets/palm-springs-layout.png',prefix:'PS',rate:0,held:[],booked:[],sold:[],restricted:[]});
 // These explicitly synthetic dimensions/statuses are not facts about a printed brochure parcel.
 const plot:Plot={id:'PS-TEST-17',number:'TEST-17',ventureId:'palm-springs',area:200,dimensions:'30 × 60',facing:'North',road:40,rate:987654,premium:12345,initialStatus:'Available',revision:1};
 s.catalog.plots.push(plot,{...plot,id:'PS-TEST-18',number:'TEST-18',initialStatus:'Restricted'},{...plot,id:'PS-TEST-19',number:'TEST-19',sourceMissing:true});await replace(s);
 const scope={familyId:'venture:palm-springs',kind:'venture',ventureId:'palm-springs'},draft=await content.authoring(sessions.admin,'palm-springs'),operationId=randomUUID(),input=JSON.parse(readFileSync(new URL('../content/palm-springs/content.json',import.meta.url),'utf8'));
 const saved=await content.change(sessions.admin,csrf.admin,{operationId,request:{operationId,generation:draft.generation,actorId:draft.actorId,contextEpoch:draft.contextEpoch,action:'save',scope,expected:draft.authoring.basis,input}});assert.ok(saved.result.ok);
 const preview=await content.authoring(sessions.admin,'palm-springs'),publishId=randomUUID();assert.ok(preview.preview);
 assert.ok((await content.change(sessions.admin,csrf.admin,{operationId:publishId,request:{operationId:publishId,generation:preview.generation,actorId:preview.actorId,contextEpoch:preview.contextEpoch,action:'publish',scope,expected:preview.authoring.basis,review:preview.preview.review}})).result.ok);
 const server=application(service,review?'http://127.0.0.1:5192':'http://127.0.0.1',false,review?'dist':undefined);
 const start=async(port=0)=>{await new Promise<void>(resolve=>server.listen(port,'127.0.0.1',resolve));return 'http://127.0.0.1:'+(server.address() as {port:number}).port;};
 const close=async()=>{if(server.listening)await new Promise<void>(resolve=>server.close(()=>resolve()));await runtime.end();await owner.end();assert.match(name,/^radiant_integration_(test|review)_[a-f0-9]{16}$/);await manager.query('DROP DATABASE "'+name+'"');await manager.end();};
 return {name,owner,runtime,service,journey,website,content,booking,requests,sales,visits,integrations,worker,sms,bank,state,replace,sessions,csrf,plot,password,start,close};
 } catch(error){await runtime.end();await owner.end();await manager.query('DROP DATABASE "'+name+'"');await manager.end();throw error;}
}
