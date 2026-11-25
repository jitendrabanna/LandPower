import { requestForPurchase, sameBookingRequest, validRequestId } from '../domain/attempts.ts';
import { validateCustomer } from '../domain/validation.ts';
import { readBookingPlan } from './financeStorage.ts';
import type { BookingAttempt, BookingRequest, Profile, Purchase } from '../domain/types.ts';

const INVALID = 'Saved demo booking attempts could not be read. Use Reset Demo to start again.';
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(INVALID);
  return value as Record<string, unknown>;
}
function text(value: unknown): string {
  if (typeof value !== 'string') throw new Error(INVALID);
  return value;
}

export function readAttempts(value: unknown, purchases: Purchase[], generation: string, profiles: Profile[]): BookingAttempt[] {
  // Earlier saves have no request ledger. Assign deterministic IDs once without
  // replaying any service, advancing a sequence or creating a new transaction.
  if (value === undefined) return purchases.map(p => ({request:requestForPurchase(p, generation), createdAt:p.createdAt, outcome:'success', purchaseId:p.id}));
  if (!Array.isArray(value)) throw new Error(INVALID);
  const ids = new Set<string>(); const purchaseIds = new Set<string>();
  const attempts = value.map((item): BookingAttempt => {
    const a = object(item); const r = object(a.request); const c = object(r.customer);
    const profile = profiles.find(p => p.id === r.profileId);
    if (!validRequestId(r.requestId) || ids.has(r.requestId) || r.generation !== generation || !profile || !['grove','meadows'].includes(String(r.ventureId)) || !/^(?:[AB]-\d{2,}|RO-\d{3})$/.test(text(r.plotId)) || !['self','bank'].includes(String(r.funding)) || !['Demo Bank A','Demo Bank B'].includes(String(r.bank))) throw new Error(INVALID);
    const request: BookingRequest = {
      ...(r.paymentPlan===undefined?{}:{paymentPlan:readBookingPlan(r.paymentPlan)}),
      ...(r.salesContext===undefined?{}:{salesContext:{enquiryId:text(object(r.salesContext).enquiryId),...(object(r.salesContext).quotationId===undefined?{}:{quotationId:text(object(r.salesContext).quotationId)})}}),
      ...(r.quote===undefined?{}:{quote:text(r.quote)}),
      ...(r.contextEpoch===undefined?{}:{contextEpoch:typeof r.contextEpoch==='number'&&Number.isSafeInteger(r.contextEpoch)&&r.contextEpoch>=0?r.contextEpoch:(()=>{throw new Error(INVALID);})()}),
      requestId:r.requestId, generation, ventureId:r.ventureId === 'grove' ? 'grove' : 'meadows', plotId:text(r.plotId),
      profileId:profile.id, customer:{name:text(c.name),email:text(c.email),mobile:text(c.mobile)},
      funding:r.funding === 'bank' ? 'bank' : 'self', bank:r.bank === 'Demo Bank A' ? 'Demo Bank A' : 'Demo Bank B',
    };
    if (Object.keys(validateCustomer(request.customer)).length) throw new Error(INVALID);
    const createdAt = text(a.createdAt);
    if (!Number.isFinite(Date.parse(createdAt))) throw new Error(INVALID);
    ids.add(request.requestId);
    if (a.outcome === 'failure') {
      if (a.purchaseId !== undefined || purchases.some(p => p.requestId === request.requestId)) throw new Error(INVALID);
      return {request, createdAt, outcome:'failure'};
    }
    const p = purchases.find(p => p.id === a.purchaseId);
    // The purchase aggregate predates quote/context metadata. Validate shared
    // accepted fields here; actual request retries compare metadata strictly.
    if (a.outcome !== 'success' || !p || purchaseIds.has(p.id) || p.createdAt !== createdAt || !sameBookingRequest(request, {...requestForPurchase(p, generation),salesContext:request.salesContext,quote:request.quote,contextEpoch:request.contextEpoch})) throw new Error(INVALID);
    purchaseIds.add(p.id);
    return {request, createdAt, outcome:'success', purchaseId:p.id};
  });
  if (purchaseIds.size !== purchases.length) throw new Error(INVALID);
  return attempts;
}
