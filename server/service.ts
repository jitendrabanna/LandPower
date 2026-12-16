import {customerAccess,requireCustomerAccess} from './customer-access.ts';
import {WhatsAppService} from './whatsapp.ts';
import type {WaBusinessInput} from '../src/domain/whatsappBusiness.ts';
import {botCheckpoint,botReplay} from './bot-protection.ts';
import {currentAccountContact} from './account-contacts.ts';
import {runtimeOutboundAdapters,assertAdapterIsolation} from './outbound-adapters.ts';
import type {OutboundAdapters} from './outbound-adapters.ts';
import { randomUUID } from 'node:crypto';
import { CustomerActivation } from './customer-activation.ts';
import { CustomerSignup } from './signup.ts';
import { verificationProvider } from './customer-providers.ts';
import type { VerificationProvider } from './customer-providers.ts';
import type { Pool, PoolClient } from 'pg';
import { ACCOUNT_ROLES } from '../src/domain/accountAccess.ts';
import { effectiveModules,effectivePermissions,permissionAllowed,validOverrides } from '../src/domain/accountPermissions.ts';
import type { PermissionOverrides } from '../src/domain/accountPermissions.ts';
import type { AccountRole } from '../src/domain/accountAccess.ts';
import { ApiError, canonical, customerInput, exact, fail, hash, internationalPhone, paise, passwordMatches, protection, text, token, uuid } from './security.ts';

export type Actor = { id: string; role: AccountRole; name: string; customer_id: string|null; source_profile_id:string|null; csrf: string; access_revision: number;permission_overrides:PermissionOverrides };
type Secrets = ReturnType<typeof protection>;
type Result = Record<string, unknown>;
const customerColumns = 'id, name, email, mobile, location, aadhaar_last4 AS "aadhaarLast4", pan_last4 AS "panLast4", email_verified_at AS "emailVerifiedAt", phone_verified_at AS "phoneVerifiedAt", created_at AS "createdAt"';
const reservationColumns = 'id, reference, customer_id AS "customerId", customer_name AS "customerName", project_name AS "projectName", plot_number AS "plotNumber", price_paise::text AS "pricePaise", status, created_at AS "createdAt"';
export class DatabaseService {
  outbound:OutboundAdapters; pool: Pool; secrets: Secrets; activation:CustomerActivation;signup:CustomerSignup;
  constructor(pool: Pool, secrets: Secrets, provider:VerificationProvider=verificationProvider(),outbound:OutboundAdapters=runtimeOutboundAdapters()) {
    assertAdapterIsolation(pool.options.connectionString,outbound);this.outbound=outbound;
    if(provider.testOnly){const url=pool.options.connectionString?new URL(pool.options.connectionString):null;
      if(!url||!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||!/^\/radiant_signup_(test|review)_[a-f\d]{16}$/.test(url.pathname))throw Error('Simulated verification requires an isolated local signup test database.');}
    this.pool = pool; this.secrets = secrets; this.activation=new CustomerActivation(this,provider);this.signup=new CustomerSignup(this,provider);
  }
  whatsapp:WhatsAppService|null=null;
  async business(db:PoolClient,input:WaBusinessInput){this.whatsapp??=new WhatsAppService(this,process.env.APP_ORIGIN||'http://127.0.0.1:5183');return this.whatsapp.business(db,input);}
  async transaction<T>(fn: (db: PoolClient) => Promise<T>): Promise<T> {
    const db = await this.pool.connect();
    try { await db.query('BEGIN'); const result = await fn(db); await db.query('COMMIT'); return result; }
    catch (e) { await db.query('ROLLBACK').catch(() => undefined); if ((e as {code?:string}).code === '23505') throw new ApiError(409, 'A matching account, customer, plot or reservation already exists. Review the existing record.'); throw e; }
    finally { db.release(); }
  }
  async actor(db: PoolClient, session: string, csrf?: string, allowDisabledCustomer=false): Promise<Actor> {
    const {rows} = await db.query(`SELECT a.id,a.role,a.name,a.customer_id,a.source_profile_id,a.access_revision,a.permission_overrides,s.csrf FROM rt_accounts a JOIN rt_sessions s ON s.account_id=a.id
      WHERE s.token_hash=$1 AND s.expires_at>clock_timestamp() AND a.active AND a.access_revision=s.access_revision FOR SHARE OF a,s`, [hash(session)]);
    if (!rows[0]||!ACCOUNT_ROLES.includes(rows[0].role)||!validOverrides(rows[0].permission_overrides)) fail(401, 'Sign in again to continue.');
    if (csrf !== undefined && csrf !== rows[0].csrf) fail(403, 'Session confirmation is invalid. Reload and sign in again.');
    if(rows[0].role==='customer'&&!allowDisabledCustomer)await requireCustomerAccess(db,true,true);
    return rows[0] as Actor;
  }
  staff(actor: Actor,action='view') { if (!['admin','sales'].includes(actor.role)) fail(403, 'Staff access is required.');this.moduleAccess(actor,'sales',action); }
  admin(actor: Actor) { if (actor.role !== 'admin') fail(403, 'Project administration access is required.'); }
  moduleAccess(actor:Actor,module:unknown,action='view'){if(!permissionAllowed(actor.role,actor.permission_overrides,module,action))fail(403,'Your current access does not permit this workspace action.');}
  permission(actor: Actor, action: string) {
    if(action==='inventory-change'){this.moduleAccess(actor,'workspace','change');return;}
    if(action==='website-appearance'||action==='customer-access'){this.admin(actor);this.moduleAccess(actor,'administration','change');return;}
    if(action==='administration:user'){this.admin(actor);return;}
    if(action.startsWith('workspace:')){const modules:Record<string,string[]>={inventory:['workspace'],marketing:['campaigns'],sales:['sales'],finance:['finance'],documents:['documents'],registration:['registration'],support:['support'],bank:['bank-loans'],website:['website-content'],administration:['administration']};if(!modules[action.slice(10)]?.some(m=>permissionAllowed(actor.role,actor.permission_overrides,m,'change')))fail(403,'This outcome is unavailable to your current access.');return;}
    if(action==='request-integrations'){if(actor.role!=='customer')this.staff(actor,'change');return;}
    if(action==='sales-workspace'||action==='sales-documents'||action==='sales-approvals'){this.staff(actor,'change');return;}
    if(action==='request-workspace'){if(actor.role==='customer')return;this.staff(actor,'change');return;}
    if(action==='gallery'){if(!['admin','marketing'].includes(actor.role))fail(403,'Gallery access is unavailable.');this.moduleAccess(actor,'campaigns','change');return;}
    if(action==='journey'||action==='booking-request'){if(actor.role!=='customer')fail(403,'Customer access is required.');return;}
    if(['customer','invite'].includes(action))this.staff(actor,'change');
    if(['project','plot'].includes(action))this.admin(actor);
    if(action==='reserve'&&!['customer','admin','sales'].includes(actor.role))fail(403,'Booking access is unavailable.');
    if(action==='reserve'&&actor.role!=='customer')this.staff(actor,'change');
    if(!['customer','invite','project','plot','reserve','cancelled'].includes(action))fail(404,'Action not found.');
  }
  async session(db: PoolClient, accountId: string) {
    const raw = token(), csrf = token();
    await db.query(`INSERT INTO rt_sessions(token_hash,account_id,access_revision,csrf,expires_at)
      SELECT $1,id,access_revision,$3,clock_timestamp()+interval '8 hours' FROM rt_accounts WHERE id=$2 AND active`, [hash(raw),accountId,csrf]);
    return raw;
  }
  async limit(key: string, maximum = 12, connection:Pool|PoolClient=this.pool) {
    if(botReplay())return; // Internal second validation pass; never a request-supplied flag.
    const k = this.secrets.lookup(key);
    const {rows} = await connection.query(`INSERT INTO rt_login_limits(key,attempts) VALUES($1,1) ON CONFLICT(key) DO UPDATE
      SET attempts=CASE WHEN rt_login_limits.window_start<clock_timestamp()-interval '15 minutes' THEN 1 ELSE rt_login_limits.attempts+1 END,
      window_start=CASE WHEN rt_login_limits.window_start<clock_timestamp()-interval '15 minutes' THEN clock_timestamp() ELSE rt_login_limits.window_start END RETURNING attempts`, [k]);
    if (rows[0].attempts > maximum) fail(429, 'Too many attempts. Try again in 15 minutes.');
  }
  async signIn(input: unknown, address: string, existingSession='') {
    const b = exact(input, ['login','password','entry']), supplied = text(b.login,'Username, email or mobile',254).toLowerCase();
    if(b.entry!==undefined&&!['customer','employee'].includes(String(b.entry)))fail(400,'Choose Customer or Employee Login.');
    if(b.entry==='customer')await requireCustomerAccess(this.pool);
    const login=supplied.startsWith('+')?internationalPhone(supplied):supplied;
    if(typeof b.password!=='string'||!b.password||b.password.length>128)fail(400,'Enter your password.');
    const p = b.password as string;
    await this.limit(`ip:${address}`,60); await this.limit(`login:${login}`);
    const {rows} = await this.pool.query('SELECT a.id,a.password_hash,a.active,a.role FROM rt_accounts a JOIN rt_login_aliases l ON l.account_id=a.id WHERE l.login=$1 AND l.enabled',[login]);
    // Use the same scrypt work for nonexistent accounts; no account enumeration message.
    const dummy = 'scrypt-v1:'+'00'.repeat(16)+':'+'00'.repeat(64);
    const valid = await passwordMatches(p, rows[0]?.password_hash || dummy);
    if (!valid || !rows[0]?.active) fail(401,'Sign-in details are incorrect or access is unavailable.');
    if(b.entry&&(b.entry==='customer')!==(rows[0].role==='customer'))fail(403,rows[0].role==='customer'?'Use Customer Login for this account.':'Use Employee Login for this account.');
    return this.transaction(async db => {
      const {rows: current} = await db.query('SELECT id,role FROM rt_accounts WHERE id=$1 AND active AND password_hash=$2 FOR UPDATE',[rows[0].id,rows[0].password_hash]);
      if (!current.length) fail(401,'Sign-in details changed. Please sign in again.');
      if(b.entry&&(b.entry==='customer')!==(current[0].role==='customer'))fail(403,current[0].role==='customer'?'Use Customer Login for this account.':'Use Employee Login for this account.');
      if(current[0].role==='customer')await requireCustomerAccess(db,true,true);
      if(existingSession){
        const old=(await db.query('SELECT s.account_id,a.role FROM rt_sessions s JOIN rt_accounts a ON a.id=s.account_id WHERE s.token_hash=$1 AND s.expires_at>clock_timestamp()',[hash(existingSession)])).rows[0];
        if(old&&old.account_id!==rows[0].id){
          // A disabled customer session has no account-menu sign-out control. Allow
          // this browser to replace it only after authenticating staff credentials.
          if(old.role!=='customer'||current[0].role==='customer'||(await customerAccess(db,true)).customerLoginEnabled)fail(409,'Sign out of the current account before signing in to another account.');
        }
      }
      await botCheckpoint(db,rows[0].id,undefined,undefined,current[0].role==='admin');
      if(existingSession)await db.query('DELETE FROM rt_sessions WHERE token_hash=$1',[hash(existingSession)]);
      await db.query('UPDATE rt_accounts SET last_sign_in_at=clock_timestamp() WHERE id=$1',[rows[0].id]);
      return this.session(db, rows[0].id);
    });
  }
  async insertCustomer(db: PoolClient, v: ReturnType<typeof customerInput>) {
    const id = randomUUID();
    await db.query(`INSERT INTO rt_customers(id,name,email,mobile,aadhaar_cipher,aadhaar_lookup,aadhaar_last4,pan_cipher,pan_last4,location) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [id,v.name,v.email,v.mobile,this.secrets.seal(v.aadhaar,`${id}:aadhaar`),this.secrets.lookup(`aadhaar:${v.aadhaar}`),v.aadhaar.slice(-4),v.pan?this.secrets.seal(v.pan,`${id}:pan`):null,v.pan?v.pan.slice(-4):null,v.location||null]);
    return id;
  }
  async signUp(input: unknown, address: string) {
    return this.signup.request(input,address);
  }
  async activate(input: unknown, address: string) {
    return this.activation.complete(input,address);
  }
  async me(session: string) {
    return this.transaction(async db => {
      const a=await this.actor(db,session);
      const contact=await currentAccountContact(db,a.id);
      const customer=a.customer_id?(await db.query(`SELECT ${customerColumns} FROM rt_current_customer_contacts WHERE id=$1`,[a.customer_id])).rows[0]:null;
      return {id:a.id,name:a.name,role:a.role,csrf:a.csrf,contact,accessRevision:a.access_revision,modules:effectiveModules(a.role,a.permission_overrides),permissions:effectivePermissions(a.role,a.permission_overrides),customer};
    });
  }
  async signOut(session: string, csrf: string) {
    return this.transaction(async db=> {await this.actor(db,session,csrf,true); await db.query('DELETE FROM rt_sessions WHERE token_hash=$1',[hash(session)]); return {signedOut:true};});
  }
  async catalogue() {
    return this.transaction(async db=> {
      await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
      const projects=(await db.query('SELECT id,name,location,description,revision FROM rt_projects ORDER BY created_at,id')).rows;
      const plots=(await db.query(`SELECT p.id,p.project_id AS "projectId",p.number,p.area,p.price_paise::text AS "pricePaise",p.revision,
        CASE WHEN r.id IS NOT NULL THEN 'Reserved' ELSE p.status END AS status FROM rt_plots p LEFT JOIN rt_reservations r ON r.plot_id=p.id ORDER BY p.created_at,p.id`)).rows;
      return {projects,plots};
    });
  }
  async customers(session: string, query: string) {
    return this.transaction(async db=>{
      this.staff(await this.actor(db,session)); const q=text(query,'Search',100);
      if(q.length<2) fail(400,'Enter at least two characters to search customers.');
      return (await db.query(`SELECT ${customerColumns} FROM rt_current_customer_contacts WHERE strpos(lower(name),lower($1))>0 OR strpos(lower(email),lower($1))>0 OR strpos(mobile,$1)>0 ORDER BY name,id LIMIT 50`,[q])).rows;
    });
  }
  async customerDirectory(session:string,query:string,pageValue:string) {
    const q=text(query,'Search',100,false);
    if(!/^[1-9]\d{0,5}$/.test(pageValue))fail(400,'Choose a valid customer page.');
    const page=Number(pageValue),pageSize=25;
    return this.transaction(async db=>{
      await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
      this.staff(await this.actor(db,session));
      const predicate="($1='' OR strpos(lower(name),lower($1))>0 OR strpos(lower(email),lower($1))>0 OR strpos(mobile,$1)>0 OR strpos(lower(coalesce(location,'')),lower($1))>0)";
      const total=Number((await db.query('SELECT count(*) FROM rt_current_customer_contacts WHERE '+predicate,[q])).rows[0].count);
      const rows=(await db.query(`SELECT ${customerColumns}, EXISTS(SELECT 1 FROM rt_accounts a WHERE a.customer_id=rt_current_customer_contacts.id AND a.active) AS "accountActive", EXISTS(SELECT 1 FROM rt_accounts a WHERE a.customer_id=rt_current_customer_contacts.id) AS "hasAccount" FROM rt_current_customer_contacts WHERE ${predicate} ORDER BY lower(name),id LIMIT $2 OFFSET $3`,[q,pageSize,(page-1)*pageSize])).rows;
      return {rows,total,page,pageSize};
    });
  }
  async reservations(session: string) {
    return this.transaction(async db=> {const a=await this.actor(db,session); if(a.role!=='customer')this.staff(a); return (await db.query(`SELECT ${reservationColumns} FROM rt_reservations ${a.role==='customer'?'WHERE customer_id=$1':''} ORDER BY created_at DESC,id DESC`,a.role==='customer'?[a.customer_id]:[])).rows;});
  }
  async outcome(session: string, operationId: string) {
    return this.transaction(async db=> {const a=await this.actor(db,session); const {rows}=await db.query('SELECT action,result,created_at AS "createdAt" FROM rt_operations WHERE id=$1 AND actor_id=$2',[uuid(operationId),a.id]); if(!rows.length)fail(404,'No committed result was found for this account.'); this.permission(a,rows[0].action);return rows[0];});
  }
  async recover(session: string, csrf: string, input: unknown) {
    const b=exact(input,['operationId']),id=uuid(b.operationId);
    return this.transaction(async db=>{
      const a=await this.actor(db,session,csrf);
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[id]);
      const prior=(await db.query('SELECT actor_id,action,result FROM rt_operations WHERE id=$1',[id])).rows[0];
      if(prior){if(prior.actor_id!==a.id)fail(403,'This operation is unavailable.');this.permission(a,prior.action);return {action:prior.action,result:prior.result};}
      // Tombstone an uncommitted invocation. A delayed original cannot commit after recovery declares it absent.
      await db.query('INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,$3,$4,$5)',[id,a.id,'cancelled','',JSON.stringify({cancelled:true})]);
      return {action:'cancelled',result:{cancelled:true}};
    });
  }
  async mutate(session: string, csrf: string, action: string, input: unknown) {
    const body=exact(input,['operationId','data']), op=uuid(body.operationId);
    // HMAC protects identity-containing operation fingerprints against offline guessing.
    const fingerprint=this.secrets.lookup(canonical({action,data:body.data}));
    const committed=await this.transaction(async db=> {
      const a=await this.actor(db,session,csrf);
      this.permission(a,action);
      // Dedicated operations can be recovered here, never dispatched as reservations.
      if(!['customer','invite','project','plot','reserve'].includes(action))fail(404,'Action not found.');
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[op]);
      const prior=(await db.query('SELECT actor_id,action,fingerprint,result FROM rt_operations WHERE id=$1',[op])).rows[0];
      if(prior){if(prior.actor_id!==a.id||prior.action!==action||prior.fingerprint!==fingerprint)fail(409,'Operation identity has already been used for different content.');return prior.result as Result;}
      const result=await this.apply(db,a,action,body.data);
      await db.query('INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,$3,$4,$5)',[op,a.id,action,fingerprint,JSON.stringify(result)]);
      await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[a.id,action,result.id]);
      if(action!=='invite')await this.business(db,{operationId:op,type:action==='customer'?'customer_created':action==='project'||action==='plot'?'inventory_updated':'reservation_received',entity:action==='customer'?'customer':action==='project'?'venture':action==='plot'?'plot':'reservation',entityId:String(result.id),reference:typeof result.reference==='string'?result.reference:undefined,actorId:a.id});
      return result;
    });
    if(action==='invite')return {...committed,delivery:await this.activation.staffEmail(session,csrf,String(committed.id),op)};
    return committed;
  }
  async apply(db: PoolClient, a: Actor, action: string, input: unknown): Promise<Result> {
    if(action==='customer') {
      const value=customerInput(input);value.mobile=internationalPhone(value.mobile);
      if(!value.location)fail(400,'Enter the customer city, state and country.');
      return {id:await this.insertCustomer(db,value)};
    }
    if(action==='project') {
      const b=exact(input,['name','location','description']), id=randomUUID();
      await db.query('INSERT INTO rt_projects(id,name,location,description,created_by) VALUES($1,$2,$3,$4,$5)',[id,text(b.name,'Project name',120),text(b.location,'Location',160),text(b.description,'Description',600,false),a.id]);
      return {id};
    }
    if(action==='plot') {
      const b=exact(input,['projectId','number','area','price','status']), id=randomUUID(), projectId=uuid(b.projectId);
      if(!['Available','Held','Restricted'].includes(String(b.status)))fail(400,'Choose an allowed initial plot status.');
      if(!(await db.query('SELECT id FROM rt_projects WHERE id=$1 FOR SHARE',[projectId])).rows.length)fail(404,'Project not found.');
      await db.query('INSERT INTO rt_plots(id,project_id,number,area,price_paise,status) VALUES($1,$2,$3,$4,$5,$6)',[id,projectId,text(b.number,'Plot number',40),text(b.area,'Area description',100),paise(b.price),b.status]);
      return {id};
    }
    if(action==='invite') {
      this.activation.ready();
      const b=exact(input,['customerId']), id=uuid(b.customerId);
      if(!(await db.query('SELECT id FROM rt_customers WHERE id=$1 FOR UPDATE',[id])).rows.length)fail(404,'Customer not found.');
      if((await db.query('SELECT id FROM rt_accounts WHERE customer_id=$1',[id])).rows.length)fail(409,'This customer already has sign-in access.');
      await db.query('INSERT INTO rt_customer_activation(customer_id) VALUES($1) ON CONFLICT(customer_id) DO NOTHING',[id]);
      return {id,activation:'Email activation requested'};
    }
    const b=exact(input,['customerId','plotId','expectedRevision','acknowledge']);
    if(b.acknowledge!==true)fail(400,'Confirm the reservation terms.');
    const customerId=uuid(b.customerId), plotId=uuid(b.plotId);
    if(a.role==='customer'&&a.customer_id!==customerId)fail(403,'You can reserve only for your own account.');
    const customer=(await db.query('SELECT id,name,aadhaar_last4,aadhaar_lookup FROM rt_customers WHERE id=$1 FOR SHARE',[customerId])).rows[0];
    if(!customer)fail(404,'Customer not found.');
    if(!customer.aadhaar_last4||!customer.aadhaar_lookup)fail(400,'Booking identity information has not been supplied. Contact the team before reserving.');
    const plot=(await db.query(`SELECT p.*,v.name AS project_name FROM rt_plots p JOIN rt_projects v ON v.id=p.project_id WHERE p.id=$1 FOR UPDATE OF p`,[plotId])).rows[0];
    if(!plot)fail(404,'Plot not found.');
    if(!Number.isSafeInteger(b.expectedRevision)||plot.revision!==b.expectedRevision)fail(409,'Plot details changed. Refresh and review the current details.');
    if(plot.status!=='Available'||(await db.query('SELECT id FROM rt_reservations WHERE plot_id=$1',[plotId])).rows.length)fail(409,'This plot is no longer available.');
    const id=randomUUID(), reference='RT-RES-'+id.toUpperCase();
    await db.query(`INSERT INTO rt_reservations(id,reference,customer_id,plot_id,project_id,created_by,customer_name,project_name,plot_number,price_paise) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,[id,reference,customerId,plotId,plot.project_id,a.id,customer.name,plot.project_name,plot.number,plot.price_paise]);
    await db.query("UPDATE rt_plots SET status='Reserved',revision=revision+1 WHERE id=$1",[plotId]);
    return {id,reference,status:'Awaiting payment verification'};
  }
  async invitation(session: string, invitation: string) {
    return this.transaction(async db=> {this.staff(await this.actor(db,session));void invitation;fail(410,'Activation codes are delivered to the customer email and are not visible to employees.');});
  }
}
