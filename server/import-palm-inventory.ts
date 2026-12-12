/** Explicit content import authorised on 12 December 2026. Never resets existing plots. */
import {Pool} from 'pg';
import {createHash,randomUUID} from 'node:crypto';
import {readState} from '../src/persistence/demoStorage.ts';
import {palmSpringsPlots} from '../src/data/palmSpringsPlan.ts';

const expected=process.argv[process.argv.indexOf('--database')+1],apply=process.argv.includes('--apply'),refresh=process.argv.includes('--refresh-layout');
if(!process.argv.includes('--database')||!/^[a-z][a-z0-9_]+$/.test(expected??''))throw Error('Specify the exact target database with --database NAME.');
const pool=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL}),db=await pool.connect();
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
try{
 await db.query('BEGIN');await db.query('SELECT pg_advisory_xact_lock(735104316)');
 const database=(await db.query('SELECT current_database() name')).rows[0].name;
 if(database!==expected)throw Error('Wrong database; no changes applied.');
 const row=(await db.query('SELECT state FROM rt_demo_journey WHERE id=1 FOR UPDATE')).rows[0];
 if(!row)throw Error('Existing catalogue required.');
 const original=readState(JSON.stringify(row.state)),state=structuredClone(original);
 const venture=state.catalog.ventures.find(v=>v.id==='palm-springs');
 if(!venture||venture.layoutImage!=='/assets/palm-springs-layout.png')throw Error('Import the reviewed Palm Springs venture first.');
 const reviewed=palmSpringsPlots(),created:string[]=[],refreshed:string[]=[];
 for(const plot of reviewed){
  const existing=state.catalog.plots.find(p=>p.id===plot.id);
  if(existing){
   if(existing.ventureId!==plot.ventureId||existing.number!==plot.number)throw Error('Existing plot identity differs: '+plot.id);
   if(hash(existing.sitePlan)!==hash(plot.sitePlan)){
    if(!refresh||existing.sitePlan?.source!=='palm-springs-numbered-v1')throw Error('Existing layout differs: '+plot.id+'. Use --refresh-layout after reviewing the mapping.');
    existing.sitePlan=plot.sitePlan;existing.revision=(existing.revision??0)+1;refreshed.push(plot.id);
   }
   continue; // A repeat never resets availability, measurements, ownership or later staff edits.
  }
  if(state.catalog.plots.some(p=>p.ventureId===plot.ventureId&&p.number===plot.number))throw Error('An existing plot uses number '+plot.number+'. Reconcile its identity first.');
  state.catalog.plots.push(plot);created.push(plot.id);
 }
 const compare=(s:typeof state)=>({...s,revision:0,catalog:{...s.catalog,plots:s.catalog.plots.filter(p=>!created.includes(p.id)).map(p=>refreshed.includes(p.id)?{...p,sitePlan:null,revision:0}:p)}});
 if(hash(compare(original))!==hash(compare(state)))throw Error('Unrelated state preservation check failed.');
 if(created.length||refreshed.length)state.revision++;
 readState(JSON.stringify(state));
 if(apply&&(created.length||refreshed.length)){
  const actor=(await db.query("SELECT id FROM rt_accounts WHERE active AND role='admin' ORDER BY created_at,id LIMIT 1")).rows[0];
  if(!actor)throw Error('An active administration account is required.');
  await db.query('UPDATE rt_demo_journey SET state=$1,revision=revision+1 WHERE id=1',[JSON.stringify(state)]);
  await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[actor.id,'palm_inventory_import:339_available:owner_request_2026-12-12',randomUUID()]);
 }
 await db.query(apply?'COMMIT':'ROLLBACK');
 console.log(JSON.stringify({database,mode:apply?'applied':'check',mappedPlots:reviewed.length,created:created.length,layoutRefreshed:refreshed.length,existing:reviewed.length-created.length,initialStatus:'Available',measurements:'Not recorded',existingRecordsPreserved:true}));
}catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();await pool.end();}
