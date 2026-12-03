import { hasStaffMode } from '../domain/staffAccess.ts';
import { BRAND } from '../config/brand.ts';
import { withoutPrivateSales } from '../domain/sales.ts';
import type { ChangeEntry, DemoState, Plot, StaffSaveRequest, Venture, WorkspaceResult } from '../domain/types.ts';
import { applyStaffSave } from '../domain/workspace.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { runMockRequest } from './mockRuntime.ts';
import type { MockOptions } from './mockRuntime.ts';

export async function readWorkspaceData(store: DemoStore,options: MockOptions): Promise<WorkspaceResult<DemoState>> {
  const start=store.getSnapshot().data;
  if(!hasStaffMode(start,'staff')) return {ok:false,code:'permission',message:'Inventory Team staff mode is required.'};
  try {
    return await runMockRequest(store,options,()=>{
      const latest=store.refresh();
      if(latest.error) return {ok:false as const,code:'storage' as const,message:'Saved data could not be read. Your existing data has been retained.'};
      if(latest.data.generation!==start.generation||latest.data.workspace.context.epoch!==start.workspace.context.epoch||!hasStaffMode(latest.data,'staff')) return {ok:false as const,code:'permission' as const,message:'The active demo role changed. Reopen Workspace.'};
      return {ok:true as const,value:withoutPrivateSales(latest.data)};
    });
  } catch {return {ok:false,code:'cancelled',message:'Loading was cancelled. Reopen Workspace to continue.'};}
}
export async function readWorkspaceEntity(store: DemoStore,entity: 'plot'|'venture',id: string,options: MockOptions): Promise<WorkspaceResult<Plot|Venture>> {
  const read=await readWorkspaceData(store,options);
  if(!read.ok) return read;
  const value=entity==='plot'?read.value.catalog.plots.find(p=>p.id===id):read.value.catalog.ventures.find(v=>v.id===id);
  return value?{ok:true,value}:{ok:false,code:'validation',message:'This record is no longer available.'};
}
export async function readRecentChanges(store: DemoStore,entityId: string,options: MockOptions): Promise<WorkspaceResult<ChangeEntry[]>> {
  const read=await readWorkspaceData(store,options);
  return read.ok?{ok:true,value:read.value.workspace.history.filter(h=>h.entityId===entityId)}:read;
}
export async function saveWorkspaceEntity(store: DemoStore,request: StaffSaveRequest,options: MockOptions): Promise<WorkspaceResult<Plot|Venture>> {
  if(store.remote)return store.remote.call('inventory',request,options.signal);
  const submitted=structuredClone(request),initial=store.getSnapshot().data;
  if(!hasStaffMode(initial,'staff')) return {ok:false,code:'permission',message:'Inventory Team staff mode is required. Nothing was saved.'};
  try {
    return await runMockRequest(store,options,async signal=>{
      const commit=(): WorkspaceResult<Plot|Venture>=>{
        if(signal.aborted) return {ok:false,code:'cancelled',message:'This save was cancelled. Nothing was saved.'};
        let outcome: WorkspaceResult<Plot|Venture>={ok:false,code:'storage',message:'This save could not be completed. Your draft is retained.'};
        // All checks and the write are synchronous within the shared store mutation.
        store.update(current=>{
          if(current.profileId!==initial.profileId) {
            outcome={ok:false,code:'cancelled',message:'The selected customer changed. This save was cancelled.'};
            return current;
          }
          const result=applyStaffSave(current,submitted,options.now?.());outcome=result.result;return result.state;
        });
        return outcome;
      };
      return typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request(BRAND.storageKey,{signal},commit):commit();
    },{generation:submitted.generation,profileId:initial.profileId,contextEpoch:submitted.contextEpoch});
  } catch(error) {
    return error instanceof DOMException&&error.name==='AbortError'
      ?{ok:false,code:'cancelled',message:'The role, customer or demo changed. This save was cancelled.'}
      :{ok:false,code:'storage',message:'Your browser could not save these changes. Your draft is retained; restore storage access and retry.'};
  }
}
