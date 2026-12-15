import { newState } from '../src/domain/booking.ts';
import type { DemoState, Purchase } from '../src/domain/types.ts';
import type { Actor } from './service.ts';
import type { WorkspaceModule } from '../src/domain/workspaceModules.ts';
import { publicPlot } from './public-plots.ts';
import { getSupportPurchaseContext } from '../src/domain/supportReads.ts';
import { registrationReadiness } from '../src/domain/registrationReadiness.ts';
import { validatedPurchaseBankStatuses } from '../src/domain/registrationPurchaseContext.ts';

/** Explicit module population. It is never saved back as canonical business data. */
export function workspaceProjection(s:DemoState,actor:Actor,module:WorkspaceModule):DemoState {
  if(actor.role==='admin'&&module!=='management'){
    const out=structuredClone(s);
    out.serverView={allocatedPlotIds:s.purchases.map(p=>p.plot.id),...(actor.source_profile_id?{transientStaffId:actor.id}:{})};
    return out;
  }
  const out=newState(s.generation);
  out.revision=s.revision;out.sequence=s.sequence;out.profileId=s.profileId;
  out.catalog=structuredClone(s.catalog);out.catalog.plots=out.catalog.plots.map(p=>publicPlot(p));
  out.workspace={...out.workspace,context:{...s.workspace.context},nextSave:s.workspace.nextSave,nextMarketing:s.workspace.nextMarketing,history:[]};
  out.staffAccess={schema:1,staff:structuredClone(s.staffAccess!.staff.filter(p=>p.id===actor.id))};
  out.profiles=[];out.customerDirectory={schema:1,identities:[],operations:[]};
  out.serverView={allocatedPlotIds:s.purchases.map(p=>p.plot.id)};
  const historyEntities:string[]=[];
  if(module==='workspace')historyEntities.push('venture','plot');
  if(module==='campaigns')historyEntities.push('campaign');
  if(module==='website-content')out.websiteContent=structuredClone(s.websiteContent);
  if(module==='sales'){
    out.sales=structuredClone(s.sales);out.finance=structuredClone(s.finance);out.finance.operations=[];
    out.profiles=structuredClone(s.profiles);historyEntities.push('enquiry');
  }
  if(module==='finance'||module==='collections'){
    out.finance=structuredClone(s.finance);out.collections=structuredClone(s.collections);out.paymentEvidence=structuredClone(s.paymentEvidence);
    out.profiles=structuredClone(s.profiles);historyEntities.push('plan');
  }
  if(module==='documents'||module==='registration'){
    out.documents=structuredClone(s.documents);out.registration=structuredClone(s.registration);
    out.profiles=structuredClone(s.profiles);historyEntities.push('document');
    out.serverView.registrationReady={};out.serverView.bankStatuses={};
    for(const p of s.purchases){out.serverView.registrationReady[p.id]=registrationReadiness(s,p.id);out.serverView.bankStatuses[p.id]=validatedPurchaseBankStatuses(s,p);}
  }
  if(['sales','finance','collections','documents','registration'].includes(module)){
    out.purchases=structuredClone(s.purchases).map(p=>({...p,plot:publicPlot(p.plot)}));out.attempts=structuredClone(s.attempts);
  }
  if(module==='support'){
    out.support=structuredClone(s.support);out.serverView.supportContext={};
    const ids=new Set(out.support!.requests.map(r=>r.bookingId));
    const safePurchase=(p:Purchase)=>{const c={name:p.customer.name,email:'',mobile:''};return {...structuredClone(p),customer:c,plot:publicPlot(p.plot),loanRequest:p.loanRequest?{...p.loanRequest,customer:c}:null};};
    out.purchases=s.purchases.filter(p=>ids.has(p.id)).map(safePurchase);
    out.attempts=s.attempts.filter(a=>a.outcome==='success'&&ids.has(a.purchaseId)).map(a=>({...structuredClone(a),request:{...a.request,customer:{name:a.request.customer.name,email:'',mobile:''}}}));
    out.profiles=s.profiles.filter(c=>out.purchases.some(p=>p.profileId===c.id)).map(c=>({id:c.id,name:c.name,email:'',mobile:''}));
    for(const r of out.support!.requests){try{out.serverView.supportContext[r.bookingId+':'+r.id]=getSupportPurchaseContext(s,r.bookingId,r.id);}catch{/* Unavailable context is not fabricated. */}}
    out.support!.operations=out.support!.operations.filter(o=>o.intent.actorId===actor.id);out.support!.recovery=[];
  }
  out.workspace.history=structuredClone(s.workspace.history.filter(h=>historyEntities.includes(h.entity)));
  // Only the owning module receives draft configuration. No private source records in reporting/bank shell.
  if(!['campaigns','website-content'].includes(module)&&out.catalog.marketing)out.catalog.marketing.campaigns=out.catalog.marketing.campaigns.filter(c=>c.status==='Active');
  return out;
}
