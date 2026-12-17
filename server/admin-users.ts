import {accountStatus,editorReporting,planReporting,reportingDirectory,salesAccess,usable} from './sales-hierarchy.ts';
import type {ReportingAccount} from './sales-hierarchy.ts';
import type {PoolClient} from 'pg';
import { randomUUID } from 'node:crypto';
import type { DatabaseService } from './service.ts';
import { canonical,exact,fail,password,passwordHash,text,uuid } from './security.ts';
import { ACCOUNT_ROLES,ROLE_LABELS } from '../src/domain/accountAccess.ts';
import type { AccountRole } from '../src/domain/accountAccess.ts';
import { effectiveModules,effectivePermissions,PERMISSIONS,validOverrides } from '../src/domain/accountPermissions.ts';
import type { PermissionOverrides } from '../src/domain/accountPermissions.ts';
import { JourneyService } from './journey.ts';

type Account=ReportingAccount&{record_revision:number;access_revision:number;last_sign_in_at:string|null;source_profile_id:string|null;contact_email:string|null;contact_mobile:string|null;contact_revision:number};
const columns=`a.id,a.login,a.name,a.sales_level,a.sales_lead_id,a.role,a.active,a.record_revision,a.access_revision,a.permission_overrides,a.last_sign_in_at,a.source_profile_id,a.contact_email,a.contact_mobile,a.contact_revision,${usable} AS usable`;

// Use the same active/setup status and effective permissions as Admin Users.
// The Sales selector needs no contact data or permission details.
export async function eligibleSalesAgents(db:PoolClient,id?:string){
  const {rows}=await db.query<Pick<Account,'id'|'name'|'login'|'permission_overrides'>>(`
    SELECT a.id,a.name,a.login,a.permission_overrides FROM rt_accounts a
    WHERE a.role='sales' AND a.active AND ${usable} AND ($1::uuid IS NULL OR a.id=$1)
    ORDER BY lower(a.name),a.id ${id?'FOR SHARE OF a':''}`,[id??null]);
  return rows.filter(a=>salesAccess(a.permission_overrides));
}
const values=(a:Account)=>({name:a.name,login:a.login,role:a.role,active:a.active,overrides:a.permission_overrides});
const dto=(a:Account)=>({id:a.id,email:a.contact_email,mobile:a.contact_mobile,contactRevision:a.contact_revision,name:a.name,username:a.login,role:a.role,active:a.active,revision:a.record_revision,accessRevision:a.access_revision,overrides:a.permission_overrides,modules:effectiveModules(a.role,a.permission_overrides),permissions:effectivePermissions(a.role,a.permission_overrides),lastSignInAt:a.last_sign_in_at,status:accountStatus(a)});
function intended(input:unknown,create:boolean){
  const b=exact(input,['name','username','role','active','overrides',...(create?['password']:[])]);
  const name=text(b.name,'Display name',80),login=text(b.username,'Username',254).toLowerCase();
  if(/[\p{Cc}\p{Cf}]/u.test(name))fail(400,'Display name must be single-line plain text.');
  if(!/^[a-z0-9][a-z0-9._@+-]{2,253}$/.test(login))fail(400,'Username needs 3–254 letters, numbers, dots, hyphens, underscores, @ or +; no spaces.');
  if(!ACCOUNT_ROLES.includes(b.role as AccountRole)||b.role==='customer')fail(400,'Choose a supported staff role.');
  if(typeof b.active!=='boolean'||!validOverrides(b.overrides))fail(400,'Choose a valid status and supported permissions.');
  if(b.role==='admin'&&Object.keys(b.overrides as object).length)fail(400,'Administrators have all modules. Remove individual exceptions.');
  return {name,login,role:b.role as AccountRole,active:b.active,overrides:b.overrides as PermissionOverrides,...(create?{password:password(b.password)}:{})};
}
export class AdminUsersService {
  service:DatabaseService;
  constructor(service:DatabaseService){this.service=service;}
  async list(session:string,input:unknown){
    const b=exact(input,['category','search','role','module','status','page','level','leadId']);
    if(!['staff','customers'].includes(String(b.category))||!Number.isInteger(b.page)||Number(b.page)<1||Number(b.page)>100000)fail(400,'Choose a valid category and page.');
    const search=text(b.search??'','Search',100,false).toLowerCase(),role=text(b.role??'','Role',40,false),module=text(b.module??'','Module',40,false),status=text(b.status??'','Status',40,false);
    const level=b.level??'',leadId=b.leadId?uuid(b.leadId).toLowerCase():'';
    if(!['','L1','L2','unconfigured'].includes(level as string)||b.category!=='staff'&&(level||leadId))fail(400,'Choose supported Sales filters.');
    if(role&&!ACCOUNT_ROLES.includes(role as AccountRole)||module&&!PERMISSIONS.some(p=>p.module===module)&&module!=='administration'||status&&!['Active','Inactive','Pending setup'].includes(status))fail(400,'Choose supported account filters.');
    return this.service.transaction(async db=>{
      this.service.admin(await this.service.actor(db,session));
      const rows=(await db.query(`SELECT ${columns},c.location FROM rt_accounts a LEFT JOIN rt_customers c ON c.id=a.customer_id WHERE (a.role='customer')=$1 ORDER BY lower(a.name),a.id`,[b.category==='customers'])).rows as (Account&{email:string|null;mobile:string|null;location:string|null})[];
      const staff=b.category==='staff',directory=reportingDirectory(staff?rows:[]);
      const all=rows.map(a=>({...dto(a),reporting:directory.reporting(a),...(!staff?{location:a.location}:{})}));
      const filtered=all.filter(a=>
        (!level||a.reporting&&(a.reporting.level??'unconfigured')===level)&&
        (!leadId||a.reporting?.leadId===leadId)&&(!search||[a.name,a.username,'email' in a?a.email:'','mobile' in a?a.mobile:''].some(s=>String(s??'').toLowerCase().includes(search)))&&(!role||a.role===role)&&(!module||a.modules.includes(module as typeof a.modules[number]))&&(!status||a.status===status));
      const pageSize=10,page=Math.min(Number(b.page),Math.max(1,Math.ceil(filtered.length/pageSize)));
      return {leads:directory.leads,rows:filtered.slice((page-1)*pageSize,page*pageSize),total:filtered.length,page,pageSize,summary:{total:all.length,active:all.filter(a=>a.status==='Active').length,inactive:all.filter(a=>a.status==='Inactive').length,pending:all.filter(a=>a.status==='Pending setup').length,admins:all.filter(a=>a.role==='admin'&&a.status==='Active').length},roles:ACCOUNT_ROLES.filter(r=>r!=='customer').map(id=>({id,label:ROLE_LABELS[id]})),definitions:PERMISSIONS};
    });
  }
  async detail(session:string,id:string){return this.service.transaction(async db=>{this.service.admin(await this.service.actor(db,session));const a=(await db.query(`SELECT ${columns} FROM rt_accounts a WHERE a.id=$1 FOR SHARE`,[uuid(id)])).rows[0];if(!a)fail(404,'Account not found.');return {...dto(a),...(a.role==='customer'?{}:await editorReporting(db,a.id))};});}
  async change(session:string,csrf:string,input:unknown){
    const b=exact(input,['operationId','action','targetId','expectedRevision','values','confirmAccessChange','overrideTreatment','hierarchy']),op=uuid(b.operationId);
    if(!['create','edit','customer-status'].includes(String(b.action)))fail(400,'Choose a supported account action.');
    const create=b.action==='create',target=create?null:uuid(b.targetId);
    if(create&&(b.targetId!==undefined||b.expectedRevision!==undefined)||!create&&(!Number.isInteger(b.expectedRevision)||Number(b.expectedRevision)<1))fail(400,'A current record revision is required.');
    const v=b.action==='customer-status'?exact(b.values,['active']):intended(b.values,create);
    if(typeof v.active!=='boolean')fail(400,'Choose Active or Inactive.');
    const fingerprint=this.service.secrets.lookup(canonical({...b,values:v}));
    // Hash outside row locks; authority and all eligibility are rechecked at the commit boundary.
    if(create)await this.service.transaction(async db=>this.service.admin(await this.service.actor(db,session,csrf)));
    const encrypted=create?await passwordHash(String(v.password)):null;
    return this.service.transaction(async db=>{
      // Same serialization boundary as existing Administration and business source patches.
      await db.query('SELECT pg_advisory_xact_lock(735104316)');
      const actor=await this.service.actor(db,session,csrf);this.service.admin(actor);
      const previous=(await db.query('SELECT actor_id,action,fingerprint,result FROM rt_operations WHERE id=$1',[op])).rows[0];
      if(previous){if(previous.actor_id!==actor.id||previous.action!=='administration:user'||previous.fingerprint!==fingerprint)fail(409,'Operation identity already belongs to different input.');return previous.result;}
      const old:Account|undefined=target?(await db.query(`SELECT ${columns} FROM rt_accounts a WHERE a.id=$1 FOR UPDATE`,[target])).rows[0]:undefined;
      if(target&&!old)fail(404,'Account not found.');
      if(old&&((old.role==='customer')!==(b.action==='customer-status')))fail(400,'Customer ownership and roles cannot be changed by the staff editor.');
      if(old&&old.record_revision!==b.expectedRevision)fail(409,'This account changed. Reload its saved details and review your edits.');
      const next=b.action==='customer-status'?{...values(old!),active:v.active}:v;
      if(old&&next.role!==old.role){
        if(!['clear','replace'].includes(String(b.overrideTreatment)))fail(400,'Explicitly clear or replace exceptions when changing role.');
        if(b.overrideTreatment==='clear'&&Object.keys(next.overrides as object).length)fail(400,'Clear the old exceptions before changing role.');
      }
      const changes=old?canonical(values(old))!==canonical(next):true;
      const hierarchy=await planReporting(db,old,next.role as AccountRole,b.hierarchy);
      if(!changes&&!hierarchy.change)return {ok:true,id:old!.id,revision:old!.record_revision,unchanged:true};
      if(old&&((old.active&&!next.active)||(old.role==='admin'&&next.role!=='admin'))&&b.confirmAccessChange!==true)fail(400,'Confirm the named account access change before saving.');
      if(old&&next.active&&!old.usable)fail(409,'This account must complete its existing setup flow before activation.');
      if(old?.role==='admin'&&old.active&&old.usable&&(!next.active||next.role!=='admin')){
        const n=(await db.query("SELECT count(*)::int AS n FROM rt_accounts WHERE role='admin' AND active AND id<>$1 AND password_hash ~ '^scrypt-v1:[a-f0-9]{32}:[a-f0-9]{128}$'",[old.id])).rows[0].n;
        if(!n)fail(409,'The last active, usable administrator cannot be deactivated or demoted. Set up another active administrator first.');
      }
      if(next.login&&next.login!==old?.login&&(await db.query('SELECT 1 FROM rt_login_aliases WHERE login=$1 AND account_id<>$2',[next.login,old?.id??randomUUID()])).rowCount)fail(409,'Username is already reserved by another account. Choose another username.');
      const s=await new JourneyService(this.service).state(db);
      if(!s.administration)fail(503,'Administration settings are unavailable.');
      const at=new Date().toISOString(),id=old?.id??randomUUID();
      if(s.administration!.nextAction==='failure'){
        await db.query(`UPDATE rt_demo_journey SET state=jsonb_set(state,'{administration,nextAction}','"success"'::jsonb),revision=revision+1 WHERE id=1`);
        const result={ok:false,simulated:true,message:'Simulated administration failure. No account changed. Retry deliberately with a new operation.'};
        await db.query('INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,$3,$4,$5)',[op,actor.id,'administration:user',fingerprint,JSON.stringify(result)]);return result;
      }
      const safeNext={name:next.name,login:next.login,role:next.role,active:next.active,overrides:next.overrides};
      const before=old?{...values(old),...hierarchy.change?.before}:null;
      const after={...safeNext,...hierarchy.change?.after};
      // Snapshot the actual pre-change actor (including self-renames/demotions) before the target update.
      const event=(await db.query('INSERT INTO rt_audit(actor_id,action,target_id,changes) VALUES($1,$2,$3,$4) RETURNING id,created_at',[actor.id,'administration:'+(changes?b.action:'hierarchy'),id,JSON.stringify({before,after,operationId:op})])).rows[0];
      let saved:Pick<Account,'record_revision'|'access_revision'|'id'>;
      if(create){saved=(await db.query(`INSERT INTO rt_accounts(id,login,name,role,active,password_hash,permission_overrides,sales_level,sales_lead_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *,true AS usable`,[id,next.login,next.name,next.role,next.active,encrypted,JSON.stringify(next.overrides),hierarchy.level,hierarchy.leadId])).rows[0];}
      else if(!changes){
        saved=(await db.query(`UPDATE rt_accounts SET sales_level=$2,sales_lead_id=$3
          WHERE id=$1 RETURNING id,record_revision,access_revision`,[id,hierarchy.level,hierarchy.leadId])).rows[0];
      }
      else saved=(await db.query(`UPDATE rt_accounts SET name=$2,login=$3,role=$4,active=$5,permission_overrides=$6,sales_level=$7,sales_lead_id=$8 WHERE id=$1 RETURNING *,true AS usable`,[id,next.name,next.login,next.role,next.active,JSON.stringify(next.overrides),hierarchy.level,hierarchy.leadId])).rows[0];
      // The database registry is canonical; old source-profile IDs and historical evidence stay intact.
      const result={ok:true,id,revision:saved.record_revision,eventId:String(event.id),at:event.created_at?new Date(event.created_at).toISOString():at,selfAccessChanged:actor.id===id&&actor.access_revision!==saved.access_revision};
      await db.query('INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,$3,$4,$5)',[op,actor.id,'administration:user',fingerprint,JSON.stringify(result)]);
      if(changes)await this.service.business(db,{operationId:op,type:'account_updated',entity:'account',entityId:id,revision:saved.record_revision,actorId:actor.id});
      return result;
    });
  }
  async history(session:string,input:unknown){
    const b=exact(input,['actor','target','action','start','end','page']);
    const actor=text(b.actor??'','Actor',100,false).toLowerCase(),target=text(b.target??'','Target',100,false).toLowerCase(),action=text(b.action??'','Action',50,false),start=text(b.start??'','Start',10,false),end=text(b.end??'','End',10,false);
    for(const d of [start,end])if(d&&(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d+'T00:00:00Z'))||new Date(d+'T00:00:00Z').toISOString().slice(0,10)!==d))fail(400,'Use real YYYY-MM-DD dates.');
    if(start&&end&&start>end||!Number.isInteger(b.page)||Number(b.page)<1)fail(400,'Choose a valid history interval/page.');
    return this.service.transaction(async db=>{
      this.service.admin(await this.service.actor(db,session));
      const s=await new JourneyService(this.service).state(db);
      const sql=(await db.query("SELECT id::text,actor_id,actor_name,actor_role,action,target_id,created_at,changes FROM rt_audit WHERE action IN ('administration:create','administration:edit','administration:hierarchy','administration:customer-status') ORDER BY id DESC")).rows;
      const events=sql.map(e=>({id:'db:'+e.id,actor:{id:e.actor_id,name:e.actor_name,role:e.actor_role},action:e.action.slice(15),targetId:e.target_id,at:new Date(e.created_at).toISOString(),before:e.changes?.before??{},after:e.changes?.after??{}}));
      for(const e of s.administration?.events??[])events.push({id:'source:'+e.id,actor:{...e.actor},action:e.action,targetId:e.targetId,at:e.at,before:e.before,after:e.after});
      const rows=events.filter(e=>(!actor||[e.actor.id,e.actor.name].some(v=>String(v??'').toLowerCase().includes(actor)))&&(!target||[e.targetId,e.after.name,e.after.login].some(v=>String(v??'').toLowerCase().includes(target)))&&(!action||e.action===action||action==='hierarchy'&&'salesLevel' in e.after)&&(!start||e.at>=new Date(start+'T00:00:00+05:30').toISOString())&&(!end||e.at<new Date(Date.parse(end+'T00:00:00+05:30')+86400000).toISOString())).sort((a,b)=>b.at.localeCompare(a.at)||b.id.localeCompare(a.id));
      const page=Math.min(Number(b.page),Math.max(1,Math.ceil(rows.length/10)));return {rows:rows.slice((page-1)*10,page*10),total:rows.length,page,pageSize:10};
    });
  }
}
