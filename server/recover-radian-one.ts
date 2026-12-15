/** Run explicitly with target --env-file and a reviewed source env-file argument. */
import {Pool} from 'pg';
import {readFileSync,writeFileSync} from 'node:fs';
import {parseEnv} from 'node:util';
import {randomUUID,createHash} from 'node:crypto';
import {readState} from '../src/persistence/demoStorage.ts';
import {recoverRadianOne} from './campaign-recovery.ts';
import {selectPromotion} from '../src/domain/campaignPromotion.ts';
const sourceFile=process.argv[2],reportFile=process.argv[3];
if(!sourceFile||!reportFile)throw Error('Provide the reviewed source env file and a recovery report path.');
const sourceConfig=parseEnv(readFileSync(sourceFile,'utf8'));
const sourceURL=new URL(sourceConfig.DATABASE_URL!),targetURL=new URL(process.env.DATABASE_URL!);
if(sourceURL.pathname===targetURL.pathname)throw Error('Source and target databases must be distinct.');
const source=new Pool({connectionString:sourceURL.href}),target=new Pool({connectionString:targetURL.href});
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
try{
 const original=(await source.query('SELECT state FROM rt_demo_journey WHERE id=1')).rows[0]?.state;
 if(!original)throw Error('No source state found. Nothing changed.');
 const db=await target.connect();
 try{
  await db.query('BEGIN');await db.query('SELECT pg_advisory_xact_lock(735104316)');
  const raw=(await db.query('SELECT state FROM rt_demo_journey WHERE id=1 FOR UPDATE')).rows[0]?.state;
  if(!raw)throw Error('No target state found. Nothing changed.');
  const before=readState(JSON.stringify(raw)),out=recoverRadianOne(before,readState(JSON.stringify(original)));
  if(out.changed){
   await db.query("UPDATE rt_demo_journey SET state=jsonb_set(jsonb_set(jsonb_set(state,'{catalog,marketing,campaigns}',$1::jsonb),'{workspace,history}',$2::jsonb),'{workspace,marketingSaves}',$4::jsonb)||jsonb_build_object('revision',$3::int),revision=revision+1 WHERE id=1",[JSON.stringify(out.state.catalog.marketing!.campaigns),JSON.stringify(out.state.workspace.history),out.state.revision,JSON.stringify(out.state.workspace.marketingSaves)]);
   await db.query('INSERT INTO rt_audit(action,target_id) VALUES($1,$2)',['campaign:recover-original:radian-one-membership',randomUUID()]);
  }
  const after=(await db.query('SELECT state FROM rt_demo_journey WHERE id=1')).rows[0].state;
  const unrelated=(s:typeof raw)=>{const c=structuredClone(s);delete c.catalog.marketing.campaigns;delete c.workspace.history;delete c.workspace.marketingSaves;delete c.revision;return c;};
  if(hash(unrelated(raw))!==hash(unrelated(after)))throw Error('Unrelated data changed; recovery rolled back.');
  const report={sourceDatabase:sourceURL.pathname,targetDatabase:targetURL.pathname,changed:out.changed,mode:out.mode,campaign:{id:out.campaign.id,title:out.campaign.title,status:out.campaign.status,revision:out.campaign.revision},selected:selectPromotion(out.state).promotion?.id??null,unrelatedPreserved:true,existingCampaignsPreserved:before.catalog.marketing!.campaigns.every(c=>hash(c)===hash(out.state.catalog.marketing!.campaigns.find(n=>n.id===c.id)))};
  await db.query('COMMIT');writeFileSync(reportFile,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}finally{await source.end();await target.end();}
