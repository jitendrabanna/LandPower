import type {PoolClient} from 'pg';
import type {DatabaseService} from './service.ts';
import {JourneyService} from './journey.ts';
import {WorkspaceService} from './workspace.ts';
import {selectPromotion,promotionVenture} from '../src/domain/campaignPromotion.ts';
import {applyMarketing} from '../src/domain/marketing.ts';
import {campaignsIn} from '../src/domain/offers.ts';
import {monetaryText} from '../src/domain/websitePresentation.ts';
import {readState} from '../src/persistence/demoStorage.ts';
import type {CampaignFields,DemoState,MarketingRequest} from '../src/domain/types.ts';
import {canonical,exact,fail,text,uuid} from './security.ts';
import {campaignAdministration} from '../src/domain/campaignAdministration.ts';

/** Existing Marketing lifecycle and store; protected, amount-free authoring boundary. */
export class CampaignPromotionService {
 service:DatabaseService;
 constructor(service:DatabaseService){this.service=service;}
 async read(id?:string){if(id!==undefined&&!/^[\w-]{1,140}$/.test(id))fail(400,'Invalid campaign reference.');return this.service.transaction(async db=>selectPromotion(await new JourneyService(this.service).state(db),id));}
 async authoring(session:string){return this.service.transaction(async db=>{
  const {state:s,actor:a}=await new WorkspaceService(this.service).bind(db,session,'campaigns');
  const campaigns=campaignsIn(s.catalog).filter(c=>!c.legacyOfferId&&!monetaryText.test(JSON.stringify(c)));
  return {generation:s.generation,actorId:a.id,contextEpoch:s.workspace.context.epoch,campaigns,
   records:campaignsIn(s.catalog).map(c=>campaignAdministration(s,c)).sort((a,b)=>Number(a.restricted)-Number(b.restricted)),
   restricted:campaignsIn(s.catalog).filter(c=>!campaigns.includes(c)).map(c=>({id:c.id,status:c.status,revision:c.revision,title:campaignAdministration(s,c).title})),
   ventures:s.catalog.ventures.filter(v=>promotionVenture(s,v.id)).map(v=>({id:v.id,name:v.name})),plots:s.catalog.plots.map(p=>({id:p.id,ventureId:p.ventureId,number:p.number??p.id})),
   history:s.workspace.history.filter(h=>h.entity==='campaign').map(h=>({id:h.id,campaignId:h.entityId,action:h.action,at:h.at,actor:h.staff.name}))};
 });}
 private async persist(db:PoolClient,s:DemoState){
  readState(JSON.stringify(s));
  // Own only Marketing state/history. Account bindings, source finance and other workflows stay untouched.
  const write=await db.query("UPDATE rt_demo_journey SET state=jsonb_set(jsonb_set(state,'{catalog,marketing}',$1::jsonb),'{workspace}',(state->'workspace')||$2::jsonb)||jsonb_build_object('revision',$3::int),revision=revision+1 WHERE id=1 AND state->'catalog' IS NOT NULL RETURNING (state#>'{catalog,marketing}'=$1::jsonb) AS saved",[JSON.stringify(s.catalog.marketing),JSON.stringify({marketingSaves:s.workspace.marketingSaves,history:s.workspace.history,nextMarketing:s.workspace.nextMarketing}),s.revision]);
  if(write.rowCount!==1||write.rows[0]?.saved!==true)fail(409,'Campaign storage is unavailable. Check the current journey before publishing.');
 }
 async change(session:string,csrf:string,input:unknown){
  const b=exact(input,['operationId','request']),id=uuid(b.operationId),fingerprint=this.service.secrets.lookup(canonical(b));
  return this.service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(735104316)');const {state:s,actor:a}=await new WorkspaceService(this.service).bind(db,session,'campaigns',csrf);this.service.moduleAccess(a,'campaigns','change');
   const prior=(await db.query('SELECT actor_id,fingerprint,result FROM rt_operations WHERE id=$1',[id])).rows[0];if(prior){if(prior.actor_id!==a.id||prior.fingerprint!==fingerprint)fail(409,'The operation identity was already used.');return prior.result;}
   const r=exact(b.request,['requestId','campaignId','expectedRevision','generation','actorId','contextEpoch','action','changes']) as unknown as MarketingRequest;
   if(r.actorId!==a.id||r.requestId!==id)fail(403,'Retain the signed-in account and operation identity.');
   const current=campaignsIn(s.catalog).find(c=>c.id===r.campaignId);if(current&&(current.legacyOfferId||monetaryText.test(JSON.stringify(current))))fail(409,'This historical source is preserved and cannot be edited here.');
   if(monetaryText.test(JSON.stringify(r.changes)))fail(400,'Campaign content must not contain monetary figures.');
   const out=applyMarketing(s,r);if(!out.result.ok)return {result:out.result};
   if(['activate','resume'].includes(r.action)&&!selectPromotion(out.state,r.campaignId).promotion)fail(409,'The campaign cannot be displayed yet. Publish its venture and review the campaign availability requirements before switching on.');
   await this.persist(db,out.state);const result={result:{ok:true,value:out.result.value,...(out.result.unchanged?{unchanged:true}:{})}};
   await db.query('INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,$3,$4,$5)',[id,a.id,'campaign:change',fingerprint,JSON.stringify(result)]);
   if(!out.result.unchanged)await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[a.id,'campaign:'+r.action,id]);if(!out.result.unchanged&&out.result.value.status!=='Draft')await this.service.business(db,{operationId:id,type:'campaign_updated',entity:'campaign',entityId:r.campaignId,revision:out.result.value.revision,actorId:a.id,ventureId:out.result.value.ventureId});return result;
  });
 }
 async switch(session:string,csrf:string,input:unknown){
  const b=exact(input,['operationId','campaignId','fields','expected']),id=uuid(b.operationId),campaignId=text(b.campaignId,'Campaign',140),fingerprint=this.service.secrets.lookup(canonical(b));
  return this.service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(735104316)');const {state:s,actor:a}=await new WorkspaceService(this.service).bind(db,session,'campaigns',csrf);this.service.moduleAccess(a,'campaigns','change');
   const prior=(await db.query('SELECT actor_id,fingerprint,result FROM rt_operations WHERE id=$1',[id])).rows[0];if(prior){if(prior.actor_id!==a.id||prior.fingerprint!==fingerprint)fail(409,'The operation identity was already used.');return prior.result;}
   const existing=campaignsIn(s.catalog).find(c=>c.id===campaignId),fields=b.fields as CampaignFields;
   if(fields?.kind!=='membership'||monetaryText.test(JSON.stringify(fields)))fail(400,'Provide validated amount-free membership content.');
   const replaced=campaignsIn(s.catalog).filter(c=>c.id!==campaignId&&c.status==='Active'&&!c.legacyOfferId&&promotionVenture(s,c.ventureId));
   const expected=Object.fromEntries([...replaced.map(c=>[c.id,c.revision]),[campaignId,existing?.revision??null]]);
   if(canonical(b.expected)!==canonical(expected))fail(409,'Public campaigns changed. Capture and review the latest state before switching.');
   if(existing?.legacyOfferId)fail(409,'Historical operational campaigns cannot be repurposed.');
   const before=structuredClone([...replaced,...(existing?[existing]:[])]);let next=s;let step=0;
   const apply=(target:string,action:MarketingRequest['action'],changes:Partial<CampaignFields>={})=>{
    const current=campaignsIn(next.catalog).find(c=>c.id===target);const out=applyMarketing(next,{requestId:id+'-'+(++step),campaignId:target,expectedRevision:current?.revision??null,generation:s.generation,actorId:a.id,contextEpoch:s.workspace.context.epoch,action,changes});
    if(!out.result.ok)fail(409,out.result.message);next=out.state;
   };
   // All revisions are prepared in memory and validated before one transactional publication.
   if(existing?.status==='Active'){
    const {id:_id,revision:_revision,status:_status,createdAt:_created,updatedAt:_updated,...oldFields}=existing;void _id;void _revision;void _status;void _created;void _updated;
    if(!replaced.length&&canonical(oldFields)===canonical(fields))return {unchanged:true,campaignId,after:[existing],replaced:[]};
    apply(campaignId,'pause');
   }
   apply(campaignId,'save',fields);const candidate=campaignsIn(next.catalog).find(c=>c.id===campaignId)!;apply(campaignId,candidate.status==='Paused'?'resume':'activate');
   for(const old of replaced)apply(old.id,'pause');
   if(!selectPromotion(next,campaignId).promotion)fail(409,'The membership is not publishable on its venture page.');
   const after=campaignsIn(next.catalog).filter(c=>c.id===campaignId||replaced.some(r=>r.id===c.id));
   const result={campaignId,newlyCreated:!existing,replaced:replaced.map(c=>c.id),before,after};
   await this.persist(db,next);await db.query('INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,$3,$4,$5)',[id,a.id,'campaign:publication-switch',fingerprint,JSON.stringify(result)]);
   await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[a.id,'campaign:publication-switch',id]);await this.service.business(db,{operationId:id,type:'campaign_updated',entity:'campaign',entityId:campaignId,actorId:a.id});return result;
  });
 }
}
