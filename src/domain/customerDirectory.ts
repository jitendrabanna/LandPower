import type { Customer, DemoState, Profile, ProfileId } from './types.ts';
import { contentFingerprint } from '../utils/contentFingerprint.ts';
import { validateCustomer } from './validation.ts';
import { validRequestId } from './attempts.ts';

export const isCustomerId=(id:unknown):id is ProfileId=>typeof id==='string'&&(/^(aarav|meera|arjun)$/.test(id)||/^customer-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id));
export const newCustomerId=():ProfileId=>`customer-${crypto.randomUUID()}`;
export interface CustomerIdentity {profileId:ProfileId;aadhaarLast4:string;aadhaarDigest:string;panLast4:string|null;panDigest:string|null}
export interface CustomerDirectory {schema:1;identities:CustomerIdentity[];operations:{id:string;actorId:ProfileId;targetId:ProfileId;fingerprint:string;at:string}[]}
export interface CustomerSaveRequest {requestId:string;generation:string;contextEpoch:number;actorId:ProfileId;targetId:ProfileId;expectedRevision:number|null;customer:Customer;identity:'keep'|{aadhaar:string;pan:string}}
export type CustomerSaveResult={ok:true;profileId:ProfileId;replayed?:boolean}|{ok:false;code:'validation'|'conflict'|'permission'|'cancelled'|'uncertain';message:string};
const empty=():CustomerDirectory=>({schema:1,identities:[],operations:[]});
function check(value:unknown,message:string):asserts value {if(!value)throw new Error(message);}
const digest=(kind:string,value:string)=>contentFingerprint(`radiant-terra-fictional-${kind}:${value}`);
export function identityInput(aadhaar:string,pan:string){
  check(typeof aadhaar==='string'&&typeof pan==='string','Enter Aadhaar and optional PAN as text.');
  const a=aadhaar.replace(/[ -]/g,''),p=pan.trim().toUpperCase();
  check(/^\d{12}$/.test(a),'Aadhaar No. is required and must contain 12 digits.');
  check(!p||/^[A-Z]{5}\d{4}[A-Z]$/.test(p),'PAN No. must contain five letters, four digits and one letter, or be empty.');
  return {aadhaarLast4:a.slice(-4),aadhaarDigest:digest('aadhaar',a),panLast4:p?p.slice(-4):null,panDigest:p?digest('pan',p):null};
}
/** Deliberately invalid, all-zero-prefix fictional seed IDs; never real identity verification. */
export function newCustomerDirectory():CustomerDirectory {return {...empty(),identities:[{profileId:'aarav',...identityInput('000000000001','')},{profileId:'meera',...identityInput('000000000002','')}]};}
export function readCustomerDirectory(value:unknown,profiles:Profile[]):CustomerDirectory{
  if(value===undefined)return empty(); // Existing customers must supply missing details; never invent legacy identity evidence.
  const d=value as CustomerDirectory;
  check(d?.schema===1&&Array.isArray(d.identities)&&Array.isArray(d.operations),'Customer records need review.');
  const ids=new Set<string>(),aadhaars=new Set<string>(),operations=new Set<string>();
  for(const i of d.identities){check(i&&profiles.some(p=>p.id===i.profileId)&&!ids.has(i.profileId)&&/^\d{4}$/.test(i.aadhaarLast4)&&/^[a-f0-9]{64}$/.test(i.aadhaarDigest)&&!aadhaars.has(i.aadhaarDigest)&&(i.panLast4===null&&i.panDigest===null||typeof i.panLast4==='string'&&/^\d{3}[A-Z]$/.test(i.panLast4)&&typeof i.panDigest==='string'&&/^[a-f0-9]{64}$/.test(i.panDigest)),'Customer identity records need review.');ids.add(i.profileId);aadhaars.add(i.aadhaarDigest);}
  for(const o of d.operations){check(o&&validRequestId(o.id)&&!operations.has(o.id)&&profiles.some(p=>p.id===o.actorId)&&profiles.some(p=>p.id===o.targetId)&&/^[a-f0-9]{64}$/.test(o.fingerprint)&&Number.isFinite(Date.parse(o.at)),'Customer save history needs review.');operations.add(o.id);}
  return structuredClone(d);
}
export function customerIdentity(state:DemoState,id:ProfileId){return readCustomerDirectory(state.customerDirectory,state.profiles).identities.find(i=>i.profileId===id);}
export function saveCustomer(state:DemoState,r:CustomerSaveRequest,at:string):{state:DemoState;result:CustomerSaveResult}{
  const fail=(code:'validation'|'conflict'|'permission'|'cancelled',message:string)=>({state,result:{ok:false,code,message} as CustomerSaveResult});
  if(state.generation!==r.generation||state.workspace.context.epoch!==r.contextEpoch)return fail('cancelled','Customer context changed. Reopen the form.');
  if(state.workspace.context.mode!=='customer'||state.profileId!==r.actorId||!state.profiles.some(p=>p.id===r.actorId))return fail('permission','Use customer mode with the selected customer.');
  try{
    check(validRequestId(r.requestId)&&isCustomerId(r.targetId)&&Object.keys(r).every(k=>['requestId','generation','contextEpoch','actorId','targetId','expectedRevision','customer','identity'].includes(k)),'Invalid customer request.');
    check(r.customer&&Object.keys(r.customer).every(k=>['name','email','mobile'].includes(k))&&Object.values(r.customer).every(v=>typeof v==='string'),'Use only customer contact fields.');
    const contact={name:r.customer.name.trim(),email:r.customer.email.trim(),mobile:r.customer.mobile.trim()};
    check(!Object.keys(validateCustomer(contact)).length&&contact.name.length<=80&&contact.email.length<=120&&contact.mobile.length<=25,'Enter a full name, valid email and mobile.');
    const d=readCustomerDirectory(state.customerDirectory,state.profiles),target=state.profiles.find(p=>p.id===r.targetId);
    if(!target&&(!r.targetId.startsWith('customer-')||state.staffAccess?.staff.some(s=>s.id===r.targetId)))return fail('permission','Invalid new customer identity.');
    const identity=r.identity==='keep'?'keep':(check(r.identity&&Object.keys(r.identity).length===2&&Object.keys(r.identity).every(k=>['aadhaar','pan'].includes(k)),'Use only Aadhaar and optional PAN.'),identityInput(r.identity.aadhaar,r.identity.pan));
    const fingerprint=contentFingerprint(JSON.stringify({generation:r.generation,actor:r.actorId,target:r.targetId,revision:r.expectedRevision,contact,identity}));
    const old=d.operations.find(o=>o.id===r.requestId);
    if(old){if(old.actorId!==r.actorId||old.targetId!==r.targetId||old.fingerprint!==fingerprint)return fail('conflict','This save identity belongs to different details. Review before saving again.');return {state,result:{ok:true,profileId:old.targetId,replayed:true}};}
    if(target&&target.id!==r.actorId)return fail('permission','Select this existing customer before editing their details.');
    if(target?(target.revision??0)!==r.expectedRevision:r.expectedRevision!==null)return fail('conflict','Customer details changed. Reload and review your edits.');
    const saved=identity==='keep'?d.identities.find(i=>i.profileId===r.targetId):{profileId:r.targetId,...identity};
    check(saved,'Aadhaar No. is required. Enter it before continuing.');
    if(d.identities.some(i=>i.profileId!==r.targetId&&i.aadhaarDigest===saved.aadhaarDigest))return fail('conflict','This Aadhaar is already recorded. Select the existing customer instead of creating a duplicate.');
    check(Number.isSafeInteger((target?.revision??0)+1)&&Number.isSafeInteger(state.revision+1)&&Number.isFinite(Date.parse(at)),'Customer save metadata needs review.');
    const profile:Profile={id:r.targetId,...contact,revision:(target?.revision??0)+1};
    const next={...state,revision:state.revision+1,profiles:target?state.profiles.map(p=>p.id===target.id?profile:p):[...state.profiles,profile],customerDirectory:{...d,identities:[...d.identities.filter(i=>i.profileId!==r.targetId),saved],operations:[...d.operations,{id:r.requestId,actorId:r.actorId,targetId:r.targetId,fingerprint,at}]}};
    return {state:next,result:{ok:true,profileId:r.targetId}};
  }catch(e){return fail('validation',e instanceof Error?e.message:'Customer details are unavailable.');}
}
