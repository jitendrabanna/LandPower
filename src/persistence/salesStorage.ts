import {CONTACT_FIELDS,CLOSURE_OUTCOMES} from '../domain/salesWorkspace.ts';
import {REQUEST_MESSAGE_TEMPLATES} from '../domain/requestWorkspace.ts';
import {validSavedBookingRequest} from '../domain/bookingRequest.ts';
import { validWebsiteRequest } from '../domain/siteVisitRequest.ts';
import { historicalStaff } from '../domain/staffAccess.ts';
import { recordedStaffId } from '../domain/staffAccess.ts';
import { newSales } from '../domain/sales.ts';
import { validRequestId } from '../domain/attempts.ts';
import { validBusinessDate } from '../domain/salesTime.ts';
import { validateCustomer } from '../domain/validation.ts';
import { priceFor } from '../domain/pricing.ts';
import { readOffer, readPlot } from './catalogStorage.ts';
import { readSelection } from './financeStorage.ts';
import type { DemoState } from '../domain/types.ts';
import type { SalesState } from '../domain/salesTypes.ts';

/** Additive D03 migration. Unsupported records throw before any storage write. */
export function readSales(value:unknown,state:Omit<DemoState,'sales'|'documents'>):SalesState {
  const invalid=():never=>{throw new Error('Saved sales data could not be read. Original data is retained. Restore a supported copy or explicitly Reset Demo.');};
  if(value===undefined){
    if(state.purchases.some(p=>p.enquiryId||p.quotationId)||state.workspace.history.some(h=>h.entity==='enquiry'))invalid();
    return newSales();
  }
  const s=value as SalesState;
  const str=(v:unknown,max=2000):v is string=>typeof v==='string'&&v.length<=max;
  const integer=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
  const time=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v));
  const unique=(records:{id:string}[])=>new Set(records.map(r=>r.id)).size===records.length&&records.every(r=>str(r.id,150));
  try {
    if(!s||s.version!==1||!historicalStaff(s.staff)||!integer(s.sequence)||!integer(s.quoteSequence)||!['success','failure'].includes(s.nextAction)||![s.enquiries,s.visits,s.quotations,s.operations].every(Array.isArray)||!unique(s.enquiries)||!unique(s.visits)||!unique(s.quotations))invalid();
    const usedBookings=new Set<string>();
    const staff=(v:{id:string;name:string;username?:string})=>(v.username===undefined||str(v.username,254))&&str(v.id,100)&&!!v.id&&str(v.name,254)&&!!v.name.trim();
    for(const e of s.enquiries){
      if(e.salesAssignments!==undefined){
        const events=e.salesAssignments;
        if(!Array.isArray(events)||!unique(events))invalid();
        for(const [i,a] of events.entries()){
          if(!a.id||a.enquiryId!==e.id||!time(a.at)||!staff(a.actor)||!staff(a.owner)
            ||(i===0?a.previous!==null:!a.previous||!staff(a.previous)||a.previous.id!==events[i-1].owner.id)
            ||a.owner.id===a.previous?.id||(a.kind==='assign-self'?i!==0||a.actor.id!==a.owner.id:a.kind!=='reassign'))invalid();
        }
      }
      if(e.salesContactChanges!==undefined){
        const changes=e.salesContactChanges;
        if(!Array.isArray(changes)||!unique(changes))invalid();
        for(const c of changes)if(!c.id||c.enquiryId!==e.id||!staff(c.actor)||!time(c.at)
          ||!Array.isArray(c.fields)||!c.fields.length||c.fields.some(k=>!CONTACT_FIELDS.includes(k))
          ||Object.keys(c).some(k=>!['id','enquiryId','actor','at','fields'].includes(k)))invalid();
      }
      if(e.salesResolution&&(e.progress!=='Closed'||Object.keys(e.salesResolution).some(k=>!['outcome','at','actorId','canonicalReference'].includes(k))||!Object.hasOwn(CLOSURE_OUTCOMES,e.salesResolution.outcome)||!time(e.salesResolution.at)||!str(e.salesResolution.actorId,100)||(e.salesResolution.canonicalReference!==null&&!/^ENQ-[0-9]{4,}$/.test(e.salesResolution.canonicalReference))))invalid();
      if(e.bookingConfirmed!==undefined&&(e.bookingConfirmed!==true||!e.bookingRequest||!state.catalog.plots.some(p=>p.id===e.plotId&&p.ventureId===e.ventureId&&p.initialStatus==='Booked')))invalid();
      if(e.bookingRequest&&!validSavedBookingRequest(e.bookingRequest))invalid();
      // The original customer profile still requires email. An enquiry snapshot
      // may explicitly remove it without changing that profile.
      const contactErrors=validateCustomer(e.contact);
      if(e.contact.email===''&&e.salesContactChanges?.some(c=>c.fields.includes('email')))delete contactErrors.email;
      if((e.customerId===null?!(e.bookingRequest?.identity==='guest'&&validSavedBookingRequest(e.bookingRequest)||validWebsiteRequest(e)):!state.profiles.some(p=>p.id===e.customerId))||(e.ventureId===null?!validWebsiteRequest(e):!state.catalog.ventures.some(v=>v.id===e.ventureId))||(e.plotId!==null&&!state.catalog.plots.some(p=>p.id===e.plotId&&p.ventureId===e.ventureId))||!integer(e.revision)||e.reference!==e.id||!/^ENQ-[0-9]{4,}$/.test(e.id)||Number(e.id.slice(4))>s.sequence||!time(e.createdAt)||!['New','In progress','Closed','Converted'].includes(e.progress)||!str(e.context.venture)||!str(e.context.location)||(e.context.plot!==null&&!str(e.context.plot))||!str(e.contact.name,80)||!str(e.contact.email,120)||!str(e.contact.mobile,25)||(e.bookingRequest?!validSavedBookingRequest(e.bookingRequest):e.siteVisitRequest||e.publicEnquiry?!validWebsiteRequest(e):Object.keys(contactErrors).length)||!str(e.nextAction,200)||!str(e.followUpDate,10)||(e.followUpDate&&!validBusinessDate(e.followUpDate)))invalid();
      if(!['Customer website','Sales entry','Website Site Visit','Website enquiry','Website chatbot'].includes(e.source.channel)||(e.source.channel==='Website Site Visit'&&!e.siteVisitRequest)||(['Website enquiry','Website chatbot'].includes(e.source.channel)&&!e.publicEnquiry)||(e.source.campaign!==null&&(!str(e.source.campaign.id)||!integer(e.source.campaign.revision)||!str(e.source.campaign.title))))invalid();
      if(![e.messages,e.events,e.notes,e.privateHistory].every(Array.isArray)||!unique(e.messages)||!unique(e.events)||!unique(e.notes)||!unique(e.privateHistory)||!e.messages.length)invalid();
      for(const m of [...e.messages,...e.notes])if(!str(m.text,1000)||!m.text.trim()||!time(m.at))invalid();
      for(const m of e.messages){const meta=m.requestMeta;if(meta&&(Object.keys(meta).some(k=>!['authorId','author','language','templateId','source'].includes(k))||!str(meta.authorId,100)||!meta.authorId||!['customer','sales','sales-recorded'].includes(meta.author)||!['en','te','hi','or'].includes(meta.language)||!['Website','Telephone','In person','External correspondence'].includes(meta.source)||(meta.templateId!==undefined&&(!Object.hasOwn(REQUEST_MESSAGE_TEMPLATES,meta.templateId)||REQUEST_MESSAGE_TEMPLATES[meta.templateId].role!==meta.author||meta.source!=='Website'))||(meta.author==='sales-recorded'&&meta.source==='Website')))invalid();}
      const kinds=['received','message','progress','closed','reopened','visit-planned','visit-rescheduled','visit-completed','visit-cancelled','quotation-shared','converted'];
      for(const v of e.events)if(!kinds.includes(v.kind)||!time(v.at)||Object.keys(v).some(k=>!['id','at','kind'].includes(k)))invalid();
      for(const h of e.privateHistory)if(!time(h.at)||![h.action,h.reason,h.previousAction,h.previousDate].every(v=>str(v)))invalid();
      if(e.progress==='Closed'||e.progress==='Converted'){if(e.nextAction||e.followUpDate)invalid();}
      if(e.progress==='Converted'){
        const p=state.purchases.find(p=>p.id===e.linkedPurchaseId);
        if(!p||usedBookings.has(p.id)||p.enquiryId!==e.id||p.profileId!==e.customerId||p.ventureId!==e.ventureId||(e.plotId&&e.plotId!==p.plot.id)||!time(e.linkedAt)||!state.attempts.some(a=>a.outcome==='success'&&a.purchaseId===p.id)||e.events.filter(v=>v.kind==='converted').length!==1)invalid();
        usedBookings.add(p!.id);
      } else if(e.linkedPurchaseId!==null||e.linkedAt!==null||e.linkedQuotationId!==null)invalid();
    }
    for(const v of s.visits){
      const e=s.enquiries.find(e=>e.id===v.enquiryId);
      if(!e||e.customerId!==v.customerId||e.ventureId!==v.ventureId||e.plotId!==v.plotId||!integer(v.revision)||!time(v.scheduledAt)||!str(v.location,200)||!str(v.instructions,500)||!['Planned','Completed','Cancelled'].includes(v.status)||!Array.isArray(v.history)||!v.history.length)invalid();
      for(const h of v.history)if(!time(h.at)||!time(h.scheduledAt)||![h.action,h.location,h.instructions,h.reason].every(v=>str(v)))invalid();
    }
    for(const q of s.quotations){
      const e=s.enquiries.find(e=>e.id===q.enquiryId);
      if(!e||e.customerId!==q.customerId||e.ventureId!==q.ventureId||(e.plotId!==null&&e.plotId!==q.plotId)||!state.catalog.plots.some(p=>p.id===q.plotId&&p.ventureId===q.ventureId)||!integer(q.revision)||!integer(q.documentRevision)||q.documentRevision<1||q.reference!==q.id||!/^QUO-[0-9]{4,}$/.test(q.id)||Number(q.id.slice(4))>s.quoteSequence||!time(q.createdAt)||!time(q.refreshedAt)||!['Draft','Shared','Superseded'].includes(q.status))invalid();
      const snap=q.snapshot,plot=readPlot(snap.plot),offer=readOffer(snap.offer),price=priceFor(plot,offer);
      if(plot.id!==q.plotId||plot.ventureId!==q.ventureId||plot.initialStatus!=='Available'||JSON.stringify(snap.price)!==JSON.stringify(price)||!str(snap.quoteKey,100000)||!str(snap.terms)||!str(snap.venture.name)||!str(snap.venture.location)||!str(snap.venture.description)||Object.keys(validateCustomer(snap.contact)).length)invalid();
      if(snap.paymentPlan!==undefined)readSelection(snap.paymentPlan,price);
      if(q.status==='Draft'){if(q.publishedTo!==null||q.publishedAt!==null||q.supersededBy!==null)invalid();}
      else if(q.publishedTo!==q.customerId||!time(q.publishedAt))invalid();
      if(q.status==='Shared'&&q.supersededBy!==null)invalid();
      if(q.status==='Superseded'&&!s.quotations.some(other=>other.id===q.supersededBy&&other.enquiryId===q.enquiryId&&other.publishedTo===q.customerId&&!!other.publishedAt&&other.documentRevision>q.documentRevision))invalid();
    }
    for(const e of s.enquiries){
      if(s.visits.filter(v=>v.enquiryId===e.id&&v.status==='Planned').length>1||s.quotations.filter(q=>q.enquiryId===e.id&&q.status==='Draft').length>1||s.quotations.filter(q=>q.enquiryId===e.id&&q.status==='Shared').length>1||(e.progress==='Closed'&&s.visits.some(v=>v.enquiryId===e.id&&v.status==='Planned')))invalid();
      const qs=s.quotations.filter(q=>q.enquiryId===e.id);if(new Set(qs.map(q=>q.documentRevision)).size!==qs.length)invalid();
      if(e.linkedQuotationId&&!qs.some(q=>q.id===e.linkedQuotationId&&q.publishedTo===e.customerId&&q.plotId===state.purchases.find(p=>p.id===e.linkedPurchaseId)?.plot.id))invalid();
    }
    for(const p of state.purchases)if((p.quotationId&&!p.enquiryId)||(p.enquiryId&&!s.enquiries.some(e=>e.id===p.enquiryId&&e.linkedPurchaseId===p.id&&e.linkedQuotationId===(p.quotationId??null))))invalid();
    if(new Set(s.operations.map(o=>o.requestId)).size!==s.operations.length)invalid();
    for(const o of s.operations)if(!validRequestId(o.requestId)||!str(o.fingerprint,100000)||!(recordedStaffId(o.actorId)||state.profiles.some(p=>p.id===o.actorId))||!s.enquiries.some(e=>e.id===o.value.enquiryId)||(o.value.visitId&&!s.visits.some(v=>v.id===o.value.visitId&&v.enquiryId===o.value.enquiryId))||(o.value.quotationId&&!s.quotations.some(q=>q.id===o.value.quotationId&&q.enquiryId===o.value.enquiryId)))invalid();
    for(const h of state.workspace.history.filter(h=>h.entity==='enquiry'))if(!s.operations.some(o=>o.requestId===h.requestId&&o.value.enquiryId===h.entityId&&o.actorId===h.staff.id))invalid();
    return structuredClone(s);
  }catch{ return invalid(); }
}
