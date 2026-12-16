import { validWebsiteRequest } from './siteVisitRequest.ts';
import {validSavedBookingRequest} from './bookingRequest.ts';
import type { DemoState, Purchase } from './types.ts';
import type { ManagementSnapshot, ReportKey, ReportRow, Cell } from './managementTypes.ts';
import { REPORTS } from './managementDefinitions.ts';
import { confirmedBookingEvidence, documentCase, readiness } from './documents.ts';
import { statusFor } from './inventory.ts';
import { plotNumber } from './catalog.ts';
import { collectionProjection } from './collections.ts';
import { businessDate } from './salesTime.ts';
import { narrowRegistration } from './supportReads.ts';
import { registrationState } from './registrationState.ts';
import { validatedPurchaseBankStatuses } from './registrationPurchaseContext.ts';
import { linkedPurchase, relatedReferrals, sourceOwner } from './bankAccess.ts';
import { bankState } from './bankShared.ts';
import { supportState } from './supportState.ts';
import { validateSupportRequest } from './supportAccess.ts';
import { campaignsIn, NO_OFFER } from './offers.ts';
import { ManagementError } from './managementTypes.ts';
import { eventInstant } from './managementMath.ts';

const text=(v:unknown,fallback='Not captured in original booking')=>typeof v==='string'&&v?v:fallback;
const amount=(v:unknown):number|null=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:null;
export function deepFreeze<T>(value:T):T {if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.freeze(value);for(const item of Object.values(value))deepFreeze(item);}return value;}
/** Internal pure captured-dataset projection; role enforcement belongs to the Management service. */
export function buildManagementSnapshot(s:DemoState,at:string,id:string,source:'server'|'browser'='browser'):ManagementSnapshot {
  if(eventInstant(at)===null)throw new ManagementError('unavailable','The capture clock is unavailable.');
  const reports=Object.fromEntries(REPORTS.map(d=>[d.key,[]])) as unknown as Record<ReportKey,ReportRow[]>;
  const snap:ManagementSnapshot={id,capturedAt:at,istDate:businessDate(at),sourceRevision:s.revision,ventures:s.catalog.ventures.filter(v=>s.catalog.ventures.filter(x=>x.id===v.id).length===1).map(v=>({id:v.id,name:text(v.name,v.id)})),reports,issues:[],definitions:structuredClone(REPORTS)};
  const scope=(v:string|null)=>snap.ventures.some(x=>x.id===v)?v:null;
  const quality=(key:string,ventureId:string|null,report:ReportKey,label:string)=>{if(!snap.issues.some(x=>x.key===key&&x.report===report&&x.label===label))snap.issues.push({key,ventureId,report,label});};
  const add=(report:ReportKey,key:string,ventureId:string|null,cells:Record<string,Cell>,predicates:string[]=[],extra:Partial<Pick<ReportRow,'eventAt'|'groupId'>>={})=>{
    const issue=text(cells.issue,'');
    const safe=Object.fromEntries(REPORTS.find(d=>d.key===report)!.columns.map(c=>{const value=cells[c.key];return [c.key,typeof value==='string'||typeof value==='number'&&Number.isFinite(value)?value:null];}));
    reports[report].push({key,ventureId,cells:{...safe,issue},predicates,issue,...extra});
  };
  const valid=new Map<string,Purchase>();
  snap.source=source;
  for(const p of s.purchases){try{
    confirmedBookingEvidence(s,p.id,false);
    if(s.purchases.filter(x=>x.plot.id===p.plot.id).length!==1)throw Error('Conflicting plot allocation.');
    valid.set(p.id,p);
  }catch{quality(p.id,null,'purchases','Invalid confirmation or owner/property link');}}
  for(const p of s.purchases){
    if(reports.purchaseRecords.some(r=>r.key===p.id))continue;
    add('purchaseRecords',p.id,s.purchases.filter(x=>x.id===p.id).length===1?scope(p.ventureId):null,{reference:p.id,customer:text(p.customer?.name),venture:text(p.venture?.name,p.ventureId),plot:plotNumber(p.plot),created:p.createdAt??null,status:valid.has(p.id)?'Confirmed (simulated)':'Needs review',issue:valid.has(p.id)?'':'Confirmation or owner/property evidence unavailable'});
  }
  for(const plot of s.catalog.plots){
    if(reports.inventory.some(r=>r.key===plot.id))continue;
    const ventureId=scope(plot.ventureId);if(s.catalog.plots.filter(x=>x.id===plot.id).length!==1){quality(plot.id,null,'inventory','Duplicate plot identity');add('inventory',plot.id,null,{venture:'Unscoped',plot:plot.id,area:null,status:'Needs review',bookable:'Unavailable',issue:'Duplicate plot identity'});continue;}
    const recorded=plot.initialStatus==='Booked'?'Booked':plot.sourceRecord?.status??plot.initialStatus;
    const supported=['Available','Held','Booked','Sold','Registered','Restricted'].includes(recorded);
    const allocated=[...valid.values()].some(p=>p.plot.id===plot.id);
    const badLink=s.purchases.some(p=>p.plot.id===plot.id&&!valid.has(p.id));
    const conflict=allocated&&!['Booked','Sold','Registered'].includes(recorded);
    const issue=!ventureId?'Invalid venture link':!supported?'Unsupported recorded status':badLink?'Allocation evidence needs review':conflict?'Allocated plot conflicts with recorded status':'';
    const bookable=!ventureId||!supported||badLink?'Unavailable':statusFor(plot,s)==='Available'&&!allocated?'Yes':'No';
    add('inventory',plot.id,ventureId,{venture:snap.ventures.find(v=>v.id===ventureId)?.name??'Unscoped',plot:plotNumber(plot),area:typeof plot.area==='number'&&Number.isFinite(plot.area)&&plot.area>0?plot.area:null,status:supported?recorded:'Needs review',bookable,issue},[...(bookable==='Yes'?['bookable']:[]),...(conflict?['conflict']:[])]);
    if(issue)quality(plot.id,ventureId,'inventory',issue);
  }
  for(const p of valid.values()){
    const v=scope(p.ventureId),base={reference:p.id,customer:text(p.customer?.name),venture:text(p.venture?.name,p.ventureId),plot:plotNumber(p.plot)};
    const currency=(p as Purchase&{currency?:string}).currency;
    const sale=s.moneyUnit==='paise'&&(!currency||currency==='INR')&&amount(p.price?.total)!==null&&p.price.total>0?p.price.total:null;
    let f:ReturnType<typeof collectionProjection>|null=null;
    try{if(sale!==null)f=collectionProjection(s,p.id,at,'coverage');}catch{/* Never invent an aggregate on invalid evidence. */}
    const financial=f?.financial??null;
    const schedule=p.price?.balance===0?'No instalments required':p.schedule?.selection.kind==='selected'?'Configured':'Payment schedule not configured';
    const issue=!financial?'Financial evidence unavailable':financial.currentlyDue===null?'Due timing unavailable — payment schedule not configured':'';
    const predicates=['confirmed',...(financial?['financial-covered']:['financial-issue']),...(financial?.outstanding===0?['settled']:[]),...(financial&&financial.outstanding>0?['outstanding']:[])];
    add('purchases',p.id,v,{...base,sale,collected:financial?.amountPaid??null,outstanding:financial?.outstanding??null,due:financial?.currentlyDue??null,overdue:f?.overdue??null,today:f?.dueToday??null,schedule,status:!financial?'Needs review':financial.outstanding===0?'Settled (demo)':'Outstanding',issue},predicates);
    if(issue)quality(p.id,v,'purchases',issue);if(sale===null)quality(p.id,v,'purchases','Accepted sale evidence unavailable');
    add('bookings',p.id,v,{...base,at:p.createdAt??null,sale,issue:sale===null?'Accepted sale evidence unavailable':''},[],{eventAt:p.createdAt??null});
    if(financial){
      const events=[{id:p.paymentId,amount:p.price.booking,at:p.createdAt,kind:'Booking payment'},...(f?.payments??[]).map(x=>({...x,kind:'Instalment'}))];
      for(const payment of events)add('collections',payment.id,v,{reference:payment.id,booking:p.id,venture:base.venture,plot:base.plot,kind:payment.kind,at:payment.at??null,amount:payment.amount,issue:''},[],{eventAt:payment.at??null});
    }
    let docLabel='Checklist not assigned',docCount='Not assigned',docIssue='';
    try{const cases=s.documents.cases.filter(c=>c.bookingId===p.id);if(cases.length>1)throw Error();if(cases[0]){const d=readiness(s,documentCase(s,cases[0].id));docLabel=d.label;docCount=d.required===null?'Not assigned':`${d.accepted}/${d.required} accepted`;}}
    catch{docLabel='Data unavailable';docCount='Unavailable';docIssue='Required-document evidence needs review';}
    let reg:ReturnType<typeof narrowRegistration>|null=null;
    let ready=docLabel==='Ready for demo'&&financial?.outstanding===0;
    let regIssue='';try{reg=narrowRegistration(s,p.id,ready,at);}catch{regIssue='Historical completion evidence needs review';}
    const ds=registrationState(s),rr=ds.registrations.find(r=>r.bookingId===p.id),hr=ds.completions.handovers.find(h=>h.bookingId===p.id),ack=ds.completions.acknowledgements.find(a=>a.bookingId===p.id);
    const progressIssue=[docIssue,regIssue,!financial?'Financial evidence unavailable':''].filter(Boolean).join('; ');
    if(progressIssue)ready=false;
    const registered=reg?.status==='Registration recorded (Demo)',handed=reg?.handover==='Handover recorded (Demo)',acknowledged=reg?.acknowledgement==='Acknowledged by customer';
    add('progress',p.id,v,{...base,documents:docCount,readiness:progressIssue?'Data unavailable - needs review':ready?'Ready for demo registration':'Pending items',registration:reg?.status??'Needs review',registeredAt:registered?rr?.recordedAt??null:null,handover:reg?.handover??'Needs review',handedAt:handed?hr?.recordedAt??null:null,acknowledgement:reg?.acknowledgement??'Needs review',ackAt:acknowledged?ack?.at??null:null,status:reg?.followUp?'Current follow-up needed':ready?'Ready':'Pending',issue:progressIssue},[...(ready?['ready']:[]),...(registered?['registered']:[]),...(handed?['handed-over']:[]),...(acknowledged?['acknowledged']:[]),...(reg?.followUp?['follow-up']:[])]);
    if(progressIssue)quality(p.id,v,'progress',progressIssue);
    try{const banks=validatedPurchaseBankStatuses(s,p);if(banks.issue)quality(p.id,v,'banks','Linked bank evidence unavailable');for(const b of banks.referrals){
      const source=bankState(s).referrals.find(r=>r.id===b.referralId)!;
      const collision=relatedReferrals(s,source.origin,source.bankId,source.id).length>0;
      if(!reports.banks.some(r=>r.key===b.referralId))add('banks',b.referralId,v,{reference:b.reference,bank:b.bank.name,booking:p.id,venture:base.venture,plot:base.plot,status:b.stage,updated:b.lastKnownUpdate?.at??null,availability:b.availability,issue:collision?'Related referral conflict':''},collision?['conflict']:[]);
    }}catch{quality(p.id,v,'banks','Linked bank relationship unavailable');}
    const offer=p.offer;
    const known=offer&&typeof offer.id==='string'&&Number.isSafeInteger(offer.discountBasisPoints)&&offer.discountBasisPoints>=0&&offer.discountBasisPoints<=10000&&offer.appliesTo==='base';
    const noOffer=known&&offer.id===NO_OFFER.id&&offer.discountBasisPoints===0;
    add('marketing','offer:'+p.id,v,{kind:'Accepted booking offer',source:!known?'Unknown historical offer evidence':noOffer?'No offer':text(offer.title,offer.id)+(offer.campaignRevision?` · revision ${offer.campaignRevision}`:''),venture:base.venture,reference:p.id,status:!known?'Unknown':noOffer?'No offer':'Accepted',count:1,linked:null,issue:known?'':'Historical offer evidence unavailable'},[],{groupId:known?offer.campaignId??offer.id:'unknown-offer'});
  }
  for(const e of s.sales.enquiries){
    if(reports.enquiries.some(r=>r.key===e.id))continue;
    const v=scope(e.ventureId);let issue='',linked:string|null=null;
    const website=validWebsiteRequest(e)||!!(validSavedBookingRequest(e.bookingRequest)&&(e.bookingRequest.identity==='guest'?e.customerId===null:!!e.customerId)&&s.catalog.plots.some(p=>p.id===e.plotId&&p.ventureId===e.ventureId));
    try{if(s.sales.enquiries.filter(x=>x.id===e.id).length!==1||(e.customerId===null?!website:!s.profiles.some(p=>p.id===e.customerId))||(e.ventureId===null?!website:!v)||!['New','In progress','Closed','Converted'].includes(e.progress))throw Error();if(!website)sourceOwner(s,{kind:'enquiry',id:e.id});
      if(e.linkedPurchaseId){if(!valid.has(e.linkedPurchaseId)||s.sales.enquiries.filter(x=>x.linkedPurchaseId===e.linkedPurchaseId).length!==1||e.progress!=='Converted')throw Error();linked=e.linkedPurchaseId;}
      else if(s.purchases.some(p=>p.enquiryId===e.id))throw Error();
    }catch{issue='Enquiry source or conversion link needs review';}
    const source=e.source?.campaign?`${text(e.source.channel,'Unattributed')} · ${text(e.source.campaign.title,'Captured campaign')} · revision ${e.source.campaign.revision}`:text(e.source?.channel,'Unattributed')+' · Unattributed';
    const rowScope=(website||s.profiles.some(p=>p.id===e.customerId))&&s.sales.enquiries.filter(x=>x.id===e.id).length===1?v:null;
    const category=e.bookingRequest?'Booking':e.siteVisitRequest?'Site Visit':'Enquiry';
    const categoryPredicate=e.bookingRequest?'booking-request':e.siteVisitRequest?'site-request':'enquiry';
    const base={reference:e.reference,venture:text(e.context?.venture,e.ventureId??undefined),plot:e.context?.plot??'No plot selected',category};
    add('enquiries',e.id,rowScope,{...base,customer:text(e.contact?.name),status:issue?'Needs review':e.progress,source,booking:linked,created:e.createdAt??null,linked:e.linkedAt??null,issue},[categoryPredicate,...(linked&&!issue?['converted']:[]),...(!issue&&['New','In progress'].includes(e.progress)?['open']:[]),...(!issue&&e.progress==='Closed'?['closed']:[])]);
    add('requestActivity','received:'+e.id,rowScope,{...base,status:'Received',at:e.createdAt??null,issue},['received',categoryPredicate],{eventAt:e.createdAt??null});
    const closures=e.events.filter(event=>event.kind==='closed');
    for(const event of closures.filter((event,index,all)=>all.findIndex(x=>x.id===event.id)===index))add('requestActivity','closed:'+e.id+':'+event.id,rowScope,{...base,status:'Closed',at:event.at,issue},['closed',categoryPredicate],{eventAt:event.at});
    if(e.progress==='Closed'&&!closures.length)add('requestActivity','closed:'+e.id+':unknown',rowScope,{...base,status:'Closed',at:null,issue:'Closure date unavailable'},['closed',categoryPredicate],{eventAt:null});
    if(issue)quality(e.id,rowScope,'enquiries',issue);
    add('marketing','acquisition:'+e.id,rowScope,{kind:'Enquiry acquisition',source,venture:text(e.context?.venture,e.ventureId??undefined),reference:e.reference,status:issue?'Needs review':e.progress,count:1,linked:linked&&!issue?1:0,issue},[],{groupId:e.source?.campaign?.id??'unattributed:'+text(e.source?.channel,'unknown')});
  }
  for(const r of bankState(s).referrals){if(reports.banks.some(row=>row.key===r.id))continue;try{const owner=sourceOwner(s,r.origin),p=linkedPurchase(s,r);if(owner.customerId!==r.customerId||owner.ventureId!==r.ventureId||owner.plotId!==r.plotId||!s.profiles.some(x=>x.id===owner.customerId)||!scope(owner.ventureId)||bankState(s).referrals.filter(x=>x.id===r.id).length!==1||p&&!valid.has(p.id))throw Error();if(p)quality(r.id,scope(p.ventureId),'banks','Linked referral evidence unavailable');}catch{quality(r.id,null,'banks','Invalid bank source or purchase link');}}
  for(const r of supportState(s).requests){if(reports.support.some(row=>row.key===r.id))continue;const p=valid.get(r.bookingId);let issue='';try{
    if(!p||r.customerId!==p.profileId||r.ventureId!==p.ventureId||r.plotId!==p.plot.id||supportState(s).requests.filter(x=>x.id===r.id).length!==1)throw Error();validateSupportRequest(s,r);
    if(r.relatedClosedRequestId){const parent=supportState(s).requests.find(x=>x.id===r.relatedClosedRequestId);if(!parent||parent.bookingId!==p.id||parent.customerId!==p.profileId||parent.status!=='Closed')throw Error();validateSupportRequest(s,parent);}
  }catch{issue='Support identity or lifecycle evidence needs review';}
    const v=p&&p.profileId===r.customerId&&supportState(s).requests.filter(x=>x.id===r.id).length===1?scope(p.ventureId):null;
    add('support',r.id,v,{reference:r.reference,booking:r.bookingId,customer:text(r.context?.customerName),venture:text(r.context?.ventureName),plot:text(r.context?.plot),category:text(r.category?.name,'Unknown historical category'),status:issue?'Needs review':r.status,created:r.createdAt??null,updated:r.lastPublicAt??null,issue},issue?[]:['New','In progress','Awaiting customer'].includes(r.status)?['open','not-closed']:r.status==='Resolved'?['awaiting-decision','not-closed']:['closed'],{groupId:r.category?.id});if(issue)quality(r.id,v,'support',issue);
  }
  for(const c of campaignsIn(s.catalog)){if(reports.marketing.some(r=>r.key==='campaign:'+c.id))continue;const duplicate=campaignsIn(s.catalog).filter(x=>x.id===c.id).length!==1;add('marketing','campaign:'+c.id,duplicate?null:c.ventureId?scope(c.ventureId):null,{kind:'Current campaign configuration',source:duplicate?'Campaign identity needs review':c.title,venture:duplicate?'Unscoped':snap.ventures.find(v=>v.id===c.ventureId)?.name??'Not configured',reference:null,status:duplicate?'Needs review':c.status,count:1,linked:null,issue:duplicate?'Duplicate campaign identity':''},[],{groupId:c.id});if(duplicate)quality(c.id,null,'marketing','Duplicate campaign identity');}
  for(const key of ['bookings','collections','requestActivity'] as const)for(const r of reports[key]){const instant=eventInstant(r.eventAt);if(instant===null||instant>Date.parse(at)){r.issue=instant===null?'Activity timestamp unavailable':'Unsupported future event time';r.cells.issue=[r.cells.issue,r.issue].filter(Boolean).join('; ');quality(r.key,r.ventureId,key,r.issue);}}
  for(const visit of s.sales.visits){
    if(reports.visits.some(r=>r.key===visit.id))continue;
    const e=s.sales.enquiries.find(e=>e.id===visit.enquiryId),parent=reports.enquiries.find(r=>r.key===visit.enquiryId);
    const identity=s.sales.visits.filter(v=>v.id===visit.id).length===1&&!!e&&!!parent&&!parent.issue&&!!e.customerId&&visit.customerId===e.customerId&&visit.ventureId===e.ventureId&&visit.plotId===e.plotId;
    const v=identity?scope(visit.ventureId):null;
    const planned=Array.isArray(visit.history)?visit.history.filter(h=>h.action==='Planned'):[];
    const created=planned.length===1?planned[0].at:null,instant=eventInstant(created);
    const supported=['Planned','Completed','Cancelled'].includes(visit.status);
    const latest=Array.isArray(visit.history)?visit.history.at(-1):null;
    const lifecycle=latest&&eventInstant(latest.at)!==null&&Date.parse(latest.at)<=Date.parse(at)&&(visit.status==='Planned'?['Planned','Rescheduled'].includes(latest.action):visit.status==='Completed'?latest.action==='Completed':['Cancelled','Cancelled on closure'].includes(latest.action));
    const issue=!identity?'Invalid visit identity or enquiry link':!supported||!lifecycle?'Visit lifecycle needs review':instant===null?'Original planning timestamp unavailable':instant>Date.parse(at)?'Unsupported future planning event':eventInstant(visit.scheduledAt)===null?'Scheduled time unavailable':visit.status==='Completed'&&Date.parse(visit.scheduledAt)>Date.parse(at)?'Unsupported future visit completion':'';
    add('visits',visit.id,v,{reference:visit.id,enquiry:identity?e!.reference:null,venture:v?(snap.ventures.find(x=>x.id===v)?.name??'Unscoped'):'Unscoped',plot:identity?e!.context.plot??'No plot selected':null,status:issue?'Needs review':visit.status,scheduled:visit.scheduledAt,created,issue});
    if(issue)quality(visit.id,v,'visits',issue);
  }
  for(const d of REPORTS)reports[d.key].sort((a,b)=>a.key.localeCompare(b.key,'en'));
  return deepFreeze(snap);
}
