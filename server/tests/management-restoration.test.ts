import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {palmFixture} from './palm-fixture.ts';
import {WorkspaceService} from '../workspace.ts';
import {ApiError} from '../security.ts';
import type {ManagementSnapshot} from '../../src/domain/managementTypes.ts';
import {defaultManagementQuery} from '../../src/domain/managementDefinitions.ts';
import {managementRequests,managementOverview} from '../../src/domain/managementReports.ts';

test('protected dashboard captures actual guest requests with login OFF; scoped details/export and ordered refresh retain actor and immutable data',async()=>{
 const f=await palmFixture();try{
  await f.owner.query('UPDATE rt_website_settings SET customer_login_enabled=false');
  const context=await f.booking.guestContext('palm-springs',f.plot.id);
  const receipt=await f.booking.submitGuest({operationId:randomUUID(),ventureId:'palm-springs',plotId:f.plot.id,contextToken:context.contextToken,funding:'own',language:'en',sourceRoute:'/',name:'Synthetic Test Guest',mobile:'+910000000010',callingCode:'+91',email:''},'management-test');
  const before=await f.state(),work=new WorkspaceService(f.service),entry=randomUUID();
  const base=await f.start();
  const shell=await fetch(base+'/api/workspace?module=management',{headers:{Cookie:'radiant_local_session='+f.sessions.management}});assert.equal(shell.status,200);assert.equal((await shell.json()).workspace.context.mode,'management');
  const httpRead=(role:string,action:string,args:object)=>fetch(base+'/api/workspace/read',{method:'POST',headers:{Origin:'http://127.0.0.1','Content-Type':'application/json',Cookie:'radiant_local_session='+f.sessions[role],'X-CSRF-Token':f.csrf[role]},body:JSON.stringify({module:'management',action,args})});
  const httpCapture=await httpRead('management','management-capture',{entry:randomUUID(),explicit:false,sequence:1});assert.equal(httpCapture.status,200);const protectedSnapshot=(await httpCapture.json()).value;assert.ok(protectedSnapshot.reports.inventory.length);
  for(const role of ['sales','marketing','inventory'])assert.equal((await httpRead(role,'management-capture',{entry:randomUUID(),explicit:false})).status,403);
  const capture=(role:string,sequence:number,activeEntry=entry)=>work.readOnly(f.sessions[role],{module:'management',action:'management-capture',args:{entry:activeEntry,explicit:false,sequence}}) as Promise<{ok:boolean;value:ManagementSnapshot}>;
  const snap=(await capture('management',2)).value;
  assert.equal(snap.source,'server');assert.equal(managementRequests(snap,'palm-springs').bookings,1);assert.equal(managementOverview(snap,'palm-springs').purchases,0);
  const q={...defaultManagementQuery(snap.istDate),venture:'palm-springs',report:'enquiries' as const,predicate:'booking-request'};
  const row=snap.reports.enquiries.find(r=>r.cells.reference===receipt.reference)!;assert.equal(row.issue,'');
  const read=(role:string,action:string,args:object)=>work.readOnly(f.sessions[role],{module:'management',action,args:{entry,snapshotId:snap.id,query:q,...args}});
  assert.equal((await read('management','management-detail',{id:row.key}) as {key:string}).key,row.key);
  const csv=await read('management','management-export',{}) as {text:string};assert.match(csv.text,/Palm Springs/);assert.match(csv.text,/Current requests · bookings","1/);assert.doesNotMatch(csv.text,/0000000010/);
  assert.equal((await capture('management',1)).ok,false);await read('management','management-validate',{});
  for(const role of ['sales','marketing','finance','inventory','customer'])for(const action of ['management-capture','management-detail','management-export'])await assert.rejects(work.readOnly(f.sessions[role],{module:'management',action,args:{entry,explicit:false,snapshotId:snap.id,query:q,id:row.key}}),e=>e instanceof ApiError&&[403,409].includes(e.status));
  await assert.rejects(read('admin','management-export',{}),e=>e instanceof ApiError&&e.status===403);
  await assert.rejects(read('management','management-detail',{id:row.key,query:{...q,venture:'grove'}}));
  const admin=(await capture('admin',1,randomUUID())).value;assert.equal((await f.service.me(f.sessions.admin)).role,'admin');assert.equal(admin.reports.enquiries.length,snap.reports.enquiries.length);
  await capture('management',3);await read('management','management-validate',{}); // A cancelled refresh retains its previously displayed immutable snapshot.
  assert.deepEqual(await f.state(),before);
  await f.owner.query('UPDATE rt_accounts SET permission_overrides=$1 WHERE login=$2',[JSON.stringify({'management:export':'deny'}),'ps02-management']);
  f.sessions.management=await f.service.signIn({login:'ps02-management',password:f.password},'management-export-denied');
  assert.equal((await capture('management',4)).ok,true);
  for(const action of ['management-export','management-validate'])await assert.rejects(read('management',action,{}),e=>e instanceof ApiError&&e.status===403);
 }finally{await f.close();}
});
