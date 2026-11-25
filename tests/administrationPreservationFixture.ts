import assert from 'node:assert/strict';
import { newState, confirmBooking } from '../src/domain/booking.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { setDemoMode, applyStaffSave, STAFF } from '../src/domain/workspace.ts';
import { applyMarketing } from '../src/domain/marketing.ts';
import { applySales } from '../src/domain/sales.ts';
import { applyDocument } from '../src/domain/documents.ts';
import { applyInstalment, paymentPreview, collectionProjection, rememberPayment, clearRecovery } from '../src/domain/collections.ts';
import { applyBank } from '../src/domain/bank.ts';
import { bankActor, emptyBankUpdate } from '../src/domain/bankShared.ts';
import { applyRegistration } from '../src/domain/registrationMutations.ts';
import { reviewRegistrationEvidence } from '../src/domain/registrationEvidence.ts';
import { reviewStaffHandover } from '../src/domain/handoverCompletion.ts';
import { reviewedPlan } from './planFixture.ts';
import type { DemoState } from '../src/domain/types.ts';
import type { SalesAction } from '../src/domain/salesTypes.ts';
import type { DocumentAction } from '../src/domain/documentTypes.ts';
import type { BankAction } from '../src/domain/bankTypes.ts';
import type { RegistrationCommand, RegistrationRequest } from '../src/domain/registrationState.ts';

const BOOKED = '2026-11-23T10:00:00.000Z', NOW = '2026-11-24T10:00:00.000Z';
function request(s: DemoState, command: RegistrationCommand, bookingId = s.purchases[0].id): RegistrationRequest {
  const c = s.registration?.cases.find(c => c.bookingId === bookingId);
  return { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, actorId: s.workspace.context.mode === 'documents' ? 'documentation-team' : s.profileId, bookingId, caseId: c?.id ?? null, expectedCaseRevision: c?.revision ?? null, command };
}
function act(s: DemoState, command: RegistrationCommand): DemoState {
  const out = applyRegistration(s, request(s, command), NOW);
  assert.ok(out.result.ok, JSON.stringify(out.result)); return out.state;
}
function summary(s: DemoState, action: 'generate'|'share'|'replace'|'discard', fields = {}): DemoState {
  const f = s.registration!.summaries.families[0], v = s.registration!.summaries.versions.find(v => v.id === f?.currentDraftId);
  return act(s, { kind: 'summary', input: { action, expectedFamilyRevision: f?.revision ?? null, ...(v && !['generate','replace'].includes(action) ? { versionId: v.id, expectedVersionRevision: v.revision } : {}), fields } });
}
function completed(s: DemoState): DemoState {
  s = setDemoMode(s, 'documents');
  s = act(s, { kind: 'appointment', input: { action: 'schedule', fields: { dateTime: '2026-11-25T10:00', venue: 'Fictional review venue', instructions: 'Public demo instruction', privateNote: 'PRIVATE D09 NOTE' } } });
  const c = s.registration!.cases[0], a = s.registration!.appointments[0];
  s = act(s, { kind: 'registration', input: { expectedCaseRevision: c.revision, evidenceFingerprint: reviewRegistrationEvidence(s, c.bookingId, NOW).fingerprint, appointmentChoice: { kind: 'cancel', appointmentId: a.id, expectedRevision: a.revision, reason: 'Unused demonstration slot' }, fields: { confirmed: true } } });
  s = summary(s, 'generate'); s = summary(s, 'share');
  s = summary(s, 'replace'); s = summary(s, 'share');
  s = summary(s, 'replace'); s = summary(s, 'discard', { confirmed: true });
  const d = s.registration!, current = d.cases[0], terms = reviewStaffHandover(s, d.registrations, d.summaries, d.completions, { caseId: current.id, bookingId: current.bookingId, revision: current.revision }, NOW).terms;
  s = act(s, { kind: 'handover', input: { action: 'record-handover', ...terms, fields: { confirmed: true } } });
  s = setDemoMode(s, 'customer'); const h = s.registration!.completions.handovers[0];
  return act(s, { kind: 'acknowledge', input: { action: 'acknowledge-handover', caseId: h.caseId, bookingId: h.bookingId, handoverId: h.id, handoverFingerprint: h.integrity, summaryId: h.summary.id, summaryFingerprint: h.summary.contentFingerprint, fields: { confirmed: true } } });
}

/** Representative saved D08 state, built with real domain commits in an isolated test dataset. */
function priorModules(): DemoState {
  let s = newState();
  const sales = (action: SalesAction, fields = {}, quotation = false) => {
    const e = s.sales.enquiries[0], q = s.sales.quotations.at(-1);
    const out = applySales(s, { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, actorId: s.workspace.context.mode === 'sales' ? 'sales-team' : s.profileId, action, fields, ...(e ? { enquiryId: e.id, expectedRevision: e.revision } : {}), ...(quotation && q ? { childId: q.id, expectedChildRevision: q.revision } : {}) }, BOOKED);
    assert.ok(out.result.ok, JSON.stringify(out.result)); s = out.state;
  };
  sales('create', { customerId: s.profileId, ventureId: 'grove', plotId: 'RO-012', contact: { name: 'Aarav Demo', email: 'aarav@example.test', mobile: '+91 00000 00001' }, message: 'Saved customer request' });
  s = setDemoMode(s, 'sales');
  sales('follow-up', { note: 'PRIVATE SALES NOTE', nextAction: 'Review demonstration', followUpDate: '2026-11-25' });
  sales('visit-plan', { scheduledAt: '2026-11-25T10:00:00.000Z', location: 'Fictional entrance', instructions: 'Saved public instructions' });
  sales('quote-generate'); sales('quote-share', {}, true);
  s = setDemoMode(s, 'customer'); const plot = s.catalog.plots.find(p => p.id === 'RO-012')!;
  const booking = confirmBooking(s, { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, profileId: s.profileId, customer: s.profiles[0], ventureId: plot.ventureId, plotId: plot.id, funding: 'bank', bank: 'Demo Bank A', quote: quoteFor(plot, s), paymentPlan: reviewedPlan(s, plot.id, BOOKED), salesContext: { enquiryId: s.sales.enquiries[0].id, quotationId: s.sales.quotations[0].id } }, BOOKED);
  assert.ok(booking.purchase, booking.error); s = booking.state;
  const document = (action: DocumentAction, fields: Record<string, unknown> = {}) => {
    const c = s.documents.cases[0], q = s.documents.summaries.find(q => q.id === fields.summaryId);
    const out = applyDocument(s, { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, actorId: s.workspace.context.mode === 'documents' ? 'documentation-team' : s.profileId, caseId: c.id, expectedRevision: c.revision, ...(q ? { expectedVersionRevision: q.revision } : {}), action, fields }, NOW);
    assert.ok(out.result.ok, JSON.stringify(out.result)); s = out.state;
  };
  for (const category of ['customer', 'address']) {
    s = setDemoMode(s, 'customer'); document('submit', { itemId: 'grove-' + category, sampleAssetId: 'sample-' + category + '-a' });
    s = setDemoMode(s, 'documents'); document('review', { itemId: 'grove-' + category, submissionId: s.documents.cases[0].currentSubmissions['grove-' + category], decision: 'Accepted for demo', internalNote: 'PRIVATE REVIEW NOTE' });
  }
  document('summary-generate'); document('summary-share', { summaryId: s.documents.summaries[0].id });
  s = setDemoMode(s, 'customer'); document('acknowledge', { summaryId: s.documents.summaries[0].id, confirmed: true });
  const bank = (action: BankAction, fields = {}) => {
    const r = s.bankLoans!.referrals[0];
    const out = applyBank(s, { contextEpoch: s.workspace.context.epoch, intent: { requestId: createRequestId(), generation: s.generation, actorId: bankActor(s), action, fields, ...(r ? { referralId: r.id, versionId: r.currentVersionId, expectedRevision: r.revision } : { origin: { kind: 'booking' as const, id: booking.purchase!.id } }) } }, NOW);
    assert.ok(out.result.ok, JSON.stringify(out.result)); s = out.state;
  };
  bank('create', { bankId: 'hdfc-demo', requestedAmount: 1000000, note: 'Saved bank context' }); bank('authorise-submit', { confirmed: true });
  for (const kind of ['Under review', 'Sanctioned', 'Disbursement reported'] as const) {
    s.bankLoans!.nextUpdate = { ...emptyBankUpdate(), referralId: s.bankLoans!.referrals[0].id, kind, amount: 1000000 }; bank('refresh');
  }
  // Both instalments use their saved full amount. The bank report does not settle anything.
  assert.ok(collectionProjection(s, booking.purchase.id, NOW).financial!.outstanding > 0);
  for (let i = 0; i < 2; i++) {
    const r = { contextEpoch: s.workspace.context.epoch, intent: { ...paymentPreview(s, booking.purchase.id, NOW).intent, requestId: createRequestId() } };
    const out = applyInstalment(rememberPayment(s, r, NOW), r, NOW);
    assert.ok(out.result.ok, JSON.stringify(out.result)); s = clearRecovery(out.state, r);
  }
  s = setDemoMode(s, 'staff'); const other = s.catalog.plots.find(p => p.id === 'RO-011')!;
  const inventory = applyStaffSave(s, { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, actorId: STAFF.id, entity: 'plot', entityId: other.id, expectedRevision: other.revision!, changes: { rate: 700001 } }, NOW);
  assert.ok(inventory.result.ok); s = setDemoMode(inventory.state, 'marketing'); const campaign = s.catalog.marketing!.campaigns[0];
  const marketing = applyMarketing(s, { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, actorId: 'marketing-team', campaignId: campaign.id, expectedRevision: campaign.revision, action: 'pause', changes: {} }, NOW);
  assert.ok(marketing.result.ok); return setDemoMode(marketing.state, 'documents');
}


export const completedFoundation=()=>completed(priorModules());
