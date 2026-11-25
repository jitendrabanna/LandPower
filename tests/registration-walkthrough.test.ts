import test from 'node:test';
import assert from 'node:assert/strict';
import { newState, confirmBooking } from '../src/domain/booking.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { reviewedPlan } from './planFixture.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import { applyDocument } from '../src/domain/documents.ts';
import { applyInstalment, paymentPreview, collectionProjection, rememberPayment, clearRecovery } from '../src/domain/collections.ts';
import { applyBank } from '../src/domain/bank.ts';
import { bankActor, emptyBankUpdate } from '../src/domain/bankShared.ts';
import { DemoStore, readState } from '../src/persistence/demoStorage.ts';
import { registrationReadiness } from '../src/domain/registrationReadiness.ts';
import { registrationMutation, dismissRegistrationRecovery, readRegistrationScreen, readRegistrationReview, readHandoverReview, readHandoverAcknowledgementReview, readHandoverSummary } from '../src/services/mockRegistrationService.ts';
import type { DemoState, DemoMode } from '../src/domain/types.ts';
import type { DocumentAction } from '../src/domain/documentTypes.ts';
import type { BankAction } from '../src/domain/bankTypes.ts';
import type { RegistrationCommand, RegistrationRequest } from '../src/domain/registrationState.ts';

class Memory {
  raw: string;
  constructor(s: DemoState) { this.raw = JSON.stringify(s); }
  getItem() { return this.raw; }
  setItem(_key: string, value: string) { this.raw = value; }
}
const earlierBusiness = (s: DemoState) => structuredClone({ catalog: s.catalog, purchases: s.purchases, attempts: s.attempts, sales: s.sales, finance: s.finance, documents: s.documents, collections: s.collections, bankLoans: s.bankLoans });

test('section 15 walkthrough: pending appointment and reschedule, actual collections, frozen registration, distinct handover/acknowledgement, later follow-up and separate-case retry', async () => {
  const memory = new Memory(newState()), store = new DemoStore(memory);
  let clock = Date.parse('2026-11-25T06:00:00.000Z');
  const now = () => new Date(clock).toISOString();
  const options = () => ({ signal: new AbortController().signal, delay: async () => {}, now });
  const current = () => store.getSnapshot().data;
  const mode = (value: DemoMode) => store.update(s => setDemoMode(s, value));
  const step = () => { clock += 1000; };
  function book(plotId: string) {
    mode('customer'); const s = current(), plot = s.catalog.plots.find(p => p.id === plotId)!;
    const out = confirmBooking(s, { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, profileId: s.profileId, customer: s.profiles.find(p => p.id === s.profileId)!, ventureId: plot.ventureId, plotId, funding: 'self', bank: 'Demo Bank A', quote: quoteFor(plot, s), paymentPlan: reviewedPlan(s, plotId, now()) }, now());
    assert.ok(out.purchase, out.error); store.update(() => out.state); step(); return out.purchase.id;
  }
  function request(bookingId: string, command: RegistrationCommand): RegistrationRequest {
    const s = current(), c = s.registration!.cases.find(c => c.bookingId === bookingId);
    return { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, actorId: s.workspace.context.mode === 'documents' ? 'documentation-team' : s.profileId, bookingId, caseId: c?.id ?? null, expectedCaseRevision: c?.revision ?? null, command };
  }
  async function act(bookingId: string, command: RegistrationCommand) {
    const before = earlierBusiness(current()), r = request(bookingId, command);
    const result = await registrationMutation(store, r, options());
    assert.ok(result.ok, JSON.stringify(result)); assert.deepEqual(earlierBusiness(current()), before);
    assert.ok(dismissRegistrationRecovery(store, r).ok); step(); return result.value;
  }
  function document(bookingId: string, action: DocumentAction, fields: Record<string, unknown>) {
    const s = current(), c = s.documents.cases.find(c => c.bookingId === bookingId)!;
    const out = applyDocument(s, { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, actorId: s.workspace.context.mode === 'documents' ? 'documentation-team' : s.profileId, action, caseId: c.id, expectedRevision: c.revision, fields }, now());
    assert.ok(out.result.ok, JSON.stringify(out.result)); store.update(() => out.state); step();
  }
  function bank(bookingId: string, action: BankAction, fields = {}) {
    const s = current(), r = s.bankLoans!.referrals[0];
    const out = applyBank(s, { contextEpoch: s.workspace.context.epoch, intent: { requestId: createRequestId(), generation: s.generation, actorId: bankActor(s), action, fields, ...(r ? { referralId: r.id, versionId: r.currentVersionId, expectedRevision: r.revision } : { origin: { kind: 'booking' as const, id: bookingId } }) } }, now());
    assert.ok(out.result.ok, JSON.stringify(out.result)); store.update(() => out.state); step();
  }
  async function summary(bookingId: string, action: 'generate' | 'save' | 'share', fields = {}) {
    const d = current().registration!, family = d.summaries.families.find(f => f.bookingId === bookingId), v = d.summaries.versions.find(v => v.id === family?.currentDraftId);
    return act(bookingId, { kind: 'summary', input: { action, expectedFamilyRevision: family?.revision ?? null, ...(v && action !== 'generate' ? { versionId: v.id, expectedVersionRevision: v.revision } : {}), fields } });
  }

  // Existing seed pricing/default plan, prepared customer, ordinary successful booking.
  const bookingId = book('RO-012'); mode('documents');
  const raw = memory.raw, opened = await readRegistrationScreen(store, bookingId, options());
  assert.ok(opened.ok); assert.equal(opened.value.detail, null); assert.equal(opened.value.purchase.readiness.label, 'Pending items'); assert.equal(memory.raw, raw);
  const original = earlierBusiness(current());
  await act(bookingId, { kind: 'appointment', input: { action: 'schedule', fields: { dateTime: '2026-11-28T10:30', venue: 'Fictional review room', instructions: 'Sample coordination only', privateNote: 'PRIVATE staff preparation' } } });
  let a = current().registration!.appointments[0];
  await act(bookingId, { kind: 'appointment', input: { action: 'reschedule', appointmentId: a.id, expectedRevision: a.revision, fields: { dateTime: '2026-11-29T11:00', venue: 'Fictional revised room', instructions: 'Revised public instruction', reason: 'Fictional timing change' } } });
  a = current().registration!.appointments[0];
  assert.equal(a.history[1].before!.slot.scheduledAt, '2026-11-28T05:00:00.000Z'); assert.equal(a.slot.scheduledAt, '2026-11-29T05:30:00.000Z');
  assert.deepEqual(earlierBusiness(current()), original);
  mode('customer'); const publicAppointment = await readRegistrationScreen(store, bookingId, options()); assert.ok(publicAppointment.ok);
  assert.match(JSON.stringify(publicAppointment.value), /Fictional timing change/); assert.ok(!JSON.stringify(publicAppointment.value).includes('PRIVATE'));

  // Accept only Required samples. Optional Missing and no agreement acknowledgement are allowed.
  for (const item of current().documents.cases[0].checklist!.requirements.filter(r => r.required)) {
    mode('customer'); document(bookingId, 'submit', { itemId: item.id, sampleAssetId: `sample-${item.category}-a` });
    mode('documents'); document(bookingId, 'review', { itemId: item.id, submissionId: current().documents.cases[0].currentSubmissions[item.id], decision: 'Accepted for demo', internalNote: 'PRIVATE reviewer note' });
  }
  const pending = collectionProjection(current(), bookingId, now());
  assert.equal(pending.financial!.currentlyDue, 0); assert.ok(pending.financial!.outstanding > 0);
  assert.equal(registrationReadiness(current(), bookingId, now()).label, 'Pending items');
  mode('customer'); bank(bookingId, 'create', { bankId: 'hdfc-demo', requestedAmount: 1000000, note: 'Fictional coordination context' }); bank(bookingId, 'authorise-submit', { confirmed: true });
  for (const kind of ['Under review', 'Sanctioned', 'Disbursement reported'] as const) {
    store.update(s => ({ ...s, bankLoans: { ...s.bankLoans!, nextUpdate: { ...emptyBankUpdate(), referralId: s.bankLoans!.referrals[0].id, kind, amount: 1000000 } } })); bank(bookingId, 'refresh');
  }
  assert.equal(collectionProjection(current(), bookingId, now()).financial!.outstanding, pending.financial!.outstanding);
  while (collectionProjection(current(), bookingId, now()).financial!.nextDue) {
    const s = current(), r = { contextEpoch: s.workspace.context.epoch, intent: { ...paymentPreview(s, bookingId, now()).intent, requestId: createRequestId() } };
    const out = applyInstalment(rememberPayment(s, r, now()), r, now()); assert.ok(out.result.ok && out.result.value.status === 'Succeeded'); store.update(() => clearRecovery(out.state, r)); step();
  }
  assert.equal(current().collections!.receipts.length, 2);
  mode('documents'); assert.equal(registrationReadiness(current(), bookingId, now()).label, 'Ready for demo registration');
  const protectedAtRegistration = earlierBusiness(current()), review = await readRegistrationReview(store, bookingId, options()); assert.ok(review.ok);
  a = current().registration!.appointments[0];
  await act(bookingId, { kind: 'registration', input: { expectedCaseRevision: review.value.screen.detail!.revision, evidenceFingerprint: review.value.evidence.fingerprint, appointmentChoice: { kind: 'cancel', appointmentId: a.id, expectedRevision: a.revision, reason: 'Unused future demo appointment' }, fields: { confirmed: true } } });
  const registration = current().registration!.registrations[0]; assert.match(registration.reference, /^DEMO-REG-/); assert.equal(registration.evidence.financial.outstanding, 0); assert.equal(current().registration!.appointments[0].status, 'Cancelled');
  await summary(bookingId, 'generate'); await summary(bookingId, 'save', { publicNote: 'Fictional review handover note' }); await summary(bookingId, 'share');
  const published = structuredClone(current().registration!.summaries.versions[0]);
  mode('customer'); assert.ok((await readHandoverSummary(store, bookingId, registration.caseId, published.id, options())).ok);
  assert.equal(current().registration!.completions.handovers.length, 0); assert.equal(current().registration!.completions.acknowledgements.length, 0);
  mode('documents'); const handover = await readHandoverReview(store, bookingId, options()); assert.ok(handover.ok);
  await act(bookingId, { kind: 'handover', input: { action: 'record-handover', ...handover.value.terms, fields: { confirmed: true } } });
  mode('customer'); const acknowledgement = await readHandoverAcknowledgementReview(store, bookingId, options()); assert.ok(acknowledgement.ok);
  await act(bookingId, { kind: 'acknowledge', input: { action: 'acknowledge-handover', ...acknowledgement.value.terms, fields: { confirmed: true } } });
  const completed = structuredClone(current().registration!), h = completed.completions.handovers[0], ack = completed.completions.acknowledgements[0];
  assert.ok(registration.recordedAt < published.publication!.at && published.publication!.at < h.recordedAt && h.recordedAt < ack.at);
  assert.equal(h.actorId, 'documentation-team'); assert.equal(ack.actorId, current().profileId); assert.equal(ack.summaryId, published.id);
  assert.deepEqual(earlierBusiness(current()), protectedAtRegistration);

  // Replacement after acknowledgement changes only the live document follow-up.
  document(bookingId, 'submit', { itemId: 'grove-customer', sampleAssetId: 'sample-customer-b' });
  const followUp = await readRegistrationScreen(store, bookingId, options()); assert.ok(followUp.ok);
  assert.equal(followUp.value.purchase.readiness.label, 'Pending items'); assert.ok(followUp.value.detail!.completion.followUp);
  assert.equal(followUp.value.detail!.completion.acknowledgementStatus, 'Acknowledged by customer'); assert.deepEqual(current().registration, completed);
  assert.deepEqual(current().collections, protectedAtRegistration.collections); assert.deepEqual(current().bankLoans, protectedAtRegistration.bankLoans); assert.deepEqual(current().purchases, protectedAtRegistration.purchases); assert.deepEqual(current().catalog, protectedAtRegistration.catalog);

  // Separate legitimate purchase: independent failure, replay, and one explicit fresh retry.
  const otherId = book('RO-011'); mode('documents');
  store.update(s => ({ ...s, registration: { ...s.registration!, nextAction: 'failure' }, documents: { ...s.documents, nextAction: 'failure' }, collections: { ...s.collections!, nextPayment: 'failure' } }));
  const text = 'Retained private review note', failedRequest = request(otherId, { kind: 'note', fields: { text } }), before = earlierBusiness(current());
  const failed = await registrationMutation(store, failedRequest, options()); assert.ok(!failed.ok && failed.code === 'simulated'); assert.deepEqual(earlierBusiness(current()), before);
  assert.ok(!current().registration!.cases.some(c => c.bookingId === otherId)); assert.deepEqual(await registrationMutation(store, failedRequest, options()), failed);
  assert.ok(dismissRegistrationRecovery(store, failedRequest).ok); await act(otherId, failedRequest.command);
  assert.equal(current().registration!.notes.filter(n => n.text === text).length, 1); assert.equal(current().documents.nextAction, 'failure'); assert.equal(current().collections!.nextPayment, 'failure');
  assert.deepEqual(readState(memory.raw), current());
});
