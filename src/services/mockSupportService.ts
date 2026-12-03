import { BRAND } from '../config/brand.ts';
import type { DemoState } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import type { SupportIntent, SupportInvocation, SupportOutcome, SupportResult } from '../domain/supportTypes.ts';
import { supportState, supportActor, supportCheck as check, supportError, recoveryScope, supportKey } from '../domain/supportState.ts';
import { supportRole } from '../domain/supportAccess.ts';
import { applySupport, supportTerminal, rememberSupport, clearSupportRecovery } from '../domain/supportMutations.ts';
import { runMockRequest } from './mockRuntime.ts';
import type { MockOptions } from './mockRuntime.ts';
export { RegistrationViewGeneration as SupportViewGeneration } from './registrationView.ts';

export async function readSupport<T>(store:DemoStore,options:MockOptions,select:(s:DemoState,at:string)=>T):Promise<SupportResult<T>>{
  const start=store.getSnapshot().data;
  try{supportRole(start);return await runMockRequest(store,options,()=>{store.refresh();const latest=store.getSnapshot();check(!latest.error,'uncertain','Saved information is unavailable. Retry loading before another action.');check(start.generation===latest.data.generation&&start.workspace.context.epoch===latest.data.workspace.context.epoch,'cancelled','Profile or demo changed.');supportRole(latest.data);return {ok:true,value:structuredClone(select(latest.data,options.now?.()??new Date().toISOString()))} as const;},{generation:start.generation,profileId:start.profileId,contextEpoch:start.workspace.context.epoch});}catch(e){return e instanceof DOMException&&e.name==='AbortError'?{ok:false,code:'cancelled',message:'The selected view changed. Reload current information.'}:supportError(e);}
}
const uncertain=():SupportResult<never>=>({ok:false,code:'uncertain',message:'Result not confirmed — check this original action before another save. No external action occurs independently of the saved demo.'});
export async function supportMutation(store:DemoStore,input:SupportInvocation,options:MockOptions):Promise<SupportResult<SupportOutcome>>{
  if(store.remote)return store.remote.call('support',input,options.signal);
  const r=structuredClone(input),start=store.getSnapshot().data;
  try{
    check(!options.signal.aborted,'cancelled','This view is no longer current.');
    let rejected:SupportResult<SupportOutcome>|null=null;
    store.update(s=>{
      check(!options.signal.aborted,'cancelled','This view is no longer current.');
      const previous=supportTerminal(s,r);if(previous)return s;
      const preview=applySupport(s,r,options.now?.()??new Date().toISOString());
      if(!preview.result.ok&&preview.result.code!=='simulated'){rejected=preview.result;return s;}
      if(preview.result.ok&&preview.result.value.unchanged)return s;
      return rememberSupport(s,r);
    });
    if(rejected)return rejected;
    return await runMockRequest(store,options,(signal)=>{
      const commit=()=>{
        let result:SupportResult<SupportOutcome>={ok:false,code:'unavailable',message:'Support save is unavailable.'};
        store.update(s=>{
          check(!signal.aborted&&r.contextEpoch===s.workspace.context.epoch&&r.generation===s.generation,'cancelled','The profile, view or demo changed. Recover the original action when returning.');
          const proposed=applySupport(s,r,options.now?.()??new Date().toISOString());result=proposed.result;
          if(!result.ok&&result.code!=='simulated'){try{return clearSupportRecovery(s,r,true);}catch{return s;}}
          return proposed.state;
        });return result;
      };
      return globalThis.navigator?.locks?navigator.locks.request(BRAND.storageKey,{signal},commit):commit();
    },{generation:r.generation,profileId:start.profileId,contextEpoch:r.contextEpoch});
  }catch(e){if(e instanceof DOMException&&e.name==='AbortError')return {ok:false,code:'cancelled',message:'View changed. Check this original action when returning.'};if(store.getSnapshot().error)return uncertain();return supportError(e);}
}
export function dismissSupportRecovery(store:DemoStore,r:SupportInvocation,cancel=false):SupportResult<true>{try{if(store.remote)return supportTerminal(store.getSnapshot().data,r)||store.remote.confirmed(r)?{ok:true,value:true}:uncertain();store.update(s=>clearSupportRecovery(s,r,cancel));return {ok:true,value:true};}catch(e){return store.getSnapshot().error?uncertain():supportError(e);}}
export function supportRecovery(s:DemoState,scope:string){
  supportRole(s);const actor=supportActor(s),handles=supportState(s).recovery.filter(h=>h.actorId===actor.id&&h.role===actor.role&&h.generation===s.generation&&recoveryScope(h)===scope);
  check(handles.every(h=>supportKey(h)===supportKey(supportState(s).recovery.find(x=>x.operationId===h.operationId))),'unavailable','Recovery records need review.');
  return handles.map(intent=>({intent:structuredClone(intent),result:supportTerminal(s,intent)}));
}
export const readSupportOutcome=(store:DemoStore,intent:SupportIntent,options:MockOptions)=>readSupport(store,options,s=>supportTerminal(s,intent));
