import { newCustomerDirectory, customerIdentity } from './customerDirectory.ts';
import { newRegistration } from './registrationState.ts';
import { newSupport } from './supportState.ts';
import { newManagement } from './managementTypes.ts';
import { newWebsite } from './websiteState.ts';
import { newStaffAccess } from './staffAccess.ts';
import { newAdministration, newContactSettings } from './administration.ts';
import { newCollections } from './collections.ts';
import { newBankState } from './bankShared.ts';
import { PROFILES } from '../data/sampleData.ts';
import { seedCatalog } from '../data/seedCatalog.ts';
import { plotsFor, plotNumber } from './catalog.ts';
import { offerForPlot } from './offers.ts';
import { statusFor } from './inventory.ts';
import { priceFor } from './pricing.ts';
import { validateCustomer } from './validation.ts';
import { bookingEvents } from './activity.ts';
import { createLoanRequest } from './funding.ts';
import { sameBookingRequest, snapshotBookingRequest, validRequestId } from './attempts.ts';
import { entityRevision, newWorkspace } from './workspace.ts';
import { quoteFor } from './quote.ts';
import { bookable, convertEnquiry, newSales, validateBookingSales } from './sales.ts';
import type { BookingRequest, BookingResult, DemoState, Purchase } from './types.ts';
import { acceptSchedule, bookingPlanIssue, newFinance } from './paymentPlans.ts';
import { createDocumentCase, newDocuments } from './documents.ts';

export function newState(generation: string = globalThis.crypto.randomUUID()): DemoState {
  const catalog=seedCatalog();
  return { customerDirectory:newCustomerDirectory(), administrationSchema:1, staffAccess:newStaffAccess(), contactSettings:newContactSettings(), administration:newAdministration(), websiteContentSchema:1, websiteContent:newWebsite(), management:newManagement(), support:newSupport(), registration:newRegistration(), bankLoans:newBankState(), collections:newCollections(), documents:newDocuments(catalog.ventures), finance:newFinance(catalog.ventures), sales:newSales(), workspace:newWorkspace(), version: 1, moneyUnit: 'paise', generation, revision: 0, sequence: 0, profileId: 'aarav', nextPayment: 'success', profiles: structuredClone(PROFILES), catalog, attempts: [], purchases: [] };
}
function paymentFailure(state: DemoState, request: BookingRequest): BookingResult {
  const plot = plotsFor(request.ventureId, state.catalog).find(p => p.id === request.plotId);
  const availability = plot && statusFor(plot, state) === 'Available'
    ? `Plot ${plotNumber(plot)} remains Available.` : 'This plot is no longer available. Choose another plot.';
  return {state, error:`Demo payment failed. No booking or receipt was created by this attempt. ${availability}`, paymentFailed:true};
}
export function confirmBooking(state: DemoState, request: BookingRequest, createdAt = new Date().toISOString()): BookingResult {
  if (state.generation !== request.generation) return { state, error: 'The demo was reset. Please start a new booking.' };
  if(state.workspace.context.mode!=='customer'||request.profileId!==state.profileId) return {state,error:'Customer mode changed. Reopen Book Plot in customer mode.'};
  if (!validRequestId(request.requestId)) return {state, error:'This booking form is out of date. Reopen Book Plot to try again.'};
  const prior = state.attempts.find(a => a.request.requestId === request.requestId);
  if (prior) {
    if (!sameBookingRequest(prior.request, request)) return {state, error:'These booking details have changed. Close this panel and review the plot before trying again.'};
    if (prior.outcome === 'failure') return paymentFailure(state, request);
    const purchase = state.purchases.find(p => p.id === prior.purchaseId)!;
    return {state, purchase};
  }
  const plot = plotsFor(request.ventureId, state.catalog).find(p => p.id === request.plotId);
  if(request.contextEpoch!==undefined&&request.contextEpoch!==state.workspace.context.epoch)return {state,error:'Customer context changed. Reopen Book Plot.'};
  const venture = state.catalog.ventures.find(v => v.id === request.ventureId);
  if (!plot || !venture || !bookable(plot,state)) return { state, error: 'This plot is no longer available. Please choose another plot.' };
  const salesError=validateBookingSales(state,request);
  if(salesError)return {state,error:salesError};
  if(request.quote!==quoteFor(plot,state)) return {state,error:'This quote has changed. Review the latest details and price, then confirm again. No payment or booking was created.',quoteChanged:true};
  try {const planError=bookingPlanIssue(state,plot.ventureId,priceFor(plot,offerForPlot(plot,state.catalog,state.purchases)),request.paymentPlan,createdAt);if(planError)return {state,error:planError,quoteChanged:true};}catch{return {state,error:'Invalid schedule terms. Review the current payment plan.',quoteChanged:true};}
  if (!state.profiles.some(p => p.id === request.profileId) || Object.keys(validateCustomer(request.customer)).length || !['self', 'bank'].includes(request.funding) || (request.funding === 'bank' && !state.catalog.banks.includes(request.bank))) return { state, error: 'Please check your customer and funding details.' };
  try {if(!customerIdentity(state,request.profileId))return {state,error:'Aadhaar No. is required. Save customer details before confirming a new booking.'};}catch{return {state,error:'Customer identity details are unavailable. Reload before booking.'};}
  const next = structuredClone(state);
  next.nextPayment = 'success';
  next.revision++;
  if (state.nextPayment === 'failure') {
    next.attempts.push({request:snapshotBookingRequest(request), createdAt, outcome:'failure'});
    return paymentFailure(next, request);
  }
  const number = String(++next.sequence).padStart(4, '0');
  const customer = { name: request.customer.name.trim(), email: request.customer.email.trim(), mobile: request.customer.mobile.trim() };
  const offer = offerForPlot(plot, state.catalog, state.purchases);
  const purchase: Purchase = {
    id: `RT-D01-${number}`, requestId:request.requestId, paymentId: `PAY-DEMO-${number}`, receiptId: `RCT-DEMO-${number}`,
    profileId: request.profileId, customer, ventureId: request.ventureId,
    venture: structuredClone(venture), plot: structuredClone(plot), price: priceFor(plot, offer), offer: structuredClone(offer),
    funding: request.funding, bank: request.funding === 'bank' ? request.bank : null, createdAt,
    loanRequest: createLoanRequest({ ...request, customer, plot }, `RT-D01-${number}`, createdAt),
    events: bookingEvents(`RT-D01-${number}`, request.funding, createdAt),
  };
  next.purchases.push(purchase);
  purchase.schedule=acceptSchedule(purchase,request.paymentPlan!);
  if(request.salesContext){
    const enquiry=next.sales.enquiries.find(e=>e.id===request.salesContext!.enquiryId)!;
    convertEnquiry(next,enquiry,purchase,request.requestId,createdAt,request.salesContext.quotationId);
  }
  next.catalog.plots=next.catalog.plots.map(p=>p.id===plot.id?{...p,revision:entityRevision(p)+1}:p);
  next.attempts.push({request:snapshotBookingRequest(request), createdAt, outcome:'success', purchaseId:purchase.id});
  createDocumentCase(next,purchase.id,createdAt);
  next.profiles = next.profiles.map(p => p.id === request.profileId ? { ...p, ...customer, revision:(p.revision??0)+1 } : p);
  // Saving the captured customer's purchase must not change the current selection.
  return { state: next, purchase };
}
