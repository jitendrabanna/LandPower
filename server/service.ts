import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { ApiError, canonical, customerInput, exact, fail, hash, paise, password, passwordHash, passwordMatches, protection, text, token, uuid } from './security.ts';

type Actor = { id: string; role: 'admin'|'sales'|'customer'|'marketing'; name: string; customer_id: string|null; csrf: string; access_revision: number };
type Secrets = ReturnType<typeof protection>;
type Result = Record<string, unknown>;
const customerColumns = 'id, name, email, mobile, aadhaar_last4 AS "aadhaarLast4", pan_last4 AS "panLast4"';
const reservationColumns = 'id, reference, customer_id AS "customerId", customer_name AS "customerName", project_name AS "projectName", plot_number AS "plotNumber", price_paise::text AS "pricePaise", status, created_at AS "createdAt"';
export class DatabaseService {
  pool: Pool; secrets: Secrets;
  constructor(pool: Pool, secrets: Secrets) { this.pool = pool; this.secrets = secrets; }
  async transaction<T>(fn: (db: PoolClient) => Promise<T>): Promise<T> {
    const db = await this.pool.connect();
    try { await db.query('BEGIN'); const result = await fn(db); await db.query('COMMIT'); return result; }
    catch (e) { await db.query('ROLLBACK').catch(() => undefined); if ((e as {code?:string}).code === '23505') throw new ApiError(409, 'A matching account, customer, plot or reservation already exists. Review the existing record.'); throw e; }
    finally { db.release(); }
  }
  async actor(db: PoolClient, session: string, csrf?: string): Promise<Actor> {
    const {rows} = await db.query(`SELECT a.id,a.role,a.name,a.customer_id,a.access_revision,s.csrf FROM rt_accounts a JOIN rt_sessions s ON s.account_id=a.id
      WHERE s.token_hash=$1 AND s.expires_at>clock_timestamp() AND a.active AND a.access_revision=s.access_revision FOR SHARE OF a,s`, [hash(session)]);
    if (!rows[0]) fail(401, 'Sign in again to continue.');
    if (csrf !== undefined && csrf !== rows[0].csrf) fail(403, 'Session confirmation is invalid. Reload and sign in again.');
    return rows[0] as Actor;
  }
  staff(actor: Actor) { if (!['admin','sales'].includes(actor.role)) fail(403, 'Staff access is required.'); }
  admin(actor: Actor) { if (actor.role !== 'admin') fail(403, 'Project administration access is required.'); }
  permission(actor: Actor, action: string) {
    if(actor.role==='marketing')fail(403,'Marketing access is limited to assigned galleries.');
    if(action==='journey'){if(actor.role!=='customer')fail(403,'Customer access is required.');return;}
    if(['customer','invite'].includes(action))this.staff(actor);
    if(['project','plot'].includes(action))this.admin(actor);
    if(!['customer','invite','project','plot','reserve','cancelled'].includes(action))fail(404,'Action not found.');
  }
  async session(db: PoolClient, accountId: string) {
    const raw = token(), csrf = token();
    await db.query(`INSERT INTO rt_sessions(token_hash,account_id,access_revision,csrf,expires_at)
      SELECT $1,id,access_revision,$3,clock_timestamp()+interval '8 hours' FROM rt_accounts WHERE id=$2 AND active`, [hash(raw),accountId,csrf]);
    return raw;
  }
  async limit(key: string, maximum = 12) {
    const k = this.secrets.lookup(key);
    const {rows} = await this.pool.query(`INSERT INTO rt_login_limits(key,attempts) VALUES($1,1) ON CONFLICT(key) DO UPDATE
      SET attempts=CASE WHEN rt_login_limits.window_start<clock_timestamp()-interval '15 minutes' THEN 1 ELSE rt_login_limits.attempts+1 END,
      window_start=CASE WHEN rt_login_limits.window_start<clock_timestamp()-interval '15 minutes' THEN clock_timestamp() ELSE rt_login_limits.window_start END RETURNING attempts`, [k]);
    if (rows[0].attempts > maximum) fail(429, 'Too many attempts. Try again in 15 minutes.');
  }
  async signIn(input: unknown, address: string) {
    const b = exact(input, ['login','password']), login = text(b.login,'Email or staff login',254).toLowerCase();
    if(typeof b.password!=='string'||!b.password||b.password.length>128)fail(400,'Enter your password.');
    const p = b.password as string;
    await this.limit(`ip:${address}`,60); await this.limit(`login:${login}`);
    const {rows} = await this.pool.query('SELECT id,password_hash,active FROM rt_accounts WHERE login=$1',[login]);
    // Use the same scrypt work for nonexistent accounts; no account enumeration message.
    const dummy = 'scrypt-v1:'+'00'.repeat(16)+':'+'00'.repeat(64);
    const valid = await passwordMatches(p, rows[0]?.password_hash || dummy);
    if (!valid || !rows[0]?.active) fail(401,'Sign-in details are incorrect or access is unavailable.');
    return this.transaction(async db => {
      const {rows: current} = await db.query('SELECT id FROM rt_accounts WHERE id=$1 AND active AND password_hash=$2 FOR UPDATE',[rows[0].id,rows[0].password_hash]);
      if (!current.length) fail(401,'Sign-in details changed. Please sign in again.');
      return this.session(db, rows[0].id);
    });
  }
  async insertCustomer(db: PoolClient, v: ReturnType<typeof customerInput>) {
    const id = randomUUID();
    await db.query(`INSERT INTO rt_customers(id,name,email,mobile,aadhaar_cipher,aadhaar_lookup,aadhaar_last4,pan_cipher,pan_last4) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [id,v.name,v.email,v.mobile,this.secrets.seal(v.aadhaar,`${id}:aadhaar`),this.secrets.lookup(`aadhaar:${v.aadhaar}`),v.aadhaar.slice(-4),v.pan?this.secrets.seal(v.pan,`${id}:pan`):null,v.pan?v.pan.slice(-4):null]);
    return id;
  }
  async signUp(input: unknown, address: string) {
    const b = exact(input,['customer','password','acknowledge']);
    if (b.acknowledge !== true) fail(400,'Confirm the customer information notice.');
    const c = customerInput(b.customer), p = password(b.password);
    await this.limit(`signup:${address}`,10);
    const encrypted = await passwordHash(p);
    return this.transaction(async db => {
      const customerId = await this.insertCustomer(db,c), id = randomUUID();
      await db.query('INSERT INTO rt_accounts(id,login,password_hash,role,name,customer_id) VALUES($1,$2,$3,$4,$5,$6)',[id,c.email,encrypted,'customer',c.name,customerId]);
      await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[id,'customer_registered',customerId]);
      return this.session(db,id);
    });
  }
  async activate(input: unknown, address: string) {
    const b = exact(input,['code','password']); const code = text(b.code,'Activation code',100), p = password(b.password);
    await this.limit(`activate:${address}`,10); const encrypted = await passwordHash(p);
    return this.transaction(async db => {
      const {rows} = await db.query(`SELECT i.customer_id,c.email,c.name FROM rt_invitations i JOIN rt_customers c ON c.id=i.customer_id WHERE i.token_hash=$1 AND i.expires_at>clock_timestamp() FOR UPDATE OF i,c`,[hash(code)]);
      if (!rows.length) fail(400,'The activation code is invalid or expired.');
      const id=randomUUID(), c=rows[0];
      await db.query('INSERT INTO rt_accounts(id,login,password_hash,role,name,customer_id) VALUES($1,$2,$3,$4,$5,$6)',[id,c.email,encrypted,'customer',c.name,c.customer_id]);
      await db.query('DELETE FROM rt_invitations WHERE token_hash=$1',[hash(code)]);
      await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[id,'customer_activated',c.customer_id]);
      return this.session(db,id);
    });
  }
  async me(session: string) {
    return this.transaction(async db => {
      const a=await this.actor(db,session);
      const customer=a.customer_id?(await db.query(`SELECT ${customerColumns} FROM rt_customers WHERE id=$1`,[a.customer_id])).rows[0]:null;
      return {id:a.id,name:a.name,role:a.role,csrf:a.csrf,customer};
    });
  }
  async signOut(session: string, csrf: string) {
    return this.transaction(async db=> {await this.actor(db,session,csrf); await db.query('DELETE FROM rt_sessions WHERE token_hash=$1',[hash(session)]); return {signedOut:true};});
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
      return (await db.query(`SELECT ${customerColumns} FROM rt_customers WHERE strpos(lower(name),lower($1))>0 OR strpos(lower(email),lower($1))>0 OR strpos(mobile,$1)>0 ORDER BY name,id LIMIT 50`,[q])).rows;
    });
  }
  async reservations(session: string) {
    return this.transaction(async db=> {const a=await this.actor(db,session); if(a.role==='marketing')fail(403,'Reservation access is not permitted.'); return (await db.query(`SELECT ${reservationColumns} FROM rt_reservations ${a.role==='customer'?'WHERE customer_id=$1':''} ORDER BY created_at DESC,id DESC`,a.role==='customer'?[a.customer_id]:[])).rows;});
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
    return this.transaction(async db=> {
      const a=await this.actor(db,session,csrf);
      this.permission(a,action);
      if(action==='cancelled')fail(404,'Action not found.');
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[op]);
      const prior=(await db.query('SELECT actor_id,action,fingerprint,result FROM rt_operations WHERE id=$1',[op])).rows[0];
      if(prior){if(prior.actor_id!==a.id||prior.action!==action||prior.fingerprint!==fingerprint)fail(409,'Operation identity has already been used for different content.');return prior.result as Result;}
      const result=await this.apply(db,a,action,body.data);
      await db.query('INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,$3,$4,$5)',[op,a.id,action,fingerprint,JSON.stringify(result)]);
      await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[a.id,action,result.id]);
      return result;
    });
  }
  async apply(db: PoolClient, a: Actor, action: string, input: unknown): Promise<Result> {
    if(action==='customer') return {id:await this.insertCustomer(db,customerInput(input))};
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
      const b=exact(input,['customerId']), id=uuid(b.customerId);
      if(!(await db.query('SELECT id FROM rt_customers WHERE id=$1 FOR UPDATE',[id])).rows.length)fail(404,'Customer not found.');
      if((await db.query('SELECT id FROM rt_accounts WHERE customer_id=$1',[id])).rows.length)fail(409,'This customer already has sign-in access.');
      const code=token();
      await db.query(`INSERT INTO rt_invitations(token_hash,customer_id,token_cipher,expires_at,created_by) VALUES($1,$2,$3,clock_timestamp()+interval '24 hours',$4)
        ON CONFLICT(customer_id) DO UPDATE SET token_hash=EXCLUDED.token_hash,token_cipher=EXCLUDED.token_cipher,expires_at=EXCLUDED.expires_at,created_by=EXCLUDED.created_by`,[hash(code),id,this.secrets.seal(code,`${id}:invitation`),a.id]);
      return {id,invitation:hash(code)};
    }
    const b=exact(input,['customerId','plotId','expectedRevision','acknowledge']);
    if(b.acknowledge!==true)fail(400,'Confirm the reservation terms.');
    const customerId=uuid(b.customerId), plotId=uuid(b.plotId);
    if(a.role==='customer'&&a.customer_id!==customerId)fail(403,'You can reserve only for your own account.');
    const customer=(await db.query('SELECT id,name FROM rt_customers WHERE id=$1 FOR SHARE',[customerId])).rows[0];
    if(!customer)fail(404,'Customer not found.');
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
    return this.transaction(async db=> {const a=await this.actor(db,session);this.staff(a); const {rows}=await db.query('SELECT token_cipher,customer_id,expires_at FROM rt_invitations WHERE token_hash=$1 AND created_by=$2 AND expires_at>clock_timestamp()',[invitation,a.id]);if(!rows.length)fail(404,'Activation code is expired or replaced.');return {code:this.secrets.open(rows[0].token_cipher,`${rows[0].customer_id}:invitation`),expiresAt:rows[0].expires_at};});
  }
}
