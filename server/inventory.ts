import type {PoolClient} from 'pg';
import type {Actor,DatabaseService} from './service.ts';
import type {DemoState,Plot} from '../src/domain/types.ts';
import {JourneyService} from './journey.ts';
import {canonical,exact,fail,hash,text,uuid} from './security.ts';
import {requestReference} from './request-reference.ts';
import {readState} from '../src/persistence/demoStorage.ts';
import {statusFor} from '../src/domain/inventory.ts';
import {plotNumber} from '../src/domain/catalog.ts';
import {ventureRoute} from '../src/domain/ventureRoutes.ts';
import {priceFor} from '../src/domain/pricing.ts';
import {offerForPlot} from '../src/domain/offers.ts';
import {permissionAllowed} from '../src/domain/accountPermissions.ts';
import {FIELD_LABELS,validReason,applyApproved,differences,transitions,validateChanges,valuesFor} from '../src/domain/plotInventory.ts';
import type {Capability,InventoryData,InventoryEvent,InventoryPlot,PlotDetail,InventoryRequest,RequestReview,Difference,InventoryAction,RequestStatus,Values} from '../src/domain/plotInventory.ts';

function capability(a:Actor):Capability{
 if(!permissionAllowed(a.role,a.permission_overrides,'workspace','change'))return 'view';
 return a.role==='admin'?'publish':'submit';
}
function approved(p:Plot,state:DemoState):InventoryPlot {
 const status=statusFor(p,state);
 // Include the effective allocation and the source record in the concurrency token.
 const version=hash(canonical({generation:state.generation,plot:p,status}));
 return {id:p.id,ventureId:p.ventureId,number:plotNumber(p),area:p.area,dimensions:p.dimensions,facing:p.facing,road:p.road,
  revision:p.revision??0,version,initialStatus:status,transitions:transitions(p,status),survey:p.survey,
  sourceMissing:p.sourceMissing,measurementsPending:p.measurementsPending,
  sitePlan:p.sitePlan?{...p.sitePlan,note:undefined}:undefined};
}
const pending='Pending Admin Approval',returned='Returned for Correction',stale='Needs fresh review';
const conflict=()=>fail(409,'The plot or request changed. Review the latest values.','inventory_conflict');
const outcomes={approve:'Approved',return:returned,reject:'Rejected',resubmit:pending,submit:pending,publish:'Published'} as const;
type Submission={
 reference:string;venture_id:string;plot_id:string;revision:number;status:RequestStatus|typeof stale;
 actor_name:string;created_at:Date;original_version:string;changes:Difference[];remarks:string;baseline:Values|null;
};
const active=(r:Submission)=>[pending,stale,returned].includes(r.status);
function badge(r:Submission,plot:InventoryPlot){
 const status=r.status===stale?pending:r.status;
 return {reference:r.reference,status,revision:r.revision,reviewRequired:status===pending&&(r.status===stale||r.original_version!==plot.version)};
}
function attach(plot:InventoryPlot,r?:Submission){
 if(!r)return;
 plot.request=badge(r,plot);
 if(plot.request.status===pending)plot.pending=r.reference;
}
function summary(r:Submission,plot:InventoryPlot,venture:string):InventoryRequest {
 return {...badge(r,plot),plotId:r.plot_id,ventureId:r.venture_id,venture,number:r.baseline?.number??r.changes.find(c=>c.field==='number')?.before??plot.number,
  changes:r.changes,remarks:r.remarks,version:r.original_version,actor:r.actor_name,at:r.created_at.toISOString()};
}
// Revision 1 lives in the original B8-01 record. Current values for later
// submissions come from a single immutable resubmit event per revision.
async function submissions(db:PoolClient,venture='',id='',reference='',lock=false){
 const {rows}=await db.query<Submission>(`SELECT c.reference,c.venture_id,c.plot_id,c.revision,c.status,
  coalesce(a.original_version,c.original_version) original_version,coalesce(a.created_at,c.created_at) created_at,
  coalesce(a.actor_name,c.actor_name) actor_name,coalesce(a.remarks,c.remarks) remarks,
  coalesce(a.changes,c.changes) changes,coalesce(a.baseline,c.baseline) baseline
  FROM rt_inventory_changes c LEFT JOIN rt_inventory_actions a ON a.reference=c.reference
   AND a.action='resubmit' AND a.revision=c.revision
  WHERE c.action='submit' AND c.status<>'Superseded' AND ($1='' OR c.venture_id=$1)
   AND ($2='' OR c.plot_id=$2) AND ($3='' OR c.reference=$3)
  ORDER BY c.created_at DESC,c.reference DESC${lock?' FOR UPDATE OF c':''}`,[venture,id,reference]);
 return rows;
}
async function madeBy(db:PoolClient,reference:string,actor:string){
 return !!(await db.query(`SELECT id FROM rt_inventory_changes WHERE reference=$1 AND actor_id=$2
  UNION ALL SELECT id FROM rt_inventory_actions WHERE reference=$1 AND action='resubmit' AND actor_id=$2`,[reference,actor])).rowCount;
}
async function activity(db:PoolClient,venture:string,id:string,reference=''):Promise<InventoryEvent[]>{
 const {rows}=await db.query(`WITH events AS (
  SELECT c.reference,1 revision,c.action,c.actor_name,c.created_at,c.original_version,c.changes,c.remarks,c.status
   FROM rt_inventory_changes c WHERE c.venture_id=$1 AND c.plot_id=$2
  UNION ALL SELECT a.reference,a.revision,a.action,a.actor_name,a.created_at,a.original_version,a.changes,a.remarks,NULL
   FROM rt_inventory_actions a JOIN rt_inventory_changes c USING(reference) WHERE c.venture_id=$1 AND c.plot_id=$2
 ) SELECT * FROM events WHERE $3='' OR reference=$3 OR
  (action='publish' AND created_at>=(SELECT created_at FROM rt_inventory_changes WHERE reference=$3)
   AND created_at<=coalesce((SELECT created_at FROM rt_inventory_actions WHERE reference=$3 AND action IN ('approve','reject')),'infinity'))
 ORDER BY created_at DESC,revision DESC`,[venture,id,reference]);
 return rows.map(r=>({reference:r.reference,revision:r.revision,plotId:id,ventureId:venture,action:r.action,
  version:r.original_version,actor:r.actor_name,at:r.created_at.toISOString(),changes:r.changes,remarks:r.remarks,
  status:r.status==='Superseded'?r.status:outcomes[r.action as InventoryAction]}));
}

function candidate(p:Plot,current:InventoryPlot,state:DemoState,fields:unknown,remarks:string){
 const input=exact(fields,Object.keys(FIELD_LABELS));
 if(Object.values(input).some(v=>typeof v!=='string'||v.length>200))fail(400,'Invalid field value.');
 const base=valuesFor(current),changes=differences(base,{...base,...input});
 if(!changes.length)fail(400,'Change at least one field.');
 const peers=state.catalog.plots.filter(x=>x.ventureId===p.ventureId).map(x=>({id:x.id,ventureId:x.ventureId,number:plotNumber(x)}));
 const errors=validateChanges(current,changes,peers,remarks);
 if(Object.keys(errors).length)fail(400,Object.values(errors)[0]!,'inventory_invalid',Object.keys(errors)[0]);
 applyApproved(p,changes);
 if(changes.some(c=>c.field==='area')&&p.rate>0){
  try{priceFor(p,offerForPlot(p,state.catalog,state.purchases));}catch{return fail(400,'The proposed area is out of range.','inventory_invalid','area');}
 }
 state.revision++;
 readState(JSON.stringify(state));
 return changes;
}

export class InventoryService {
 readonly service:DatabaseService;
 constructor(service:DatabaseService){this.service=service;}
 private async scope(db:PoolClient,token:string,csrf?:string){
  const write=csrf!==undefined;
  await db.query(write?'SELECT pg_advisory_xact_lock(735104316)':'SELECT pg_advisory_xact_lock_shared(735104316)');
  const actor=await this.service.actor(db,token,csrf);
  this.service.moduleAccess(actor,'workspace',write?'change':'view');
  // The existing Inventory grant is catalogue-wide. Resolve both IDs within
  // this catalogue on every read and write, including historical requests.
  const state=await new JourneyService(this.service).state(db,write);
  const ventures=state.catalog.ventures.map(v=>({id:v.id,name:v.name,href:ventureRoute(v.id),
   layoutImage:v.layoutImage?.startsWith('/assets/')?v.layoutImage:undefined}));
  const allowed=new Set<string>(ventures.map(v=>v.id));
  const find=(venture:string,id:string)=>{
   const p=state.catalog.plots.find(p=>p.ventureId===venture&&p.id===id);
   if(!allowed.has(venture)||!p)return fail(404,'Plot unavailable.');
   return p;
  };
  return {actor,state,ventures,allowed,find};
 }

 async list(token:string,venture=''):Promise<InventoryData>{
  return this.service.transaction(async db=>{
   const {actor,state,ventures,allowed}=await this.scope(db,token);
   if(venture&&!allowed.has(venture))fail(404,'Venture unavailable.');
   const requests=new Map<string,Submission>();
   for(const r of await submissions(db,venture))if(!requests.has(r.plot_id)||active(r))requests.set(r.plot_id,r);
   const plots=state.catalog.plots.filter(p=>allowed.has(p.ventureId)&&(!venture||p.ventureId===venture)).map(p=>{
    const result=approved(p,state),request=requests.get(p.id);
    if(request?.venture_id===p.ventureId)attach(result,request);
    return result;
   });
   return {capability:capability(actor),ventures,plots};
  });
 }
 async requests(token:string,venture=''){
  return (await this.queue(token,venture)).requests;
 }
 async queue(token:string,venture=''){
  return this.service.transaction(async db=>{
   const {actor,state,allowed,ventures}=await this.scope(db,token);
   this.service.admin(actor);this.service.moduleAccess(actor,'administration','view');
   if(venture&&!allowed.has(venture))fail(404,'Venture unavailable.');
   const plots=new Map(state.catalog.plots.map(p=>[p.id,p]));
   const requests=(await submissions(db,venture)).flatMap(r=>{
    const p=plots.get(r.plot_id),v=ventures.find(v=>v.id===r.venture_id);
    if(!v||p?.ventureId!==v.id)return [];
    return [summary(r,approved(p,state),v.name)];
   });
   return {requests,ventures:ventures.map(({id,name})=>({id,name}))};
  });
 }
 async review(token:string,reference:string):Promise<RequestReview>{
  return this.service.transaction(async db=>{
   const {actor,state,find,ventures}=await this.scope(db,token);
   if(!/^INV-\d{4,}$/.test(reference))fail(400,'Invalid inventory reference.');
   const [r]=await submissions(db,'','',reference);
   if(!r)return fail(404,'Inventory request unavailable.');
   const plot=approved(find(r.venture_id,r.plot_id),state);
   attach(plot,r);
   const request=summary(r,plot,ventures.find(v=>v.id===plot.ventureId)!.name);
   return {plot,request,activity:(await activity(db,plot.ventureId,plot.id,reference)).reverse(),
    canDecide:request.status===pending&&capability(actor)==='publish'&&permissionAllowed(actor.role,actor.permission_overrides,'administration','change')&&!await madeBy(db,reference,actor.id),
    canCorrect:request.status===returned&&capability(actor)==='submit'};
  });
 }
 async detail(token:string,venture:string,id:string):Promise<PlotDetail>{
  return this.service.transaction(async db=>{
   const {actor,state,find}=await this.scope(db,token);
   const plot=approved(find(venture,id),state),requests=await submissions(db,venture,id);
   attach(plot,requests.find(active)??requests[0]);
   return {capability:capability(actor),plot,activity:await activity(db,venture,id)};
  });
 }
 async change(token:string,csrf:string,input:unknown){
  if(!csrf)fail(403,'Session confirmation is required.');
  const b=exact(input,['operationId','ventureId','plotId','version','action','changes','remarks','reference','revision','expectedRequest']);
  const op=uuid(b.operationId),venture=text(b.ventureId,'Venture',100),id=text(b.plotId,'Plot',140);
  if(typeof b.action!=='string'||!Object.hasOwn(outcomes,b.action))fail(403,'This inventory action is not permitted.');
  const action=b.action as InventoryAction,decision=['approve','return','reject'].includes(action);
  const follow=decision||action==='resubmit',publish=action==='publish'||action==='approve';
  const fingerprint=this.service.secrets.lookup(canonical({inventory:b}));
  return this.service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[op]);
   const {actor,state,find}=await this.scope(db,token,csrf);
   const p=find(venture,id);
   if(capability(actor)!==(decision||publish?'publish':'submit'))fail(403,'This inventory action is not permitted.');
   if(decision){this.service.admin(actor);this.service.moduleAccess(actor,'administration','change');}
   if(action!=='publish'&&'expectedRequest' in b||decision&&'changes' in b||!follow&&('reference' in b||'revision' in b))fail(400,'Unsupported request fields.');
   const prior=(await db.query('SELECT * FROM rt_operations WHERE id=$1',[op])).rows[0];
   if(prior){
    if(prior.actor_id!==actor.id||prior.action!=='inventory-change'||prior.fingerprint!==fingerprint)conflict();
    return prior.result as {reference:string;status:string;revision:number};
   }
   const current=approved(p,state);
   if(current.version!==b.version)conflict();
   const note=b.remarks??'';
   if(typeof note!=='string')return fail(400,'Invalid remarks.');
   const remarks=note.replace(/\r\n?/g,'\n').trim();
   text(remarks.replaceAll('\n',' '),'Remarks',1000,false);
   if((action==='return'||action==='reject')&&!validReason(remarks))fail(400,'Give a reason of at least five characters.','inventory_reason','remarks');
   const open=(await submissions(db,venture,id,'',true)).find(active);
   // B8-01 clients omit this field. A current Admin editor must warn about
   // submissions created or revised while the drawer was open before saving.
   if(action==='publish'&&'expectedRequest' in b&&b.expectedRequest!==(open?open.reference+'/'+open.revision:null))return conflict();
   const baseline=valuesFor(current);
   let reference:string,revision=1,changes:Difference[];
   const status=outcomes[action];
   if(follow){
    if(!open||b.reference!==open.reference||b.revision!==open.revision)return conflict();
    reference=open.reference;revision=open.revision;
    if(decision){
     if(open.status===returned)return conflict();
     if(await madeBy(db,reference,actor.id))fail(403,'Another administrator must review this submission.','inventory_self');
     changes=open.changes;
     if(action==='approve'){
      // A fresh browser alone cannot make an obsolete proposal eligible.
      if(badge(open,current).reviewRequired||changes.some(c=>baseline[c.field]!==c.before))return conflict();
      const fields=Object.fromEntries(changes.map(c=>[c.field,c.after]));
      const validated=candidate(p,current,state,fields,open.remarks);
      if(canonical(validated)!==canonical(changes))return conflict();
     }
    }else{
     if(open.status!==returned)return conflict();
     changes=candidate(p,current,state,b.changes,remarks);
     revision++;
    }
    await db.query(`INSERT INTO rt_inventory_actions
     (id,reference,revision,action,actor_id,actor_name,original_version,original_revision,baseline,changes,remarks)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,[op,reference,revision,action,actor.id,actor.name,
      current.version,current.revision,baseline,JSON.stringify(changes),remarks]);
    const updated=await db.query('UPDATE rt_inventory_changes SET status=$1,revision=$2 WHERE reference=$3 AND revision=$4 AND status=$5',
     [status,revision,reference,open.revision,open.status]);
    if(updated.rowCount!==1)return conflict();
   }else{
    if(open&&!publish)fail(409,'This plot already has an open request.','inventory_pending');
    changes=candidate(p,current,state,b.changes,remarks);
    reference=requestReference('INV',(await db.query("SELECT nextval('rt_inventory_reference') AS n")).rows[0].n);
    await db.query(`INSERT INTO rt_inventory_changes
     (id,reference,venture_id,plot_id,original_revision,original_version,changes,remarks,actor_id,actor_name,action,status,baseline)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
     [op,reference,venture,id,current.revision,current.version,JSON.stringify(changes),remarks,actor.id,actor.name,action,status,baseline]);
    if(open&&open.status===pending)await db.query('UPDATE rt_inventory_changes SET status=$1 WHERE reference=$2',[stale,open.reference]);
   }
   if(publish)await db.query(`INSERT INTO rt_demo_journey(id,state) VALUES(1,$1)
    ON CONFLICT(id) DO UPDATE SET state=EXCLUDED.state,revision=rt_demo_journey.revision+1`,[JSON.stringify(state)]);
   const result={reference,status,revision};
   await db.query("INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,'inventory-change',$3,$4)",[op,actor.id,fingerprint,result]);
   await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[actor.id,'inventory_'+action,op]);
   return result;
  });
 }
}
