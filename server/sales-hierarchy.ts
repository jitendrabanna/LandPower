import type {PoolClient} from 'pg';
import type {DatabaseService} from './service.ts';
import {exact,fail,uuid} from './security.ts';
import type {AccountRole} from '../src/domain/accountAccess.ts';
import {permissionAllowed} from '../src/domain/accountPermissions.ts';
import type {PermissionOverrides} from '../src/domain/accountPermissions.ts';
import type {ReportingLink,SalesLevel,SalesReporting,SalesMember} from '../src/domain/salesHierarchy.ts';
import {unconfigured} from '../src/domain/salesHierarchy.ts';

export const usable="(a.password_hash ~ '^scrypt-v1:[a-f0-9]{32}:[a-f0-9]{128}$')";
export interface ReportingAccount {
 id:string;name:string;login:string;role:AccountRole;active:boolean;usable:boolean;
 permission_overrides:PermissionOverrides;sales_level:SalesLevel;sales_lead_id:string|null;
}
const fields=`a.id,a.name,a.login,a.role,a.active,a.permission_overrides,a.sales_level,a.sales_lead_id,${usable} AS usable`;
export const accountStatus=(a:ReportingAccount)=>!a.usable?'Pending setup':a.active?'Active':'Inactive';
export const salesAccess=(overrides:PermissionOverrides)=>permissionAllowed('sales',overrides,'sales','change');
const eligible=(a:ReportingAccount)=>a.role==='sales'&&a.usable&&a.active&&salesAccess(a.permission_overrides);
const isLead=(a:ReportingAccount)=>a.sales_level==='L1'&&eligible(a);
const member=(a:ReportingAccount):SalesMember=>({id:a.id,name:a.name,username:a.login,status:accountStatus(a),eligible:eligible(a)});
const link=(a:ReportingAccount):ReportingLink=>({level:a.sales_level,leadId:a.sales_lead_id});

// Admin-only projection. Index the entire permitted staff list once before filtering.
export function reportingDirectory(accounts:ReportingAccount[]){
 const byId=new Map(accounts.map(a=>[a.id,a]));
 const teams=new Map<string,SalesMember[]>();
 for(const a of accounts){
  if(!a.sales_lead_id)continue;
  const team=teams.get(a.sales_lead_id)??[];
  team.push(member(a));teams.set(a.sales_lead_id,team);
 }
 const leads=accounts.filter(a=>a.sales_level==='L1'||teams.has(a.id)).map(a=>({...member(a),eligible:isLead(a)}));
 function reporting(a:ReportingAccount):SalesReporting|null{
  if(a.role!=='sales')return null;
  const lead=a.sales_lead_id&&byId.get(a.sales_lead_id);
  return {...link(a),count:teams.get(a.id)?.length??0,eligible:eligible(a),
   lead:lead?{...member(lead),eligible:isLead(lead)}:null};
 }
 return {reporting,leads,team:(id:string)=>teams.get(id)??[]};
}
export async function editorReporting(db:PoolClient,id:string){
 const {rows}=await db.query<ReportingAccount>(`SELECT ${fields} FROM rt_accounts a
  WHERE a.sales_level='L1' OR a.sales_lead_id=$1 OR a.id=$1
   OR a.id=(SELECT sales_lead_id FROM rt_accounts WHERE id=$1) ORDER BY lower(a.name),a.id`,[id]);
 const directory=reportingDirectory(rows);
 const current=rows.find(a=>a.id===id)!;
 return {reporting:directory.reporting(current),team:directory.team(id),leads:directory.leads.filter(a=>a.eligible&&a.id!==id)};
}

// B9-07: run inside the caller's transaction. The authenticated session is the
// only source of the lead ID. No directory or client-selected manager lookup.
export async function activeSalesReports(service:DatabaseService,db:PoolClient,session:string){
 const actor=await service.actor(db,session);
 if(actor.role!=='sales')fail(403,'Sales membership required.');
 service.staff(actor,'change');
 // Pre-hierarchy databases still support the original personal claim path.
 if(!(await db.query("SELECT to_regclass('rt_sales_reports_by_lead') AS ready")).rows[0].ready)return [];
 const {rows}=await db.query<ReportingAccount>(`SELECT ${fields} FROM rt_accounts a
  WHERE a.id=$1 OR a.sales_lead_id=$1 ORDER BY a.id FOR SHARE OF a`,[actor.id]);
 if(!rows.some(a=>a.id===actor.id&&isLead(a)))return [];
 return rows.filter(a=>a.sales_level==='L2'&&a.sales_lead_id===actor.id&&eligible(a))
  .map(a=>({id:a.id,name:a.name,username:a.login}));
}

function parseLink(input:unknown):ReportingLink{
 const {level,leadId}=exact(input,['level','leadId']);
 if(level==='L2')return {level,leadId:uuid(leadId).toLowerCase()};
 if((level==='L1'||level===null)&&leadId===null)return {level,leadId};
 return fail(400,'Choose a Sales level and a reporting lead only for L2.');
}
const evidence=(value:ReportingLink,people:ReportingAccount[])=>{
 const parent=people.find(a=>a.id===value.leadId);
 return {salesLevel:value.level,reportingTo:parent?{id:parent.id,name:parent.name,username:parent.login}:null};
};

// Called under the staff change advisory lock and the target's row lock.
export async function planReporting(db:PoolClient,old:ReportingAccount|undefined,role:AccountRole,input:unknown){
 const before=old?link(old):unconfigured;
 if(role!=='sales'&&input!==undefined)fail(400,'Only Sales staff can have a reporting level.');
 // A role exit revokes membership immediately. Children retain their historical
 // parent for remapping. Status / permission changes do not edit reporting links.
 const next=role!=='sales'?unconfigured:input===undefined?before:parseLink(input);
 if(before.level===next.level&&before.leadId===next.leadId)return {...next,change:null};
 if(old&&role==='sales'&&next.level!=='L1'&&
    (await db.query('SELECT 1 FROM rt_accounts WHERE sales_lead_id=$1 LIMIT 1 FOR SHARE',[old.id])).rowCount)
  fail(409,'Move every reporting agent to another active L1 before changing this level. Reload saved details.','sales_reports');
 if(next.leadId&&next.leadId===old?.id)fail(400,'An employee cannot report to themselves.');
 const ids=[before.leadId,next.leadId].filter(Boolean);
 const people=ids.length?(await db.query<ReportingAccount>(`SELECT ${fields} FROM rt_accounts a
  WHERE a.id=ANY($1::uuid[]) ORDER BY a.id FOR SHARE OF a`,[ids])).rows:[];
 if(next.leadId&&!people.some(a=>a.id===next.leadId&&isLead(a)))
  fail(409,'The reporting lead is unavailable. Reload and select an active L1 Sales Lead.','sales_lead');
 return {...next,change:{before:evidence(before,people),after:evidence(next,people)}};
}
