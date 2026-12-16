import {areaUnits} from './measurements.ts';
import {plotNumber} from './catalog.ts';
import {bankAvailabilityFor,hasMortgage} from './mortgage.ts';
import {PROPERTY_CATEGORIES} from './publicMarketing.ts';
import type {Plot,PlotStatus,Venture} from './types.ts';
import type {DisplayPlot} from './bookingRequest.ts';

export const DIRECTIONS=['North','North-East','East','South-East','South','South-West','West','North-West'] as const;
export const PLOT_TYPES=PROPERTY_CATEGORIES.map(c=>c.name);
export const BOUNDARIES=['north','south','east','west'] as const;
export const SIDES=['northFt','southFt','eastFt','westFt'] as const;
export const RECTANGLE=['length','width'] as const;
export const FIELD_LABELS={
 number:'Plot number',area:'Area (sq yd)',facing:'Facing',road:'Road width (ft)',plotType:'Plot type',initialStatus:'Availability',corner:'Corner plot',
 length:'Length (ft)',width:'Width (ft)',northFt:'North (ft)',southFt:'South (ft)',eastFt:'East (ft)',westFt:'West (ft)',
 north:'North boundary',south:'South boundary',east:'East boundary',west:'West boundary',
} as const;
export type Field=keyof typeof FIELD_LABELS;
export type Values=Record<Field,string>;
export type Survey=Partial<Record<typeof BOUNDARIES[number],string>> & {
 plotType?:typeof PLOT_TYPES[number];corner?:boolean;
 originalArea?:number;originalDimensions?:string;
};
export interface InventoryPlot extends DisplayPlot {
 number:string;version:string;transitions:PlotStatus[];pending?:string;request?:RequestBadge;
}
export type InventoryVenture=Pick<Venture,'id'|'name'|'layoutImage'>&{href:string|null};
export type Capability='submit'|'publish'|'view';
export interface InventoryData {plots:InventoryPlot[];ventures:InventoryVenture[];capability:Capability}
export type Difference={field:Field;before:string;after:string};
export const INVENTORY_STATUSES=['Pending Admin Approval','Approved','Returned for Correction','Rejected'] as const;
export type RequestStatus=typeof INVENTORY_STATUSES[number];
export type Decision='approve'|'return'|'reject';
export type InventoryAction=Decision|'resubmit'|'publish'|'submit';
export interface RequestBadge {
 reference:string;status:RequestStatus;revision:number;reviewRequired:boolean;
}
export interface InventoryEvent {
 reference:string;plotId:string;ventureId:string;version:string;revision:number;actor:string;at:string;
 action:InventoryAction;status:RequestStatus|'Published'|'Superseded';changes:Difference[];remarks:string;
}
export interface InventoryRequest extends RequestBadge {
 ventureId:string;plotId:string;venture:string;number:string;actor:string;at:string;
 changes:Difference[];remarks:string;version:string;
}
export type QueueItem=Omit<InventoryRequest,'changes'|'remarks'|'version'>&{fields:number};
export interface ApprovalQueue {requests:QueueItem[];ventures:Pick<InventoryVenture,'id'|'name'>[]}
export interface RequestReview {
 request:InventoryRequest;plot:InventoryPlot;activity:InventoryEvent[];
 canDecide:boolean;canCorrect:boolean;
}
export function validReason(reason:string){
 return reason.trim().length>=5&&(reason.match(/[\p{L}\p{N}]/gu)?.length??0)>=3;
}
export function openRequest(p:InventoryPlot){
 return p.request?.status==='Pending Admin Approval'||p.request?.status==='Returned for Correction';
}
export interface PlotDetail {plot:InventoryPlot;activity:InventoryEvent[];capability:Capability}
export function transitions(p:Plot,status:PlotStatus):PlotStatus[]{
 // A held, allocated or unverified plot cannot be released by this editor.
 if(!['Available','Restricted'].includes(status)||p.sourceMissing||p.restrictionReason==='Mortgage'||hasMortgage(p)&&bankAvailabilityFor(p)!=='Released')return [status];
 return ['Available','Held','Restricted'];
}
const sides=/^N (.+) · E (.+) · S (.+) · W (.+)$/;
export function valuesFor(p:DisplayPlot):Values {
 const side=p.dimensions.match(sides),rect=p.dimensions.split(' × ');
 const recorded=(s?:string)=>s&&s!=='—'?s:'';
 return {number:plotNumber(p),area:p.area>0?String(p.area):'',road:p.road>0?String(p.road):'',
  facing:p.facing==='Not recorded'?'':p.facing,initialStatus:p.initialStatus,plotType:p.survey?.plotType??'',
  corner:p.survey?.corner===undefined?'':p.survey.corner?'Yes':'No',
  length:rect.length===2?recorded(rect[0]):'',width:rect.length===2?recorded(rect[1]):'',
  northFt:recorded(side?.[1]),eastFt:recorded(side?.[2]),southFt:recorded(side?.[3]),westFt:recorded(side?.[4]),
  north:p.survey?.north??'',south:p.survey?.south??'',east:p.survey?.east??'',west:p.survey?.west??''};
}
export function differences(base:Values,draft:Values):Difference[]{
 return (Object.keys(FIELD_LABELS) as Field[]).flatMap(field=>{
  const before=base[field],raw=draft[field].trim();
  const numeric=['area','road','length','width',...SIDES].includes(field);
  const normalize=(value:string)=>numeric&&/^\d+(?:\.\d+)?$/.test(value)?value.replace(/^0+(?=\d)/,'').replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,''):value;
  const after=normalize(raw);
  return normalize(before)===after?[]:[{field,before,after}];
 });
}
export function validFeet(value:string){
 // Survey data uses both decimal feet and feet/inches, e.g. 43'6".
 const m=/^(\d+)'(?:(\d{1,2}(?:\.\d+)?)")?$/.exec(value);
 return m?Number(m[1])<=10000&&Number(m[2]??0)<12&&Number(m[1])+Number(m[2]??0)>0:
  /^\d+(?:\.\d{1,6})?$/.test(value)&&Number(value)>0&&Number(value)<=10000;
}
export function validateChanges(plot:InventoryPlot,changes:Difference[],peers:Pick<InventoryPlot,'id'|'number'|'ventureId'>[],remarks:string){
 const errors:Partial<Record<Field|'remarks',string>>={};
 for(const {field,after:v} of changes){
  if(field==='number'){
   if(!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ./_-]{0,23}$/u.test(v))errors.number='Enter a valid plot reference of up to 24 characters.';
   else if(peers.some(p=>p.id!==plot.id&&p.ventureId===plot.ventureId&&p.number.trim().toUpperCase()===v.toUpperCase()))errors.number='Use a unique plot number within this venture.';
  }else if(field==='area'){
   try{areaUnits(Number(v));if(!/^\d+(?:\.\d{1,6})?$/.test(v))throw Error();}
   catch{errors.area='Enter a positive area with up to six decimal places.';}
  }else if(field==='road'){
   if(!/^\d+$/.test(v)||Number(v)<1||Number(v)>500)errors.road='Enter a road width from 1 to 500 whole feet.';
  }else if(field==='facing'){
   if(!DIRECTIONS.some(x=>x===v))errors.facing='Choose a direction.';
  }else if(field==='plotType'){
   if(!PLOT_TYPES.some(x=>x===v))errors.plotType='Choose a plot type.';
  }else if(field==='initialStatus'){
   if(!plot.transitions.some(x=>x===v))errors.initialStatus='This availability change is not permitted.';
   if(remarks.trim().length<3||remarks.trim().length>160)errors.remarks='Enter a reason of 3–160 characters for this status change.';
  }else if(field==='corner'){
   if(!['Yes','No'].includes(v))errors.corner='Choose Yes or No.';
  }else if(BOUNDARIES.some(x=>x===field)){
   if(v.length>180||Array.from(v).some(c=>c.charCodeAt(0)<32))errors[field]='Use up to 180 characters.';
  }else if(!validFeet(v)||SIDES.some(x=>x===field)!==sides.test(plot.dimensions))errors[field]='Enter a positive measurement in feet.';
 }
 if(remarks.trim().length>1000)errors.remarks='Use up to 1,000 characters.';
 return errors;
}
export function applyApproved(p:Plot,changes:Difference[]){
 const draft=valuesFor(p),survey={...p.survey};
 let dimensions=false;
 for(const {field,after} of changes){
  draft[field]=after;
  switch(field){
   case 'number':p.number=after;break;
   case 'area':survey.originalArea??=p.area;p.area=Number(after);break;
   case 'road':p.road=Number(after);break;
   case 'facing':p.facing=after as Plot['facing'];break;
   case 'initialStatus':p.initialStatus=after as PlotStatus;break;
   case 'plotType':survey.plotType=after as Survey['plotType'];break;
   case 'corner':survey.corner=after==='Yes';break;
   case 'north':case 'east':case 'south':case 'west':survey[field]=after;break;
   default:dimensions=true;
  }
 }
 if(dimensions){
  survey.originalDimensions??=p.dimensions;
  p.dimensions=sides.test(p.dimensions)?'N '+draft.northFt+' · E '+draft.eastFt+' · S '+draft.southFt+' · W '+draft.westFt:
   (draft.length||'—')+' × '+(draft.width||'—');
 }
 if(Object.keys(survey).length)p.survey=survey;
 if(p.measurementsPending&&p.area>0&&p.dimensions!=='Not recorded'&&!p.dimensions.includes('—')&&p.road>0&&p.facing!=='Not recorded')delete p.measurementsPending;
 p.revision=(p.revision??0)+1;
}
