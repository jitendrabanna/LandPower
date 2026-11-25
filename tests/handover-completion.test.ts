import test from 'node:test';
import assert from 'node:assert/strict';
import { handoverFixture } from './handoverFixture.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import { applyDocument } from '../src/domain/documents.ts';
import { proposeHandoverSummary } from '../src/domain/handoverSummaries.ts';
import { completionSummaryScope, handoverCompletionView, proposeHandoverAcknowledgement, proposeStaffHandover, reviewStaffHandover, validateHandoverAcknowledgement, validateStaffHandover } from '../src/domain/handoverCompletion.ts';
import { registrationFingerprint } from '../src/domain/registrationEvidence.ts';
import type { DemoMode } from '../src/domain/types.ts';
import type { HandoverSummaries, HandoverSummaryAction } from '../src/domain/handoverSummaryTypes.ts';
import type { HandoverAcknowledgementRequest, HandoverCompletions, HandoverCompletionScope, StaffHandoverRequest } from '../src/domain/handoverCompletionTypes.ts';

const NOW = '2026-11-24T10:00:00.000Z', SHARED = '2026-11-24T11:00:00.000Z', HANDED = '2026-11-24T12:00:00.000Z', ACKED = '2026-11-24T13:00:00.000Z';
const empty = (): HandoverCompletions => ({ handovers: [], acknowledgements: [] });
function fixture() {
  const f = handoverFixture();
  return { ...f, caseScope: { caseId: f.scope.caseId, bookingId: f.scope.bookingId, revision: 0 } as HandoverCompletionScope };
}
type Fixture = ReturnType<typeof fixture>;
function summaryAction(f: Fixture, data: HandoverSummaries, action: HandoverSummaryAction, at = SHARED, fields = {}, completions = empty()) {
  const scope = completionSummaryScope(f.s, f.registrations, data, completions, f.caseScope);
  const family = data.families[0], version = data.versions.find(v => v.id === family?.currentDraftId);
  return proposeHandoverSummary(f.s, f.registrations, data, scope, {
    requestId: createRequestId(), generation: f.s.generation, contextEpoch: f.s.workspace.context.epoch, actorId: 'documentation-team', action,
    expectedFamilyRevision: family?.revision ?? null,
    ...(action === 'generate' || action === 'replace' ? {} : { versionId: version?.id, expectedVersionRevision: version?.revision }), fields,
  }, at).summaries;
}
function shared(f: Fixture, at = SHARED) {
  const draft = summaryAction(f, { families: [], versions: [] }, 'generate', at);
  return summaryAction(f, draft, 'share', at);
}
function recordRequest(f: Fixture, summaries: HandoverSummaries): StaffHandoverRequest {
  return { ...reviewStaffHandover(f.s, f.registrations, summaries, empty(), f.caseScope, HANDED).terms, requestId: createRequestId(), generation: f.s.generation, contextEpoch: f.s.workspace.context.epoch, actorId: 'documentation-team', action: 'record-handover', fields: { confirmed: true } };
}
function record(f: Fixture, summaries: HandoverSummaries, at = HANDED) {
  const request = recordRequest(f, summaries);
  return { request, result: proposeStaffHandover(f.s, f.registrations, summaries, empty(), f.caseScope, request, at) };
}
function asCustomer(f: Fixture): Fixture { return { ...f, s: setDemoMode(f.s, 'customer') }; }
function ackRequest(f: Fixture, data: HandoverCompletions): HandoverAcknowledgementRequest {
  const h = data.handovers[0];
  return { requestId: createRequestId(), generation: f.s.generation, contextEpoch: f.s.workspace.context.epoch, actorId: f.s.profileId, action: 'acknowledge-handover', caseId: f.caseScope.caseId, bookingId: f.caseScope.bookingId, handoverId: h.id, handoverFingerprint: h.integrity, summaryId: h.summary.id, summaryFingerprint: h.summary.contentFingerprint, fields: { confirmed: true } };
}
function acknowledge(f: Fixture, summaries: HandoverSummaries, data: HandoverCompletions, request = ackRequest(f, data), at = ACKED) {
  return proposeHandoverAcknowledgement(f.s, f.registrations, summaries, data, f.caseScope, request, at);
}
function replaceRequired(f: Fixture): Fixture {
  const customer = asCustomer(f), c = customer.s.documents.cases.find(c => c.bookingId === f.caseScope.bookingId)!;
  const result = applyDocument(customer.s, { requestId: createRequestId(), generation: customer.s.generation, contextEpoch: customer.s.workspace.context.epoch, actorId: customer.s.profileId, action: 'submit', caseId: c.id, expectedRevision: c.revision, fields: { itemId: 'meadows-customer', sampleAssetId: 'sample-customer-b' } }, HANDED);
  assert.ok(result.result.ok); return { ...f, s: result.state };
}

test('sharing alone records no handover or acknowledgement; recording pins the exact Shared content and event', () => {
  const f = fixture(), summaries = shared(f), before = structuredClone({ f, summaries }), data = empty();
  const view = handoverCompletionView(f.s, f.registrations, summaries, data, f.caseScope, HANDED);
  assert.equal(view.status, 'Not recorded'); assert.equal(view.acknowledgementStatus, 'Awaiting staff handover'); assert.equal(view.confirmation.enabled, false);
  const review = reviewStaffHandover(f.s, f.registrations, summaries, data, f.caseScope, HANDED);
  assert.equal(review.confirmation.checked, false); assert.equal(review.summary.id, summaries.families[0].currentSharedId);
  const { request, result } = record(f, summaries), h = result.completions.handovers[0];
  assert.deepEqual(h.summary, summaries.versions[0]); assert.notEqual(h.summary, summaries.versions[0]);
  assert.equal(h.registration.reference, f.registrations[0].reference); assert.equal(h.registration.fingerprint, f.registrations[0].integrity);
  assert.equal(h.requestId, request.requestId); assert.equal(h.recordedAt, HANDED);
  assert.equal(result.event!.kind, 'handover-recorded'); assert.equal(result.event!.predecessorEventId, 'HANDOVER-SHARED-' + summaries.versions[0].publication!.requestId);
  assert.equal(result.completions.acknowledgements.length, 0); assert.deepEqual(data, empty());
  assert.deepEqual({ f, summaries }, before);
});

test('registration, a current Shared version, no unresolved Draft and explicit confirmation are required', () => {
  const f = fixture(), summaries = shared(f), request = recordRequest(f, summaries);
  assert.throws(() => proposeStaffHandover(f.s, [], summaries, empty(), f.caseScope, request, HANDED), /Record valid demo registration/);
  assert.throws(() => proposeStaffHandover(f.s, f.registrations, { families: [], versions: [] }, empty(), f.caseScope, request, HANDED), /Share a handover summary/);
  assert.throws(() => proposeStaffHandover(f.s, f.registrations, summaries, empty(), f.caseScope, { ...request, fields: { confirmed: false } }, HANDED), /Explicitly confirm/);
  const replacement = summaryAction(f, summaries, 'replace');
  assert.throws(() => proposeStaffHandover(f.s, f.registrations, replacement, empty(), f.caseScope, request, HANDED), /unresolved Draft/);
  const discarded = summaryAction(f, replacement, 'discard', SHARED, { confirmed: true });
  assert.doesNotThrow(() => record(f, discarded));
  const published = summaryAction(f, replacement, 'share');
  assert.doesNotThrow(() => record(f, published));
});

test('stale case/family/summary evidence requires explicit review of the exact current version', () => {
  const f = fixture(), summaries = shared(f), request = recordRequest(f, summaries);
  const changes: Partial<StaffHandoverRequest>[] = [{ expectedCaseRevision: 99 }, { expectedFamilyRevision: 99 }, { expectedSummaryRevision: 99 }, { registrationFingerprint: '0'.repeat(64) }, { summaryFingerprint: '0'.repeat(64) }];
  for (const change of changes) assert.throws(() => proposeStaffHandover(f.s, f.registrations, summaries, empty(), f.caseScope, { ...request, ...change }, HANDED), /reviewed registration, summary or case changed/);
  const replacement = summaryAction(f, summaryAction(f, summaries, 'replace'), 'share');
  assert.throws(() => proposeStaffHandover(f.s, f.registrations, replacement, empty(), f.caseScope, request, HANDED), /exact current Shared version/);
  const updated = record(f, replacement).result;
  assert.equal(updated.completions.handovers[0].summary.number, 2);
  assert.throws(() => proposeStaffHandover(f.s, f.registrations, replacement, updated.completions, f.caseScope, { ...request, requestId: createRequestId() }, HANDED), /already recorded/);
});

test('staff handover lock comes from completion evidence and blocks replacement mutations', () => {
  const f = fixture(), summaries = shared(f), data = record(f, summaries).result.completions;
  const scope = completionSummaryScope(f.s, f.registrations, summaries, data, f.caseScope);
  assert.equal(scope.handedOverSummaryId, data.handovers[0].summary.id);
  for (const action of ['generate', 'replace', 'save', 'share', 'discard'] as const) {
    assert.throws(() => summaryAction(f, summaries, action, HANDED, action === 'discard' ? { confirmed: true } : {}, data), /exact Shared version is fixed/);
  }
});

test('only the owner explicitly acknowledges the pinned version after staff handover; reading is not acknowledgement', () => {
  const f = fixture(), summaries = shared(f), data = record(f, summaries).result.completions, customer = asCustomer(f), request = ackRequest(customer, data);
  assert.throws(() => acknowledge(customer, summaries, empty(), request), /Staff must record/);
  const prior = structuredClone(data);
  const before = handoverCompletionView(customer.s, f.registrations, summaries, data, f.caseScope, ACKED);
  assert.equal(before.acknowledgementStatus, 'Awaiting your acknowledgement'); assert.equal(before.confirmation.checked, false); assert.equal(before.confirmation.enabled, true);
  assert.equal(before.summary!.id, data.handovers[0].summary.id); assert.deepEqual(data, prior);
  assert.throws(() => acknowledge(customer, summaries, data, { ...request, fields: { confirmed: false } }), /unchecked confirmation/);
  const result = acknowledge(customer, summaries, data, request), ack = result.completions.acknowledgements[0];
  assert.equal(ack.customerId, customer.s.profileId); assert.equal(ack.at, ACKED); assert.equal(ack.summaryId, data.handovers[0].summary.id);
  assert.equal(result.event!.kind, 'handover-acknowledged'); assert.equal(result.event!.predecessorEventId, 'HANDOVER-RECORDED-' + data.handovers[0].requestId);
  const after = handoverCompletionView(customer.s, f.registrations, summaries, result.completions, f.caseScope, ACKED);
  assert.equal(after.acknowledgementStatus, 'Acknowledged by customer'); assert.equal(after.acknowledgement!.at, ACKED); assert.equal(after.confirmation.enabled, false);
  assert.equal(after.summary!.content.source.registrationReference, f.registrations[0].reference);
  assert.deepEqual(data, prior);
});

test('equal timestamps preserve causal event links; preceding system instants reject without clamping or backdating', () => {
  const f = fixture(), summaries = shared(f, NOW), { result } = record(f, summaries, NOW), customer = asCustomer(f);
  const acknowledged = acknowledge(customer, summaries, result.completions, undefined, NOW);
  assert.equal(f.registrations[0].recordedAt, NOW); assert.equal(result.completions.handovers[0].summary.publication!.at, NOW);
  assert.equal(result.event!.at, NOW); assert.equal(acknowledged.event!.at, NOW);
  assert.equal(acknowledged.event!.predecessorEventId, result.event!.id);
  const later = shared(f, SHARED), r = recordRequest(f, later);
  assert.throws(() => proposeStaffHandover(f.s, f.registrations, later, empty(), f.caseScope, r, NOW), /cannot precede/);
  const data = record(f, later, HANDED).result.completions, before = structuredClone(data);
  assert.throws(() => acknowledge(customer, later, data, undefined, SHARED), /cannot precede staff handover/);
  assert.deepEqual(data, before);
});

test('later Required follow-up and unavailable current finances are displayed, not a second handover/acknowledgement gate', () => {
  const f = fixture(), summaries = shared(f), replaced = replaceRequired(f);
  const docs = { ...replaced, s: setDemoMode(replaced.s, 'documents') };
  const review = reviewStaffHandover(docs.s, docs.registrations, summaries, empty(), docs.caseScope, HANDED);
  assert.equal(review.currentReadiness.label, 'Pending items');
  const data = record(docs, summaries).result.completions, original = structuredClone(data.handovers[0]);
  const customer = asCustomer(docs); customer.s.collections!.revisions[customer.caseScope.bookingId] = 99;
  const pending = handoverCompletionView(customer.s, customer.registrations, summaries, data, customer.caseScope, ACKED);
  assert.equal(pending.currentReadiness.label, 'Data unavailable - needs review'); assert.ok(pending.followUp);
  const acknowledged = acknowledge(customer, summaries, data);
  assert.equal(acknowledged.completions.acknowledgements.length, 1); assert.deepEqual(acknowledged.completions.handovers[0], original);
  const final = handoverCompletionView(customer.s, customer.registrations, summaries, acknowledged.completions, customer.caseScope, ACKED);
  assert.equal(final.acknowledgementStatus, 'Acknowledged by customer'); assert.ok(final.followUp);
});

test('exact successful retries return original records before current revisions or a changed clock, with no additional event', () => {
  const f = fixture(), summaries = shared(f), { request: staffRequest, result } = record(f, summaries);
  const customer = asCustomer(f), request = ackRequest(customer, result.completions), acknowledged = acknowledge(customer, summaries, result.completions, request);
  const switched = setDemoMode(setDemoMode(f.s, 'finance'), 'documents');
  const replayedStaff = proposeStaffHandover(switched, f.registrations, summaries, acknowledged.completions, { ...f.caseScope, revision: 20 }, { ...staffRequest, contextEpoch: switched.workspace.context.epoch }, NOW);
  assert.equal(replayedStaff.replayed, true); assert.equal(replayedStaff.event, null); assert.deepEqual(replayedStaff.outcome, result.outcome);
  const replayedAck = acknowledge(customer, summaries, acknowledged.completions, request, NOW);
  assert.equal(replayedAck.replayed, true); assert.equal(replayedAck.event, null); assert.deepEqual(replayedAck.outcome, acknowledged.outcome);
  assert.deepEqual(replayedAck.completions, acknowledged.completions);
  const repeated = acknowledge(customer, summaries, acknowledged.completions, { ...request, requestId: createRequestId() });
  assert.equal(repeated.unchanged, true); assert.equal(repeated.event, null); assert.equal(repeated.completions.acknowledgements.length, 1);
});

test('request identity cannot be reused for changed targets, confirmation or a different operation', () => {
  const f = fixture(), summaries = shared(f), { request: staffRequest, result } = record(f, summaries), customer = asCustomer(f);
  const request = ackRequest(customer, result.completions), ack = acknowledge(customer, summaries, result.completions, request);
  assert.throws(() => proposeStaffHandover(f.s, f.registrations, summaries, result.completions, f.caseScope, { ...staffRequest, expectedCaseRevision: 3 }, HANDED), /request ID has different/);
  assert.throws(() => acknowledge(customer, summaries, ack.completions, { ...request, fields: { confirmed: false } }), /request ID has different/);
  assert.throws(() => acknowledge(customer, summaries, ack.completions, { ...request, summaryId: 'other-summary' }), /request ID has different/);
  assert.throws(() => acknowledge(customer, summaries, result.completions, { ...request, requestId: staffRequest.requestId }), /request ID has different/);
});

test('another version, including Superseded history or the same customer’s other purchase, cannot be acknowledged', () => {
  const f = fixture(), first = shared(f), summaries = summaryAction(f, summaryAction(f, first, 'replace'), 'share');
  const data = record(f, summaries).result.completions, customer = asCustomer(f), r = ackRequest(customer, data);
  const old = summaries.versions[0]; assert.equal(old.status, 'Superseded');
  assert.throws(() => acknowledge(customer, summaries, data, { ...r, summaryId: old.id, summaryFingerprint: old.contentFingerprint }), /exact summary pinned/);
  const other = handoverFixture('B-02', f.s), foreign: Fixture = { ...other, caseScope: { caseId: other.scope.caseId, bookingId: other.scope.bookingId, revision: 0 } };
  const otherSummaries = shared(foreign), otherData = record(foreign, otherSummaries).result.completions;
  const secondOwner = asCustomer(foreign), second = ackRequest(secondOwner, otherData);
  assert.throws(() => acknowledge(secondOwner, otherSummaries, otherData, { ...second, handoverId: data.handovers[0].id, handoverFingerprint: data.handovers[0].integrity, summaryId: r.summaryId, summaryFingerprint: r.summaryFingerprint }), /exact summary pinned/);
  assert.throws(() => acknowledge(customer, summaries, data, { ...r, caseId: foreign.caseScope.caseId, bookingId: foreign.caseScope.bookingId }), /does not belong/);
});

test('role and ownership checks precede replay and direct read; staff never acknowledges as a customer', () => {
  const f = fixture(), summaries = shared(f), { request: staffRequest, result } = record(f, summaries), customer = asCustomer(f), r = ackRequest(customer, result.completions);
  const done = acknowledge(customer, summaries, result.completions, r);
  for (const mode of ['staff', 'marketing', 'sales', 'finance', 'documents'] as DemoMode[]) {
    const s = setDemoMode(customer.s, mode);
    assert.throws(() => proposeHandoverAcknowledgement(s, f.registrations, summaries, done.completions, f.caseScope, { ...r, contextEpoch: s.workspace.context.epoch }, ACKED), /Only the owning|unavailable/);
    if (mode !== 'documents') {
      assert.throws(() => handoverCompletionView(s, f.registrations, summaries, done.completions, f.caseScope), /unavailable/);
      assert.throws(() => proposeStaffHandover(s, f.registrations, summaries, done.completions, f.caseScope, { ...staffRequest, contextEpoch: s.workspace.context.epoch }, ACKED), /unavailable/);
    }
  }
  assert.throws(() => proposeStaffHandover(customer.s, f.registrations, summaries, result.completions, f.caseScope, { ...staffRequest, contextEpoch: customer.s.workspace.context.epoch }, HANDED), /Only Documentation/);
  const foreign = structuredClone(customer); foreign.s.profileId = 'meera';
  assert.throws(() => acknowledge(foreign, summaries, done.completions, { ...r, actorId: 'meera' }), /unavailable/);
  assert.throws(() => handoverCompletionView(foreign.s, f.registrations, summaries, done.completions, f.caseScope), /unavailable/);
});

test('profile away-and-back and reset invalidate old invocations without permitting an old callback to regain validity', () => {
  const f = fixture(), summaries = shared(f), request = recordRequest(f, summaries);
  const switched = setDemoMode(setDemoMode(f.s, 'finance'), 'documents');
  assert.throws(() => proposeStaffHandover(switched, f.registrations, summaries, empty(), f.caseScope, request, HANDED), /profile or demo changed/);
  assert.throws(() => proposeStaffHandover(f.s, f.registrations, summaries, empty(), f.caseScope, { ...request, generation: 'old-reset' }, HANDED), /profile or demo changed/);
  const data = record(f, summaries).result.completions, customer = asCustomer(f), ack = ackRequest(customer, data);
  const returned = { ...customer, s: setDemoMode(setDemoMode(customer.s, 'documents'), 'customer') };
  assert.throws(() => acknowledge(returned, summaries, data, ack), /profile or demo changed/);
  assert.doesNotThrow(() => acknowledge(returned, summaries, data, { ...ack, contextEpoch: returned.s.workspace.context.epoch }));
});

test('corrupt frozen registration, mismatched completion or contradictory acknowledgement is a preserved data issue', () => {
  const f = fixture(), summaries = shared(f), r = recordRequest(f, summaries), bad = structuredClone(f.registrations);
  bad[0].evidence.required[0].review.submissionId = 'foreign-submission';
  assert.throws(() => proposeStaffHandover(f.s, bad, summaries, empty(), f.caseScope, r, HANDED), /Historical registration/);
  const data = record(f, summaries).result.completions, customer = asCustomer(f);
  const changed = structuredClone(data); changed.handovers[0].summary.content.publicNote = 'Altered';
  const before = structuredClone(changed);
  assert.throws(() => acknowledge(customer, summaries, changed), /Historical staff handover/); assert.deepEqual(changed, before);
  assert.throws(() => handoverCompletionView(f.s, f.registrations, summaries, { handovers: [data.handovers[0], structuredClone(data.handovers[0])], acknowledgements: [] }, f.caseScope), /Duplicate/);
  const done = acknowledge(customer, summaries, data).completions, ack = structuredClone(done.acknowledgements[0]);
  ack.at = SHARED; const body = { ...ack, integrity: undefined }; ack.integrity = registrationFingerprint(body);
  assert.throws(() => validateHandoverAcknowledgement(ack, done.handovers[0]), /chronology/);
  const handover = structuredClone(data.handovers[0]); handover.recordedAt = NOW;
  handover.integrity = registrationFingerprint({ ...handover, integrity: undefined });
  assert.throws(() => validateStaffHandover(handover), /chronology/);
});

test('unknown fields and editable timestamps reject; safe projections exclude evidence and private notes', () => {
  const f = fixture(), summaries = shared(f), request = recordRequest(f, summaries);
  assert.throws(() => proposeStaffHandover(f.s, f.registrations, summaries, empty(), f.caseScope, { ...request, fields: { confirmed: true, recordedAt: NOW } } as StaffHandoverRequest, HANDED), /reviewed handover fields/);
  const data = record(f, summaries).result.completions, customer = asCustomer(f), r = ackRequest(customer, data);
  assert.throws(() => acknowledge(customer, summaries, data, { ...r, fields: { confirmed: true, signed: true } } as HandoverAcknowledgementRequest), /reviewed handover fields/);
  const done = acknowledge(customer, summaries, data).completions;
  const view = handoverCompletionView(customer.s, f.registrations, summaries, done, f.caseScope, ACKED);
  assert.doesNotMatch(JSON.stringify(view), /PRIVATE REVIEW NOTE|internalNote|allocationId|paymentId|evidenceFingerprint|integrity|requestId|requestFingerprint/);
  assert.match(view.acknowledgement!.warning, /not a legal signature or possession certificate/);
});

test('new and replayed completion proposals never mutate earlier modules, summaries, financial records or scenarios', () => {
  const f = fixture(), summaries = shared(f), before = structuredClone({ f, summaries }), { result } = record(f, summaries), customer = asCustomer(f);
  const data = structuredClone(result.completions), request = ackRequest(customer, data), done = acknowledge(customer, summaries, data, request);
  acknowledge(customer, summaries, done.completions, request);
  for (let i = 0; i < 3; i++) handoverCompletionView(customer.s, f.registrations, summaries, done.completions, f.caseScope, ACKED);
  assert.deepEqual({ f, summaries }, before); assert.deepEqual(data, result.completions);
  assert.equal(f.s.documents.acknowledgements.length, 0); assert.equal(f.s.documents.summaries.length, 0);
  assert.equal(result.completions.handovers.length, 1); assert.equal(result.completions.acknowledgements.length, 0); assert.equal(done.completions.acknowledgements.length, 1);
});
