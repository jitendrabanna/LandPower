// Isolated browser-review database only. Never imported by the application server.
import { randomBytes,randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import { FixtureVerification, registeredCustomer } from './tests/verification-fixture.ts';
import { DatabaseService } from './service.ts';
import { application } from './http.ts';
import { grantRuntime } from './permissions.ts';
import { passwordHash,protection } from './security.ts';
const name='radiant_browse_review_'+randomBytes(8).toString('hex');
const manager=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL});
const ownerURL=new URL(process.env.MIGRATION_DATABASE_URL!),runtimeURL=new URL(process.env.DATABASE_URL!);ownerURL.pathname=runtimeURL.pathname='/'+name;
const owner=new Pool({connectionString:ownerURL.toString()}),runtime=new Pool({connectionString:runtimeURL.toString()});
if(!/^radiant_browse_review_[a-f0-9]{16}$/.test(name))throw Error('Invalid fixture name.');
await manager.query(`CREATE DATABASE "${name}"`);
for(const file of ['schema.sql','phase2.sql','customer-verification.sql','site-visits.sql','simplified-signup.sql'])await owner.query(readFileSync(new URL('./'+file,import.meta.url),'utf8'));
const db=await owner.connect();try{await grantRuntime(db);}finally{db.release();}
await owner.query("INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,'review.sales@example.test',$2,'sales','Isolated Review Sales')",[randomUUID(),await passwordHash('Fictional visit review passphrase!')]);
const service=new DatabaseService(runtime,protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex')),new FixtureVerification());
await registeredCustomer(service,{customer:{name:'Isolated Browse Customer',email:'review.customer@example.test',mobile:'+91 00000 00000',location:'Fictional City, India',aadhaar:'200000000001',pan:''},password:'Fictional browsing review passphrase!',acknowledge:true},'isolated-browse');
const server=application(service,'http://127.0.0.1:5288',false,'dist',{configured:false,search:async()=>[],reverse:async()=>[]});
await new Promise<void>(resolve=>server.listen(5288,'127.0.0.1',resolve));
console.log('Isolated venture browsing review: http://127.0.0.1:5288/ — commands: fail, restore, evidence, stop');
let stopping=false;async function stop(){if(stopping)return;stopping=true;await new Promise<void>(resolve=>server.close(()=>resolve()));await runtime.end();await owner.end();if(!/^radiant_browse_review_[a-f0-9]{16}$/.test(name))throw Error('Invalid fixture name.');await manager.query(`DROP DATABASE "${name}"`);await manager.end();process.exit(0);}
process.stdin.setEncoding('utf8');process.stdin.on('data',chunk=>{void (async()=>{
  const command=String(chunk).trim();
  if(command==='stop')await stop();
  if(command==='fail'){await owner.query("CREATE FUNCTION fail_visit_fixture() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated failure'; END $$; CREATE TRIGGER fail_visit BEFORE INSERT ON rt_site_visit_requests FOR EACH ROW EXECUTE FUNCTION fail_visit_fixture()");console.log('Isolated fixture persistence failure enabled.');}
  if(command==='restore'){await owner.query('DROP TRIGGER IF EXISTS fail_visit ON rt_site_visit_requests; DROP FUNCTION IF EXISTS fail_visit_fixture()');console.log('Isolated fixture persistence restored.');}
  if(command==='evidence'){const s=(await owner.query('SELECT state FROM rt_demo_journey WHERE id=1')).rows[0]?.state;console.log(JSON.stringify({enquiryContext:s?.sales.enquiries.map((e:{reference:string;ventureId:string;plotId:string;source:unknown})=>({reference:e.reference,ventureId:e.ventureId,plotId:e.plotId,source:e.source})),enquiries:s?.sales.enquiries.length??0,visits:s?.sales.visits.length??0,purchases:s?.purchases.length??0,receipts:(await owner.query('SELECT count(*) FROM rt_site_visit_requests')).rows[0].count}));}
})().catch(()=>console.error('Isolated fixture command failed.'));});process.stdin.resume();process.once('SIGINT',()=>void stop());process.once('SIGTERM',()=>void stop());
