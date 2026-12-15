/** Targeted, repeatable local content update. Uses the existing versioned CMS
 * save/review/publish path; never imports inventory, assets or other defaults.
 * Check: --database <exact name>. Apply: add --apply.
 */
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {Pool} from 'pg';
import {readState} from '../src/persistence/demoStorage.ts';
import {applyWebsite} from '../src/domain/websiteMutations.ts';
import {readWebsiteAuthoring,readWebsitePreview,resolveWebsitePublic} from '../src/domain/websiteReads.ts';
import type {WebsiteScope} from '../src/domain/websiteTypes.ts';

const expected=process.argv[process.argv.indexOf('--database')+1];
if(!process.argv.includes('--database')||!expected)throw Error('Specify the exact local database with --database.');
const url=new URL(process.env.MIGRATION_DATABASE_URL!);
if(!['localhost','127.0.0.1'].includes(url.hostname))throw Error('This update is limited to the local environment.');
const target=JSON.parse(readFileSync(new URL('./content/palm-springs/content.json',import.meta.url),'utf8')).page.location.embedUrl as string;
const scope:WebsiteScope={familyId:'venture:palm-springs',kind:'venture',ventureId:'palm-springs'};
const pool=new Pool({connectionString:url.href}),db=await pool.connect();
try{
 await db.query('BEGIN');await db.query('SELECT pg_advisory_xact_lock(735104316)');
 const database=(await db.query('SELECT current_database() name')).rows[0].name;
 if(database!==expected)throw Error('Database identity does not match --database.');
 const row=(await db.query('SELECT state FROM rt_demo_journey WHERE id=1 FOR UPDATE')).rows[0];
 if(!row)throw Error('The existing catalogue is required.');
 const original=readState(JSON.stringify(row.state)),current=resolveWebsitePublic(original,scope);
 if(current.status!=='PUBLISHED'||!current.content?.page)throw Error('Published Palm Springs content is required; nothing was changed.');
 if(current.content.page.location.embedUrl===target){await db.query('COMMIT');console.log(JSON.stringify({database,changed:false,reason:'Exact map source already saved',cacheKey:current.cacheKey}));}
 else{
  const family=original.websiteContent!.families.find(f=>f.familyId===scope.familyId)!;
  if(family.draftId||original.websiteContent!.recovery.some(r=>r.scope.familyId===scope.familyId))throw Error('Palm Springs has unfinished content edits; leave them intact and resolve them before this update.');
  if(!process.argv.includes('--apply')){await db.query('ROLLBACK');console.log(JSON.stringify({database,changed:false,ready:true,from:current.content.page.location.embedUrl,to:target}));}
  else{
   const actor=(await db.query("SELECT id,name,access_revision FROM rt_accounts WHERE active AND role='admin' ORDER BY created_at,id LIMIT 1")).rows[0];
   if(!actor)throw Error('An existing active Admin is required for content ownership.');
   // Same temporary authoring capability used by the established Palm import.
   // Persist only websiteContent, never this execution context or staff projection.
   const capability=structuredClone(original);
   capability.staffAccess!.staff=capability.staffAccess!.staff.filter(p=>p.id!==actor.id);
   capability.staffAccess!.staff.push({id:actor.id,name:actor.name,role:'campaign-editor',active:true,revision:0,accessRevision:actor.access_revision});
   capability.workspace.context={mode:'marketing',staffId:actor.id,accessRevision:actor.access_revision,epoch:1};
   const input=structuredClone(current.content);input.page!.location.embedUrl=target;
   const at=new Date().toISOString();
   const saved=applyWebsite(capability,{operationId:randomUUID(),generation:capability.generation,actorId:actor.id,contextEpoch:1,action:'save',scope,expected:readWebsiteAuthoring(capability,scope).basis,input},at);
   if(!saved.result.ok)throw Error(saved.result.message);
   const preview=readWebsitePreview(saved.state,scope,saved.result.value.versionId,saved.result.value.revision);
   if(Object.keys(preview.validation).length)throw Error('The updated map content failed publication validation.');
   const published=applyWebsite(saved.state,{operationId:randomUUID(),generation:capability.generation,actorId:actor.id,contextEpoch:1,action:'publish',scope,expected:readWebsiteAuthoring(saved.state,scope).basis,review:preview.review},at);
   if(!published.result.ok)throw Error(published.result.message);
   const result=structuredClone(original);result.websiteContent=published.state.websiteContent;
   const next=resolveWebsitePublic(result,scope),restored=structuredClone(next.content!);
   assert.equal(restored.page!.location.embedUrl,target);restored.page!.location.embedUrl=current.content.page.location.embedUrl;
   assert.deepEqual(restored,current.content);readState(JSON.stringify(result));
   await db.query("UPDATE rt_demo_journey SET state=jsonb_set(state,'{websiteContent}',$1::jsonb),revision=revision+1 WHERE id=1",[JSON.stringify(result.websiteContent)]);
   await db.query('COMMIT');console.log(JSON.stringify({database,changed:true,ventureId:scope.ventureId,publicGeneration:next.publicGeneration,cacheKey:next.cacheKey}));
  }
 }
}catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();await pool.end();}
