import assert from 'node:assert/strict';
import { newState } from '../src/domain/booking.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { selectStaff, currentStaff } from '../src/domain/staffAccess.ts';
import { applyAdministration } from '../src/domain/administration.ts';
import { DemoStore } from '../src/persistence/demoStorage.ts';
import { AdministrationSession } from '../src/services/mockAdministrationService.ts';
import type { DemoState } from '../src/domain/types.ts';
import type { AdministrationIntent } from '../src/domain/administrationTypes.ts';
export const AT='2030-02-10T06:00:00.000Z';
export const contacts={supportEmail:'support@radiant-terra.example',supportPhone:'+91 00000 00000',officeHoursText:'Demo hours: Monday–Saturday, 9:00 AM–6:00 PM IST'};
export const adminState=()=>selectStaff(newState(),'administration-team');
export function intent(s:DemoState,targetId='contacts',patch:Record<string,unknown>={}):AdministrationIntent{
 const p=s.staffAccess!.staff.find(p=>p.id===targetId);
 return {operationId:createRequestId(),generation:s.generation,actorId:currentStaff(s)!.id,action:targetId==='contacts'?'settings':'staff',targetId,expectedRevision:p?.revision??s.contactSettings!.revision,values:p?{name:p.name,role:p.role,active:p.active,...patch}:{...contacts,...patch}};
}
export function apply(s:DemoState,r=intent(s)){return applyAdministration(s,{...r,contextEpoch:s.workspace.context.epoch,staffAccessRevision:currentStaff(s)?.accessRevision??0,viewId:'fixture'},AT);}
export function changed(s:DemoState,targetId:string,patch:Record<string,unknown>){const out=apply(s,intent(s,targetId,patch));assert.ok(out.result.ok,JSON.stringify(out.result));return out.state;}
/** Simulate a separately authorized administrative commit without switching the affected session. */
export function externalEdit(s:DemoState,targetId:string,patch:Record<string,unknown>){const ctx=structuredClone(s.workspace.context);const out=changed(selectStaff(s,'administration-team'),targetId,patch);out.workspace.context=ctx;return out;}
export class Memory {raw:string;failRead=false;failWrite=false;writes=0;constructor(s=adminState()){this.raw=JSON.stringify(s);}getItem(){if(this.failRead)throw Error('controlled read failure');return this.raw;}setItem(_k:string,v:string){if(this.failWrite)throw Error('controlled write failure');this.raw=v;this.writes++;}}
export function setup(scope='settings',s=adminState()){const memory=new Memory(s),store=new DemoStore(memory),session=new AdministrationSession(store,scope);return {memory,store,session,options:{session,signal:new AbortController().signal,delay:async()=>{},now:()=>AT}};}
export function gate(){let release=()=>{};const promise=new Promise<void>(r=>{release=r;});return {release,delay:()=>promise};}
export function sources(s:DemoState){const c=structuredClone(s);delete c.staffAccess;delete c.administrationSchema;delete c.administration;delete c.contactSettings;c.revision=0;c.workspace.context={mode:'customer',epoch:0};return c;}
