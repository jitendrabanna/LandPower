import { hasStaffMode } from './staffAccess.ts';
import { staffIdentity } from './staffAccess.ts';
import type { BookingRequest, ChangeEntry, Customer, DemoState, Plot, Purchase } from './types.ts';
import type { CustomerEnquiry, Enquiry, PublicSalesEvent, Quotation, SalesAction, SalesOutcome, SalesRequest, SalesResult, SalesState } from './salesTypes.ts';
import { validRequestId } from './attempts.ts';
import { statusFor } from './inventory.ts';
import { allocated, campaignsIn, offerForPlot } from './offers.ts';
import { plotNumber } from './catalog.ts';
import { priceFor } from './pricing.ts';
import { quoteFor } from './quote.ts';
import { validateCustomer } from './validation.ts';
import { validBusinessDate } from './salesTime.ts';
import { money } from '../utils/format.ts';
import { planSelection, publicSelection, selectionIssue } from './paymentPlans.ts';

export const SALES = {id:'sales-team',name:'Sales Team (Demo)',role:'sales-editor'} as const;
export const QUOTATION_TERMS = 'Demo indicative quotation. This quotation does not reserve the plot or lock the price. Current availability and terms are checked again at booking. Other charges excluded / not modelled in this demo.';
export const newSales = ():SalesState => ({version:1,staff:{...SALES},sequence:0,quoteSequence:0,nextAction:'success',enquiries:[],visits:[],quotations:[],operations:[]});
/** Catalogue services do not gain access to department records or payment recovery. */
export function withoutPrivateSales(s:DemoState):DemoState {
  const result=structuredClone({...s,finance:{...s.finance,versions:s.finance.versions.filter(p=>p.status==='Active'),operations:[]},sales:{...s.sales,enquiries:[],visits:[],quotations:[],operations:[]},documents:{version:s.documents.version,staff:s.documents.staff,nextAction:'success' as const,families:[],checklists:[],cases:[],submissions:[],reviews:[],summaries:[],acknowledgements:[],events:[],operations:[]},workspace:{...s.workspace,history:s.workspace.history.filter(h=>!['enquiry','plan','document'].includes(h.entity))}});
  delete result.administration;delete result.staffAccess;delete result.contactSettings;delete result.administrationSchema;delete result.websiteContent;delete result.websiteContentSchema;delete result.support;delete result.registration;delete result.paymentEvidence;delete result.collections;delete result.bankLoans;return result;
}
const contactFields=(c:Customer):Customer=>({name:c.name,email:c.email,mobile:c.mobile});
export const isOpen = (e:Enquiry|CustomerEnquiry):boolean => e.progress==='New'||e.progress==='In progress';
export const bookable = (p:Plot|undefined,s:DemoState):p is Plot => !!p&&statusFor(p,s)==='Available'&&!allocated(p,s.purchases);
export const publicProgress = {New:'Enquiry received','In progress':'Sales follow-up in progress',Closed:'Enquiry closed',Converted:'Booking confirmed'};
export const eventLabel:Record<PublicSalesEvent['kind'],string> = {received:'Enquiry received',message:'Request message added',progress:'Sales follow-up in progress',closed:'Enquiry closed',reopened:'Enquiry reopened','visit-planned':'Demo visit planned','visit-rescheduled':'Demo visit rescheduled','visit-completed':'Demo visit completed','visit-cancelled':'Demo visit cancelled','quotation-shared':'Indicative quotation shared',converted:'Booking confirmed'};
const event = (e:Enquiry,kind:PublicSalesEvent['kind'],id:string,at:string) => e.events.push({id:id+'-'+kind,kind,at});
const visibleQuote = (q:Quotation,e:Enquiry):boolean => q.enquiryId===e.id&&q.customerId===e.customerId&&q.status!=='Draft'&&q.publishedTo===e.customerId&&!!q.publishedAt;

/** Explicit allow-list projection: private fields never cross this service boundary. */
export function customerEnquiry(state:DemoState,id:string):SalesResult<CustomerEnquiry> {
  const e=state.sales.enquiries.find(e=>e.id===id);
  if(state.workspace.context.mode!=='customer'||!e||e.customerId!==state.profileId)return {ok:false,code:'permission',message:'This enquiry is not available to the selected customer.'};
  return {ok:true,value:structuredClone({
    id:e.id,reference:e.reference,revision:e.revision,customerId:e.customerId,ventureId:e.ventureId,plotId:e.plotId,contact:contactFields(e.contact),context:{venture:e.context.venture,location:e.context.location,plot:e.context.plot},createdAt:e.createdAt,progress:e.progress,
    messages:e.messages.map(m=>({id:m.id,at:m.at,text:m.text})),events:e.events.map(v=>({id:v.id,at:v.at,kind:v.kind})),linkedPurchaseId:e.linkedPurchaseId,
    visits:state.sales.visits.filter(v=>v.enquiryId===e.id&&v.customerId===e.customerId).map(v=>({id:v.id,enquiryId:v.enquiryId,customerId:v.customerId,ventureId:v.ventureId,plotId:v.plotId,revision:v.revision,scheduledAt:v.scheduledAt,location:v.location,instructions:v.instructions,status:v.status})),
    quotations:state.sales.quotations.filter(q=>visibleQuote(q,e)).map(publicQuotation),
  })};
}
export function publicQuotation(q:Quotation):Quotation {
  return structuredClone({id:q.id,reference:q.reference,documentRevision:q.documentRevision,revision:q.revision,enquiryId:q.enquiryId,customerId:q.customerId,ventureId:q.ventureId,plotId:q.plotId,createdAt:q.createdAt,refreshedAt:q.refreshedAt,status:q.status,publishedTo:q.publishedTo,publishedAt:q.publishedAt,supersededBy:q.supersededBy,
    snapshot:{...(q.snapshot.paymentPlan?{paymentPlan:publicSelection(q.snapshot.paymentPlan)}:{}),contact:contactFields(q.snapshot.contact),venture:{name:q.snapshot.venture.name,location:q.snapshot.venture.location,description:q.snapshot.venture.description},plot:cleanPlot(q.snapshot.plot),offer:{id:q.snapshot.offer.id,appliesTo:'base',discountBasisPoints:q.snapshot.offer.discountBasisPoints,...(q.snapshot.offer.campaignId?{campaignId:q.snapshot.offer.campaignId,campaignRevision:q.snapshot.offer.campaignRevision,title:q.snapshot.offer.title,message:q.snapshot.offer.message,scope:q.snapshot.offer.scope}:{})},price:{base:q.snapshot.price.base,premium:q.snapshot.price.premium,discount:q.snapshot.price.discount,total:q.snapshot.price.total,booking:q.snapshot.price.booking,balance:q.snapshot.price.balance},terms:q.snapshot.terms,quoteKey:q.snapshot.quoteKey}});
}
/** No inventory customer/document fields are copied into a quotation. */
function cleanPlot(p:Plot):Plot {return {id:p.id,ventureId:p.ventureId,number:plotNumber(p),area:p.area,dimensions:p.dimensions,facing:p.facing,road:p.road,rate:p.rate,premium:p.premium,initialStatus:'Available',...(p.sitePlan?{sitePlan:structuredClone(p.sitePlan)}:{}),...(p.sourceRecord?{sourceRecord:{...structuredClone(p.sourceRecord),customer:'',documentNo:'',registrationDate:'',status:'Available' as const}}:{})};}
export function quotationSnapshot(s:DemoState,e:Enquiry,p:Plot,versionId?:string|null):Quotation['snapshot'] {
  const v=s.catalog.ventures.find(v=>v.id===e.ventureId)!,offer=offerForPlot(p,s.catalog,s.purchases);
  return {paymentPlan:planSelection(s,v.id,priceFor(p,offer),versionId),contact:structuredClone(e.contact),venture:{name:v.name,location:v.location,description:v.description??''},plot:cleanPlot(p),offer:structuredClone(offer),price:priceFor(p,offer),terms:QUOTATION_TERMS,quoteKey:quoteFor(p,s)};
}
export function quotationNotice(s:DemoState,q:Quotation):string {
  const p=s.catalog.plots.find(p=>p.id===q.plotId);
  if(!bookable(p,s))return 'This plot is currently unavailable. The saved quotation is retained for reference.';
  if(q.snapshot.quoteKey!==quoteFor(p,s))return 'Current price or offer details have changed. This document retains its saved figures; review current terms before booking.';
  if(selectionIssue(s,q.ventureId,q.snapshot.price,q.snapshot.paymentPlan))return 'Current payment-plan choices differ or were not included in this document. Saved terms are unchanged; review current choices when booking.';
  return 'Current terms match this snapshot. Availability is checked again at booking.';
}
export function commercialDifferences(before:Quotation['snapshot'],after:Quotation['snapshot']):string[] {
  const pairs:[string,string,string][]=[
    ['Payment plan',before.paymentPlan?.kind==='selected'?before.paymentPlan.plan.name+' · v'+before.paymentPlan.plan.number:before.paymentPlan?.kind??'Not included in older quotation',after.paymentPlan?.kind==='selected'?after.paymentPlan.plan.name+' · v'+after.paymentPlan.plan.number:after.paymentPlan?.kind??'Not reviewed'],
    ['Venture',before.venture.name,after.venture.name],['Location',before.venture.location,after.venture.location],
    ['Description',before.venture.description,after.venture.description],['Plot',plotNumber(before.plot),plotNumber(after.plot)],
    ['Area (sq yd)',String(before.plot.area),String(after.plot.area)],['Dimensions',before.plot.dimensions,after.plot.dimensions],
    ['Facing',before.plot.facing,after.plot.facing],['Road width (ft)',String(before.plot.road),String(after.plot.road)],
    ['Rate / sq yd',money(before.plot.rate),money(after.plot.rate)],['Fixed premium',money(before.plot.premium),money(after.plot.premium)],
    ['Campaign',before.offer.title??'No active offer',after.offer.title??'No active offer'],
    ['Campaign message',before.offer.message??'',after.offer.message??''],['Discount',before.offer.discountBasisPoints/100+'%',after.offer.discountBasisPoints/100+'%'],
    ['Sale amount',money(before.price.total),money(after.price.total)],['Booking amount',money(before.price.booking),money(after.price.booking)],
  ];
  return pairs.filter(([,a,b])=>a!==b).map(([label,a,b])=>label+': '+(a||'Not set')+' → '+(b||'Not set'));
}
export function eligibleBookings(s:DemoState,e:Enquiry):Purchase[] {
  if(!isOpen(e)||e.linkedPurchaseId)return [];
  return s.purchases.filter(p=>p.profileId===e.customerId&&p.ventureId===e.ventureId&&(!e.plotId||p.plot.id===e.plotId)&&!p.enquiryId&&!s.sales.enquiries.some(other=>other.linkedPurchaseId===p.id)&&s.attempts.some(a=>a.outcome==='success'&&a.purchaseId===p.id&&a.request.requestId===p.requestId)&&p.events.some(v=>v.kind==='payment-recorded')&&!!p.paymentId&&!!p.receiptId);
}
export function validateBookingSales(s:DemoState,r:BookingRequest):string|null {
  if(!r.salesContext)return null;
  if(Object.keys(r.salesContext).some(k=>!['enquiryId','quotationId'].includes(k)))return 'Invalid enquiry context. Reopen My Enquiries.';
  const e=s.sales.enquiries.find(e=>e.id===r.salesContext!.enquiryId);
  if(!e||!isOpen(e)||e.linkedPurchaseId||e.customerId!==r.profileId||e.ventureId!==r.ventureId||(e.plotId&&e.plotId!==r.plotId))return 'The enquiry context has changed or is closed/already linked. Review My Enquiries before booking.';
  if(r.salesContext.quotationId) {
    const q=s.sales.quotations.find(q=>q.id===r.salesContext!.quotationId);
    if(!q||!visibleQuote(q,e)||q.status!=='Shared'||q.plotId!==r.plotId)return 'This quotation is no longer the current shared version for this enquiry and plot. Review My Enquiries.';
  }
  return null;
}
/** Called inside the same booking/link transaction. No secondary failure step. */
export function convertEnquiry(_s:DemoState,e:Enquiry,p:Purchase,requestId:string,at:string,quotationId?:string):void {
  e.privateHistory.push({id:requestId,at,action:'Converted',reason:'Verified confirmed booking '+p.id,previousAction:e.nextAction,previousDate:e.followUpDate});
  e.progress='Converted';e.nextAction='';e.followUpDate='';e.linkedPurchaseId=p.id;e.linkedAt=at;e.linkedQuotationId=quotationId??null;e.revision++;
  p.enquiryId=e.id;if(quotationId)p.quotationId=quotationId;
  event(e,'converted',requestId,at);
}
const fieldsByAction:Record<SalesAction,string[]> = {
  create:['customerId','ventureId','plotId','contact','message','campaignId'],message:['message'],'follow-up':['note','nextAction','followUpDate'],close:['reason'],reopen:[],
  'visit-plan':['scheduledAt','location','instructions'],'visit-reschedule':['scheduledAt','location','instructions'],'visit-complete':[],'visit-cancel':['reason'],
  'quote-generate':['plotId','planVersionId'],'quote-refresh':['planVersionId'],'quote-share':[],link:['purchaseId','quotationId'],
};
const text = (value:unknown,min:number,max:number,label:string):string => {
  if(typeof value!=='string'||value.trim().length<min||value.trim().length>max)throw new Error(label+' must contain '+min+'–'+max+' characters.');
  return value.trim();
};
const canonical = (v:unknown):unknown => Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,canonical(x)])):v;
export function salesFingerprint(r:SalesRequest):string {return JSON.stringify(canonical(r));}
export function applySales(state:DemoState,r:SalesRequest,at=new Date().toISOString()):{state:DemoState;result:SalesResult<SalesOutcome>} {
  const fail=(code:Extract<SalesResult<never>,{ok:false}>['code'],message:string)=>({state,result:{ok:false as const,code,message}});
  const mode=state.workspace.context.mode,staff=hasStaffMode(state,'sales');
  if((!staff&&mode!=='customer')||r.actorId!==(staff?staffIdentity(state).id:state.profileId)||(!staff&&!['create','message'].includes(r.action)))return fail('permission','This action is not permitted for the active demo profile.');
  if(r.generation!==state.generation)return fail('cancelled','The demo was reset. Start a new action.');
  if(!validRequestId(r.requestId))return fail('validation','Reopen this form before saving.');
  const fingerprint=salesFingerprint(r),prior=state.sales.operations.find(o=>o.requestId===r.requestId);
  if(prior)return prior.actorId===r.actorId&&prior.fingerprint===fingerprint?{state,result:{ok:true,value:structuredClone(prior.value),replayed:true}}:fail('stale','This request was already used with different details. Review and start a new action.');
  if(r.contextEpoch!==state.workspace.context.epoch)return fail('cancelled','The acting profile changed. Nothing was saved.');
  if(!Object.hasOwn(fieldsByAction,r.action)||!r.fields||typeof r.fields!=='object'||Array.isArray(r.fields)||Object.keys(r.fields).some(k=>!fieldsByAction[r.action].includes(k))||Object.keys(r).some(k=>!['requestId','generation','actorId','contextEpoch','action','enquiryId','expectedRevision','childId','expectedChildRevision','fields'].includes(k)))return fail('validation','An unsupported field or action was supplied.');
  const next=structuredClone(state),f=r.fields;
  let e=next.sales.enquiries.find(e=>e.id===r.enquiryId);
  if(r.action!=='create') {
    if(!e||(!staff&&e.customerId!==state.profileId))return fail('permission','This enquiry is not available to this profile.');
    if(e.revision!==r.expectedRevision)return fail('stale','This enquiry changed. Reload latest and review your retained draft.');
  }
  let outcome:SalesOutcome={enquiryId:e?.id??''},changed=true;
  try {
    if(r.action==='create') {
      const customer=next.profiles.find(p=>p.id===f.customerId),v=next.catalog.ventures.find(v=>v.id===f.ventureId);
      const p=f.plotId==null?null:next.catalog.plots.find(p=>p.id===f.plotId);
      if(!customer||(!staff&&customer.id!==state.profileId)||!v||(f.plotId!=null&&(!p||p.ventureId!==v.id)))return fail('validation','Select a prepared customer, venture and a plot belonging to that venture.');
      const c=f.contact as Customer;
      if(!c||Object.keys(c).some(k=>!['name','email','mobile'].includes(k)))return fail('validation','Enter valid contact details.');
      const contact={name:text(c.name,2,80,'Full name'),email:text(c.email,3,120,'Email'),mobile:text(c.mobile,10,25,'Mobile')};
      if(Object.keys(validateCustomer(contact)).length)return fail('validation','Check the name, email and mobile formats.');
      const message=text(f.message,1,1000,'Request message');
      const campaign=f.campaignId==null?null:campaignsIn(next.catalog).find(c=>c.id===f.campaignId&&c.status==='Active'&&c.ventureId===v.id&&(!p||c.targetPlotIds.includes(p.id)));
      if(f.campaignId!=null&&!campaign)return fail('validation','The originating campaign context is no longer valid. Reopen Enquire.');
      const existing=next.sales.enquiries.find(e=>e.customerId===customer.id&&e.ventureId===v.id&&e.plotId===(p?.id??null)&&isOpen(e));
      if(existing)return {state,result:{ok:true,value:{enquiryId:existing.id,duplicate:true}}};
      const id='ENQ-'+String(++next.sales.sequence).padStart(4,'0');
      e={id,reference:id,revision:0,customerId:customer.id,ventureId:v.id,plotId:p?.id??null,contact,context:{venture:v.name,location:v.location,plot:p?plotNumber(p):null},createdAt:at,source:{channel:staff?'Sales entry':'Customer website',campaign:campaign?{id:campaign.id,revision:campaign.revision,title:campaign.title}:null},progress:'New',messages:[{id:r.requestId,at,text:message}],events:[],notes:[],nextAction:'',followUpDate:'',privateHistory:[],linkedPurchaseId:null,linkedAt:null,linkedQuotationId:null};
      event(e,'received',r.requestId,at);next.sales.enquiries.push(e);outcome={enquiryId:e.id};
    } else if(e) {
      const open=isOpen(e);
      if(r.action==='message') {
        if(!open)return fail('transition','This enquiry is closed or converted. Its messages remain available for reference.');
        e.messages.push({id:r.requestId,at,text:text(f.message,1,1000,'Request message')});event(e,'message',r.requestId,at);
      } else if(r.action==='follow-up') {
        if(!open)return fail('transition','Follow-up is available only for open enquiries.');
        const note=text(f.note??'',0,1000,'Internal note'),action=text(f.nextAction??e.nextAction,0,200,'Next action'),date=text(f.followUpDate??e.followUpDate,0,10,'Follow-up date');
        if(date&&!validBusinessDate(date))return fail('validation','Enter a valid follow-up date (IST business date).');
        changed=!!note||action!==e.nextAction||date!==e.followUpDate;
        if(changed){e.privateHistory.push({id:r.requestId,at,action:'Follow-up updated',reason:'',previousAction:e.nextAction,previousDate:e.followUpDate});e.nextAction=action;e.followUpDate=date;if(note)e.notes.push({id:r.requestId,at,text:note});}
      } else if(r.action==='close'||r.action==='reopen') {
        if(r.action==='close') {
          if(!open)return fail('transition','Only an open enquiry can be closed.');
          const reason=text(f.reason,3,200,'Internal closure reason');
          e.privateHistory.push({id:r.requestId,at,action:'Closed',reason,previousAction:e.nextAction,previousDate:e.followUpDate});
          e.progress='Closed';e.nextAction='';e.followUpDate='';event(e,'closed',r.requestId,at);
          for(const v of next.sales.visits.filter(v=>v.enquiryId===e!.id&&v.status==='Planned')){v.status='Cancelled';v.revision++;v.history.push({at,action:'Cancelled on closure',scheduledAt:v.scheduledAt,location:v.location,instructions:v.instructions,reason});event(e,'visit-cancelled',r.requestId,at);}
        } else {if(e.progress!=='Closed')return fail('transition','Only a Closed enquiry may be reopened.');e.progress='In progress';event(e,'reopened',r.requestId,at);}
      } else if(r.action.startsWith('visit-')) {
        if(!e.customerId||!e.ventureId)return fail('validation','This guest/general request supports Sales follow-up. A customer and specific venture are required for a scheduled visit.');
        if(!open&&e.progress!=='Converted')return fail('transition','Reopen the enquiry before managing visits.');
        let v=next.sales.visits.find(v=>v.id===r.childId&&v.enquiryId===e!.id&&v.customerId===e!.customerId);
        if(r.action==='visit-plan') {
          if(!open)return fail('transition','A Converted enquiry cannot have a new visit.');
          if(next.sales.visits.some(v=>v.enquiryId===e!.id&&v.status==='Planned'))return fail('stale','A Planned visit already exists. Open it to reschedule.');
        } else if(!v||v.revision!==r.expectedChildRevision||v.status!=='Planned')return fail('stale','This Planned visit changed. Reload latest.');
        if(r.action==='visit-plan'||r.action==='visit-reschedule') {
          const scheduledAt=text(f.scheduledAt??v?.scheduledAt,20,30,'Visit timestamp'),location=text(f.location??v?.location,2,200,'Meeting location'),instructions=text(f.instructions??v?.instructions??'',0,500,'Customer meeting instructions');
          if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(scheduledAt)||!Number.isFinite(Date.parse(scheduledAt))||new Date(scheduledAt).toISOString()!==scheduledAt||Date.parse(scheduledAt)<=Date.parse(at))return fail('validation','Choose a future visit time in IST.');
          if(v){changed=scheduledAt!==v.scheduledAt||location!==v.location||instructions!==v.instructions;if(changed){v.history.push({at,action:'Rescheduled',scheduledAt:v.scheduledAt,location:v.location,instructions:v.instructions,reason:''});v.scheduledAt=scheduledAt;v.location=location;v.instructions=instructions;v.revision++;event(e,'visit-rescheduled',r.requestId,at);}}
          else {v={id:'VISIT-'+r.requestId,enquiryId:e.id,customerId:e.customerId,ventureId:e.ventureId,plotId:e.plotId,revision:0,scheduledAt,location,instructions,status:'Planned',history:[{at,action:'Planned',scheduledAt,location,instructions,reason:''}]};next.sales.visits.push(v);event(e,'visit-planned',r.requestId,at);}
        } else if(v) {
          if(r.action==='visit-complete'&&Date.parse(v.scheduledAt)>Date.parse(at))return fail('validation','Complete this visit only when its scheduled time has arrived.');
          const reason=r.action==='visit-cancel'?text(f.reason,3,200,'Internal cancellation reason'):'';
          v.status=r.action==='visit-cancel'?'Cancelled':'Completed';v.revision++;v.history.push({at,action:v.status,scheduledAt:v.scheduledAt,location:v.location,instructions:v.instructions,reason});event(e,r.action==='visit-cancel'?'visit-cancelled':'visit-completed',r.requestId,at);
        }
        outcome.visitId=v?.id;
      } else if(r.action.startsWith('quote-')) {
        if(!e.customerId||!e.ventureId)return fail('validation','A customer and specific venture are required for a quotation.');
        if(!open)return fail('transition','Quotations are available only for open enquiries.');
        let q=next.sales.quotations.find(q=>q.id===r.childId&&q.enquiryId===e!.id&&q.customerId===e!.customerId);
        if(r.action==='quote-generate') {
          const draft=next.sales.quotations.find(q=>q.enquiryId===e!.id&&q.status==='Draft');
          if(draft)return {state,result:{ok:true,value:{enquiryId:e.id,quotationId:draft.id,unchanged:true}}};
        } else if(!q||q.revision!==r.expectedChildRevision||q.status!=='Draft')return fail('stale','This Draft quotation changed. Reload latest.');
        const p=next.catalog.plots.find(p=>p.id===(q?.plotId??e!.plotId??f.plotId));
        if(!p||p.ventureId!==e.ventureId||(e.plotId&&e.plotId!==p.id)||(f.plotId!=null&&f.plotId!==p.id))return fail('validation','Select a plot from the enquiry venture and fixed plot context.');
        if(!bookable(p,next))return fail('unavailable','This plot is no longer Available and unallocated. No quotation was generated or shared.');
        if(f.planVersionId!==undefined&&f.planVersionId!==null&&(typeof f.planVersionId!=='string'||!next.finance.versions.some(v=>v.id===f.planVersionId&&v.status==='Active'&&v.ventureIds.includes(e!.ventureId!))))return fail('validation','Choose an eligible Active payment plan.');
        const selectedVersion=f.planVersionId===undefined?(q?.snapshot.paymentPlan?.kind==='selected'?q.snapshot.paymentPlan.plan.versionId:undefined):f.planVersionId as string|null;
        const snapshot=quotationSnapshot(next,e,p,selectedVersion);
        if(r.action==='quote-generate') {
          const number=++next.sales.quoteSequence,id='QUO-'+String(number).padStart(4,'0');
          q={id,reference:id,documentRevision:1+Math.max(0,...next.sales.quotations.filter(q=>q.enquiryId===e!.id).map(q=>q.documentRevision)),revision:0,enquiryId:e.id,customerId:e.customerId,ventureId:e.ventureId,plotId:p.id,createdAt:at,refreshedAt:at,status:'Draft',publishedTo:null,publishedAt:null,supersededBy:null,snapshot};next.sales.quotations.push(q);
        } else if(q&&r.action==='quote-refresh') {
          changed=JSON.stringify(q.snapshot)!==JSON.stringify(snapshot);
          if(changed){q.snapshot=snapshot;q.refreshedAt=at;q.revision++;}
        } else if(q) {
          if(q.snapshot.quoteKey!==snapshot.quoteKey)return fail('terms','Current terms differ from this Draft. Compare the latest preview, choose Refresh from current data, then explicitly Share again.');
          const planError=selectionIssue(next,e.ventureId,snapshot.price,q.snapshot.paymentPlan);if(planError)return fail('terms',planError+' Refresh from current data and explicitly Share again.');
          for(const previous of next.sales.quotations.filter(other=>other.enquiryId===e!.id&&other.status==='Shared')){previous.status='Superseded';previous.supersededBy=q.id;previous.revision++;}
          q.status='Shared';q.publishedTo=e.customerId;q.publishedAt=at;q.revision++;event(e,'quotation-shared',r.requestId,at);
        }
        outcome.quotationId=q?.id;
      } else if(r.action==='link') {
        const p=eligibleBookings(next,e).find(p=>p.id===f.purchaseId);
        if(!p)return fail('validation','Select an eligible confirmed booking with its successful demo payment. Customer, venture, plot and unclaimed links must match.');
        const q=f.quotationId==null?null:next.sales.quotations.find(q=>q.id===f.quotationId&&visibleQuote(q,e!)&&q.plotId===p.plot.id);
        if(f.quotationId!=null&&!q)return fail('validation','This shared quotation does not belong to the enquiry/customer and booked plot.');
        convertEnquiry(next,e,p,r.requestId,at,q?.id);
      }
    }
    if(!e)return fail('validation','Enquiry not found.');
    if(!changed)return {state,result:{ok:true,value:{...outcome,unchanged:true}}};
    // Validate everything before consuming the independent one-shot scenario.
    if(state.sales.nextAction==='failure')return {state:{...state,revision:state.revision+1,sales:{...state.sales,nextAction:'success'}},result:{ok:false,code:'simulated',message:'Demo sales action failed. Nothing was saved. Your entered values are retained; retry when ready.'}};
    if(e.progress==='New'&&staff&&r.action!=='create'&&r.action!=='message'){e.progress='In progress';event(e,'progress',r.requestId,at);}
    if(r.action!=='create'&&r.action!=='link')e.revision++;
    next.revision++;next.sales.nextAction='success';
    next.sales.operations.push({requestId:r.requestId,fingerprint,actorId:r.actorId,value:outcome});
    const actor=staff?staffIdentity(state):{id:state.profileId,name:state.profiles.find(p=>p.id===state.profileId)!.name,role:'customer' as const};
    next.workspace.history=[{id:'CHANGE-'+r.requestId,requestId:r.requestId,entity:'enquiry',entityId:e.id,action:r.action,staff:actor,at,fields:[{field:'Sales action',before:'',after:r.action}]} satisfies ChangeEntry,...next.workspace.history].slice(0,50);
    return {state:next,result:{ok:true,value:outcome}};
  } catch(error){return fail('validation',error instanceof Error?error.message:'Check the entered fields.');}
}
