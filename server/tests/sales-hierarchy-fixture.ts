import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {grantRuntime} from '../permissions.ts';
import {AdminUsersService} from '../admin-users.ts';
import {activeSalesReports} from '../sales-hierarchy.ts';
import {palmFixture} from './palm-fixture.ts';
import type {ReportingLink} from '../../src/domain/salesHierarchy.ts';

export const lead:ReportingLink={level:'L1',leadId:null};
export const agent=(leadId:string):ReportingLink=>({level:'L2',leadId});
export async function teamFixture(){
 const f=await palmFixture(false,false);
 try{
  const {owner,service,sessions,csrf,password}=f;
  const users=new AdminUsersService(service);
  const login=(login:string)=>service.signIn({login,password,entry:'employee'},randomUUID());
  const ids:Record<string,string>={};
  for(const [key,name] of Object.entries({a:'Taylor Sample',b:'Taylor Sample',x:'Asha Example',y:'Dev Sample',z:'Kiran Example',
   inactive:'Former Lead',paused:'Inactive Agent',denied:'Restricted Sales',other:'Second Admin',
   ...Object.fromEntries(Array.from({length:12},(_,i)=>['staff'+i,'Member Example '+(i+1)]))})){
   ids[key]=randomUUID();
   await owner.query(`INSERT INTO rt_accounts(id,login,password_hash,role,name)
    SELECT $1,$2,password_hash,$3,$4 FROM rt_accounts WHERE login='ps02-sales'`,
   [ids[key],'team.'+key,key==='other'?'admin':'sales',name]);
  }
  for(const key of ['a','b','other','x']){
   sessions[key]=await login('team.'+key);
   csrf[key]=(await service.me(sessions[key])).csrf;
  }
  const account=await service.me(sessions.admin),legacy=await service.me(sessions.sales);
  const request=await f.visits.submitGeneral({operationId:randomUUID(),identity:'guest',name:'Enquiry Example',mobile:'+910000000017',email:'',ventureId:'grove',remarks:'Fixture',sourceRoute:'/#home'},'',randomUUID());
  await f.sales.change(sessions.x,csrf.x,{reference:request.reference,operationId:randomUUID(),language:'en',action:'assign-self',data:{}});
  const baseline=async()=> (await owner.query('SELECT * FROM rt_accounts ORDER BY id')).rows;
  const accounts=await baseline();
  await owner.query(readFileSync(new URL('../sales-hierarchy.sql',import.meta.url),'utf8'));
  const db=await owner.connect();
  try{await grantRuntime(db);}finally{db.release();}
  assert.deepEqual(await baseline(),accounts.map(a=>({...a,sales_level:null,sales_lead_id:null})));
  const detail=(id:string)=>users.detail(sessions.admin,id);
  const list=(patch:Record<string,unknown>={})=>users.list(sessions.admin,{category:'staff',page:1,...patch});
  const history=()=>users.history(sessions.admin,{action:'hierarchy',page:1});
  const reports=(token:string)=>service.transaction(db=>activeSalesReports(service,db,token));
  const prepare=async(id:string,hierarchy?:ReportingLink,patch:Record<string,unknown>={})=>{
   const a=await detail(id);
   return {operationId:randomUUID(),action:'edit',targetId:id,expectedRevision:a.revision,
    values:{name:a.name,username:a.username,active:a.active,role:a.role,overrides:a.overrides,...patch},
    confirmAccessChange:true,overrideTreatment:'clear',...(hierarchy?{hierarchy}:{})};
  };
  const edit=async(id:string,hierarchy?:ReportingLink,patch?:Record<string,unknown>)=>
   users.change(sessions.admin,csrf.admin,await prepare(id,hierarchy,patch));
  const create=(username:string,hierarchy:ReportingLink)=>users.change(sessions.admin,csrf.admin,{
   operationId:randomUUID(),action:'create',values:{name:username,username,password,role:'sales',active:true,overrides:{}},hierarchy});
  return {...f,login,users,ids,account,legacy,detail,list,history,reports,prepare,edit,create};
 }catch(error){await f.close();throw error;}
}
