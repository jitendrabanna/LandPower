import type { DemoState } from './types.ts';
import { currentStaff, validRegistry, staffIdentity, staffNameValid, STAFF_ROLES, STAFF_SEEDS, historicalStaff } from './staffAccess.ts';
import type { StaffRecord } from './staffAccess.ts';
import type { AdministrationState, ContactSettings, ContactFields, AdministrationIntent, AdministrationInvocation, AdministrationOutcome, AdministrationResult, AdministrationCode, PublicContact } from './administrationTypes.ts';
import { contentFingerprint } from '../utils/contentFingerprint.ts';
import { validRequestId } from './attempts.ts';

export class AdministrationIssue extends Error {code:AdministrationCode;constructor(code:AdministrationCode,message:string){super(message);this.code=code;}}
export function adminCheck(v:unknown,code:AdministrationCode,message:string):asserts v {if(!v)throw new AdministrationIssue(code,message);}
export const adminError=(e:unknown):AdministrationResult<never>=>({ok:false,code:e instanceof AdministrationIssue?e.code:'unavailable',message:e instanceof AdministrationIssue?e.message:'Administration information is unavailable. Original records are retained.'});
export const newAdministration=():AdministrationState=>({schema:1,nextAction:'success',events:[],operations:[],recovery:[]});
export const newContactSettings=():ContactSettings=>({schema:1,revision:0,supportEmail:null,supportPhone:null,officeHoursText:null});
const exact=(v:unknown,keys:string[]):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
const canonical=(v:unknown):unknown=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,canonical(x)])):v;
export const adminKey=(v:unknown)=>JSON.stringify(canonical(v));
export const adminFingerprint=(v:unknown)=>contentFingerprint(adminKey(v));
const integer=(v:unknown):v is number=>Number.isSafeInteger(v)&&Number(v)>=0;
export const adminIntent=(r:AdministrationIntent):AdministrationIntent=>structuredClone({operationId:r.operationId,generation:r.generation,actorId:r.actorId,action:r.action,targetId:r.targetId,expectedRevision:r.expectedRevision,values:Object.fromEntries(Object.entries(r.values).map(([k,v])=>[k,typeof v==='string'?(r.action==='settings'?(v.trim()||null):v.trim()):v]))});
export function adminState(s:DemoState){const a=s.administration;adminCheck(s.administrationSchema===1&&a?.schema===1&&['success','failure'].includes(a.nextAction)&&[a.events,a.operations,a.recovery].every(Array.isArray),'unavailable','Administration data needs review. It has not been reset.');return a;}
export function requireAdministration(s:DemoState){const a=currentStaff(s);adminCheck(a?.role==='administration-editor','permission','Active Administration access is required. Select an authorized profile.');return a;}
export function canonicalContact(v:unknown):ContactFields {
  adminCheck(exact(v,['supportEmail','supportPhone','officeHoursText'])&&Object.keys(v).length===3,'validation','Save only the three contact fields together.');
  // Plain contact text rejects controls rather than interpreting them.
  // eslint-disable-next-line no-control-regex
  const clean=(key:string,max:number)=>{const x=v[key];adminCheck(x===null||typeof x==='string','validation','Contact fields must be text or empty.');const text=x===null?null:x.trim()||null;adminCheck(text===null||text.length<=max&&!/[\u0000-\u001f\u007f-\u009f<>]/u.test(text),'validation','Use bounded plain contact text without control characters or markup.');return text;};
  const supportEmail=clean('supportEmail',254),supportPhone=clean('supportPhone',32),officeHoursText=clean('officeHoursText',160);
  adminCheck(supportEmail===null||/^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/u.test(supportEmail),'validation','Enter one email address, or clear the field.');
  adminCheck(supportPhone===null||/^\+?[0-9 ()-]+$/.test(supportPhone)&&supportPhone.replace(/\D/g,'').length>=8&&supportPhone.replace(/\D/g,'').length<=15,'validation','Use 8–15 digits, spaces, parentheses, hyphens and an optional leading plus.');
  return {supportEmail,supportPhone,officeHoursText};
}
export function contactSettings(s:DemoState):ContactSettings {const c=s.contactSettings;adminCheck(s.administrationSchema===1&&c?.schema===1&&integer(c.revision),'unavailable','Contact information is unavailable. Retry; saved data is retained.');const fields=canonicalContact({supportEmail:c.supportEmail,supportPhone:c.supportPhone,officeHoursText:c.officeHoursText});adminCheck(adminKey(fields)===adminKey({supportEmail:c.supportEmail,supportPhone:c.supportPhone,officeHoursText:c.officeHoursText}),'unavailable','Saved contact settings need review.');return {...fields,schema:1,revision:c.revision};}
export function publicContact(s:DemoState):PublicContact {try{const c=contactSettings(s);return {status:c.supportEmail||c.supportPhone||c.officeHoursText?'READY':'EMPTY',supportEmail:c.supportEmail,supportPhone:c.supportPhone,officeHoursText:c.officeHoursText,revision:c.revision,generation:s.generation};}catch{return {status:'UNAVAILABLE',supportEmail:null,supportPhone:null,officeHoursText:null,revision:null,generation:s.generation};}}
export function readAdministration(s:DemoState){requireAdministration(s);const roster=validRegistry(s);adminCheck(roster,'unavailable','The staff directory needs review. No profiles were recreated.');return {staff:structuredClone(roster.staff),roles:structuredClone(STAFF_ROLES)};}
export function readAdminSettings(s:DemoState){requireAdministration(s);return contactSettings(s);}
export function readAdminHistory(s:DemoState,id?:string){requireAdministration(s);const events=adminState(s).events;adminCheck(events.every(e=>historicalStaff(e.actor,'administration-editor')&&Number.isFinite(Date.parse(e.at))),'unavailable','Administration history needs review.');if(id){const found=events.filter(e=>e.id===id);adminCheck(found.length===1,'permission','This history record is unavailable.');return structuredClone(found);}return structuredClone([...events].sort((a,b)=>b.order-a.order));}
function authorize(s:DemoState,r:AdministrationIntent){const actor=requireAdministration(s);adminCheck(r&&exact(r,['operationId','generation','actorId','action','targetId','expectedRevision','values','contextEpoch','staffAccessRevision','viewId'])&&validRequestId(r.operationId)&&r.generation===s.generation,'cancelled','The action identity or reset context changed.');adminCheck(actor.id===r.actorId,'permission','This action belongs to another staff member.');adminCheck(r.action==='staff'||r.action==='settings','validation','Choose a supported Administration action.');adminCheck(r.action==='settings'?r.targetId==='contacts':!!validRegistry(s)?.staff.some(p=>p.id===r.targetId),'permission','Only existing staff or shared contact settings can be edited.');return actor;}
export function administrationTerminal(s:DemoState,r:AdministrationIntent){authorize(s,r);const matches=adminState(s).operations.filter(o=>o.intent.operationId===r.operationId);adminCheck(matches.length<=1,'unavailable','Duplicate operation identities need review.');const old=matches[0];if(!old)return null;adminCheck(old.fingerprint===adminFingerprint(adminIntent(r)),'conflict','This operation ID belongs to different changes. Review and use a fresh action.');return structuredClone(old.result);}
export function applyAdministration(s:DemoState,r:AdministrationInvocation,at:string):{state:DemoState;result:AdministrationResult<AdministrationOutcome>} {
  try{
    const actor=authorize(s,r);adminCheck(r.contextEpoch===s.workspace.context.epoch&&r.staffAccessRevision===actor.accessRevision&&typeof r.viewId==='string','cancelled','The active Administration context changed.');
    const prior=administrationTerminal(s,r);if(prior)return {state:s,result:prior};
    adminCheck(integer(r.expectedRevision)&&typeof at==='string'&&Number.isFinite(Date.parse(at))&&new Date(at).toISOString()===at,'validation','Invalid revision or action time.');
    const d=adminState(s),registry=validRegistry(s)!;let before:ContactFields|Pick<StaffRecord,'name'|'role'|'active'>,after:typeof before;let revision:number;let target:StaffRecord|undefined;
    if(r.action==='staff'){
      target=registry.staff.find(p=>p.id===r.targetId)!;adminCheck(target.revision===r.expectedRevision,'conflict','This staff record changed. Reload and review your retained edits.');
      adminCheck(exact(r.values,['name','role','active'])&&Object.keys(r.values).length===3&&staffNameValid(r.values.name)&&STAFF_ROLES.some(x=>x.id===r.values.role)&&typeof r.values.active==='boolean','validation','Use a 1–80 character name, one predefined role and Active/Inactive.');
      before={name:target.name,role:target.role,active:target.active};after={name:(r.values.name as string).trim(),role:r.values.role as StaffRecord['role'],active:r.values.active as boolean};
      adminCheck(target.id!==actor.id||after.active&&after.role==='administration-editor','validation','You cannot deactivate yourself or remove your own Administration role.');
      const proposed=registry.staff.map(p=>p.id===target!.id?{...p,...after}:p);adminCheck(proposed.some(p=>p.active&&p.role==='administration-editor'),'validation','At least one valid Active Administration profile must remain.');revision=target.revision;
    }else{const c=contactSettings(s);adminCheck(c.revision===r.expectedRevision,'conflict','Contact settings changed. Reload and review your retained edits.');before={supportEmail:c.supportEmail,supportPhone:c.supportPhone,officeHoursText:c.officeHoursText};after=canonicalContact(r.values);revision=c.revision;}
    const outcome:AdministrationOutcome={operationId:r.operationId,action:r.action,targetId:r.targetId,revision,eventId:null,at};
    if(adminKey(before)===adminKey(after))return {state:s,result:{ok:true,value:{...outcome,unchanged:true}}};
    adminCheck(!d.events.some(e=>e.at>at),'validation','The action time precedes recorded Administration history.');
    const accessChanged=!!target&&(target.role!==(after as StaffRecord).role||target.active!==(after as StaffRecord).active);
    adminCheck(integer(s.revision)&&integer(s.revision+1)&&integer(revision+1)&&(!accessChanged||integer(target!.accessRevision+1)),'unavailable','Staff/settings revisions need review.');
    const next=structuredClone(d),failed=d.nextAction==='failure';next.nextAction='success';
    let state={...s,administration:next,revision:s.revision+1};let result:AdministrationResult<AdministrationOutcome>;
    if(failed)result={ok:false,code:'simulated',message:'Demo Administration save failed. Nothing was changed. Retry deliberately when ready.'};
    else{
      outcome.revision++;outcome.eventId='ADMIN-'+r.operationId;
      if(target){const values=after as Pick<StaffRecord,'name'|'role'|'active'>;state={...state,staffAccess:{...registry,staff:registry.staff.map(p=>p.id===target!.id?{...p,...values,revision:outcome.revision,accessRevision:p.accessRevision+(accessChanged?1:0)}:p)}};}
      else state={...state,contactSettings:{schema:1,revision:outcome.revision,...after as ContactFields}};
      next.events.push({id:outcome.eventId,action:r.action,targetId:r.targetId,actor:staffIdentity(s),before:structuredClone(before),after:structuredClone(after),at,order:next.events.length+1,operationId:r.operationId});result={ok:true,value:outcome};
    }
    next.operations.push({intent:adminIntent(r),fingerprint:adminFingerprint(adminIntent(r)),at,result:structuredClone(result)});return {state,result};
  }catch(e){return {state:s,result:adminError(e)};}
}
/** Seed only a supported first upgrade. Upgraded corrupt/missing records remain diagnostic. */
export function migrateAdministration(raw:Record<string,unknown>,s:DemoState):Pick<DemoState,'administrationSchema'|'staffAccess'|'contactSettings'|'administration'|'workspace'> {
  if('administrationSchema' in raw||'staffAccess' in raw||'administration' in raw||'contactSettings' in raw)return {administrationSchema:raw.administrationSchema as 1,staffAccess:raw.staffAccess as DemoState['staffAccess'],contactSettings:raw.contactSettings as DemoState['contactSettings'],administration:raw.administration as DemoState['administration'],workspace:s.workspace};
  const legacy=[s.workspace.staff,s.workspace.marketingStaff,s.sales.staff,s.finance.staff,s.documents.staff,s.support?.profile,s.management?.staff].filter(Boolean) as StaffRecord[];
  const staff=legacy.map(p=>({...p,active:typeof p.active==='boolean'?p.active:true,revision:p.revision??0,accessRevision:p.accessRevision??0}));
  if(!staff.some(p=>p.role==='administration-editor'&&p.active)){const seed=STAFF_SEEDS.find(p=>p.role==='administration-editor')!;let id=seed.id,n=1;while(staff.some(p=>p.id===id)||s.profiles.some(p=>p.id===id))id=seed.id+'-'+n++;staff.push({...seed,id,active:true,revision:0,accessRevision:0});}
  const oldMode=s.workspace.context.mode,role=STAFF_ROLES.find(r=>r.mode===oldMode),selected=staff.filter(p=>p.active&&p.role===role?.id);
  const workspace={...s.workspace,context:{...s.workspace.context,...(oldMode!=='customer'&&selected.length===1?{staffId:selected[0].id,accessRevision:selected[0].accessRevision}:{})}};
  return {administrationSchema:1,staffAccess:{schema:1,staff},contactSettings:newContactSettings(),administration:newAdministration(),workspace};
}
