// Test-only companion for runners without an interactive stdin. Never targets the application DB.
import { Pool } from 'pg';
const command=process.argv[2];if(!['unavailable','restore','evidence','cleanup','hold'].includes(command))throw Error('Choose a fixture command.');
const manager=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL});
try{
  const rows=(await manager.query("SELECT datname FROM pg_database WHERE datname LIKE 'radiant_campaign_review_%'")).rows;
  if(rows.length!==1||!/^radiant_campaign_review_[a-f0-9]{16}$/.test(rows[0].datname))throw Error('Expected exactly one isolated campaign review database.');
  const name=rows[0].datname as string;
  if(command==='cleanup'){await manager.query(`DROP DATABASE "${name}"`);console.log('Isolated review database removed.');}
  else{const url=new URL(process.env.MIGRATION_DATABASE_URL!);url.pathname='/'+name;const db=new Pool({connectionString:url.toString()});try{
    if(command==='hold')await db.query('BEGIN; LOCK TABLE rt_demo_journey IN ACCESS EXCLUSIVE MODE; SELECT pg_sleep(30); COMMIT');
    if(command==='unavailable')await db.query("CREATE TABLE review_catalog_backup AS SELECT state->'catalog' AS catalog FROM rt_demo_journey WHERE id=1; UPDATE rt_demo_journey SET state=jsonb_set(state,'{catalog}','null') WHERE id=1");
    if(command==='restore')await db.query("UPDATE rt_demo_journey SET state=jsonb_set(state,'{catalog}',(SELECT catalog FROM review_catalog_backup)) WHERE id=1; DROP TABLE review_catalog_backup");
    if(command==='evidence'){const s=(await db.query('SELECT state FROM rt_demo_journey WHERE id=1')).rows[0]?.state;console.log(JSON.stringify({enquiries:s?.sales.enquiries.length??0,visits:s?.sales.visits.length??0,purchases:s?.purchases.length??0,receipts:(await db.query('SELECT count(*) FROM rt_site_visit_requests')).rows[0].count}));}
    else console.log('Isolated review fixture: '+command);
  }finally{await db.end();}}
}finally{await manager.end();}
