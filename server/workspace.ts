import type { PoolClient } from 'pg';
import type { DatabaseService } from './service.ts';
import { canonical, exact, fail, text, uuid } from './security.ts';
import { JourneyService } from './journey.ts';
import { WORKSPACE_MODULES } from '../src/domain/workspaceModules.ts';
import { DemoStore } from '../src/persistence/demoStorage.ts';
import { salesMutation } from '../src/services/mockSalesService.ts';
import { saveWorkspaceEntity } from '../src/services/mockWorkspaceService.ts';
import { saveMarketing } from '../src/services/mockMarketingService.ts';
import { financeMutation } from '../src/services/mockFinanceService.ts';
import { documentMutation } from '../src/services/mockDocumentService.ts';
import { registrationMutation } from '../src/services/mockRegistrationService.ts';
import { supportMutation } from '../src/services/mockSupportService.ts';
import { mutateBank } from '../src/services/mockBankService.ts';
import { saveAdministration, AdministrationSession } from '../src/services/mockAdministrationService.ts';
import { applyWebsite } from '../src/domain/websiteMutations.ts';
import type { DemoState, ProfileId } from '../src/domain/types.ts';

const operations={inventory:['workspace'],marketing:['campaigns'],sales:['sales'],finance:['finance'],documents:['documents'],registration:['registration'],support:['support'],bank:['sales','bank-loans'],administration:['administration'],website:['website-content']} as const;
type Operation=keyof typeof operations;
export class WorkspaceService {
  service:DatabaseService;
  constructor(service:DatabaseService){this.service=service;}
  module(id:unknown){const m=WORKSPACE_MODULES.find(m=>m.id===id);if(!m)fail(404,'Workspace not found.');return m!;}
  async bind(db:PoolClient,session:string,module:unknown,csrf?:string){
    const actor=await this.service.actor(db,session,csrf);this.service.admin(actor);
    const m=this.module(module),s=await new JourneyService(this.service).state(db);
    // This is an execution capability projection, never a login or demo identity switch.
    // Immutable account ID/name and all SQL audit records retain the authenticated owner.
    s.staffAccess!.staff=s.staffAccess!.staff.filter(p=>p.id!==actor.id);
    s.staffAccess!.staff.push({id:actor.id,name:actor.name,role:m.role,active:true,revision:0,accessRevision:actor.access_revision});
    s.workspace.context={mode:m.mode,staffId:actor.id,accessRevision:actor.access_revision,epoch:WORKSPACE_MODULES.indexOf(m)+1};
    s.profileId='aarav'; // Unused by staff actions; customer actions are not exposed here.
    const customers=(await db.query('SELECT id,name,email,mobile FROM rt_customers')).rows;
    for(const c of customers){const id=('customer-'+c.id) as ProfileId;s.profiles=s.profiles.filter(p=>p.id!==id);s.profiles.push({id,name:c.name,email:c.email,mobile:c.mobile});}
    return {actor,module:m,state:s};
  }
  async read(session:string,module:unknown){return this.service.transaction(async db=>{const b=await this.bind(db,session,module);return b.state;});}
  async change(session:string,csrf:string,input:unknown){
    const b=exact(input,['operationId','module','action','request']),id=uuid(b.operationId),action=text(b.action,'Action',30) as Operation;
    if(!Object.hasOwn(operations,action)||!(operations[action] as readonly unknown[]).includes(b.module))fail(403,'This operation is not permitted in this workspace.');
    const fingerprint=this.service.secrets.lookup(canonical(b));
    return this.service.transaction(async db=>{
      await db.query('SELECT pg_advisory_xact_lock(735104316)');
      const bound=await this.bind(db,session,b.module,csrf),a=bound.actor;
      const prior=(await db.query('SELECT actor_id,fingerprint,result FROM rt_operations WHERE id=$1',[id])).rows[0];
      if(prior){if(prior.actor_id!==a.id||prior.fingerprint!==fingerprint)fail(409,'The request identity was already used.');return {result:prior.result,state:bound.state};}
      if(!b.request||typeof b.request!=='object'||Array.isArray(b.request))fail(400,'A workspace request is required.');
      const request=b.request as Record<string,unknown>,intent=(action==='bank'?request.intent:request) as Record<string,unknown>;
      if(!intent||intent.actorId!==a.id)fail(403,'The action must retain the signed-in administrator.');
      if(intent.generation!==bound.state.generation)fail(409,'The dataset changed. Reload before saving.');
      if(action==='administration'&&request.targetId===a.id)fail(403,'The authenticated account is managed through account provisioning, not the simulation staff registry.');
      if(action==='sales'&&request.action==='create'){
        const customer=(request.fields as Record<string,unknown>)?.customerId;
        if(typeof customer!=='string'||!customer.startsWith('customer-')||!(await db.query('SELECT 1 FROM rt_customers WHERE id::text=$1',[customer.slice(9)])).rowCount)fail(400,'Select an existing authorised customer. Prepared demo customers are unavailable here.');
      }
      let raw=JSON.stringify(bound.state);const store=new DemoStore({getItem:()=>raw,setItem:(_key,value)=>{raw=value;}});
      const o={signal:new AbortController().signal,delay:async()=>{}};let result:unknown;
      switch(action){
        case 'inventory':result=await saveWorkspaceEntity(store,request as unknown as Parameters<typeof saveWorkspaceEntity>[1],o);break;
        case 'marketing':result=await saveMarketing(store,request as unknown as Parameters<typeof saveMarketing>[1],o);break;
        case 'sales':result=await salesMutation(store,request as unknown as Parameters<typeof salesMutation>[1],o);break;
        case 'finance':result=await financeMutation(store,request as unknown as Parameters<typeof financeMutation>[1],o);break;
        case 'documents':result=await documentMutation(store,request as unknown as Parameters<typeof documentMutation>[1],o);break;
        case 'registration':result=await registrationMutation(store,request as unknown as Parameters<typeof registrationMutation>[1],o);break;
        case 'support':result=await supportMutation(store,request as unknown as Parameters<typeof supportMutation>[1],o);break;
        case 'bank':result=await mutateBank(store,request as unknown as Parameters<typeof mutateBank>[1],o);break;
        case 'administration':{const session=new AdministrationSession(store,request.action==='settings'?'settings':'staff:'+request.targetId);try{result=await saveAdministration(store,request as unknown as Parameters<typeof saveAdministration>[1],{...o,session});}finally{session.close();}break;}
        case 'website':{const out=applyWebsite(store.getSnapshot().data,request as unknown as Parameters<typeof applyWebsite>[1],new Date().toISOString());store.update(()=>out.state);result=out.result;break;}
      }
      const state=store.getSnapshot().data;
      // A complete database transaction resolves this invocation. Keep its immutable
      // outcome for lost-response recovery, but no unresolved browser recovery handle.
      const key=intent.operationId??intent.requestId;
      if(action==='administration')state.administration!.recovery=state.administration!.recovery.filter(r=>r.operationId!==key);
      if(action==='support')state.support!.recovery=state.support!.recovery.filter(r=>r.operationId!==key);
      if(action==='registration')state.registration!.recovery=state.registration!.recovery.filter(r=>r.requestId!==key);
      if(action==='bank')state.bankLoans!.recovery=state.bankLoans!.recovery.filter(r=>r.requestId!==key);
      await db.query('INSERT INTO rt_demo_journey(id,state) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET state=EXCLUDED.state,revision=rt_demo_journey.revision+1',[JSON.stringify(state)]);
      await db.query('INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,$3,$4,$5)',[id,a.id,'workspace:'+action,fingerprint,JSON.stringify(result)]);
      await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[a.id,'workspace:'+action,id]);
      return {result,state:state as DemoState};
    });
  }
}
