import {readMembership,safeCampaignText} from './membershipCampaign.ts';
import { readPresentation, EMPTY_PRESENTATION } from './campaignPresentation.ts';
import { staffIdentity } from './staffAccess.ts';
import { hasStaffMode } from './staffAccess.ts';
import type { Campaign, CampaignFields, DemoState, MarketingRequest, MarketingResult, Plot } from './types.ts';
import { allocated, campaignsIn, campaignOffer } from './offers.ts';
import { statusFor } from './inventory.ts';
import { plotNumber } from './catalog.ts';
import { priceFor } from './pricing.ts';
import { validRequestId } from './attempts.ts';

export const CAMPAIGN_STATES=['Draft','Active','Paused','Ended'] as const;
export function percentInput(text:string):number|null {
  if(!/^\d+(?:\.\d{1,2})?$/.test(text.trim()))return null;
  const [whole,fraction='']=text.trim().split('.');
  const value=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
  return value>0n&&value<10000n?Number(value):null;
}
export const campaignCounts=(c:CampaignFields,state:DemoState)=>({targets:c.targetPlotIds.length,available:c.targetPlotIds.filter(id=>{const p=state.catalog.plots.find(p=>p.id===id);return p&&statusFor(p,state)==='Available'&&!allocated(p,state.purchases);}).length});
export function campaignConflicts(c:CampaignFields,id:string,state:DemoState):string[] {
  const scope=new Set(c.targetPlotIds);
  return campaignsIn(state.catalog).filter(other=>other.id!==id&&other.status==='Active').flatMap(other=>{
    const overlap=other.targetPlotIds.filter(p=>scope.has(p));
    return overlap.length?[`${other.title}: plots ${overlap.map(id=>plotNumber(state.catalog.plots.find(p=>p.id===id)!)).join(', ')}`]:[];
  });
}
export function activationRequirements(c:CampaignFields,state:DemoState):string[] {
  const missing:string[]=[];
  if(c.kind==='membership'){try{readMembership(c.membership);safeCampaignText(c.title,100);safeCampaignText(c.message,400);if(!c.ventureId||!state.catalog.ventures.some(v=>v.id===c.ventureId))throw Error('Choose a venture.');if(c.discountBasisPoints!==null||c.targetPlotIds.length)throw Error('Membership cannot target plot prices.');}catch(e){missing.push((e as Error).message);}return missing;}
  if(!c.title.trim())missing.push('Add a title.');
  if(!c.message.trim())missing.push('Add a customer message.');
  if(!c.ventureId)missing.push('Choose a venture.');
  if(!c.targetPlotIds.length)missing.push('Select target plots.');
  if(c.discountBasisPoints===null)missing.push('Enter a discount greater than 0% and less than 100%.');
  if(!campaignCounts(c,state).available)missing.push('Select at least one currently Available, unallocated plot.');
  return missing;
}
export function campaignFields(c:CampaignFields):CampaignFields {return {...(c.kind?{kind:c.kind}:{}),...(c.membership?{membership:readMembership(c.membership)}:{}),title:c.title,message:c.message,ventureId:c.ventureId,targetPlotIds:[...c.targetPlotIds],discountBasisPoints:c.discountBasisPoints,...(c.presentation?{presentation:readPresentation(c.presentation)}:{})};}
const blank:CampaignFields={title:'',message:'',ventureId:null,targetPlotIds:[],discountBasisPoints:null};
const labels:Record<string,string>={kind:'Promotion type',membership:'Membership benefits',title:'Title',message:'Customer message',ventureId:'Venture',targetPlotIds:'Target plots',discountBasisPoints:'Discount',status:'Status',presentation:'Popup presentation'};
function display(field:string,value:unknown,state:DemoState):string {
  if(field==='membership')return value?'Membership content updated':'Not set';
  if(field==='presentation')return JSON.stringify(value??EMPTY_PRESENTATION);
  if(field==='discountBasisPoints')return value===null?'Not set':`${Number(value)/100}% of base only`;
  if(field==='targetPlotIds')return (value as string[]).map(id=>plotNumber(state.catalog.plots.find(p=>p.id===id)!)).join(', ');
  if(field==='ventureId')return state.catalog.ventures.find(v=>v.id===value)?.name??'Not selected';
  return String(value??'');
}
export function applyMarketing(state:DemoState,request:MarketingRequest,at=new Date().toISOString()):{state:DemoState;result:MarketingResult<Campaign>} {
  const fail=(code:Exclude<MarketingResult<Campaign>,{ok:true}>['code'],message:string,fields?:Record<string,string>)=>({state,result:{ok:false as const,code,message,...(fields?{fields}:{})}});
  if(request.generation!==state.generation)return fail('cancelled','The demo was reset. Reopen Campaigns.');
  if(!hasStaffMode(state,'marketing')||request.actorId!==staffIdentity(state).id||request.contextEpoch!==state.workspace.context.epoch)return fail('permission','Marketing Team mode is required. Nothing was changed.');
  if(!validRequestId(request.requestId)||typeof request.campaignId!=='string'||!/^[\w-]{1,140}$/.test(request.campaignId)||!['save','activate','pause','resume','end'].includes(request.action)||!request.changes||typeof request.changes!=='object'||Array.isArray(request.changes)||!(request.expectedRevision===null||Number.isSafeInteger(request.expectedRevision)&&request.expectedRevision>=0))return fail('validation','Invalid campaign operation. Reopen the editor.');
  const allowed=[...Object.keys(blank),'presentation','kind','membership'];
  if(Object.keys(request.changes).some(k=>!allowed.includes(k)))return fail('validation','This operation includes fields Marketing cannot change.');
  const fingerprint=JSON.stringify([request.campaignId,request.expectedRevision,request.actorId,request.contextEpoch,request.action,Object.entries(request.changes).sort(([a],[b])=>a.localeCompare(b))]);
  const previous=state.workspace.marketingSaves.find(s=>s.requestId===request.requestId);
  if(state.workspace.saves.some(s=>s.requestId===request.requestId))return fail('validation','This operation ID belongs to an inventory action. Start a new marketing action.');
  if(previous)return previous.fingerprint===fingerprint?{state,result:{ok:true,value:structuredClone(previous.value),replayed:true}}:fail('validation','This operation ID was already used with different contents. Start a new action.');
  const saved=campaignsIn(state.catalog).find(c=>c.id===request.campaignId);
  if(saved?request.expectedRevision!==saved.revision:request.expectedRevision!==null)return fail('stale','This campaign changed. Reload latest to compare your retained draft.');
  const status=saved?.status??'Draft';
  if(status==='Ended'||(request.action==='save'&&!['Draft','Paused'].includes(status))||(request.action==='activate'&&status!=='Draft')||(request.action==='resume'&&status!=='Paused')||(request.action==='pause'&&status!=='Active')||(request.action==='end'&&!['Active','Paused'].includes(status)))return fail('transition','This action is not allowed in the current campaign state. Pause an Active campaign before editing. Ended campaigns are read-only.');
  if(['pause','end'].includes(request.action)&&Object.keys(request.changes).length)return fail('validation','Pause and End cannot include configuration changes.');
  const fields={...(saved?campaignFields(saved):blank),...request.changes};
  const errors:Record<string,string>={};
  if(fields.kind!==undefined&&!['property','membership'].includes(fields.kind))errors.kind='Choose a valid promotion type.';
  if(fields.kind==='membership'){try{fields.membership=readMembership(fields.membership);safeCampaignText(fields.title,100);safeCampaignText(fields.message,400);if(fields.discountBasisPoints!==null||fields.targetPlotIds.length)throw Error('Hospitality benefits cannot be plot discounts or plot targets.');if(fields.presentation){safeCampaignText(fields.presentation.headline||fields.title,120);for(const row of Object.values(fields.presentation.translations??{}))for(const text of Object.values(row.text))if(text)safeCampaignText(text,2000);}}catch(e){errors.membership=(e as Error).message;}}else if(fields.membership!==undefined)errors.membership='Membership content requires the membership promotion type.';
  if(fields.presentation!==undefined){try{fields.presentation=readPresentation(fields.presentation);}catch(e){errors.presentation=(e as Error).message;}}
  for(const k of ['title','message'] as const){const max=k==='title'?100:400;if(typeof fields[k]!=='string'||fields[k].trim().length>max||k==='title'&&!fields[k].trim())errors[k]=`Enter ${k==='title'?'1–':'up to '}${max} characters.`;else fields[k]=fields[k].trim();}
  if(fields.ventureId!==null&&!state.catalog.ventures.some(v=>v.id===fields.ventureId))errors.ventureId='Select a valid venture.';
  if(fields.discountBasisPoints!==null&&(!Number.isSafeInteger(fields.discountBasisPoints)||fields.discountBasisPoints<=0||fields.discountBasisPoints>=10000))errors.discountBasisPoints='Enter more than 0% and less than 100%, with at most two decimals.';
  if(!Array.isArray(fields.targetPlotIds)||fields.targetPlotIds.some(id=>typeof id!=='string')||new Set(fields.targetPlotIds).size!==fields.targetPlotIds.length)errors.targetPlotIds='Select unique existing plots.';
  else {
    for(const id of fields.targetPlotIds){const p=state.catalog.plots.find(p=>p.id===id);if(!p||p.ventureId!==fields.ventureId)errors.targetPlotIds='Every selected plot must belong to this venture.';else if(allocated(p,state.purchases)&&!saved?.targetPlotIds.includes(id))errors.targetPlotIds=`Plot ${plotNumber(p)} is allocated and cannot be newly selected.`;}
    fields.targetPlotIds=[...fields.targetPlotIds].sort();
  }
  if(Object.keys(errors).length)return fail('validation','Review the highlighted campaign fields. Nothing was saved.',errors);
  const nextStatus=request.action==='activate'||request.action==='resume'?'Active':request.action==='pause'?'Paused':request.action==='end'?'Ended':status;
  const candidate:Campaign={...fields,id:request.campaignId,revision:(saved?.revision??-1)+1,status:nextStatus,createdAt:saved?.createdAt??at,updatedAt:at,...(saved?.legacyOfferId?{legacyOfferId:saved.legacyOfferId}:{})};
  const targets=fields.targetPlotIds.map(id=>state.catalog.plots.find(p=>p.id===id)!).filter(p=>!allocated(p,state.purchases));
  if(fields.discountBasisPoints!==null){try {for(const p of targets)if(priceFor(p,campaignOffer(candidate)).total<=0)throw new Error();}catch{return fail('validation','This offer produces an invalid or unrepresentable sale amount. Review the discount.');}}
  if(request.action==='activate'||request.action==='resume'){
    const missing=activationRequirements(candidate,state);if(missing.length)return fail('validation',missing.join(' '));
    const conflicts=campaignConflicts(candidate,candidate.id,state);if(conflicts.length)return fail('overlap',`Targets overlap with active campaigns. ${conflicts.join('; ')}. Change targets or explicitly pause/end the conflicting campaign.`);
  }
  const before=saved?{...campaignFields(saved),targetPlotIds:[...saved.targetPlotIds].sort(),status:saved.status}:{...blank,status:'Not created'};
  const after={...campaignFields(candidate),status:candidate.status};
  const changes=Object.entries(after).filter(([key,value])=>JSON.stringify(value)!==JSON.stringify(before[key as keyof typeof before])).map(([key,value])=>({field:labels[key],before:display(key,before[key as keyof typeof before],state),after:display(key,value,state)}));
  if(saved&&!changes.length)return {state,result:{ok:true,value:saved,unchanged:true}};
  const next=structuredClone(state);next.revision++;next.workspace.nextMarketing='success';
  if(state.workspace.nextMarketing==='failure')return {state:next,result:{ok:false,code:'simulated',message:'Demo marketing action failed. Nothing was published or saved. Your draft is retained; retry when ready.'}};
  const catalog=next.catalog.marketing!;
  if(saved)catalog.campaigns=catalog.campaigns.map(c=>c.id===candidate.id?candidate:c);else catalog.campaigns.push(candidate);
  next.workspace.marketingSaves.push({requestId:request.requestId,fingerprint,value:structuredClone(candidate)});
  next.workspace.history=[{id:`CHANGE-${request.requestId}`,requestId:request.requestId,entity:'campaign' as const,entityId:candidate.id,staff:staffIdentity(state),at,action:request.action,fields:changes},...next.workspace.history].slice(0,50);
  return {state:next,result:{ok:true,value:candidate}};
}
export const unallocatedTargets=(c:CampaignFields,state:DemoState):Plot[]=>c.targetPlotIds.flatMap(id=>{const p=state.catalog.plots.find(p=>p.id===id);return p&&!allocated(p,state.purchases)?[p]:[];});
