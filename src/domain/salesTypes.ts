import type { Customer, Plot, Price, ProfileId, SampleOffer, VentureId } from './types.ts';
import type { PlanSelection } from './financeTypes.ts';
export type EnquiryProgress = 'New' | 'In progress' | 'Closed' | 'Converted';
export type VisitStatus = 'Planned' | 'Completed' | 'Cancelled';
export type QuotationStatus = 'Draft' | 'Shared' | 'Superseded';
export interface PublicSalesEvent { id:string; at:string; kind:'received'|'message'|'progress'|'closed'|'reopened'|'visit-planned'|'visit-rescheduled'|'visit-completed'|'visit-cancelled'|'quotation-shared'|'converted' }
export interface RequestMessage { id:string; at:string; text:string; requestMeta?:{authorId:string;author:'customer'|'sales'|'sales-recorded';language:import('./headerLocale.ts').HeaderLocale;templateId?:import('./requestWorkspace.ts').RequestTemplateId;source:'Website'|'Telephone'|'In person'|'External correspondence'} }
export interface Enquiry {
  id:string; reference:string; revision:number; customerId:ProfileId|null; ventureId:VentureId|null; plotId:string|null;
  contact:Customer; context:{venture:string;location:string;plot:string|null}; createdAt:string;
  source:{channel:'Customer website'|'Sales entry'|'Website Site Visit'|'Website enquiry'|'Website chatbot';campaign:{id:string;revision:number;title:string}|null};
  /** Private Sales history. The last entry owns the enquiry, independently of contact history. */
  salesContactChanges?:import('./salesWorkspace.ts').ContactCorrection[];
  salesAssignments?:import('./salesWorkspace.ts').SalesAssignmentEvent[];
  salesResolution?:import('./salesWorkspace.ts').SalesResolution;
  bookingConfirmed?:true;
  bookingRequest?:import('./bookingRequest.ts').SavedBookingRequest;
  siteVisitRequest?:SiteVisitRequestContext;
  publicEnquiry?:{type:'General enquiry';queue:'Unassigned Sales';sourceRoute:string}&Partial<import('./customerRequest.ts').RequestDetailsV2>;
  progress:EnquiryProgress; messages:RequestMessage[]; events:PublicSalesEvent[];
  notes:{id:string;at:string;text:string}[]; nextAction:string; followUpDate:string;
  privateHistory:{id:string;at:string;action:string;reason:string;previousAction:string;previousDate:string}[];
  linkedPurchaseId:string|null; linkedAt:string|null; linkedQuotationId:string|null;
}
export interface SiteVisitRequestContext extends Partial<importRequestDetails> {
  type:'Site Visit'; queue:'Unassigned Sales'; preferredDate:string|null; preferredTime:'Any time'|'Morning'|'Afternoon';
  country:string|null; region:string|null; locationSource:'manual'|'unavailable';
  device:'mobile'|'tablet'|'desktop'|'unknown'; browser:string|null; os:string|null; sessionReference:string|null; sourceRoute:string;
}
type importRequestDetails = import('./customerRequest.ts').VisitDetailsV2;
export interface SiteVisit {
  id:string; enquiryId:string; customerId:ProfileId; ventureId:VentureId; plotId:string|null;
  revision:number; scheduledAt:string; location:string; instructions:string; status:VisitStatus;
  history:{at:string;action:string;scheduledAt:string;location:string;instructions:string;reason:string}[];
}
export interface Quotation {
  id:string; reference:string; documentRevision:number; revision:number; enquiryId:string; customerId:ProfileId;
  ventureId:VentureId; plotId:string; createdAt:string; refreshedAt:string; status:QuotationStatus;
  publishedTo:ProfileId|null; publishedAt:string|null; supersededBy:string|null;
  snapshot:{paymentPlan?:PlanSelection;contact:Customer;venture:{name:string;location:string;description:string};plot:Plot;offer:SampleOffer;price:Price;terms:string;quoteKey:string};
}
export interface SalesOutcome { enquiryId:string; visitId?:string; quotationId?:string; duplicate?:boolean; unchanged?:boolean }
export interface SalesState {
  version:1; staff:import('./staffAccess.ts').StaffIdentity;
  sequence:number; quoteSequence:number; nextAction:'success'|'failure';
  enquiries:Enquiry[]; visits:SiteVisit[]; quotations:Quotation[];
  operations:{requestId:string;fingerprint:string;actorId:string;value:SalesOutcome}[];
}
export type SalesAction = 'create'|'message'|'follow-up'|'close'|'reopen'|'visit-plan'|'visit-reschedule'|'visit-complete'|'visit-cancel'|'quote-generate'|'quote-refresh'|'quote-share'|'link';
export interface SalesRequest {
  requestId:string; generation:string; actorId:string; contextEpoch:number; action:SalesAction;
  enquiryId?:string; expectedRevision?:number; childId?:string; expectedChildRevision?:number;
  fields:Record<string,unknown>;
}
export type SalesResult<T> = {ok:true;value:T;replayed?:boolean} | {ok:false;code:'validation'|'permission'|'stale'|'transition'|'unavailable'|'terms'|'simulated'|'storage'|'cancelled';message:string};
export interface CustomerEnquiry {
  id:string; reference:string; revision:number; customerId:ProfileId; ventureId:VentureId|null; plotId:string|null;
  contact:Customer; context:Enquiry['context']; createdAt:string; progress:EnquiryProgress;
  messages:RequestMessage[]; events:PublicSalesEvent[]; linkedPurchaseId:string|null;
  visits:Omit<SiteVisit,'history'>[]; quotations:Quotation[];
}
export interface BookingSalesContext { enquiryId:string; quotationId?:string }
