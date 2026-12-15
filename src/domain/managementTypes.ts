import { historicalStaff } from './staffAccess.ts';
import type { StaffIdentity } from './staffAccess.ts';
import type { PaymentResult } from './types.ts';

export const MANAGEMENT = Object.freeze({id:'management-team',name:'Management Team (Demo)',role:'management-reader'} as const);
export interface ManagementSettings { version:1; staff:StaffIdentity; nextRefresh:PaymentResult }
export const newManagement = ():ManagementSettings => ({version:1,staff:{...MANAGEMENT},nextRefresh:'success'});
export function readManagement(value:unknown):ManagementSettings {
  if(value===undefined)return newManagement();
  const v=value as ManagementSettings;
  if(!v||v.version!==1||!historicalStaff(v.staff)||!['success','failure'].includes(v.nextRefresh))throw Error('Management configuration is unreadable. Original saved data is retained.');
  return structuredClone(v);
}
export type ReportKey='inventory'|'purchases'|'enquiries'|'visits'|'progress'|'banks'|'support'|'marketing'|'bookings'|'collections'|'requestActivity'|'purchaseRecords';
export type Cell=string|number|null;
export interface ReportColumn {key:string;label:string;kind?:'money'|'instant'|'number'}
export interface ReportDefinition {key:ReportKey;label:string;unit:string;population:string;validation:string;dateBasis:string;missing:string;period:boolean;columns:ReportColumn[]}
/** Only safe business values and opaque join/filter keys; no source objects. */
export interface ReportRow {key:string;ventureId:string|null;cells:Record<string,Cell>;predicates:string[];groupId?:string;eventAt?:string|null;issue:string}
export interface QualityIssue {key:string;ventureId:string|null;report:ReportKey;label:string}
export interface ManagementSnapshot {id:string;capturedAt:string;istDate:string;sourceRevision:number;source?:'server'|'browser';ventures:{id:string;name:string}[];reports:Record<ReportKey,ReportRow[]>;issues:QualityIssue[];definitions:ReportDefinition[]}
export interface ReportQuery {report:ReportKey;venture:string;search:string;status:string;predicate:string;sort:string;direction:'asc'|'desc';page:number;pageSize:number;start:string;end:string}
export interface MetricCoverage {eligible:number;covered:number;unavailable:number;sum:number|null;state:'Complete'|'Partial'|'Unavailable'|'Empty';reasons:Record<string,number>}
export interface DerivedReport {definition:ReportDefinition;query:ReportQuery;rows:ReportRow[];pageRows:ReportRow[];count:number;metrics:Record<string,MetricCoverage>;undated:number;future:number;excludedPurchases:number;statuses:string[]}
export type ManagementCode='permission'|'filter'|'stale'|'unavailable'|'simulated';
export type ManagementResult<T>={ok:true;value:T}|{ok:false;code:ManagementCode;message:string};
export class ManagementError extends Error {code:ManagementCode;constructor(code:ManagementCode,message:string){super(message);this.code=code;}}
