import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { contentFingerprint } from '../src/utils/contentFingerprint.ts';
import { newState, confirmBooking } from '../src/domain/booking.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { reviewedPlan } from './planFixture.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import { applyDocument } from '../src/domain/documents.ts';
import { applyInstalment, clearRecovery, paymentPreview, rememberPayment, collectionProjection } from '../src/domain/collections.ts';
import { reviewRegistrationEvidence, registrationFingerprint } from '../src/domain/registrationEvidence.ts';
import { proposeDemoRegistration, registrationRecordView, validateRegistrationRecord } from '../src/domain/registrationCompletion.ts';
import { proposeRegistrationAppointment } from '../src/domain/registrationAppointments.ts';
import { registrationReadiness } from '../src/domain/registrationReadiness.ts';
import type { RegistrationRecordingRequest, RegistrationRecord } from '../src/domain/registrationCompletion.ts';
import type { DemoMode, DemoState } from '../src/domain/types.ts';
import type { DocumentAction } from '../src/domain/documentTypes.ts';

const NOW = '2026-11-24T09:00:00.000Z';
const LATER = '2026-11-25T04:30:00.000Z';
const id = (s: DemoState) => s.purchases[0].id;
const scope = (s: DemoState) => ({ caseId: 'REG-' + id(s), bookingId: id(s), revision: 0, registrationRecorded: false });

function doc(s: DemoState, action: DocumentAction, fields: Record<string, unknown>) {
  const c = s.documents.cases[0];
  const out = applyDocument(s, { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, actorId: s.workspace.context.mode === 'documents' ? 'documentation-team' : s.profileId, action, caseId: c.id, expectedRevision: c.revision, fields }, NOW);
  assert.ok(out.result.ok, JSON.stringify(out.result)); return out.state;
}
function accept(s: DemoState, category: 'customer' | 'address', variant = 'a') {
  s = setDemoMode(s, 'customer'); const itemId = 'meadows-' + category;
  s = doc(s, 'submit', { itemId, sampleAssetId: `sample-${category}-${variant}` });
  const submissionId = s.documents.cases[0].currentSubmissions[itemId];
  return doc(setDemoMode(s, 'documents'), 'review', { itemId, submissionId, decision: 'Accepted for demo', correction: '', internalNote: 'PRIVATE REVIEW' });
}
function ready(total = 4000000, collectionAt = NOW): DemoState {
  const s = newState(); s.catalog.marketing!.campaigns.forEach(c => { c.status = 'Paused'; });
  const plot = s.catalog.plots.find(p => p.id === 'B-01')!; Object.assign(plot, { area: 1, dimensions: '3 × 3', rate: total, premium: 0 });
  const out = confirmBooking(s, { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, profileId: s.profileId, customer: s.profiles.find(p => p.id === s.profileId)!, ventureId: plot.ventureId, plotId: plot.id, funding: 'self', bank: 'Demo Bank A', quote: quoteFor(plot, s), paymentPlan: reviewedPlan(s, plot.id, NOW) }, NOW);
  assert.ok(out.purchase, out.error); let current = out.state;
  while (collectionProjection(current, id(current), NOW).financial!.nextDue) {
    const r = { intent: { ...paymentPreview(current, id(current), collectionAt).intent, requestId: createRequestId() }, contextEpoch: current.workspace.context.epoch };
    const paid = applyInstalment(rememberPayment(current, r, collectionAt), r, collectionAt); assert.ok(paid.result.ok && paid.result.value.status === 'Succeeded');
    current = clearRecovery(paid.state, r);
  }
  return accept(accept(current, 'customer'), 'address');
}
function request(s: DemoState): RegistrationRecordingRequest {
  return { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, actorId: 'documentation-team', expectedCaseRevision: scope(s).revision, evidenceFingerprint: reviewRegistrationEvidence(s, id(s), NOW).fingerprint, appointmentChoice: null, fields: { confirmed: true } };
}
function recorded(s = ready()) { return proposeDemoRegistration(s, [], [], scope(s), request(s), NOW).record; }

test('registration cannot predate genuine D07 collections; equal payment and registration instants are valid', () => {
  const s = ready(100000000, LATER), before = JSON.stringify(s);
  assert.throws(() => recorded(s), /time cannot precede/i);
  assert.equal(JSON.stringify(s), before);
  const result = proposeDemoRegistration(s, [], [], scope(s), request(s), LATER);
  assert.equal(result.record.recordedAt, LATER);
  assert.equal(result.record.evidence.financial.outstanding, 0);
  assert.ok(result.record.evidence.financial.subsequent.every(x => x.payment.at === LATER));
});

test('opaque synchronous content fingerprints match Node SHA-256 for empty, Unicode and multiblock evidence', () => {
  for (const value of ['', 'abc', 'Land Power ₹ fictional 🔑', ...[1, 55, 56, 63, 64, 65, 1024, 10000].map(n => 'x'.repeat(n))]) {
    assert.equal(contentFingerprint(value), createHash('sha256').update(value).digest('hex'));
  }
  assert.equal(registrationFingerprint({ b: 2, a: [1, 3] }), registrationFingerprint({ a: [1, 3], b: 2 }));
});

test('review returns a safe summary and opaque key; a completion proposal freezes exact accepted evidence without side effects', () => {
  const s = ready(100000000), before = structuredClone(s), review = reviewRegistrationEvidence(s, id(s), NOW), r = request(s);
  assert.match(review.fingerprint, /^[a-f0-9]{64}$/);
  assert.doesNotMatch(JSON.stringify(review), /PRIVATE REVIEW|internalNote|allocationId|paymentId|submissionId|requestId/);
  const result = proposeDemoRegistration(s, [], [], scope(s), r, NOW);
  assert.equal(result.record.policy, 'demo-registration-readiness:v1');
  assert.match(result.record.reference, /^DEMO-REG-/);
  assert.deepEqual([result.record.evidence.financial.total, result.record.evidence.financial.collected, result.record.evidence.financial.outstanding], [100000000, 100000000, 0]);
  assert.equal(result.record.evidence.required.length, 2);
  assert.equal(result.record.appointmentOutcome, null);
  assert.equal(result.event.at, NOW); assert.equal(result.outcome.reference, result.record.reference);
  assert.deepEqual(s, before);
  result.record.evidence.checklist.snapshot.name = 'Changed proposed copy';
  assert.deepEqual(s, before);
});

test('a Required replacement accepted again still needs a fresh review despite passing readiness', () => {
  const s = ready(), r = request(s), before = recorded(s);
  const changed = accept(s, 'customer', 'b');
  assert.equal(registrationReadiness(changed, id(s), NOW).label, 'Ready for demo registration');
  assert.throws(() => proposeDemoRegistration(changed, [], [], scope(changed), { ...r, contextEpoch: changed.workspace.context.epoch }, NOW), /Material registration evidence changed/);
  const next = recorded(changed);
  assert.notEqual(next.evidence.required[0].submission.id, before.evidence.required[0].submission.id);
  assert.equal(before.evidence.required[0].submission.sampleAssetId, 'sample-customer-a');
});

test('optional submissions, private review text, unrelated profiles/templates/catalogue/bank settings and global revisions do not invalidate evidence', () => {
  let s = ready(); const expected = reviewRegistrationEvidence(s, id(s), NOW).fingerprint;
  s = doc(setDemoMode(s, 'customer'), 'submit', { itemId: 'meadows-support', sampleAssetId: 'sample-support-a' });
  s = setDemoMode(s, 'documents'); const r = request(s);
  s.documents.reviews[0].internalNote = 'CHANGED PRIVATE REVIEW';
  s.profiles.find(p => p.id === 'meera')!.name = 'Another prepared customer';
  s.documents.checklists.find(c => c.ventureId === 'meadows')!.name = 'Unassigned future title';
  s.catalog.ventures.find(v => v.id === 'meadows')!.name = 'Current editable venture label';
  s.catalog.marketing!.campaigns[0].message = 'Unrelated current marketing text';
  s.bankLoans!.nextUpdate.kind = 'Unavailable'; s.revision += 20;
  assert.equal(reviewRegistrationEvidence(s, id(s), NOW).fingerprint, expected);
  assert.doesNotThrow(() => proposeDemoRegistration(s, [], [], scope(s), r, NOW));
});

test('unexpected assigned snapshot and coherent financial evidence changes invalidate review without relying on global revision', () => {
  const original = ready(100000000), r = request(original);
  const assigned = structuredClone(original); assigned.documents.cases[0].checklist!.sourceVersionId = 'another-saved-version';
  assert.throws(() => proposeDemoRegistration(assigned, [], [], scope(assigned), r, NOW), /Material registration evidence changed/);
  const financial = structuredClone(original), d = financial.collections!;
  for (const list of [d.payments, d.receipts, d.events, d.attempts]) list[0].at = '2026-11-24T09:01:00.000Z';
  assert.equal(registrationReadiness(financial, id(financial), NOW).label, 'Ready for demo registration');
  assert.throws(() => proposeDemoRegistration(financial, [], [], scope(financial), r, NOW), /Material registration evidence changed/);
});

test('registration and explicit appointment resolution are proposed together, with no partial changes on rejection', () => {
  const s = ready(), r = request(s);
  const appointments = proposeRegistrationAppointment(s, [], scope(s), { ...r, requestId: createRequestId(), action: 'schedule', fields: { dateTime: '2026-11-25T10:00', venue: 'Fictional confirmation room' } }, NOW).appointments;
  const a = appointments[0], before = structuredClone(appointments);
  assert.throws(() => proposeDemoRegistration(s, [], appointments, scope(s), r, NOW), /Choose explicitly/);
  const complete = { ...r, appointmentChoice: { kind: 'complete' as const, appointmentId: a.id, expectedRevision: a.revision, occurred: true } };
  assert.throws(() => proposeDemoRegistration(s, [], appointments, scope(s), complete, NOW), /has not arrived/);
  const completed = proposeDemoRegistration(s, [], appointments, scope(s), complete, LATER);
  assert.equal(completed.appointments[0].status, 'Completed');
  assert.equal(completed.record.recordedAt, completed.record.appointmentOutcome!.change.changedAt);
  const cancelled = proposeDemoRegistration(s, [], appointments, scope(s), { ...r, appointmentChoice: { kind: 'cancel', appointmentId: a.id, expectedRevision: a.revision, reason: 'Unused future coordination slot.' } }, NOW);
  assert.equal(cancelled.appointments[0].status, 'Cancelled'); assert.equal(cancelled.record.appointmentOutcome!.change.reason, 'Unused future coordination slot.');
  assert.deepEqual(appointments, before);
});

test('later Required replacement shows current follow-up without rewriting frozen registration identity or evidence', () => {
  const s = ready(), record = recorded(s), before = structuredClone(record);
  const customer = setDemoMode(s, 'customer');
  const changed = doc(customer, 'submit', { itemId: 'meadows-customer', sampleAssetId: 'sample-customer-b' });
  changed.catalog.ventures.find(v => v.id === 'meadows')!.name = 'Different current label';
  const view = registrationRecordView(changed, record, scope(s).caseId, id(s), NOW);
  assert.equal(view.status, 'Registration recorded (Demo)');
  assert.equal(view.reference, record.reference); assert.equal(view.recordedAt, NOW);
  assert.equal(view.accepted.venture, record.evidence.accepted.ventureName);
  assert.equal(view.currentReadiness.label, 'Pending items'); assert.ok(view.followUp);
  assert.equal(view.atRegistration.requiredAccepted, 2);
  assert.doesNotMatch(JSON.stringify(view), /PRIVATE REVIEW|internalNote|allocationId|paymentId|evidenceFingerprint|integrity/);
  assert.deepEqual(record, before);
});

test('invalid confirmation fixtures, unconfirmed action and editable record timestamps are rejected', () => {
  const s = ready(), r = request(s);
  for (const confirmationSample of [{ id: 'https://outside.example/sample', version: 1 }, { id: 'demo-registration-confirmation', version: 2 }, { id: 'demo-registration-confirmation', version: 1, bytes: 'upload' }]) {
    assert.throws(() => proposeDemoRegistration(s, [], [], scope(s), { ...r, fields: { confirmed: true, confirmationSample } }, NOW), /sample|fixture/);
  }
  assert.throws(() => proposeDemoRegistration(s, [], [], scope(s), { ...r, fields: { confirmed: false } }, NOW), /Explicitly confirm/);
  assert.throws(() => proposeDemoRegistration(s, [], [], scope(s), { ...r, fields: { confirmed: true, recordedAt: NOW } } as RegistrationRecordingRequest, NOW), /permitted fields/);
  const result = proposeDemoRegistration(s, [], [], scope(s), { ...r, fields: { confirmed: true, confirmationSample: { id: 'demo-registration-confirmation', version: 1 } } }, NOW);
  assert.equal(result.record.confirmationSample!.version, 1);
});

test('duplicate completion, changed case revision, profile switches and reset context cannot produce another record', () => {
  const s = ready(), r = request(s), record = recorded(s);
  assert.throws(() => proposeDemoRegistration(s, [record], [], scope(s), r, NOW), /already recorded/);
  assert.throws(() => proposeDemoRegistration(s, [record, structuredClone(record)], [], scope(s), r, NOW), /Duplicate/);
  assert.throws(() => proposeDemoRegistration(s, [], [], { ...scope(s), revision: 1 }, r, NOW), /coordination case changed/);
  const switched = setDemoMode(setDemoMode(s, 'finance'), 'documents');
  assert.throws(() => proposeDemoRegistration(switched, [], [], scope(s), r, NOW), /profile or demo changed/);
  assert.throws(() => proposeDemoRegistration(s, [], [], scope(s), { ...r, generation: 'pre-reset' }, NOW), /profile or demo changed/);
});

test('registration authority and direct historical case/booking ownership are independent of hidden UI controls', () => {
  const s = ready(), record = recorded(s), r = request(s);
  for (const mode of ['customer', 'staff', 'marketing', 'sales', 'finance'] as DemoMode[]) {
    const other = setDemoMode(s, mode);
    assert.throws(() => proposeDemoRegistration(other, [], [], scope(s), { ...r, contextEpoch: other.workspace.context.epoch }, NOW), /Only Documentation/);
    if (mode !== 'customer') assert.throws(() => registrationRecordView(other, record, record.caseId, id(s), NOW), /not available/);
  }
  const foreign = setDemoMode(s, 'customer'); foreign.profileId = 'meera';
  assert.throws(() => registrationRecordView(foreign, record, record.caseId, id(s), NOW), /not available/);
  assert.throws(() => registrationRecordView(s, record, 'another-case', id(s), NOW), /selected case/);
});

test('corrupt historical content is rejected without consulting or manufacturing today’s acceptance evidence', () => {
  const good = recorded(ready(100000000));
  const changes: ((r: RegistrationRecord) => void)[] = [r => { r.recordedAt = LATER; }, r => { r.evidence.financial.total++; }, r => { r.evidence.required[0].review.submissionId = 'foreign'; }, r => { r.evidence.financial.subsequent[0].receipt.amount++; }];
  for (const change of changes) {
    const bad = structuredClone(good); change(bad); const before = structuredClone(bad);
    assert.throws(() => validateRegistrationRecord(bad), /Historical/); assert.deepEqual(bad, before);
  }
  const missing = structuredClone(good); missing.evidence.required = [];
  missing.evidenceFingerprint = registrationFingerprint(missing.evidence);
  const body: Partial<RegistrationRecord> = { ...missing };
  delete body.integrity;
  missing.integrity = registrationFingerprint(body);
  assert.throws(() => validateRegistrationRecord(missing), /Required acceptance/);
});
