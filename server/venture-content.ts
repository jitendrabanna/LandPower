import type {DatabaseService} from './service.ts';
import {WorkspaceService} from './workspace.ts';
import {JourneyService} from './journey.ts';
import {readState} from '../src/persistence/demoStorage.ts';
import {readWebsiteAuthoring,readWebsitePreview,readWebsiteHistory,resolveWebsitePublic} from '../src/domain/websiteReads.ts';
import {ventureRoute} from '../src/domain/ventureRoutes.ts';
import {websiteText} from '../src/domain/websitePresentation.ts';
import {exact,fail} from './security.ts';
import type {DemoState} from '../src/domain/types.ts';
import type {VentureListing} from '../src/domain/ventureListings.ts';

export function publicVentureListings(s:DemoState):VentureListing[]{
 return s.catalog.ventures.filter(v=>ventureRoute(v.id)).flatMap(v=>{
  const p=resolveWebsitePublic(s,{familyId:'venture:'+v.id,kind:'venture',ventureId:v.id});
  if(v.inventoryMode==='reference-only'&&(p.status!=='PUBLISHED'||!p.content?.page))return [];
  return [{id:v.id,name:websiteText(v.name),location:websiteText(v.portfolioLocation??v.location),route:ventureRoute(v.id)!,...(v.lifecycleStatus?{status:v.lifecycleStatus}:{})}];
 });
}
export class VentureContentService {
 readonly service:DatabaseService;
 constructor(service:DatabaseService){this.service=service;}
 async listings(){return this.service.transaction(async db=>{
  const s=readState(JSON.stringify(await new JourneyService(this.service).state(db)));
  return publicVentureListings(s);
 });}
 async authoring(session:string,id:string){return this.service.transaction(async db=>{
  const b=await new WorkspaceService(this.service).bind(db,session,'website-content');
  if(!['admin','marketing'].includes(b.actor.role))fail(403,'Marketing or Admin access is required.');
  const scope={familyId:'venture:'+id,kind:'venture' as const,ventureId:id},s=readState(JSON.stringify(b.state));
  const authoring=readWebsiteAuthoring(s,scope),basis=authoring.basis;
  return {authoring,generation:s.generation,contextEpoch:s.workspace.context.epoch,actorId:b.actor.id,
   preview:basis.draftId?readWebsitePreview(s,scope,basis.draftId,basis.draftRevision!):null,
   history:readWebsiteHistory(s,scope)};
 });}
 async change(session:string,csrf:string,input:unknown){
  const b=exact(input,['operationId','request']);
  await this.service.transaction(async db=>{const a=await this.service.actor(db,session,csrf);this.service.moduleAccess(a,'website-content','change');if(!['admin','marketing'].includes(a.role))fail(403,'Marketing or Admin access is required.');});
  const response=await new WorkspaceService(this.service).change(session,csrf,{operationId:b.operationId,module:'website-content',action:'website',request:b.request});
  return {result:response.result};
 }
}
