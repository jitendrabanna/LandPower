import {randomUUID} from 'node:crypto';
import {gridFixture} from './sales-grid-fixture.ts';
import {AdminUsersService} from '../admin-users.ts';

export async function delegationFixture(){
 const f=await gridFixture();
 try{
  const {owner,service,sessions,csrf,sales}=f;
  const ids:Record<string,string>={a:f.first.id,x:f.second.id,admin:(await service.me(sessions.admin)).id};
  sessions.a=sessions.sales;csrf.a=csrf.sales;sessions.x=sessions.second;csrf.x=csrf.second;
  await owner.query("UPDATE rt_accounts SET sales_level='L1',name='Aditi Sample' WHERE id=$1",[ids.a]);
  await owner.query("UPDATE rt_accounts SET sales_level='L2',sales_lead_id=$1,name='Dev Example' WHERE id=$2",[ids.a,ids.x]);
  async function add(key:string,name:string,level:string|null,lead?:string){
   ids[key]=randomUUID();
   await owner.query(`INSERT INTO rt_accounts(id,login,password_hash,role,name,sales_level,sales_lead_id,active,permission_overrides)
     SELECT $1,$2,password_hash,role,$3,$4,$5,$6,$7 FROM rt_accounts WHERE id=$8`,
    [ids[key],'sales.'+key,name,level,lead?ids[lead]:null,key!=='inactive',key==='reader'?{'sales:change':'deny'}:{},ids.a]);
  }
  await add('b','Second Lead','L1');await add('empty','No Reports','L1');
  await add('y','Dev Example','L2','a');await add('z','Other Team','L2','b');
  await add('inactive','Inactive Agent','L2','a');await add('reader','Read Only','L2','a');
  await add('plain','Sales Lead',null);
  for(const key of ['b','empty','y','z','plain','reader']){
   sessions[key]=await service.signIn({login:'sales.'+key,password:f.password,entry:'employee'},randomUUID());
   csrf[key]=(await service.me(sessions[key])).csrf;
  }
  const admin=new AdminUsersService(service);
  async function remap(key:string,lead:string){
   const a=await admin.detail(sessions.admin,ids[key]);
   await admin.change(sessions.admin,csrf.admin,{operationId:randomUUID(),action:'edit',targetId:a.id,expectedRevision:a.revision,
    values:{name:a.name,username:a.username,active:true,role:a.role,overrides:a.overrides},confirmAccessChange:true,
    overrideTreatment:'clear',hierarchy:{level:'L2',leadId:ids[lead]}});
  }
  const detail=(ref:string,key='a')=>sales.detail(sessions[key],ref);
  const team=(ref:string,key='a')=>sales.team(sessions[key],ref);
  const change=(key:string,reference:string,target?:string,expectedAssignment:string|null=null,operationId=randomUUID())=>
   sales.change(sessions[key],csrf[key],{reference,operationId,language:'en',action:target?'reassign':'assign-self',
    data:target?{agentId:ids[target]??target,expectedAssignment}:{}});
  return {...f,ids,detail,team,change,add,remap};
 }catch(error){await f.close();throw error;}
}
