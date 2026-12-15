/**
 * Explicit, repeatable development content import. Run migrations first.
 * Requires --database <exact database name>. Never resets data or seeds plots/campaigns.
 */
import {readFile} from 'node:fs/promises';
import {randomUUID,createHash} from 'node:crypto';
import {Pool} from 'pg';
import {readState} from '../src/persistence/demoStorage.ts';
import {applyWebsite} from '../src/domain/websiteMutations.ts';
import {readWebsiteAuthoring,readWebsitePreview,resolveWebsitePublic} from '../src/domain/websiteReads.ts';
import {prepareImage,insertMedia} from './gallery.ts';
import type {WebsiteInput,WebsiteScope} from '../src/domain/websiteTypes.ts';
const expected=process.argv[process.argv.indexOf('--database')+1];
if(!process.argv.includes('--database')||!expected)throw Error('Specify the exact development database with --database.');
const pool=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL}),db=await pool.connect();
const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
try{
 await db.query('BEGIN');await db.query('SELECT pg_advisory_xact_lock(735104316)');
 const database=(await db.query('SELECT current_database() name')).rows[0].name;
 if(database!==expected)throw Error('Database identity does not match --database.');
 const row=(await db.query('SELECT state FROM rt_demo_journey WHERE id=1 FOR UPDATE')).rows[0];
 if(!row)throw Error('Import requires an existing application catalogue.');
 const original=readState(JSON.stringify(row.state)),s=structuredClone(original);
 const before=hash([s.catalog.campaigns,s.catalog.marketing,s.catalog.offers]);
 const actor=(await db.query("SELECT id,name,access_revision FROM rt_accounts WHERE active AND role='admin' ORDER BY created_at,id LIMIT 1")).rows[0];
 if(!actor)throw Error('An existing active Admin account is required for import ownership.');
 const matches=s.catalog.ventures.filter(v=>/palm\s*springs/i.test(v.name)||v.id==='palm-springs');
 if(matches.length>1||matches.some(v=>v.id!=='palm-springs'))throw Error('An existing Palm Springs identity requires reconciliation before import.');
 let created=false;
 if(!matches.length){
  s.catalog.ventures.push({id:'palm-springs',name:'Palm Springs',lifecycleStatus:'ongoing',portfolioLocation:'Bhogapuram, Visakhapatnam',location:'Bhogapuram',region:'Andhra Pradesh',kind:'real',inventoryMode:'reference-only',description:'A Bali-inspired residential plotted community in Bhogapuram.',layoutImage:'/assets/palm-springs-layout.png',prefix:'PS',rate:0,held:[],booked:[],sold:[],restricted:[],revision:1});
  created=true;
 }
 // rate is a legacy required internal field; zero is never projected to public content or plots.
 const scope:WebsiteScope={familyId:'venture:palm-springs',kind:'venture',ventureId:'palm-springs'};
 let contentCreated=false;
 if(!s.websiteContent!.families.some(f=>f.familyId===scope.familyId)){
  const capability=structuredClone(s);
  capability.staffAccess!.staff=capability.staffAccess!.staff.filter(p=>p.id!==actor.id);
  capability.staffAccess!.staff.push({id:actor.id,name:actor.name,role:'campaign-editor',active:true,revision:0,accessRevision:actor.access_revision});
  capability.workspace.context={mode:'marketing',staffId:actor.id,accessRevision:actor.access_revision,epoch:1};
  const input=JSON.parse(await readFile(new URL('./content/palm-springs/content.json',import.meta.url),'utf8')) as WebsiteInput;
  const saved=applyWebsite(capability,{operationId:randomUUID(),generation:capability.generation,actorId:actor.id,contextEpoch:1,action:'save',scope,expected:readWebsiteAuthoring(capability,scope).basis,input},new Date().toISOString());
  if(!saved.result.ok)throw Error(saved.result.message);
  const preview=readWebsitePreview(saved.state,scope,saved.result.value.versionId,saved.result.value.revision);
  if(Object.keys(preview.validation).length)throw Error('Imported content did not pass publication validation.');
  const published=applyWebsite(saved.state,{operationId:randomUUID(),generation:capability.generation,actorId:actor.id,contextEpoch:1,action:'publish',scope,expected:readWebsiteAuthoring(saved.state,scope).basis,review:preview.review},new Date().toISOString());
  if(!published.result.ok)throw Error(published.result.message);
  s.websiteContent=published.state.websiteContent;contentCreated=true;
 }
 if(resolveWebsitePublic(s,scope).status!=='PUBLISHED')throw Error('Existing Palm Springs publication needs review; it was not replaced.');
 await db.query("INSERT INTO rt_gallery_ventures(venture_id) VALUES('palm-springs') ON CONFLICT DO NOTHING");
 const manifest=JSON.parse(await readFile(new URL('./content/palm-springs/manifest.json',import.meta.url),'utf8'));
 let imported=0;
 for(const [index,asset] of manifest.assets.entries()){
  const key='palm-springs-brochure-v1:'+asset.id;
  if((await db.query('SELECT id FROM rt_gallery_media WHERE seed_key=$1',[key])).rowCount)continue;
  const file=await prepareImage(await readFile(new URL('./content/palm-springs/'+asset.filename,import.meta.url)),asset.filename);
  if(file.checksum!==asset.sha256)throw Error('Asset differs from reviewed manifest: '+asset.id);
  const id=await insertMedia(db,'palm-springs',actor.id,file,{title:asset.title,caption:asset.caption,alt:asset.alt,category:asset.category,position:index+1,state:'published',seedKey:key});
  for(const flag of ['cover','hero'] as const)if(asset[flag])await db.query('UPDATE rt_gallery_media SET '+flag+'=true WHERE id=$1 AND NOT EXISTS(SELECT 1 FROM rt_gallery_media WHERE venture_id=$2 AND '+flag+')',[id,'palm-springs']);
  imported++;
 }
 if(imported)await db.query("UPDATE rt_gallery_ventures SET revision=revision+1 WHERE venture_id='palm-springs'");
 await db.query("INSERT INTO rt_gallery_assignments(account_id,venture_id) SELECT id,'palm-springs' FROM rt_accounts WHERE active AND role IN ('admin','marketing') ON CONFLICT DO NOTHING");
 if(before!==hash([s.catalog.campaigns,s.catalog.marketing,s.catalog.offers]))throw Error('Campaign preservation check failed.');
 readState(JSON.stringify(s));
 if(created||contentCreated)await db.query('UPDATE rt_demo_journey SET state=$1,revision=revision+1 WHERE id=1',[JSON.stringify(s)]);
 const count=(await db.query("SELECT count(*)::int count FROM rt_gallery_media WHERE venture_id='palm-springs' AND state='published' AND gallery_removed_at IS NULL")).rows[0].count;
 await db.query('COMMIT');console.log(JSON.stringify({database,ventureId:'palm-springs',created,contentCreated,imported,publishedImages:count,plotsCreated:0,campaignsChanged:false}));
}catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();await pool.end();}
