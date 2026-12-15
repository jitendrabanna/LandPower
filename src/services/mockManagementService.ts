import { staffInvocation, sameStaffInvocation } from '../domain/staffAccess.ts';
import type { StaffInvocation } from '../domain/staffAccess.ts';
import { hasStaffMode } from '../domain/staffAccess.ts';
import type { DemoState } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import type { MockOptions } from './mockRuntime.ts';
import { runMockRequest } from './mockRuntime.ts';
import { ManagementError, readManagement } from '../domain/managementTypes.ts';
import type { ManagementResult, ManagementSnapshot, ReportQuery } from '../domain/managementTypes.ts';
import { buildManagementSnapshot, deepFreeze } from '../domain/managementSnapshot.ts';
import { deriveManagementReport, managementDetail, validateManagementQuery } from '../domain/managementReports.ts';
import { exportSnapshotCsv } from '../domain/managementCsv.ts';
import { businessDate } from '../domain/salesTime.ts';

export function requireManagement(s:DemoState){
  readManagement(s.management);
  if(!hasStaffMode(s,'management'))throw new ManagementError('permission','Management reporting is unavailable to this profile.');
}
const failed=(error:unknown):ManagementResult<never>=>{const e=error instanceof Error&&error.cause instanceof ManagementError?error.cause:error;return {ok:false,code:e instanceof ManagementError?e.code:e instanceof DOMException&&e.name==='AbortError'?'stale':'unavailable',message:e instanceof ManagementError?e.message:e instanceof DOMException&&e.name==='AbortError'?'This reporting view changed. Load the current view.':'Reporting source or technical-setting storage is unavailable. No new snapshot was accepted.'};};
export interface PreparedManagementExport {filename:string;text:string;rowCount:number;snapshotId:string;view:number}
/** One entry-scoped capability. No copied source data or operation ledger is persisted. */
export class ManagementSession {
  private captureSequence=0;
  private context:{generation:string;profileId:DemoState['profileId'];contextEpoch:number};
  private active=true;
  private access:StaffInvocation|null;
  private view=0;
  private controller=new AbortController();
  private accepted:ManagementSnapshot|null=null;
  private flights=new Map<string,Promise<ManagementResult<ManagementSnapshot>>>();
  private downloads=new WeakSet<object>();
  private unsubscribe:()=>void;
  failedAt:string|null=null;
  private store:DemoStore;
  private entry=crypto.randomUUID();
  constructor(store:DemoStore){
    this.store=store;this.access=staffInvocation(store.getSnapshot().data);
    const s=store.getSnapshot().data;this.context={generation:s.generation,profileId:s.profileId,contextEpoch:s.workspace.context.epoch};
    this.unsubscribe=store.subscribe(()=>{try{this.assertContext();}catch{this.close();}});
  }
  private assertContext(s=this.store.getSnapshot().data){
    requireManagement(s);
    if(!sameStaffInvocation(s,this.access)||!this.active||s.generation!==this.context.generation||s.profileId!==this.context.profileId||s.workspace.context.epoch!==this.context.contextEpoch)throw new ManagementError('stale','The Management entry changed. Open a new reporting snapshot.');
  }
  close(){this.active=false;this.controller.abort();this.accepted=null;this.failedAt=null;this.unsubscribe?.();}
  advanceView(){this.view++;this.controller.abort();this.controller=new AbortController();return this.view;}
  get viewGeneration(){return this.view;}
  snapshot(id?:string){this.assertContext();if(!this.accepted||id&&id!==this.accepted.id)throw new ManagementError('stale','This reporting snapshot is no longer accepted.');return this.accepted;}
  private current(view:number){this.assertContext();if(view!==this.view)throw new ManagementError('stale','The selected report or filters changed.');}
  capture(explicit=false,options?:Partial<MockOptions>,query?:ReportQuery):Promise<ManagementResult<ManagementSnapshot>> {
    const view=this.view,key=`${view}:${explicit}`;const flight=this.flights.get(key);if(flight)return flight;
    const run=(async()=>{try{
      this.current(view);if(explicit&&this.accepted&&query)validateManagementQuery(this.accepted,query);
      if(this.store.remote){const result=await this.store.remote.read<ManagementResult<ManagementSnapshot>>('management-capture',{entry:this.entry,explicit,sequence:++this.captureSequence},this.controller.signal);this.current(view);if(result.ok){this.accepted=result.value;this.failedAt=null;}else if(explicit)this.failedAt=new Date().toISOString();return result;}
      return await runMockRequest(this.store,{...options,signal:this.controller.signal},()=>{
        this.current(view);let result:ManagementSnapshot|null=null;let simulated=false;
        const at=(options?.now??(()=>new Date().toISOString()))();
        if(explicit&&!this.store.remote){
          this.store.update(latest=>{
            this.assertContext(latest);this.current(view);if(this.accepted&&query)validateManagementQuery(this.accepted,query);
            const config=readManagement(latest.management);simulated=config.nextRefresh==='failure';
            const candidate=!simulated||!this.accepted&&query?buildManagementSnapshot(latest,at,crypto.randomUUID()):null;
            if(!this.accepted&&query&&candidate)validateManagementQuery(candidate,query);
            const next=simulated?{...latest,management:{...config,nextRefresh:'success' as const}}:latest;
            if(!simulated)result=candidate;
            return next;
          },{requireExisting:true});
        }else{
          const captured=this.store.readForReport();this.assertContext(captured);this.current(view);result=buildManagementSnapshot(captured,at,crypto.randomUUID());
        }
        this.current(view);
        if(simulated){this.failedAt=at;throw new ManagementError('simulated','Refresh failed — showing the previous captured data, if available.');}
        if(!result)throw new ManagementError('unavailable','No reporting snapshot was captured.');
        this.accepted=result;this.failedAt=null;return {ok:true as const,value:result};
      },this.context);
    }catch(e){if(explicit&&this.active&&view===this.view&&!(e instanceof ManagementError&&e.code==='stale'))this.failedAt=(options?.now??(()=>new Date().toISOString()))();return failed(e);}})();
    this.flights.set(key,run);void run.finally(()=>{if(this.flights.get(key)===run)this.flights.delete(key);});return run;
  }
  derive(id:string,q:ReportQuery){return deriveManagementReport(this.snapshot(id),q);}
  async detail(id:string,q:ReportQuery,row:string,options?:Partial<MockOptions>){const view=this.view;try{this.current(view);managementDetail(this.snapshot(id),q,row);if(this.store.remote){const value=await this.store.remote.read<ReturnType<typeof managementDetail>>('management-detail',{entry:this.entry,snapshotId:id,query:q,id:row},this.controller.signal);this.current(view);return {ok:true as const,value};}return await runMockRequest(this.store,{...options,signal:this.controller.signal},()=>{this.current(view);return {ok:true as const,value:managementDetail(this.snapshot(id),q,row)};},this.context);}catch(e){return failed(e);}}
  staleLabel(at=new Date().toISOString()){
    const s=this.snapshot(),parts:string[]=[];
    if(this.failedAt)parts.push('Refresh failed — showing retained snapshot');
    if(businessDate(at)!==s.istDate)parts.push('IST date changed — refresh due classifications');
    if(this.store.getSnapshot().data.revision!==s.sourceRevision)parts.push('Source/configuration changed since capture');
    return parts.join('; ')||'Captured snapshot — not a live feed';
  }
  async prepareExport(id:string,q:ReportQuery,options?:Partial<MockOptions>):Promise<ManagementResult<PreparedManagementExport>> {
    const view=this.view;try{
      this.current(view);validateManagementQuery(this.snapshot(id),q);
      if(this.flights.size)throw new ManagementError('stale','Wait for snapshot loading or refresh to finish before exporting.');
      if(this.store.remote){const file=await this.store.remote.read<ReturnType<typeof exportSnapshotCsv>>('management-export',{entry:this.entry,snapshotId:id,query:q,stale:this.staleLabel()},this.controller.signal);this.current(view);this.snapshot(id);const value=deepFreeze({...file,snapshotId:id,view});this.downloads.add(value);return {ok:true,value};}
      return await runMockRequest(this.store,{...options,signal:this.controller.signal},()=>{
        this.current(view);const s=this.snapshot(id),at=(options?.now??(()=>new Date().toISOString()))();
        const value=deepFreeze({...exportSnapshotCsv(s,q,at,this.staleLabel(at)),snapshotId:id,view});this.downloads.add(value);return {ok:true as const,value};
      },this.context);
    }catch(e){return failed(e);}
  }
  validateDownload(value:PreparedManagementExport){this.current(value.view);this.snapshot(value.snapshotId);if(!this.downloads.has(value))throw new ManagementError('permission','This export was not prepared by the active session.');return value;}
  async authorizeDownload(value:PreparedManagementExport){if(this.store.remote)await this.store.remote.read('management-validate',{entry:this.entry,snapshotId:value.snapshotId});return this.validateDownload(value);}
}
