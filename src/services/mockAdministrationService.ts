import type { DemoState } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { BRAND } from '../config/brand.ts';
import { runMockRequest } from './mockRuntime.ts';
import type { MockOptions } from './mockRuntime.ts';
import { currentStaff, staffInvocation, sameStaffInvocation } from '../domain/staffAccess.ts';
import type { StaffInvocation } from '../domain/staffAccess.ts';
import { adminCheck as check, adminError, adminState, adminIntent, adminFingerprint, administrationTerminal, applyAdministration, publicContact, requireAdministration, readAdministration, readAdminSettings, readAdminHistory } from '../domain/administration.ts';
import type { AdministrationIntent, AdministrationResult, AdministrationOutcome, PublicContact } from '../domain/administrationTypes.ts';

export class AdministrationSession {
  readonly id=crypto.randomUUID();readonly scope:string;readonly epoch:number;readonly generation:string;
  private access:StaffInvocation|null;private store:DemoStore;private controller=new AbortController();private unsubscribe:()=>void;
  constructor(store:DemoStore,scope:string){const s=store.getSnapshot().data;requireAdministration(s);this.store=store;this.scope=scope;this.epoch=s.workspace.context.epoch;this.generation=s.generation;this.access=staffInvocation(s);this.unsubscribe=store.subscribe(()=>{try{this.assert(store);}catch{this.close();}});}
  get signal(){return this.controller.signal;}
  close(){this.controller.abort();this.unsubscribe?.();}
  assert(store:DemoStore,s=store.getSnapshot().data){requireAdministration(s);check(this.store===store&&!this.signal.aborted&&sameStaffInvocation(s,this.access)&&s.generation===this.generation&&s.workspace.context.epoch===this.epoch,'cancelled','This Administration editor changed. Reopen the current selection.');}
  request(store:DemoStore,intent:AdministrationIntent,s=store.getSnapshot().data){this.assert(store,s);check(this.scope===(intent.action==='settings'?'settings':'staff:'+intent.targetId),'permission','This action belongs to another editor.');return {...adminIntent(intent),contextEpoch:this.epoch,staffAccessRevision:currentStaff(s)!.accessRevision,viewId:this.id};}
}
export interface AdminOptions extends MockOptions {session:AdministrationSession}
const error=(e:unknown)=>e instanceof DOMException&&e.name==='AbortError'?{ok:false as const,code:'cancelled' as const,message:'The view or access changed. Reopen with current authorization.'}:adminError(e);
async function read<T>(store:DemoStore,o:AdminOptions,selector:(s:DemoState)=>T):Promise<AdministrationResult<T>>{try{o.session.assert(store);return await runMockRequest(store,{...o,signal:AbortSignal.any([o.signal,o.session.signal])},()=>{const s=store.readForReport();o.session.assert(store,s);return {ok:true as const,value:structuredClone(selector(s))};},{generation:o.session.generation,profileId:store.getSnapshot().data.profileId,contextEpoch:o.session.epoch});}catch(e){return error(e);}}
export const loadAdministration=(store:DemoStore,o:AdminOptions)=>read(store,o,readAdministration);
export const loadAdminSettings=(store:DemoStore,o:AdminOptions)=>read(store,o,readAdminSettings);
export const loadAdminHistory=(store:DemoStore,id:string|undefined,o:AdminOptions)=>read(store,o,s=>readAdminHistory(s,id));
export const loadAdminOutcome=(store:DemoStore,intent:AdministrationIntent,o:AdminOptions)=>read(store,o,s=>administrationTerminal(s,intent));
export const loadAdminRecovery=(store:DemoStore,o:AdminOptions)=>read(store,o,s=>adminState(s).recovery.filter(i=>i.actorId===currentStaff(s)!.id&&i.generation===s.generation&&(i.action==='settings'?'settings':'staff:'+i.targetId)===o.session.scope).map(intent=>({intent:structuredClone(intent),result:administrationTerminal(s,intent)})));
export function releaseAdminRecovery(store:DemoStore,i:AdministrationIntent,session:AdministrationSession){session.assert(store);if(store.remote){if(!administrationTerminal(store.getSnapshot().data,i)&&!store.remote.confirmed(i))throw Error('Check or resume the original action before closing it.');return;}store.update(s=>{session.assert(store,s);administrationTerminal(s,i);const d=adminState(s);return {...s,administration:{...d,recovery:d.recovery.filter(h=>h.operationId!==i.operationId)}};},{requireExisting:true});}
const flights=new WeakMap<DemoStore,Map<string,Promise<AdministrationResult<AdministrationOutcome>>>>();
export function saveAdministration(store:DemoStore,input:AdministrationIntent,o:AdminOptions):Promise<AdministrationResult<AdministrationOutcome>> {
  if(store.remote)return store.remote.call('administration',input,o.signal);
  let map=flights.get(store);if(!map){map=new Map();flights.set(store,map);}const key=o.session.id+':'+adminFingerprint(input);const existing=map.get(key);if(existing)return existing;
  const work=(async()=>{try{
    check(input&&Object.keys(input).every(k=>['operationId','generation','actorId','action','targetId','expectedRevision','values'].includes(k)),'validation','Unsupported Administration request fields.');const intent=adminIntent(input);o.session.request(store,intent);
    store.update(s=>{o.session.request(store,intent,s);const prior=administrationTerminal(s,intent);if(prior)return s;const d=adminState(s),old=d.recovery.find(h=>h.operationId===intent.operationId);check(!old||adminFingerprint(old)===adminFingerprint(intent),'conflict','This recovery identity has different contents.');return old?s:{...s,administration:{...d,recovery:[...d.recovery,intent]}};},{requireExisting:true});
    return await runMockRequest(store,{...o,signal:AbortSignal.any([o.signal,o.session.signal])},async signal=>{
      const commit=()=>{let result:AdministrationResult<AdministrationOutcome>={ok:false,code:'uncertain',message:'Result not confirmed. Check this original attempt before another action.'};
        store.update(s=>{check(!signal.aborted,'cancelled','The editor changed.');const request=o.session.request(store,intent,s);const next=applyAdministration(s,request,o.now?.()??new Date().toISOString());result=next.result;return next.state;},{requireExisting:true});return result;};
      return globalThis.navigator?.locks?navigator.locks.request(BRAND.storageKey,{signal},commit):commit();
    },{generation:o.session.generation,profileId:store.getSnapshot().data.profileId,contextEpoch:o.session.epoch});
  }catch(e){return store.getSnapshot().error?{ok:false as const,code:'uncertain' as const,message:'Result not confirmed — check the original attempt. No access or contact change occurs independently of the coherent local save.'}:error(e);}})();
  map.set(key,work);void work.finally(()=>{if(map!.get(key)===work)map!.delete(key);});return work;
}
export function setAdministrationScenario(s:DemoState,value:unknown):DemoState{requireAdministration(s);check(value==='success'||value==='failure','validation','Choose Success or Failure.');const d=adminState(s);return d.nextAction===value?s:{...s,administration:{...d,nextAction:value}};}
export async function loadPublicContact(store:DemoStore,o:MockOptions):Promise<PublicContact>{const generation=store.getSnapshot().data.generation;try{return await runMockRequest(store,o,()=>{const s=store.readForReport();check(s.generation===generation,'cancelled','The demo changed.');return publicContact(s);},undefined,true);}catch{return {status:'UNAVAILABLE',supportEmail:null,supportPhone:null,officeHoursText:null,revision:null,generation};}}
