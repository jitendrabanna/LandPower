import { staffIdentity } from './staffAccess.ts';
import { hasStaffMode } from './staffAccess.ts';
import type { DemoState, VentureId } from './types.ts';
import type { FinanceOutcome, FinanceRequest, FinanceResult, PlanFields, PlanVersion } from './financeTypes.ts';
import { blankPlan, planIssues } from './paymentPlans.ts';
import { validRequestId } from './attempts.ts';

const canonical=(v:unknown):unknown=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,canonical(x)])):v;
export const financeFingerprint=(r:FinanceRequest):string=>JSON.stringify(canonical(r));
export const planFields=(p:PlanFields):PlanFields=>({name:p.name,description:p.description,ventureIds:[...p.ventureIds],rows:structuredClone(p.rows)});
export function defaultImpacts(s:DemoState,familyId:string,eligible:VentureId[],retiring=false):VentureId[]{return s.finance.defaults.filter(d=>d.familyId===familyId&&(retiring||!eligible.includes(d.ventureId))).map(d=>d.ventureId);}
export function applyFinance(state:DemoState,r:FinanceRequest,at=new Date().toISOString()):{state:DemoState;result:FinanceResult<FinanceOutcome>} {
  const fail=(code:Extract<FinanceResult<never>,{ok:false}>['code'],message:string)=>({state,result:{ok:false as const,code,message}});
  if(!hasStaffMode(state,'finance')||r.actorId!==staffIdentity(state).id)return fail('permission','Finance Team mode is required.');
  if(r.generation!==state.generation)return fail('cancelled','The demo was reset. Reopen Payment Plans.');
  if(!validRequestId(r.requestId))return fail('validation','Start a new Finance action.');
  const fingerprint=financeFingerprint(r),prior=state.finance.operations.find(o=>o.requestId===r.requestId);
  if(prior)return prior.fingerprint===fingerprint?{state,result:{ok:true,value:structuredClone(prior.value),replayed:true}}:fail('stale','This request ID has different contents. Review and start a new action.');
  if(r.contextEpoch!==state.workspace.context.epoch)return fail('cancelled','The acting profile changed. Nothing was saved.');
  if(Object.keys(r).some(k=>!['requestId','generation','actorId','contextEpoch','action','familyId','versionId','expectedFamilyRevision','expectedVersionRevision','expectedDefaults','changes','defaults'].includes(k))||!['save','revision','activate','retire','defaults'].includes(r.action)||typeof r.familyId!=='string'||!/^[-\w]{1,120}$/.test(r.familyId)||!r.expectedDefaults||typeof r.expectedDefaults!=='object'||Array.isArray(r.expectedDefaults))return fail('validation','Unsupported Finance fields or action.');
  const family=state.finance.families.find(f=>f.id===r.familyId),saved=state.finance.versions.find(v=>v.id===r.versionId&&v.familyId===r.familyId);
  if((family?.revision??null)!==r.expectedFamilyRevision)return fail('stale','This plan family changed. Reload latest and compare your retained draft.');
  if(r.versionId&&(!saved||saved.revision!==r.expectedVersionRevision))return fail('stale','This version changed. Reload latest.');
  if(r.changes&&(typeof r.changes!=='object'||Array.isArray(r.changes)||Object.keys(r.changes).some(k=>!['name','description','ventureIds','rows'].includes(k))))return fail('validation','Finance may edit only plan fields.');
  if(['revision','retire','defaults'].includes(r.action)&&Object.keys(r.changes??{}).length)return fail('validation','This action cannot change published plan fields.');
  if(r.action!=='defaults'&&r.action!=='activate'&&r.action!=='retire'&&Object.keys(r.defaults??{}).length)return fail('validation','Assign defaults separately or during activation/retirement.');
  const next=structuredClone(state),fin=next.finance;let version:PlanVersion|undefined;
  if(r.action==='revision'){
    const existing=fin.versions.find(p=>p.familyId===r.familyId&&p.status==='Draft');
    if(existing)return {state,result:{ok:true,value:{familyId:r.familyId,versionId:existing.id,unchanged:true}}};
    const latest=fin.versions.filter(p=>p.familyId===r.familyId&&p.status!=='Draft').sort((a,b)=>b.number-a.number)[0];
    if(!latest)return fail('transition','Only a published family can have a revision.');
    const number=Math.max(...fin.versions.filter(p=>p.familyId===r.familyId).map(p=>p.number))+1;
    version={...structuredClone(latest),id:r.familyId+'-v'+number,number,status:'Draft',revision:0,createdAt:at,updatedAt:at};fin.versions.push(version);
  }else if(r.action==='save'||r.action==='activate'){
    if(saved&&saved.status!=='Draft')return fail('transition','Active and Retired versions are read-only. Create a revision.');
    if(!saved&&family)return fail('transition','Open the existing Draft or create a revision.');
    const fields={...(saved?planFields(saved):blankPlan()),...r.changes};
    try {
      const problems=planIssues(fields,r.action==='activate');if(problems.length)return fail('validation',problems.join(' '));
      if(fields.ventureIds.some(id=>!state.catalog.ventures.some(v=>v.id===id)))return fail('validation','Every eligible venture must exist.');
    }catch{return fail('validation','Invalid plan field types.');}
    fields.name=fields.name.trim();fields.description=fields.description.trim();fields.rows=fields.rows.map(row=>({...row,name:row.name.trim()}));
    version={...fields,id:saved?.id??r.familyId+'-v1',familyId:r.familyId,number:saved?.number??1,revision:(saved?.revision??-1)+1,status:r.action==='activate'?'Active':'Draft',createdAt:saved?.createdAt??at,updatedAt:at};
    if(!family)fin.families.push({id:r.familyId,revision:0});
    if(saved)fin.versions=fin.versions.map(p=>p.id===saved.id?version!:p);else fin.versions.push(version);
    if(r.action==='activate')for(const old of fin.versions)if(old.familyId===r.familyId&&old.id!==version.id&&old.status==='Active'){old.status='Retired';old.revision++;old.updatedAt=at;}
  }else if(r.action==='retire'){
    if(!saved||saved.status!=='Active')return fail('transition','Only an Active version can be retired.');
    version=fin.versions.find(v=>v.id===saved.id)!;version.status='Retired';version.revision++;version.updatedAt=at;
  }else if(!family)return fail('validation','Select an existing plan family.');
  if(r.defaults&&(typeof r.defaults!=='object'||Array.isArray(r.defaults)))return fail('validation','Invalid default assignments.');
  const affected=new Set<VentureId>();
  for(const [id,choice] of Object.entries(r.defaults??{})){
    const v=state.catalog.ventures.find(v=>v.id===id);if(!v||(choice!==null&&typeof choice!=='string'))return fail('validation','Invalid venture/default reference.');
    const d=fin.defaults.find(d=>d.ventureId===v.id)!;if(choice!==d.familyId)affected.add(v.id);d.familyId=choice;
  }
  for(const d of fin.defaults){
    const choices=fin.versions.filter(p=>p.status==='Active'&&p.ventureIds.includes(d.ventureId));
    const old=state.finance.defaults.find(old=>old.ventureId===d.ventureId)!;
    const oldInvalid=old.familyId!==null&&!choices.some(p=>p.familyId===old.familyId);
    if(oldInvalid){affected.add(d.ventureId);if(!Object.hasOwn(r.defaults??{},d.ventureId))return fail('defaults',`The default for ${state.catalog.ventures.find(v=>v.id===d.ventureId)!.name} is affected. ${choices.length?'Select an explicit replacement.':'Explicitly clear it; new bookings will have no configured schedule.'}`);}
    if(d.familyId!==null&&!choices.some(p=>p.familyId===d.familyId))return fail('defaults','Defaults must reference an eligible Active plan.');
    if(affected.has(d.ventureId)&&choices.length&&d.familyId===null)return fail('defaults','Eligible Active plans remain. Select a replacement default instead of clearing it.');
    if(affected.has(d.ventureId)){if(r.expectedDefaults[d.ventureId]!==old.revision)return fail('stale','Venture defaults changed. Reload latest and review your choices.');d.revision++;}
  }
  for(const f of fin.families)if(fin.versions.filter(p=>p.familyId===f.id&&p.status==='Active').length>1||fin.versions.filter(p=>p.familyId===f.id&&p.status==='Draft').length>1)return fail('stale','Another version already exists. Reload latest.');
  const changedVersion=!!version&&(!saved||r.action==='revision'||JSON.stringify({...planFields(version),status:version.status})!==JSON.stringify({...planFields(saved),status:saved.status}));
  if(!changedVersion&&!affected.size)return {state,result:{ok:true,value:{familyId:r.familyId,...(saved?{versionId:saved.id}:{}),unchanged:true}}};
  next.revision++;fin.nextAction='success';
  if(state.finance.nextAction==='failure'){const failed=structuredClone(state);failed.revision++;failed.finance.nextAction='success';return {state:failed,result:{ok:false,code:'simulated',message:'Demo Finance action failed. Configuration and defaults were not changed. Your draft is retained.'}};}
  fin.families.find(f=>f.id===r.familyId)!.revision=(family?.revision??-1)+1;
  const value:FinanceOutcome={familyId:r.familyId,...(version?{versionId:version.id}:{})};
  fin.operations.push({requestId:r.requestId,fingerprint,value});
  const readable=(p:PlanVersion|undefined)=>p?`${p.name} · Version ${p.number} · ${p.status}; ${p.rows.map(row=>row.name+': '+(row.basisPoints===null?'unset':row.basisPoints/100+'%')+' / '+(row.days??'unset')+' days').join('; ')}`:'Not created';
  const defaultsText=(s:DemoState)=>s.finance.defaults.map(d=>`${s.catalog.ventures.find(v=>v.id===d.ventureId)?.name}: ${s.finance.versions.find(p=>p.familyId===d.familyId&&p.status==='Active')?.name??'Not configured'}`).join('; ');
  next.workspace.history=[{id:'CHANGE-'+r.requestId,requestId:r.requestId,entity:'plan' as const,entityId:r.familyId,staff:staffIdentity(state),at,action:r.action,fields:[{field:'Plan terms',before:readable(saved),after:readable(version??saved)},{field:'Eligible ventures',before:saved?.ventureIds.join(', ')??'',after:version?.ventureIds.join(', ')??saved?.ventureIds.join(', ')??''},{field:'Description',before:saved?.description??'',after:version?.description??saved?.description??''},{field:'Venture defaults',before:defaultsText(state),after:defaultsText(next)}]},...next.workspace.history].slice(0,50);
  return {state:next,result:{ok:true,value}};
}
