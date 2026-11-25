import assert from 'node:assert/strict';
import { newState, confirmBooking } from '../src/domain/booking.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { reviewedPlan } from './planFixture.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import { applyDocument } from '../src/domain/documents.ts';
import { proposeDemoRegistration } from '../src/domain/registrationCompletion.ts';
import { reviewRegistrationEvidence } from '../src/domain/registrationEvidence.ts';
import type { DemoState } from '../src/domain/types.ts';
import type { HandoverSummaryScope } from '../src/domain/handoverSummaryTypes.ts';

const NOW = '2026-11-24T10:00:00.000Z';
export function handoverFixture(plotId = 'B-01', base?: DemoState, funding: 'self' | 'bank' = 'self') {
  let s = base ? setDemoMode(structuredClone(base), 'customer') : newState(); s.catalog.marketing!.campaigns.forEach(c => { c.status = 'Paused'; });
  const plot = s.catalog.plots.find(p => p.id === plotId)!;
  Object.assign(plot, { area: 1, dimensions: '3 × 3', rate: 4000000, premium: 0 });
  const booking = confirmBooking(s, { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, profileId: s.profileId, customer: s.profiles.find(p => p.id === s.profileId)!, ventureId: plot.ventureId, plotId, funding, bank: 'Demo Bank A', quote: quoteFor(plot, s), paymentPlan: reviewedPlan(s, plotId, NOW) }, NOW);
  assert.ok(booking.purchase, booking.error); s = booking.state;
  for (const category of ['customer', 'address']) {
    s = setDemoMode(s, 'customer');
    let c = s.documents.cases.find(c => c.bookingId === booking.purchase!.id)!;
    const submitted = applyDocument(s, { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, actorId: s.profileId, action: 'submit', caseId: c.id, expectedRevision: c.revision, fields: { itemId: 'meadows-' + category, sampleAssetId: 'sample-' + category + '-a' } }, NOW);
    assert.ok(submitted.result.ok); s = setDemoMode(submitted.state, 'documents'); c = s.documents.cases.find(c => c.bookingId === booking.purchase!.id)!;
    const reviewed = applyDocument(s, { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, actorId: 'documentation-team', action: 'review', caseId: c.id, expectedRevision: c.revision, fields: { itemId: 'meadows-' + category, submissionId: c.currentSubmissions['meadows-' + category], decision: 'Accepted for demo', internalNote: 'PRIVATE REVIEW NOTE' } }, NOW);
    assert.ok(reviewed.result.ok); s = reviewed.state;
  }
  const bookingId = booking.purchase.id, caseId = 'COORD-' + bookingId;
  const r = proposeDemoRegistration(s, [], [], { caseId, bookingId, revision: 0, registrationRecorded: false }, { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, actorId: 'documentation-team', expectedCaseRevision: 0, evidenceFingerprint: reviewRegistrationEvidence(s, bookingId, NOW).fingerprint, appointmentChoice: null, fields: { confirmed: true } }, NOW).record;
  return { s, registrations: [r], scope: { caseId, bookingId, handedOverSummaryId: null } as HandoverSummaryScope };
}
