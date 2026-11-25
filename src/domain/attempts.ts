import type { BookingRequest, Purchase } from './types.ts';
import { samePlanTerms } from './paymentPlans.ts';

export const createRequestId = (): string => `REQ-DEMO-${globalThis.crypto.randomUUID()}`;
export const validRequestId = (id: unknown): id is string => typeof id === 'string' && /^[A-Za-z0-9-]{8,100}$/.test(id);

export function snapshotBookingRequest(r: BookingRequest): BookingRequest {
  return {
    ...(r.paymentPlan?{paymentPlan:structuredClone(r.paymentPlan)}:{}),
    ...(r.salesContext?{salesContext:structuredClone(r.salesContext)}:{}),
    ...(r.quote===undefined?{}:{quote:r.quote}), ...(r.contextEpoch===undefined?{}:{contextEpoch:r.contextEpoch}),
    requestId:r.requestId, generation:r.generation, ventureId:r.ventureId, plotId:r.plotId, profileId:r.profileId,
    customer:{name:r.customer.name.trim(), email:r.customer.email.trim(), mobile:r.customer.mobile.trim()},
    funding:r.funding, bank:r.bank,
  };
}

/** Compare semantic request fields, independent of object order and whitespace. */
export function sameBookingRequest(a: BookingRequest, b: BookingRequest): boolean {
  if(!samePlanTerms(a.paymentPlan,b.paymentPlan))return false;
  if(a.quote!==b.quote) return false;
  if(a.contextEpoch!==b.contextEpoch) return false;
  const key = (r: BookingRequest) => JSON.stringify([
    r.salesContext?.enquiryId??null,r.salesContext?.quotationId??null,
    r.requestId, r.generation, r.profileId, r.ventureId, r.plotId,
    r.customer.name.trim(), r.customer.email.trim(), r.customer.mobile.trim(),
    r.funding, r.funding === 'bank' ? r.bank : null,
  ]);
  return key(a) === key(b);
}

/** Deterministic linkage for already-saved purchases, without another payment. */
export function requestForPurchase(p: Purchase, generation: string): BookingRequest {
  return {
    ...(p.schedule?{paymentPlan:{selection:structuredClone(p.schedule.selection),businessDate:p.schedule.businessDate,timezone:p.schedule.timezone,dueDates:[...p.schedule.dueDates]}}:{}),
    ...(p.enquiryId?{salesContext:{enquiryId:p.enquiryId,...(p.quotationId?{quotationId:p.quotationId}:{})}}:{}),
    requestId:p.requestId, generation, ventureId:p.ventureId, plotId:p.plot.id,
    profileId:p.profileId, customer:structuredClone(p.customer), funding:p.funding,
    bank:p.bank ?? 'Demo Bank A',
  };
}
