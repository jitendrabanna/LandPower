import {workspaceBusiness} from './whatsapp-workspace.ts';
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
import type { ProfileId } from '../src/domain/types.ts';
import { readState } from '../src/persistence/demoStorage.ts';
import { workspaceProjection } from './workspace-projection.ts';
import { DOMAIN_ROLES } from '../src/domain/accountAccess.ts';
import { bankDetail,bankList,bankSampleChoices,bankSamplePreview,bankSources } from '../src/domain/bankViews.ts';
import { sourceAccess,sourceAliases,referralAccess } from '../src/domain/bankAccess.ts';
import { bankOutcome } from '../src/domain/bank.ts';
import { bankState,bankActor } from '../src/domain/bankShared.ts';
import { buildManagementSnapshot } from '../src/domain/managementSnapshot.ts';
import { managementDetail,validateManagementQuery } from '../src/domain/managementReports.ts';
import { exportSnapshotCsv } from '../src/domain/managementCsv.ts';
import type { ManagementSnapshot,ReportQuery } from '../src/domain/managementTypes.ts';
import { randomUUID } from 'node:crypto';
import { hash } from './security.ts';
import type { ReferralOrigin,BankIntent } from '../src/domain/bankTypes.ts';

const operations={inventory:['workspace'],marketing:['campaigns'],sales:['sales'],finance:['finance'],documents:['documents'],registration:['registration'],support:['support'],bank:['sales','bank-loans'],administration:['administration'],website:['website-content']} as const;
type Operation=keyof typeof operations;
export class WorkspaceService {
  service:DatabaseService;
  snapshots=new Map<string,{owner:string;access:number;session:string;entry:string;generation:string;value:ManagementSnapshot}>();
  captureSequences=new Map<string,number>();
  constructor(service:DatabaseService){this.service=service;}
  module(id:unknown){const m=WORKSPACE_MODULES.find(m=>m.id===id);if(!m)fail(404,'Workspace not found.');return m!;}
  async bind(db:PoolClient,session:string,module:unknown,csrf?:string,scopedSales=false){
    const actor=await this.service.actor(db,session,csrf);this.service.moduleAccess(actor,module);void scopedSales;
    // The legacy workspace projects a Sales operator and an unmasked bulk inbox.
    // Department readers use only the scoped SalesWorkspaceService endpoints.
    if(module==='sales')this.service.staff(actor,csrf===undefined?'view':'change');
    const m=this.module(module),s=await new JourneyService(this.service).state(db);
    const persistedIdentity={profileId:s.profileId,context:structuredClone(s.workspace.context),staffIds:new Set(s.staffAccess!.staff.map(p=>p.id))};
    for(const a of (await db.query('SELECT id,name,role,active,access_revision,source_profile_id FROM rt_accounts WHERE role<>\'customer\'')).rows){
      const role=DOMAIN_ROLES[a.role as keyof typeof DOMAIN_ROLES];
      const target=s.staffAccess!.staff.find(p=>p.id===a.source_profile_id);
      if(target&&role){target.name=a.name;target.role=role;target.active=a.active;target.accessRevision=a.access_revision;}
    }
    // This is an execution capability projection, never a login or demo identity switch.
    // Immutable account ID/name and all SQL audit records retain the authenticated owner.
    s.staffAccess!.staff=s.staffAccess!.staff.filter(p=>p.id!==actor.id);
    const salesBank=actor.role==='sales'&&module==='bank-loans';
    s.staffAccess!.staff.push({id:actor.id,name:actor.name,role:salesBank?'sales-editor':m.role,active:true,revision:0,accessRevision:actor.access_revision});
    s.workspace.context={mode:salesBank?'sales':m.mode,staffId:actor.id,accessRevision:actor.access_revision,epoch:WORKSPACE_MODULES.indexOf(m)+1};
    s.profileId='aarav'; // Unused by staff actions; customer actions are not exposed here.
    const customers=(await db.query('SELECT id,name,email,mobile,source_profile_id FROM rt_current_customer_contacts')).rows;
    for(const c of customers){const id=(c.source_profile_id??'customer-'+c.id) as ProfileId;s.profiles=s.profiles.filter(p=>p.id!==id);s.profiles.push({id,name:c.name,email:c.email,mobile:c.mobile});}
    return {actor,module:m,state:s,persistedIdentity};
  }
  async read(session:string,module:unknown){return this.service.transaction(async db=>{const b=await this.bind(db,session,module);return workspaceProjection(b.state,b.actor,b.module.id);});}
  async scenario(session:string,csrf:string,input:unknown){
    const b=exact(input,['key','value']);
    const paths:Record<string,string[]>={booking:['nextPayment'],inventory:['workspace','nextSave'],marketing:['workspace','nextMarketing'],sales:['sales','nextAction'],finance:['finance','nextAction'],documents:['documents','nextAction'],collections:['collections','nextPayment'],bank:['bankLoans','nextRequest'],registration:['registration','nextAction'],support:['support','nextAction'],management:['management','nextRefresh'],website:['websiteContent','nextAction'],administration:['administration','nextAction']};
    if(!Object.hasOwn(paths,String(b.key))||!['success','failure'].includes(String(b.value)))fail(400,'Choose a supported simulation control.');
    return this.service.transaction(async db=>{
      await db.query('SELECT pg_advisory_xact_lock(735104316)');this.service.admin(await this.service.actor(db,session,csrf));
      const s=await new JourneyService(this.service).state(db),path=paths[String(b.key)];let target=s as unknown as Record<string,unknown>;for(const k of path.slice(0,-1)){if(!target[k]||typeof target[k]!=='object')fail(503,'This control is unavailable.');target=target[k] as Record<string,unknown>;}
      target[path.at(-1)!]=b.value;
      await db.query('INSERT INTO rt_demo_journey(id,state) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET state=EXCLUDED.state,revision=rt_demo_journey.revision+1',[JSON.stringify(s)]);return {key:b.key,value:b.value};
    });
  }
  async readOnly(session:string,input:unknown){
    const b=exact(input,['module','action','args']),args=exact(b.args??{},['id','origin','response','versionId','key','intent','entry','explicit','snapshotId','query','stale','sequence']);
    return this.service.transaction(async db=>{
      if(b.action==='management-capture'&&args.explicit)await db.query('SELECT pg_advisory_xact_lock(735104316)');
      const bound=await this.bind(db,session,b.module),s=bound.state,a=bound.actor;
      if(b.action==='management-export'||b.action==='management-validate')this.service.moduleAccess(a,'management','export');
      if(String(b.action).startsWith('bank-')){
        if(!['bank-loans','sales'].includes(bound.module.id))fail(403,'Bank context is unavailable in this workspace.');
        switch(b.action){
          case 'bank-list':return bankList(s);
          case 'bank-sources':return bankSources(s);
          case 'bank-source-referrals':{const o=exact(args.origin,['kind','id']) as unknown as ReferralOrigin;sourceAccess(s,o);const aliases=sourceAliases(s,o);return bankList(s).filter(r=>aliases.has(r.origin.kind+':'+r.origin.id));}
          case 'bank-detail':return bankDetail(s,text(args.id,'Referral',200));
          case 'bank-samples':return bankSampleChoices(s,text(args.id,'Referral',200),args.response===true);
          case 'bank-preview':return bankSamplePreview(s,text(args.id,'Referral',200),text(args.versionId,'Version',200),text(args.key,'Sample',200));
          case 'bank-outcome':return bankOutcome(s,args.intent as BankIntent);
          case 'bank-recovery':{const id=text(args.id,'Referral',200);referralAccess(s,id);return bankState(s).recovery.filter(i=>i.referralId===id&&i.actorId===bankActor(s)).map(intent=>({intent,outcome:bankOutcome(s,intent)}));}
        }
      }
      if(String(b.action).startsWith('management-')){
        if(bound.module.id!=='management')fail(403,'Reporting access is required.');
        const entry=uuid(args.entry),sessionKey=hash(session);
        if(b.action==='management-capture'){
          if(args.explicit!==true&&args.explicit!==false)fail(400,'Choose an explicit reporting action.');
          const captureKey=sessionKey+':'+entry,previous=this.captureSequences.get(captureKey)??0,sequence=args.sequence??previous+1;
          if(typeof sequence!=='number'||!Number.isSafeInteger(sequence)||sequence<1)return fail(400,'Invalid reporting sequence.');
          if(sequence<=previous)return {ok:false,code:'stale',message:'A newer reporting request has already been captured.'};
          this.captureSequences.set(captureKey,sequence);
          if(this.captureSequences.size>100)this.captureSequences.delete(this.captureSequences.keys().next().value!);
          if(args.explicit&&s.management?.nextRefresh==='failure'){
            s.management.nextRefresh='success';await db.query('UPDATE rt_demo_journey SET state=jsonb_set(state,\'{management,nextRefresh}\',\'"success"\'::jsonb),revision=revision+1 WHERE id=1');
            return {ok:false,code:'simulated',message:'Refresh failed — showing the previous captured data, if available.'};
          }
          const value=buildManagementSnapshot(s,new Date().toISOString(),randomUUID(),'server');
          // Sequenced clients can cancel a refresh after its server capture. Keep their
          // prior immutable snapshot usable; the client gates downloads by accepted view.
          for(const [id,old] of this.snapshots)if(args.sequence===undefined&&old.owner===a.id&&old.session===sessionKey&&old.entry===entry||this.snapshots.size>100)this.snapshots.delete(id);
          this.snapshots.set(value.id,{owner:a.id,access:a.access_revision,session:sessionKey,entry,generation:s.generation,value});return {ok:true,value};
        }
        const stored=this.snapshots.get(String(args.snapshotId));
        if(!stored||stored.owner!==a.id||stored.access!==a.access_revision||stored.session!==sessionKey||stored.entry!==entry||stored.generation!==s.generation)fail(403,'This reporting snapshot is no longer available. Capture a new snapshot.');
        if(b.action==='management-validate')return {valid:true};
        const q=args.query as ReportQuery;validateManagementQuery(stored!.value,q);
        if(b.action==='management-detail')return managementDetail(stored!.value,q,text(args.id,'Row',200));
        if(b.action==='management-export')return exportSnapshotCsv(stored!.value,q,new Date().toISOString(),text(args.stale??'Captured snapshot — not a live feed','Snapshot status',240));
      }
      fail(404,'This protected read is unavailable.');
    });
  }
  async salesInbox(session:string){return this.service.transaction(async db=>{
    const {state:s,actor}=await this.bind(db,session,'sales',undefined,true);
    readState(JSON.stringify(s));
    return {generation:s.generation,actorId:actor.id,contextEpoch:s.workspace.context.epoch,visits:s.sales.visits.map(v=>({enquiryId:v.enquiryId,status:v.status,scheduledAt:v.scheduledAt})),quotations:s.sales.quotations.map(q=>({enquiryId:q.enquiryId,status:q.status,reference:q.reference})),enquiries:s.sales.enquiries.map(e=>({id:e.id,reference:e.reference,revision:e.revision,customerId:e.customerId,ventureId:e.ventureId,plotId:e.plotId,contact:{name:e.contact.name,email:e.contact.email,mobile:e.contact.mobile},context:{...e.context},createdAt:e.createdAt,source:structuredClone(e.source),progress:e.progress,messages:structuredClone(e.messages),events:structuredClone(e.events),notes:structuredClone(e.notes),nextAction:e.nextAction,followUpDate:e.followUpDate,privateHistory:structuredClone(e.privateHistory),linkedPurchaseId:e.linkedPurchaseId,linkedAt:e.linkedAt,linkedQuotationId:e.linkedQuotationId,...(e.bookingRequest?{bookingRequest:structuredClone(e.bookingRequest)}:{}),...(e.siteVisitRequest?{siteVisitRequest:structuredClone(e.siteVisitRequest)}:{}),...(e.publicEnquiry?{publicEnquiry:structuredClone(e.publicEnquiry)}:{})}))};
  });}
  async salesChange(session:string,csrf:string,input:unknown){
    const b=exact(input,['operationId','request']);
    const out=await this.change(session,csrf,{...b,module:'sales',action:'sales'},true);
    return {result:out.result}; // No raw dataset or unrelated department data crosses this boundary.
  }
  async change(session:string,csrf:string,input:unknown,scopedSales=false){
    const b=exact(input,['operationId','module','action','request']),id=uuid(b.operationId),action=text(b.action,'Action',30) as Operation;
    if(!Object.hasOwn(operations,action)||!(operations[action] as readonly unknown[]).includes(b.module))fail(403,'This operation is not permitted in this workspace.');
    const fingerprint=this.service.secrets.lookup(canonical(b));
    return this.service.transaction(async db=>{
      await db.query('SELECT pg_advisory_xact_lock(735104316)');
      if(scopedSales&&(b.module!=='sales'||action!=='sales'))fail(403,'Only Sales enquiry actions are permitted.');
      const bound=await this.bind(db,session,b.module,csrf,scopedSales),a=bound.actor;
      this.service.moduleAccess(a,b.module,'change');
      if(action==='inventory')this.service.admin(a);
      if(action==='website'&&!['admin','marketing'].includes(a.role))fail(403,'Marketing or Admin access is required.');
      const prior=(await db.query('SELECT actor_id,fingerprint,result FROM rt_operations WHERE id=$1',[id])).rows[0];
      if(prior){if(prior.actor_id!==a.id||prior.fingerprint!==fingerprint)fail(409,'The request identity was already used.');return {result:prior.result,state:workspaceProjection(bound.state,a,bound.module.id)};}
      if(!b.request||typeof b.request!=='object'||Array.isArray(b.request))fail(400,'A workspace request is required.');
      const request=b.request as Record<string,unknown>,intent=(action==='bank'?request.intent:request) as Record<string,unknown>;
      if(action==='administration'&&request.action==='staff')fail(410,'Use User Management for account changes. The simulation-only staff editor cannot change database accounts.');
      if(!intent||intent.actorId!==a.id)fail(403,'The action must retain the signed-in account.');
      if(intent.generation!==bound.state.generation)fail(409,'The dataset changed. Reload before saving.');
      if(action==='sales'&&request.action==='create'){
        const customer=(request.fields as Record<string,unknown>)?.customerId;
        if(typeof customer!=='string'||!(await db.query('SELECT 1 FROM rt_customers WHERE source_profile_id=$1 OR \'customer-\'||id::text=$1',[customer])).rowCount)fail(400,'Select an existing authorised customer.');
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
      // Execution identities/context are ephemeral. Persist original profile IDs and
      // navigation context, plus actual domain changes, never another staff profile.
      const durable=structuredClone(state);
      durable.staffAccess!.staff=durable.staffAccess!.staff.filter(p=>bound.persistedIdentity.staffIds.has(p.id));
      durable.workspace.context=bound.persistedIdentity.context;durable.profileId=bound.persistedIdentity.profileId;
      if(action==='administration'){
        // Shared Settings owns only these fields. Never persist the temporary
        // account/customer execution projection or rewrite unrelated source data.
        const owned={administration:durable.administration,contactSettings:durable.contactSettings,revision:durable.revision};
        const previous={administration:bound.state.administration,contactSettings:bound.state.contactSettings,revision:bound.state.revision};
        if(canonical(owned)!==canonical(previous))await db.query('UPDATE rt_demo_journey SET state=state||$1::jsonb,revision=revision+1 WHERE id=1',[JSON.stringify(owned)]);
      }else await db.query('INSERT INTO rt_demo_journey(id,state) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET state=EXCLUDED.state,revision=rt_demo_journey.revision+1',[JSON.stringify(durable)]);
      await db.query('INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,$3,$4,$5)',[id,a.id,'workspace:'+action,fingerprint,JSON.stringify(result)]);
      const adminResult=result as {ok:boolean;value?:{unchanged?:boolean}};
      if(action!=='administration'||adminResult.ok&&!adminResult.value?.unchanged)await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[a.id,'workspace:'+action,id]);
      const notification=workspaceBusiness(bound.state,durable,action,request,result,a.id,id);if(notification)await this.service.business(db,notification);
      return {result,state:workspaceProjection(state,a,bound.module.id)};
    });
  }
}
