import { isCustomerId } from '../domain/customerDirectory.ts';
import type { ProfileId } from '../domain/types.ts';
import { historicalStaff } from '../domain/staffAccess.ts';
import type { ChangeEntry, WorkspaceState } from '../domain/types.ts';
import { newWorkspace, STAFF, MARKETING } from '../domain/workspace.ts';
import { readCampaign } from './marketingStorage.ts';
import { validRequestId } from '../domain/attempts.ts';
import { SALES } from '../domain/sales.ts';
import { DOCUMENTATION } from '../domain/documents.ts';
import { FINANCE } from '../domain/paymentPlans.ts';

export function readWorkspace(value: unknown): WorkspaceState {
  if(value===undefined) return newWorkspace();
  const invalid=()=>{throw new Error('Saved demo data could not be read. Use Reset Demo to start again.');};
  const obj=(v: unknown): Record<string,unknown> => v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:invalid();
  const str=(v: unknown): string => typeof v==='string'?v:invalid();
  const list=(v: unknown): unknown[] => Array.isArray(v)?v:invalid();
  const w=obj(value),staff=obj(w.staff),context=obj(w.context);
  if(!historicalStaff(staff)||!['customer','staff','marketing','sales','finance','documents','support','management','administration'].includes(String(context.mode))||!Number.isSafeInteger(context.epoch)||Number(context.epoch)<0||!['success','failure'].includes(String(w.nextSave))) invalid();
  if(w.marketingStaff!==undefined){const m=obj(w.marketingStaff);if(!historicalStaff(m))invalid();}
  if(w.nextMarketing!==undefined&&!['success','failure'].includes(String(w.nextMarketing)))invalid();
  const history: ChangeEntry[]=list(w.history).map(v=>{
    const h=obj(v),actor=obj(h.staff);
    const expected=h.entity==='document'?(actor.role==='customer'&&isCustomerId(actor.id)?{id:actor.id as ProfileId,name:str(actor.name),role:'customer' as const}:DOCUMENTATION):h.entity==='plan'?FINANCE:h.entity==='enquiry'?(actor.role==='customer'&&isCustomerId(actor.id)?{id:actor.id as ProfileId,name:str(actor.name),role:'customer' as const}:SALES):h.entity==='campaign'?MARKETING:STAFF;
    if(!validRequestId(h.requestId)||h.id!==`CHANGE-${h.requestId}`||!['venture','plot','campaign','enquiry','plan','document'].includes(String(h.entity))||(expected.role==='customer'?(actor.id!==expected.id||actor.role!=='customer'):!historicalStaff(actor,expected.role))||!Number.isFinite(Date.parse(str(h.at)))) invalid();
    const fields=list(h.fields).map(v=>{const f=obj(v);return {field:str(f.field),before:str(f.before),after:str(f.after)};});
    if(!fields.length||fields.length>10) invalid();
    return {id:str(h.id),requestId:str(h.requestId),entity:h.entity==='document'?'document':h.entity==='plan'?'plan':h.entity==='enquiry'?'enquiry':h.entity==='campaign'?'campaign':h.entity==='venture'?'venture':'plot',entityId:str(h.entityId),staff:actor as ChangeEntry['staff'],at:str(h.at),fields,...(h.reason===undefined?{}:{reason:str(h.reason)}),...(h.action===undefined?{}:{action:str(h.action)})};
  });
  if(history.length>50||new Set(history.map(h=>h.id)).size!==history.length) invalid();
  const saves=list(w.saves).map(v=>{const s=obj(v);if(!validRequestId(s.requestId)||!['success','failure'].includes(String(s.outcome))) invalid();return {requestId:str(s.requestId),fingerprint:str(s.fingerprint),outcome:s.outcome==='success'?'success' as const:'failure' as const};});
  const marketingSaves=w.marketingSaves===undefined?[]:list(w.marketingSaves).map(v=>{const s=obj(v);if(!validRequestId(s.requestId))invalid();return {requestId:str(s.requestId),fingerprint:str(s.fingerprint),value:readCampaign(s.value)};});
  if(new Set(marketingSaves.map(s=>s.requestId)).size!==marketingSaves.length||new Set(saves.map(s=>s.requestId)).size!==saves.length||history.some(h=>['enquiry','plan','document'].includes(h.entity)?false:h.entity==='campaign'?!marketingSaves.some(s=>s.requestId===h.requestId):!saves.some(s=>s.requestId===h.requestId&&s.outcome==='success'))) invalid();
  return {staff:{...staff} as WorkspaceState['staff'],marketingStaff:{...(w.marketingStaff as WorkspaceState['marketingStaff']??MARKETING)},context:{...(typeof context.staffId==='string'?{staffId:context.staffId}:{}),...(Number.isSafeInteger(context.accessRevision)?{accessRevision:Number(context.accessRevision)}:{}),mode:context.mode==='administration'?'administration':context.mode==='management'?'management':context.mode==='support'?'support':context.mode==='documents'?'documents':context.mode==='finance'?'finance':context.mode==='sales'?'sales':context.mode==='marketing'?'marketing':context.mode==='staff'?'staff':'customer',epoch:Number(context.epoch)},nextSave:w.nextSave==='failure'?'failure':'success',nextMarketing:w.nextMarketing==='failure'?'failure':'success',history,saves,marketingSaves};
}
