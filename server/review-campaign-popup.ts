// Isolated browser-review database only. Never imported by the application server.
import { randomBytes,randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import { DatabaseService } from './service.ts';
import { WorkspaceService } from './workspace.ts';
import { application } from './http.ts';
import { grantRuntime } from './permissions.ts';
import { passwordHash,protection } from './security.ts';
const name='radiant_campaign_review_'+randomBytes(8).toString('hex');
const manager=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL});
const ownerURL=new URL(process.env.MIGRATION_DATABASE_URL!),runtimeURL=new URL(process.env.DATABASE_URL!);ownerURL.pathname=runtimeURL.pathname='/'+name;
const owner=new Pool({connectionString:ownerURL.toString()}),runtime=new Pool({connectionString:runtimeURL.toString()});
if(!/^radiant_campaign_review_[a-f0-9]{16}$/.test(name))throw Error('Invalid fixture name.');
await manager.query(`CREATE DATABASE "${name}"`);
for(const file of ['schema.sql','phase2.sql','customer-verification.sql','site-visits.sql','simplified-signup.sql'])await owner.query(readFileSync(new URL('./'+file,import.meta.url),'utf8'));
const db=await owner.connect();try{await grantRuntime(db);}finally{db.release();}
await owner.query("INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,'review.sales@example.test',$2,'sales','Isolated Review Sales')",[randomUUID(),await passwordHash('Fictional visit review passphrase!')]);
const service=new DatabaseService(runtime,protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex')));
await owner.query("INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,'review.admin@example.test',$2,'admin','Isolated Review Admin')",[randomUUID(),await passwordHash('Fictional campaign review passphrase!')]);
const workspace=new WorkspaceService(service),session=await service.signIn({login:'review.admin@example.test',password:'Fictional campaign review passphrase!'},'fixture'),actor=await service.me(session);
const context=await workspace.read(session,'campaigns'),campaignId=context.catalog.marketing!.campaigns.find(c=>c.ventureId==='grove')!.id;
async function campaignAction(action:string,changes:Record<string,unknown>={}){const s=await workspace.read(session,'campaigns'),c=s.catalog.marketing!.campaigns.find(c=>c.id===campaignId)!,id=randomUUID();const out=await workspace.change(session,actor.csrf,{operationId:id,module:'campaigns',action:'marketing',request:{requestId:'REQ-'+id,campaignId,expectedRevision:c.revision,generation:s.generation,actorId:actor.id,contextEpoch:s.workspace.context.epoch,action,changes}});if(!(out.result as {ok:boolean}).ok)throw Error('Fixture campaign action failed.');}
await campaignAction('pause');await campaignAction('save',{message:'Explore your possibilities at River Oaks Phase-II.',presentation:{eyebrow:'NEW YEAR 2027',headline:'A New Year. A Place to Begin.',details:'Isolated fictional preview. The base-price discount applies to eligible selected plots only.',priority:10}});await campaignAction('resume');
const server=application(service,'http://127.0.0.1:5287',false,'dist',{configured:false,search:async()=>[],reverse:async()=>[]});
await new Promise<void>(resolve=>server.listen(5287,'127.0.0.1',resolve));
console.log('Isolated campaign review: http://127.0.0.1:5287/ — commands: pause, resume, evidence, stop');
let stopping=false;async function stop(){if(stopping)return;stopping=true;await new Promise<void>(resolve=>server.close(()=>resolve()));await runtime.end();await owner.end();if(!/^radiant_campaign_review_[a-f0-9]{16}$/.test(name))throw Error('Invalid fixture name.');await manager.query(`DROP DATABASE "${name}"`);await manager.end();process.exit(0);}
process.stdin.setEncoding('utf8');process.stdin.on('data',chunk=>{void (async()=>{
  const command=String(chunk).trim();
  if(command==='stop')await stop();
  if(command==='pause'||command==='resume'){await campaignAction(command);console.log('Isolated campaign '+command+' completed.');}
  if(command==='fail'){await owner.query("CREATE FUNCTION fail_visit_fixture() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated failure'; END $$; CREATE TRIGGER fail_visit BEFORE INSERT ON rt_site_visit_requests FOR EACH ROW EXECUTE FUNCTION fail_visit_fixture()");console.log('Isolated fixture persistence failure enabled.');}
  if(command==='restore'){await owner.query('DROP TRIGGER IF EXISTS fail_visit ON rt_site_visit_requests; DROP FUNCTION IF EXISTS fail_visit_fixture()');console.log('Isolated fixture persistence restored.');}
  if(command==='evidence'){const s=(await owner.query('SELECT state FROM rt_demo_journey WHERE id=1')).rows[0]?.state;console.log(JSON.stringify({campaigns:s?.catalog.marketing?.campaigns.map((c:{id:string;status:string;revision:number})=>({id:c.id,status:c.status,revision:c.revision})),attribution:s?.sales.enquiries.map((e:{reference:string;source:unknown})=>({reference:e.reference,source:e.source})),enquiries:s?.sales.enquiries.length??0,visits:s?.sales.visits.length??0,purchases:s?.purchases.length??0,receipts:(await owner.query('SELECT count(*) FROM rt_site_visit_requests')).rows[0].count}));}
})().catch(()=>console.error('Isolated fixture command failed.'));});process.stdin.resume();process.once('SIGINT',()=>void stop());process.once('SIGTERM',()=>void stop());
