import { staffIdentity } from './staffAccess.ts';
import { hasStaffMode } from './staffAccess.ts';
import { selectMode } from './staffAccess.ts';
import type { ChangeEntry, DemoState, Plot, StaffSaveRequest, Venture, WorkspaceResult, WorkspaceState, DemoMode } from './types.ts';
import { plotNumber } from './catalog.ts';
import { offerForPlot } from './offers.ts';
import { priceFor } from './pricing.ts';
import { statusFor } from './inventory.ts';
import { validRequestId } from './attempts.ts';
import { money } from '../utils/format.ts';
import { bankAvailabilityFor, BANK_AVAILABILITY, hasMortgage } from './mortgage.ts';

export const STAFF = {id:'inventory-team',name:'Inventory Team (Demo)',role:'inventory-editor'} as const;
export const MARKETING = {id:'marketing-team',name:'Marketing Team (Demo)',role:'campaign-editor'} as const;
export const newWorkspace = (): WorkspaceState => ({staff:{...STAFF},marketingStaff:{...MARKETING},context:{mode:'customer',epoch:0},nextSave:'success',nextMarketing:'success',history:[],saves:[],marketingSaves:[]});
export const entityRevision = (entity: Venture | Plot): number => entity.revision ?? 0;
export const protectedPlot = (plot: Plot, state: DemoState): boolean => ['Booked','Sold','Registered'].includes(statusFor(plot,state));
export function setDemoMode(state: DemoState, mode: DemoMode): DemoState {
  return selectMode(state,mode);
}
export function moneyInput(value: string): number | null {
  if(!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const [rupees,paise='']=value.trim().split('.');
  const amount=BigInt(rupees)*100n+BigInt(paise.padEnd(2,'0'));
  return amount>BigInt(Number.MAX_SAFE_INTEGER)?null:Number(amount);
}
export const moneyField = (amount: number): string => `${Math.floor(amount/100)}.${String(amount%100).padStart(2,'0')}`;
export function dimensionArea(dimensions: string): number | null {
  const match=dimensions.match(/^(\d+) × (\d+)$/);
  if(!match) return null;
  const [length,width]=match.slice(1).map(Number);
  if(!Number.isSafeInteger(length)||!Number.isSafeInteger(width)||length<=0||width<=0||length>10000||width>10000) return null;
  const area=length*width/9;
  return Number.isSafeInteger(area)&&area>0?area:null;
}
const labels: Record<string,string>={name:'Display name',location:'Locality / city',description:'Description',number:'Plot number',dimensions:'Dimensions (ft)',area:'Area (sq yd)',facing:'Facing',road:'Road width (ft)',rate:'Rate / sq yd',premium:'Fixed premium',initialStatus:'Availability',mortgageBank:'Mortgage bank',bankAvailability:'Bank release status'};
const display = (field: string,value: unknown): string => field==='rate'||field==='premium'?money(Number(value)):String(value??'');
export function saveFingerprint(request: StaffSaveRequest): string {
  return JSON.stringify([request.entity,request.entityId,request.expectedRevision,request.actorId,request.contextEpoch,
    Object.entries(request.changes).sort(([a],[b])=>a.localeCompare(b)),request.reason?.trim()??'']);
}
export function applyStaffSave(state: DemoState, request: StaffSaveRequest, at = new Date().toISOString()): {state:DemoState;result:WorkspaceResult<Venture|Plot>} {
  const fail=(code: 'validation'|'permission'|'stale'|'protected'|'simulated'|'cancelled',message: string,fields?: Record<string,string>) => ({state,result:{ok:false as const,code,message,...(fields?{fields}:{})}});
  if(state.generation!==request.generation) return fail('cancelled','The demo was reset. Reopen the record to start again.');
  if(!hasStaffMode(state,'staff')||request.actorId!==staffIdentity(state).id||request.contextEpoch!==state.workspace.context.epoch) return fail('permission','Inventory Team staff mode is required. This save was not applied.');
  if(!validRequestId(request.requestId)) return fail('validation','Reopen the editor before saving.');
  if(!request.changes||typeof request.changes!=='object'||Array.isArray(request.changes)||!Number.isSafeInteger(request.expectedRevision)||request.expectedRevision<0||(request.reason!==undefined&&typeof request.reason!=='string')) return fail('validation','This save contains invalid fields. Review the editor and try again.');
  const entity=request.entity==='venture'?state.catalog.ventures.find(v=>v.id===request.entityId):request.entity==='plot'?state.catalog.plots.find(p=>p.id===request.entityId):undefined;
  if(!entity) return fail('validation','This record is no longer available.');
  const fingerprint=saveFingerprint(request);
  if(state.workspace.marketingSaves.some(s=>s.requestId===request.requestId))return fail('validation','This request ID belongs to a marketing action. Start a new inventory save.');
  const prior=state.workspace.saves.find(s=>s.requestId===request.requestId);
  if(prior) {
    if(prior.fingerprint!==fingerprint) return fail('validation','These changes belong to a different save attempt. Review and save again.');
    if(prior.outcome==='failure') return fail('simulated','Demo save failed. Your changes were not saved. Retry when ready.');
    return {state,result:{ok:true,value:entity,replayed:true}};
  }
  if(request.entity==='plot'&&protectedPlot(entity as Plot,state)) return fail('protected','This plot is allocated or sold and is read-only. Reload latest to view its current details.');
  if(entityRevision(entity)!==request.expectedRevision) return fail('stale','This record changed after you opened it. Reload latest and compare your draft before saving again.');
  const allowed=request.entity==='venture'?['name','location','description']:['number','dimensions','facing','road','rate','premium','initialStatus','mortgageBank','bankAvailability'];
  if(!request.changes||typeof request.changes!=='object'||Array.isArray(request.changes)||Object.keys(request.changes).some(k=>!allowed.includes(k))) return fail('validation','This save contains fields that cannot be edited.');
  const changes: Record<string,unknown>={...request.changes};
  const errors: Record<string,string>={};
  for(const key of ['name','location','description','number']) if(key in changes) {
    const value=changes[key]; const max=key==='description'?400:key==='number'?24:100;
    if(typeof value!=='string'||(key!=='description'&&!value.trim())||value.trim().length>max) errors[key]=`Enter ${key==='description'?'up to':'1–'}${max} characters.`;
    else changes[key]=value.trim();
  }
  if(request.entity==='plot') {
    const plot=entity as Plot;
    const mortgage=hasMortgage(plot)&&!plot.sourceRecord;
    if(('mortgageBank' in changes || 'bankAvailability' in changes) && !mortgage) errors.mortgageBank='Bank release details apply only to mortgage plots.';
    if('mortgageBank' in changes) {
      if(typeof changes.mortgageBank!=='string'||changes.mortgageBank.trim().length>100) errors.mortgageBank='Enter a bank name of up to 100 characters.';
      else changes.mortgageBank=changes.mortgageBank.trim();
    }
    if('bankAvailability' in changes&&!BANK_AVAILABILITY.includes(changes.bankAvailability as 'Released')) errors.bankAvailability='Choose Not released or Released.';
    const bankChange='bankAvailability' in changes && changes.bankAvailability!==bankAvailabilityFor(plot);
    if(mortgage && bankChange && changes.initialStatus===undefined) changes.initialStatus=changes.bankAvailability==='Released'?'Available':'Restricted';
    const bankStatus=changes.bankAvailability??bankAvailabilityFor(plot);
    if(mortgage && bankStatus==='Released' && !String(changes.mortgageBank??plot.mortgageBank??'').trim()) errors.mortgageBank='Enter the mortgage bank name before recording a release.';
    if(mortgage && (changes.initialStatus??plot.initialStatus)==='Available' && bankStatus!=='Released') errors.bankAvailability='Record the bank release before making this mortgage plot Available.';
    if(mortgage && bankChange && (!request.reason?.trim()||request.reason.trim().length<3||request.reason.trim().length>160)) errors.reason='Enter a reason of 3–160 characters for the bank release change.';
    if(mortgage && changes.initialStatus!==undefined && plot.bankAvailability===undefined && changes.bankAvailability===undefined) changes.bankAvailability=bankAvailabilityFor(plot);
    if(typeof changes.number==='string'&&state.catalog.plots.some(p=>p.ventureId===plot.ventureId&&p.id!==plot.id&&plotNumber(p).trim().toLocaleLowerCase('en-IN')===(changes.number as string).toLocaleLowerCase('en-IN'))) errors.number='Use a unique plot number within this venture.';
    if(plot.sourceMissing && changes.initialStatus==='Available')errors.initialStatus='This plot is absent from the supplied source. Verify its record before enabling booking.';
    if(plot.sourceRecord && 'dimensions' in changes)errors.dimensions='Imported four-sided measurements are read-only. A rectangular edit cannot replace the source area.';
    if('dimensions' in changes && !plot.sourceRecord) {
      const area=typeof changes.dimensions==='string'?dimensionArea(changes.dimensions):null;
      if(area===null) errors.dimensions='Use positive whole feet (up to 10,000) producing whole square yards: length × width ÷ 9.';
      else changes.area=area;
    }
    if('facing' in changes&&!['North','South','East','West'].includes(String(changes.facing))) errors.facing='Choose North, South, East or West.';
    if('road' in changes&&(!Number.isSafeInteger(changes.road)||Number(changes.road)<=0||Number(changes.road)>500)) errors.road='Enter a road width from 1 to 500 whole feet.';
    for(const key of ['rate','premium']) if(key in changes&&(!Number.isSafeInteger(changes[key])||Number(changes[key])<(key==='rate'?1:0)||Number(changes[key])>Number.MAX_SAFE_INTEGER)) errors[key]='Enter a valid amount to paise precision; rate must be positive and premium non-negative.';
    const status=changes.initialStatus;
    if('initialStatus' in changes&&!['Available','Held','Restricted'].includes(String(status))) errors.initialStatus='Only Available, Held and Restricted may be set manually.';
    if(status!==undefined&&status!==plot.initialStatus&&(!request.reason?.trim()||request.reason.trim().length<3||request.reason.trim().length>160)) errors.reason='Enter a reason of 3–160 characters for this status change.';
    if(!Object.keys(errors).length&&(!plot.measurementsPending||['rate','premium'].some(k=>k in changes))) {
      try {if(priceFor({...plot,...changes} as Plot,offerForPlot(plot,state.catalog,state.purchases)).total<=0) errors.rate='The sale amount must be positive.';} catch {errors.rate='These values exceed the supported exact monetary range.';}
    }
  }
  if(Object.keys(errors).length) return fail('validation','Check the highlighted fields. Nothing has been saved.',errors);
  const original=entity as unknown as Record<string,unknown>;
  const fields=Object.entries(changes).filter(([k,v])=>v!==(k==='number'?plotNumber(entity as Plot):k==='description'?original[k]??'':original[k]));
  if(!fields.length) return {state,result:{ok:true,value:entity,unchanged:true}};
  const next=structuredClone(state);
  next.revision++;
  next.workspace.nextSave='success';
  if(state.workspace.nextSave==='failure') {
    next.workspace.saves.push({requestId:request.requestId,fingerprint,outcome:'failure'});
    return {state:next,result:{ok:false,code:'simulated',message:'Demo save failed. Your changes were not saved. Retry when ready.'}};
  }
  const updated={...entity,...Object.fromEntries(fields),revision:entityRevision(entity)+1} as Venture|Plot;
  if(request.entity==='plot') {
    const p=updated as Plot;
    if(hasMortgage(p) && bankAvailabilityFor(p)==='Not released' && p.initialStatus==='Restricted') p.restrictionReason='Mortgage';
    else delete p.restrictionReason;
  }
  if(request.entity==='venture') next.catalog.ventures=next.catalog.ventures.map(v=>v.id===entity.id?updated as Venture:v);
  else next.catalog.plots=next.catalog.plots.map(p=>p.id===entity.id?updated as Plot:p);
  const history: ChangeEntry={id:`CHANGE-${request.requestId}`,requestId:request.requestId,entity:request.entity,entityId:entity.id,staff:staffIdentity(state),at,
    fields:fields.map(([field,value])=>({field:labels[field]??field,before:display(field,field==='number'?plotNumber(entity as Plot):original[field]),after:display(field,value)})),
    ...(fields.some(([k])=>k==='initialStatus'||k==='bankAvailability')&&request.reason?{reason:request.reason.trim()}:{})};
  next.workspace.history=[history,...next.workspace.history].slice(0,50);
  next.workspace.saves.push({requestId:request.requestId,fingerprint,outcome:'success'});
  return {state:next,result:{ok:true,value:updated}};
}
