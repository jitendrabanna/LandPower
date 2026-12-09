import { createHash } from 'node:crypto';
import type { Pool } from 'pg';
import { newState } from '../src/domain/booking.ts';
import { STAFF_SEEDS } from '../src/domain/staffAccess.ts';
import type { DemoState } from '../src/domain/types.ts';
import { DOMAIN_ROLES } from '../src/domain/accountAccess.ts';
import type { AccountRole } from '../src/domain/accountAccess.ts';
import { storedPasswordVerifier } from './security.ts';

export const DEMO_ACCOUNT_MAP = [
  {profile:'aarav',login:'AaravLP',role:'customer'}, {profile:'meera',login:'MeeraLP',role:'customer'},
  {profile:'administration-team',login:'AdminLP',role:'admin'}, {profile:'inventory-team',login:'InventoryLP',role:'inventory'},
  {profile:'marketing-team',login:'MarketingLP',role:'marketing'}, {profile:'sales-team',login:'SalesLP',role:'sales'},
  {profile:'finance-team',login:'FinanceLP',role:'finance'}, {profile:'documentation-team',login:'DocsLP',role:'documentation'},
  {profile:'support-team',login:'SupportLP',role:'support'}, {profile:'management-team',login:'ManagementLP',role:'management'},
] as const satisfies readonly {profile:string;login:string;role:AccountRole}[];
const KEY='land-power-05a-demo-accounts-v1';
function stableId(kind:string,id:string){const hex=createHash('sha256').update(KEY+':'+kind+':'+id).digest('hex');return `${hex.slice(0,8)}-${hex.slice(8,12)}-4${hex.slice(13,16)}-a${hex.slice(17,20)}-${hex.slice(20,32)}`;}
function local(pool:Pool){const url=new URL(pool.options.connectionString!);if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||!/^\/radiant_access_(test|review)_[a-f\d]{16}$/.test(url.pathname))throw Error('Demo provisioning is restricted to an explicitly created isolated local access database.');}
/** Explicit, transactional, once-only operation. Never imported by application startup. */
export async function provisionDemoAccounts(pool:Pool,initialPassword:string){
  local(pool);
  // A 12-character provisioning policy exception exists only here, never signup/reset.
  if(typeof initialPassword!=='string'||initialPassword.length!==12)throw Error('Provide the requested 12-character initial demo password through the server input.');
  const db=await pool.connect();
  try{
    await db.query('BEGIN');await db.query('SELECT pg_advisory_xact_lock(735104319)');
    const done=(await db.query('SELECT mapping,completed_at FROM rt_demo_provisioning WHERE key=$1',[KEY])).rows[0];
    if(done){await db.query('COMMIT');return {alreadyCompleted:true,...done};}
    await db.query('SELECT pg_advisory_xact_lock(735104316)');
    const row=(await db.query('SELECT state FROM rt_demo_journey WHERE id=1 FOR UPDATE')).rows[0];
    const state:DemoState=row?.state??newState('river-oaks-server-demo-v1');
    const mapping=[];
    for(const target of DEMO_ACCOUNT_MAP){
      const profile=target.role==='customer'?state.profiles.find(p=>p.id===target.profile):state.staffAccess?.staff.find(p=>p.id===target.profile);
      if(!profile)throw Error('The explicitly mapped source profile is missing: '+target.profile);
      if(target.role!=='customer'&&('role' in profile?profile.role:null)!==DOMAIN_ROLES[target.role])throw Error('The mapped profile has a changed role; no credential or permission was overwritten.');
      const existing=(await db.query('SELECT * FROM rt_accounts WHERE source_profile_id=$1 FOR UPDATE',[target.profile])).rows[0];
      const id=existing?.id??stableId('account',target.profile),login=target.login.toLowerCase();
      if(existing&&(existing.role!==target.role||!existing.active))throw Error('The mapped account has changed access; provision manually after review.');
      const collision=(await db.query('SELECT account_id FROM rt_login_aliases WHERE login=$1',[login])).rows[0];
      if(collision&&collision.account_id!==id)throw Error('A requested username belongs to an unrelated account. Nothing was changed.');
      let customerId:string|null=null;
      if(target.role==='customer'){
        const c=state.profiles.find(p=>p.id===target.profile)!;
        const matches=(await db.query('SELECT id FROM rt_customers WHERE source_profile_id=$1',[target.profile])).rows;
        customerId=matches[0]?.id??stableId('customer',target.profile);
        if(existing&&existing.customer_id!==customerId)throw Error('The mapped customer/account relationship is inconsistent.');
        if(!matches.length){
          // An unlinked existing contact is ambiguous, never ownership evidence.
          if((await db.query('SELECT 1 FROM rt_customers WHERE lower(email)=lower($1) OR mobile=$2',[c.email,c.mobile])).rowCount)throw Error('A customer contact already exists without the explicit profile mapping. Review its stable ID first.');
          await db.query("INSERT INTO rt_customers(id,name,email,mobile,source_profile_id,signup_origin) VALUES($1,$2,$3,$4,$5,'legacy')",[customerId,c.name,c.email,c.mobile,target.profile]);
        }
      }else if(!STAFF_SEEDS.some(s=>s.id===target.profile)||!('active' in profile)||!profile.active)throw Error('The mapped staff profile is inactive or unsupported.');
      const verifier=await storedPasswordVerifier(initialPassword),name=target.role==='customer'?profile.name:target.login;
      if(existing){
        // Initial explicit 5A mapping preserves previously trusted aliases. Ordinary
        // 05B username edits retire their former primary login instead.
        const version7=(await db.query("SELECT 1 FROM information_schema.columns WHERE table_name='rt_login_aliases' AND column_name='enabled'")).rowCount;
        const trusted=version7?(await db.query('SELECT login FROM rt_login_aliases WHERE account_id=$1 AND enabled',[id])).rows.map(r=>r.login):[];
        await db.query('UPDATE rt_accounts SET login=$2,password_hash=$3,name=$4 WHERE id=$1',[id,login,verifier,name]);
        if(trusted.length)await db.query('UPDATE rt_login_aliases SET enabled=true WHERE account_id=$1 AND login=ANY($2::text[])',[id,trusted]);
      }
      else await db.query('INSERT INTO rt_accounts(id,login,password_hash,role,name,customer_id,source_profile_id) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,login,verifier,target.role,name,customerId,target.profile]);
      if(target.role!=='customer')state.staffAccess!.staff=state.staffAccess!.staff.map(p=>p.id===target.profile?{...p,name}:p);
      if(target.role==='marketing'||target.role==='admin'){
        await db.query("INSERT INTO rt_gallery_ventures(venture_id) VALUES('grove'),('meadows') ON CONFLICT DO NOTHING");
        await db.query("INSERT INTO rt_gallery_assignments(account_id,venture_id) VALUES($1,'grove'),($1,'meadows') ON CONFLICT DO NOTHING",[id]);
      }
      mapping.push({profileId:target.profile,accountId:id,customerId,username:target.login,role:target.role});
    }
    await db.query('INSERT INTO rt_demo_journey(id,state) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET state=EXCLUDED.state,revision=rt_demo_journey.revision+1',[JSON.stringify(state)]);
    await db.query('INSERT INTO rt_demo_provisioning(key,mapping) VALUES($1,$2)',[KEY,JSON.stringify(mapping)]);
    await db.query('COMMIT');return {alreadyCompleted:false,mapping};
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
