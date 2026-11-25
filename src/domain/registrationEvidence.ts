import { staffIdentity } from './staffAccess.ts';
import { hasStaffMode } from './staffAccess.ts';
import { collections, collectionProjection } from './collections.ts';
import { confirmedDocumentBooking, documentCase, documentFingerprint, summarySource } from './documents.ts';
import { registrationReadiness } from './registrationReadiness.ts';
import { contentFingerprint } from '../utils/contentFingerprint.ts';
import type { DemoState } from './types.ts';

export const REGISTRATION_POLICY = 'demo-registration-readiness:v1' as const;
export const registrationFingerprint = (value: unknown) => contentFingerprint(documentFingerprint(value));
const sorted = <T extends { id: string }>(items: T[]) => [...items].sort((a, b) => a.id.localeCompare(b.id));

/** Internal evidence only. Normal projections must never return this object. */
export function registrationEvidence(s: DemoState, bookingId: string, at = new Date().toISOString()) {
  if (!hasStaffMode(s,'documents')) throw new Error('Documentation Team mode is required to review registration evidence.');
  const ready = registrationReadiness(s, bookingId, at);
  if (ready.label !== 'Ready for demo registration') throw new Error(ready.label + '. Reload latest and resolve the displayed conditions.');
  const p = confirmedDocumentBooking(s, bookingId);
  const c = documentCase(s, s.documents.cases.find(c => c.bookingId === p.id)!.id);
  const original = s.attempts.find(a => a.outcome === 'success' && a.purchaseId === p.id)!;
  const projected = collectionProjection(s, p.id, at).financial!;
  const d = collections(s), legacy = s.paymentEvidence ?? { payments: [], allocations: [] };
  const required = c.checklist!.requirements.filter(r => r.required).map(r => {
    const submission = s.documents.submissions.find(v => v.id === c.currentSubmissions[r.id])!;
    const review = s.documents.reviews.find(v => v.submissionId === submission.id)!;
    return {
      requirementId: r.id, submission: structuredClone(submission),
      review: { id: review.id, submissionId: review.submissionId, caseId: review.caseId, itemId: review.itemId, decision: review.decision, actorId: review.actorId, at: review.at },
    };
  });
  const subsequent = sorted(d.payments.filter(v => v.bookingId === p.id)).map(payment => {
    const allocation = d.allocations.find(a => a.paymentId === payment.id)!;
    const receipt = d.receipts.find(r => r.paymentId === payment.id)!;
    const attempt = d.attempts.find(a => a.intent.requestId === payment.requestId)!;
    const event = d.events.find(e => e.paymentId === payment.id)!;
    return {
      payment: structuredClone(payment), allocation: structuredClone(allocation),
      receipt: { id: receipt.id, paymentId: receipt.paymentId, requestId: receipt.requestId, bookingId: receipt.bookingId, scheduleId: receipt.scheduleId, rowId: receipt.rowId, amount: receipt.amount, currency: receipt.currency, at: receipt.at },
      outcome: { requestId: attempt.intent.requestId, status: attempt.status, at: attempt.at, paymentId: attempt.paymentId, allocationId: attempt.allocationId, receiptId: attempt.receiptId },
      event: structuredClone(event),
    };
  });
  return {
    policy: REGISTRATION_POLICY, customerId: p.profileId,
    accepted: summarySource(s, c), acceptedOffer: structuredClone(p.offer),
    checklist: { documentCaseId: c.id, assignedAt: c.assignedAt!, snapshot: structuredClone(c.checklist!) },
    required,
    financial: {
      total: projected.total, collected: projected.amountPaid, outstanding: projected.outstanding,
      bookingPayment: { id: p.paymentId, receiptId: p.receiptId, requestId: p.requestId, at: p.createdAt, amount: p.price.booking, attemptAt: original.createdAt, actorId: original.request.profileId },
      collectionRevision: d.revisions[p.id] ?? 0, subsequent,
      legacy: { payments: structuredClone(sorted(legacy.payments.filter(v => v.bookingId === p.id))), allocations: structuredClone(sorted(legacy.allocations.filter(v => v.bookingId === p.id))) },
    },
  };
}
export type RegistrationEvidence = ReturnType<typeof registrationEvidence>;

/** No private review note, optional submission pointer, global revision or live bank stage. */
export function reviewRegistrationEvidence(s: DemoState, bookingId: string, at = new Date().toISOString()) {
  const evidence = registrationEvidence(s, bookingId, at);
  return {
    fingerprint: registrationFingerprint(evidence),
    summary: {
      bookingId, customerName: evidence.accepted.customer.name, venture: evidence.accepted.ventureName,
      plot: evidence.accepted.plotNumber, area: evidence.accepted.area,
      requiredAccepted: evidence.required.length, requiredTotal: evidence.required.length,
      saleAmount: evidence.financial.total, collected: evidence.financial.collected, outstanding: evidence.financial.outstanding,
      staff: staffIdentity(s).name,
    },
  };
}
