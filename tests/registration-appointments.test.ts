import test from 'node:test';
import assert from 'node:assert/strict';
import { confirmBooking, newState } from '../src/domain/booking.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import { reviewedPlan } from './planFixture.ts';
import { registrationReadiness } from '../src/domain/registrationReadiness.ts';
import { proposeRegistrationAppointment, proposeAppointmentForRegistration, publicRegistrationAppointment } from '../src/domain/registrationAppointments.ts';
import type { RegistrationAppointment, RegistrationAppointmentAction, RegistrationAppointmentRequest, RegistrationAppointmentScope } from '../src/domain/registrationAppointments.ts';
import type { DemoMode, DemoState } from '../src/domain/types.ts';

const NOW = '2026-11-24T06:00:00.000Z';
const SLOT = '2026-11-24T12:00'; // 06:30 UTC, never browser-local noon.
const ARRIVED = '2026-11-24T06:30:00.000Z';
const NEXT_DAY = '2026-11-25T06:30:00.000Z';
const form = { dateTime: SLOT, venue: 'Fictional Demo Meeting Room', instructions: 'For demonstration only.', privateNote: 'PRIVATE STAFF NOTE' };

function fixture(): DemoState {
  const s = newState(), plot = s.catalog.plots.find(p => p.id === 'RO-012')!;
  const out = confirmBooking(s, {
    requestId: createRequestId(), generation: s.generation, profileId: s.profileId, contextEpoch: s.workspace.context.epoch,
    customer: s.profiles.find(p => p.id === s.profileId)!, plotId: plot.id, ventureId: plot.ventureId,
    funding: 'self', bank: 'Demo Bank A', quote: quoteFor(plot, s), paymentPlan: reviewedPlan(s, plot.id, NOW),
  }, NOW);
  assert.ok(out.purchase, out.error);
  return setDemoMode(out.state, 'documents');
}
function scope(s: DemoState): RegistrationAppointmentScope { return { caseId: 'REG-' + s.purchases[0].id, bookingId: s.purchases[0].id, registrationRecorded: false }; }
function request(s: DemoState, action: RegistrationAppointmentAction, fields: Record<string, unknown>, current?: RegistrationAppointment): RegistrationAppointmentRequest {
  return { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, actorId: 'documentation-team', action, fields, ...(current ? { appointmentId: current.id, expectedRevision: current.revision } : {}) };
}
function scheduled(s = fixture()) { return proposeRegistrationAppointment(s, [], scope(s), request(s, 'schedule', form), NOW).appointments; }

test('registration appointments parse IST identically across host timezones and retain the actual UTC instant', () => {
  const previous = process.env.TZ;
  try {
    for (const timezone of ['UTC', 'America/Los_Angeles', 'Pacific/Auckland']) {
      process.env.TZ = timezone;
      const s = fixture(), appointments = scheduled(s), a = appointments[0];
      assert.equal(a.slot.scheduledAt, ARRIVED);
      assert.equal(a.slot.timezone, 'Asia/Kolkata');
      assert.match(publicRegistrationAppointment(a, NOW).displayTime, /IST$/);
      assert.equal(a.history[0].changedAt, NOW);
    }
  } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; }
});

test('schedule validates supplied text, allowed fields and a future slot at commit rather than at editor opening', () => {
  const s = fixture(), bad = [
    { ...form, dateTime: '2026-02-30T12:00' }, { ...form, dateTime: '2026-11-24T11:30' },
    { ...form, dateTime: '2026-11-24T12:00Z' }, { ...form, venue: ' ' }, { ...form, venue: 'x'.repeat(121) },
    { ...form, instructions: 'x'.repeat(501) }, { ...form, privateNote: 'x'.repeat(1001) },
    { ...form, venue: 42 }, { ...form, completedAt: NOW }, { ...form, timezone: 'UTC' },
  ];
  for (const fields of bad) assert.throws(() => proposeRegistrationAppointment(s, [], scope(s), request(s, 'schedule', fields), NOW));
  const earlierRequest = request(s, 'schedule', form);
  assert.throws(() => proposeRegistrationAppointment(s, [], scope(s), earlierRequest, ARRIVED), /future/);
  const maximums = { ...form, venue: 'v'.repeat(120), instructions: 'i'.repeat(500), privateNote: 'n'.repeat(1000) };
  assert.equal(proposeRegistrationAppointment(s, [], scope(s), request(s, 'schedule', maximums), NOW).privateNote!.text.length, 1000);
});

test('elapsed time only changes the indicator; it does not complete or release the one Planned slot', () => {
  const s = fixture(), records = scheduled(s), before = structuredClone(records);
  assert.equal(publicRegistrationAppointment(records[0], NOW).timePassed, false);
  assert.equal(publicRegistrationAppointment(records[0], ARRIVED).timePassed, true);
  assert.equal(publicRegistrationAppointment(records[0], NEXT_DAY).status, 'Planned');
  assert.deepEqual(records, before);
  assert.throws(() => proposeRegistrationAppointment(s, records, scope(s), request(s, 'schedule', { ...form, dateTime: '2026-11-26T12:00' }), NEXT_DAY), /Planned appointment already exists/);
  assert.throws(() => proposeRegistrationAppointment(s, records, scope(s), request(s, 'complete', { occurred: true }, records[0]), NOW), /has not arrived/);
  assert.throws(() => proposeRegistrationAppointment(s, records, scope(s), request(s, 'complete', { occurred: false }, records[0]), ARRIVED), /Explicitly confirm/);
  const completed = proposeRegistrationAppointment(s, records, scope(s), request(s, 'complete', { occurred: true }, records[0]), ARRIVED).appointments[0];
  assert.equal(completed.status, 'Completed');
  assert.equal(completed.history.at(-1)!.changedAt, ARRIVED);
});

test('rescheduling preserves former public details and immutable history while storing private notes separately', () => {
  const s = fixture(), records = scheduled(s), original = structuredClone(records), before = structuredClone(s);
  const next = proposeRegistrationAppointment(s, records, scope(s), request(s, 'reschedule', { ...form, dateTime: '2026-11-25T12:00', venue: 'Fictional Second Room', instructions: 'Use the demo entrance.', reason: 'Customer requested another sample slot.' }, records[0]), NOW);
  const a = next.appointments[0];
  assert.deepEqual(a.history[1].before!.slot, records[0].slot);
  assert.equal(a.slot.scheduledAt, NEXT_DAY);
  assert.equal(a.history[1].reason, 'Customer requested another sample slot.');
  assert.equal(next.privateNote!.text, 'PRIVATE STAFF NOTE');
  assert.doesNotMatch(JSON.stringify(a), /PRIVATE STAFF NOTE|privateNote/);
  assert.doesNotMatch(JSON.stringify(publicRegistrationAppointment(a, NOW)), /PRIVATE STAFF NOTE|requestId|actorId/);
  a.history[0].after.slot.venue = 'Mutated proposed copy';
  assert.deepEqual(records, original);
  assert.deepEqual(s, before);
  for (const reason of ['', ' ', 'r'.repeat(241)]) assert.throws(() => proposeRegistrationAppointment(s, records, scope(s), request(s, 'reschedule', { ...form, dateTime: '2026-11-25T12:00', reason }, records[0]), NOW));
});

test('cancel and complete are terminal; new appointments before registration do not reopen their history', () => {
  const s = fixture(), records = scheduled(s);
  assert.throws(() => proposeRegistrationAppointment(s, records, scope(s), request(s, 'cancel', { reason: '' }, records[0]), NOW));
  for (const at of [NOW, NEXT_DAY]) {
    const cancelled = proposeRegistrationAppointment(s, records, scope(s), request(s, 'cancel', { reason: 'Demo slot no longer needed.' }, records[0]), at).appointments;
    assert.equal(cancelled[0].status, 'Cancelled');
    for (const action of ['reschedule', 'cancel', 'complete'] as const) assert.throws(() => proposeRegistrationAppointment(s, cancelled, scope(s), request(s, action, action === 'reschedule' ? { ...form, reason: 'New slot' } : action === 'cancel' ? { reason: 'Again' } : { occurred: true }, cancelled[0]), at), /cannot be changed/);
    const added = proposeRegistrationAppointment(s, cancelled, scope(s), request(s, 'schedule', { ...form, dateTime: '2026-11-26T12:00' }), at).appointments;
    assert.equal(added.length, 2); assert.deepEqual(added[0], cancelled[0]); assert.notEqual(added[0].id, added[1].id);
  }
  const recorded = { ...scope(s), registrationRecorded: true };
  assert.throws(() => proposeRegistrationAppointment(s, [], recorded, request(s, 'schedule', form), NOW), /after registration/);
  assert.throws(() => proposeRegistrationAppointment(s, records, recorded, request(s, 'reschedule', { ...form, reason: 'Changed' }, records[0]), NOW), /after registration/);
});

test('pending or unknown financial readiness does not block coordination when the original purchase identity is valid', () => {
  const s = fixture();
  assert.equal(registrationReadiness(s, s.purchases[0].id, NOW).label, 'Pending items');
  s.collections!.revisions[s.purchases[0].id] = 99; // Controlled inconsistent-ledger fixture.
  assert.equal(registrationReadiness(s, s.purchases[0].id, NOW).label, 'Data unavailable - needs review');
  const before = structuredClone(s);
  assert.equal(scheduled(s)[0].status, 'Planned');
  assert.deepEqual(s, before);
});

test('concurrent proposals recheck latest appointments and reject stale editors without appending history', () => {
  const s = fixture(), records = scheduled(s), current = records[0];
  const first = request(s, 'cancel', { reason: 'First explicit cancellation.' }, current);
  const second = request(s, 'reschedule', { ...form, dateTime: '2026-11-25T12:00', reason: 'Another editor' }, current);
  const next = proposeRegistrationAppointment(s, records, scope(s), first, NOW).appointments;
  const before = structuredClone(next);
  assert.throws(() => proposeRegistrationAppointment(s, next, scope(s), second, NOW), /appointment changed/);
  assert.throws(() => proposeRegistrationAppointment(s, next, scope(s), first, NOW), /original operation outcome/);
  assert.deepEqual(next, before);
});

test('registration appointment choice is explicit, time-validated and proposed without separately committing attendance', () => {
  const s = fixture(), records = scheduled(s), current = records[0], context = request(s, 'complete', {}), before = structuredClone(records), source = structuredClone(s);
  assert.throws(() => proposeAppointmentForRegistration(s, records, scope(s), context, null, NOW), /Choose explicitly/);
  const complete = { kind: 'complete' as const, appointmentId: current.id, expectedRevision: current.revision, occurred: true };
  assert.throws(() => proposeAppointmentForRegistration(s, records, scope(s), context, complete, NOW), /has not arrived/);
  assert.equal(proposeAppointmentForRegistration(s, records, scope(s), context, complete, ARRIVED).appointments[0].status, 'Completed');
  for (const at of [NOW, NEXT_DAY]) {
    const cancelled = proposeAppointmentForRegistration(s, records, scope(s), context, { kind: 'cancel', appointmentId: current.id, expectedRevision: current.revision, reason: 'Unused slot no longer needed.' }, at);
    assert.equal(cancelled.appointments[0].status, 'Cancelled');
  }
  assert.deepEqual(proposeAppointmentForRegistration(s, [], scope(s), context, null, NOW).appointments, []);
  assert.throws(() => proposeAppointmentForRegistration(s, [], scope(s), context, complete, NOW), /no Planned appointment/);
  assert.deepEqual(records, before); assert.deepEqual(s, source);
});

test('role, purchase, profile epoch and reset context are checked before any appointment proposal', () => {
  const s = fixture(), r = request(s, 'schedule', form);
  for (const mode of ['customer', 'finance', 'sales', 'marketing', 'staff'] as DemoMode[]) {
    const other = setDemoMode(s, mode);
    assert.throws(() => proposeRegistrationAppointment(other, [], scope(s), { ...r, contextEpoch: other.workspace.context.epoch }, NOW), /Documentation Team/);
  }
  const switched = setDemoMode(setDemoMode(s, 'finance'), 'documents');
  assert.throws(() => proposeRegistrationAppointment(switched, [], scope(s), r, NOW), /profile or demo changed/);
  assert.throws(() => proposeRegistrationAppointment(s, [], scope(s), { ...r, generation: 'old-generation' }, NOW), /profile or demo changed/);
  assert.throws(() => proposeRegistrationAppointment(s, [], { ...scope(s), bookingId: 'RO-001' }, r, NOW), /confirmed booking/);
  const records = scheduled(s);
  assert.throws(() => proposeRegistrationAppointment(s, records, { ...scope(s), caseId: 'another-case' }, request(s, 'cancel', { reason: 'Wrong case' }, records[0]), NOW), /links do not match/);
});

test('duplicate identities or Planned slots and conflicting history are preserved as data issues', () => {
  const s = fixture(), records = scheduled(s), current = records[0];
  for (const bad of [[current, structuredClone(current)], [current, { ...structuredClone(current), id: 'another-id' }], [{ ...structuredClone(current), revision: 7 }], [{ ...structuredClone(current), slot: { ...current.slot, venue: 'Not in saved history' } }]]) {
    const before = structuredClone(bad);
    assert.throws(() => proposeRegistrationAppointment(s, bad, scope(s), request(s, 'cancel', { reason: 'Cannot repair through cancellation' }, current), NOW));
    assert.deepEqual(bad, before);
  }
});
