import test from 'node:test';
import assert from 'node:assert/strict';
import { handoverFixture } from './handoverFixture.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { applyRegistration } from '../src/domain/registrationMutations.ts';
import { reviewRegistrationEvidence, registrationFingerprint } from '../src/domain/registrationEvidence.ts';
import { validateRegistrationRecord } from '../src/domain/registrationCompletion.ts';
import type { DemoState } from '../src/domain/types.ts';
import type { RegistrationCommand, RegistrationRequest } from '../src/domain/registrationState.ts';

const BOOKED = '2026-11-24T10:00:00.000Z', NOW = '2026-11-24T12:00:00.000Z';
const BEFORE = '2026-11-24T09:59:59.999Z', LATER = '2026-11-24T13:00:00.000Z';
function request(s: DemoState, command: RegistrationCommand): RegistrationRequest {
  const p = s.purchases[0], c = s.registration!.cases.find(c => c.bookingId === p.id);
  return { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, actorId: 'documentation-team', bookingId: p.id, caseId: c?.id ?? null, expectedCaseRevision: c?.revision ?? null, command };
}
function succeeds(s: DemoState, command: RegistrationCommand, at: string) {
  const r = request(s, command), out = applyRegistration(s, r, at);
  assert.ok(out.result.ok, JSON.stringify(out.result));
  return { ...out, request: r };
}
function unchangedRejection(s: DemoState, command: RegistrationCommand, at: string) {
  s.registration!.nextAction = 'failure';
  const before = JSON.stringify(s), out = applyRegistration(s, request(s, command), at);
  assert.ok(!out.result.ok && out.result.code !== 'simulated', JSON.stringify(out.result));
  assert.match(out.result.message, /time|chronolog|precede/i);
  assert.equal(out.state, s);
  assert.equal(JSON.stringify(out.state), before);
}

test('preparation cannot predate booking; exact committed replay still precedes current clock checks', () => {
  const s = handoverFixture().s;
  unchangedRejection(s, { kind: 'begin', fields: {} }, BEFORE);
  s.registration!.nextAction = 'success';
  const saved = succeeds(s, { kind: 'begin', fields: {} }, BOOKED);
  assert.equal(saved.state.registration!.cases[0].createdAt, BOOKED);
  assert.deepEqual(applyRegistration(saved.state, saved.request, BEFORE).result, saved.result);
});

test('new case actions cannot predate preparation and do not consume a failure setting', () => {
  const s = succeeds(handoverFixture().s, { kind: 'begin', fields: {} }, NOW).state;
  unchangedRejection(s, { kind: 'note', fields: { text: 'Private chronology fixture' } }, BOOKED);
});

test('appointment changes cannot predate their prior change even when preparation was earlier', () => {
  let s = succeeds(handoverFixture().s, { kind: 'begin', fields: {} }, BOOKED).state;
  s = succeeds(s, { kind: 'appointment', input: { action: 'schedule', fields: { dateTime: '2026-11-27T10:30', venue: 'Fictional room' } } }, NOW).state;
  const a = s.registration!.appointments[0];
  unchangedRejection(s, { kind: 'appointment', input: { action: 'cancel', appointmentId: a.id, expectedRevision: a.revision, fields: { reason: 'Unused demo slot' } } }, BOOKED);
  s.registration!.nextAction = 'success';
  const equal = succeeds(s, { kind: 'appointment', input: { action: 'cancel', appointmentId: a.id, expectedRevision: a.revision, fields: { reason: 'Unused demo slot' } } }, NOW);
  assert.deepEqual(equal.state.registration!.appointments[0].history.map(h => h.changedAt), [NOW, NOW]);
});

test('registration cannot predate the exact assigned checklist or Required acceptance it records', () => {
  for (const future of ['assignment', 'submission', 'review'] as const) {
    const s = handoverFixture().s;
    if (future === 'assignment') s.documents.cases[0].assignedAt = LATER;
    if (future === 'submission') s.documents.submissions[0].submittedAt = LATER;
    if (future === 'review') s.documents.reviews[0].at = LATER;
    const evidence = reviewRegistrationEvidence(s, s.purchases[0].id, NOW);
    unchangedRejection(s, { kind: 'registration', input: { expectedCaseRevision: 0, evidenceFingerprint: evidence.fingerprint, appointmentChoice: null, fields: { confirmed: true } } }, NOW);
  }
});

test('historical registration rejects impossible chronology even with a matching content fingerprint', () => {
  const original = handoverFixture().registrations[0];
  validateRegistrationRecord(original);
  for (const change of ['record', 'payment-attempt'] as const) {
    const record = structuredClone(original);
    if (change === 'record') record.recordedAt = BEFORE;
    else {
      record.evidence.financial.bookingPayment.attemptAt = LATER;
      record.evidenceFingerprint = registrationFingerprint(record.evidence);
    }
    const body = Object.fromEntries(Object.entries(record).filter(([key]) => key !== 'integrity'));
    record.integrity = registrationFingerprint(body);
    assert.throws(() => validateRegistrationRecord(record), /time|chronolog|precede/i);
  }
});
