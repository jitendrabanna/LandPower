import type { StaffIdentity, StaffRecord } from './staffAccess.ts';
export interface ContactFields {supportEmail:string|null;supportPhone:string|null;officeHoursText:string|null}
export interface ContactSettings extends ContactFields {schema:1;revision:number}
export type AdministrationAction='staff'|'settings';
export interface AdministrationIntent {operationId:string;generation:string;actorId:string;action:AdministrationAction;targetId:string;expectedRevision:number;values:Record<string,unknown>}
export interface AdministrationInvocation extends AdministrationIntent {contextEpoch:number;staffAccessRevision:number;viewId:string}
export type AdministrationCode='permission'|'validation'|'conflict'|'cancelled'|'unavailable'|'simulated'|'uncertain';
export type AdministrationResult<T>={ok:true;value:T}|{ok:false;code:AdministrationCode;message:string};
export interface AdministrationOutcome {operationId:string;action:AdministrationAction;targetId:string;revision:number;eventId:string|null;at:string;unchanged?:true}
export interface AdministrationEvent {id:string;action:AdministrationAction;targetId:string;actor:StaffIdentity;at:string;order:number;before:ContactFields|Pick<StaffRecord,'name'|'role'|'active'>;after:ContactFields|Pick<StaffRecord,'name'|'role'|'active'>;operationId:string}
export interface AdministrationState {schema:1;nextAction:'success'|'failure';events:AdministrationEvent[];operations:{intent:AdministrationIntent;fingerprint:string;at:string;result:AdministrationResult<AdministrationOutcome>}[];recovery:AdministrationIntent[]}
export interface PublicContact {status:'READY'|'EMPTY'|'UNAVAILABLE';supportEmail:string|null;supportPhone:string|null;officeHoursText:string|null;revision:number|null;generation:string}
