import test from 'node:test';
import assert from 'node:assert/strict';
import { BRAND } from '../src/config/brand.ts';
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
import { readState, DemoStore } from '../src/persistence/demoStorage.ts';
import { applyRegistration } from '../src/domain/registrationMutations.ts';
import { newRegistration, registrationState } from '../src/domain/registrationState.ts';
import { registrationReadiness } from '../src/domain/registrationReadiness.ts';
import { reviewRegistrationEvidence } from '../src/domain/registrationEvidence.ts';
import { reviewStaffHandover } from '../src/domain/handoverCompletion.ts';
import { registrationScreen, readRegistrationList, readRegistrationScreen } from '../src/services/mockRegistrationService.ts';
import { reviewedPlan } from './planFixture.ts';
import { handoverFixture } from './handoverFixture.ts';
import type { DemoState } from '../src/domain/types.ts';
import type { SalesAction } from '../src/domain/salesTypes.ts';
import type { DocumentAction } from '../src/domain/documentTypes.ts';
import type { BankAction } from '../src/domain/bankTypes.ts';
import type { RegistrationCommand, RegistrationRequest } from '../src/domain/registrationState.ts';

const BOOKED = '2026-11-23T10:00:00.000Z', NOW = '2026-11-24T10:00:00.000Z';
const options = () => ({ signal: new AbortController().signal, delay: async () => {}, now: () => NOW });
class Memory {
  raw: string; writes = 0; keys: string[] = [];
  constructor(s: unknown) { this.raw = typeof s === 'string' ? s : JSON.stringify(s); }
  getItem(key: string) { this.keys.push(key); return this.raw; }
  setItem(key: string, raw: string) { this.keys.push(key); this.raw = raw; this.writes++; }
}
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

test('D09 migration preserves representative D01–D08 business content and independent scenarios exactly', async () => {
  const legacy = priorModules(); delete legacy.registration;
  legacy.nextPayment = 'failure'; legacy.workspace.nextSave = 'failure'; legacy.workspace.nextMarketing = 'failure'; legacy.sales.nextAction = 'failure'; legacy.finance.nextAction = 'failure'; legacy.documents.nextAction = 'failure'; legacy.collections!.nextPayment = 'failure'; legacy.bankLoans!.nextRequest = 'failure';
  legacy.bankLoans!.nextUpdate = { ...emptyBankUpdate(), referralId: legacy.bankLoans!.referrals[0].id, kind: 'Unavailable' };
  const before = structuredClone(legacy), memory = new Memory(legacy), store = new DemoStore(memory), migrated = store.getSnapshot().data;
  assert.equal(store.getSnapshot().error, ''); const { registration, ...older } = migrated;
  assert.deepEqual(older, before); assert.deepEqual(registration, newRegistration());
  assert.equal(migrated.sales.enquiries[0].progress, 'Converted'); assert.equal(migrated.sales.visits[0].status, 'Planned');
  assert.equal(migrated.collections!.receipts.length, 2); assert.equal(migrated.documents.acknowledgements.length, 1); assert.equal(migrated.bankLoans!.referrals[0].disbursement!.amount, 1000000);
  const saved = memory.raw, writes = memory.writes;
  for (let i = 0; i < 3; i++) { assert.deepEqual(store.refresh().data, migrated); assert.deepEqual(new DemoStore(memory).getSnapshot().data, migrated); }
  const list = await readRegistrationList(store, options()); assert.ok(list.ok); assert.equal(list.value[0].registration, 'Not started');
  assert.equal((await readRegistrationScreen(store, migrated.purchases[0].id, options())).ok, true);
  assert.equal(memory.raw, saved); assert.equal(memory.writes, writes); assert.ok(memory.keys.every(k => k === BRAND.storageKey));
});

test('full D09 evidence, timestamps, versions and acknowledged completion survive repeat loads without changing D01–D08', () => {
  const prior = priorModules(), s = completed(prior), { registration: omitted, workspace: oldWorkspace, revision: oldRevision, ...older } = prior;
  assert.ok(omitted); const { registration, workspace, revision, ...after } = s; assert.ok(revision > oldRevision);
  assert.deepEqual(after, older); assert.deepEqual({ ...workspace, context: oldWorkspace.context, history: oldWorkspace.history }, oldWorkspace);
  assert.equal(registration!.cases[0].createdAt, NOW); assert.notEqual(registration!.cases[0].createdAt, s.purchases[0].createdAt);
  assert.deepEqual(registration!.summaries.versions.map(q => q.status), ['Superseded', 'Shared', 'Discarded']);
  assert.equal(registration!.appointments[0].status, 'Cancelled');
  const once = readState(JSON.stringify(s)), twice = readState(JSON.stringify(once)); assert.deepEqual(once, s); assert.deepEqual(twice, s);
  assert.equal(registrationScreen(twice, s.purchases[0].id, NOW).detail!.completion.acknowledgementStatus, 'Acknowledged by customer');
  assert.equal(registrationScreen(twice, s.purchases[0].id, NOW).detail!.registration!.reference, registration!.registrations[0].reference);
});

for (const flag of [{ registrationStatus: 'Completed' }, { registrationCompleted: true }, { registered: true }, { registration: { status: 'Registered', originalNote: 'PRIVATE LEGACY VALUE' } }, { handoverStatus: 'Handover recorded (Demo)' }, { handoverComplete: true }, { handoverAcknowledged: true }]) {
  test('unsupported legacy completion remains saved and visibly needs review: ' + Object.keys(flag)[0], async () => {
    const s = handoverFixture().s; delete s.registration; Object.assign(s.purchases[0], flag);
    const memory = new Memory(s), store = new DemoStore(memory), current = store.getSnapshot().data, bookingId = current.purchases[0].id;
    assert.equal(store.getSnapshot().error, ''); assert.deepEqual(current.purchases, s.purchases);
    assert.deepEqual(current.registration, newRegistration()); const saved = memory.raw;
    const list = await readRegistrationList(store, options()); assert.ok(list.ok); assert.equal(list.value[0].registration, 'Data needs review'); assert.equal(list.value[0].readiness, 'Data unavailable - needs review');
    const detail = await readRegistrationScreen(store, bookingId, options()); assert.ok(!detail.ok && detail.code === 'data'); assert.match(detail.message, /legacy.*completion flag/);
    assert.equal(registrationReadiness(current, bookingId, NOW).label, 'Data unavailable - needs review');
    const out = applyRegistration(current, request(current, { kind: 'begin', fields: {} }), NOW); assert.ok(!out.result.ok && out.result.code === 'data'); assert.equal(out.state, current);
    store.update(data => setDemoMode(data, 'customer'));
    const owner = await readRegistrationScreen(store, bookingId, options()); assert.ok(!owner.ok && owner.code === 'data'); assert.ok(!JSON.stringify(owner).includes('PRIVATE LEGACY VALUE'));
    const reloaded = readState(memory.raw); assert.deepEqual(reloaded.purchases, s.purchases); assert.deepEqual(reloaded.registration, newRegistration()); assert.equal(readState(saved).registration!.cases.length, 0);
  });
}

test('case-wide legacy completion is not treated as a recorded milestone, while neutral flags stay neutral', () => {
  let s = act(handoverFixture().s, { kind: 'begin', fields: {} }); Object.assign(s.registration!.cases[0], { complete: true });
  const loaded = readState(JSON.stringify(s)); assert.deepEqual(loaded.registration, s.registration);
  assert.throws(() => registrationScreen(loaded, s.purchases[0].id, NOW), /legacy.*completion flag/);
  s = handoverFixture().s; Object.assign(s.purchases[0], { registrationStatus: 'Not started', registered: false, handoverComplete: false, paymentStatus: 'Completed', note: 'registration complete is merely free text' });
  assert.equal(registrationScreen(readState(JSON.stringify(s)), s.purchases[0].id, NOW).detail, null);
  assert.equal(registrationReadiness(s, s.purchases[0].id, NOW).label, 'Ready for demo registration');
});

test('compatible extensions and genuine completed evidence coexist without being erased or replacing frozen terms', () => {
  const s = completed(handoverFixture().s), p = s.purchases[0];
  Object.assign(s, { compatibleExtension: { keep: 'root' } }); Object.assign(p, { registrationCompleted: true, handoverCompleted: true, handoverAcknowledged: true, compatibleExtension: { keep: 'booking' } });
  for (const o of [p.customer, p.plot, p.venture, p.offer, p.events[0]]) Object.assign(o, { compatibleExtension: { keep: 'snapshot' } });
  Object.assign(s.registration!.cases[0], { completed: true }); Object.assign(s.registration!, { compatibleExtension: { keep: 'coordination' } });
  const loaded = readState(JSON.stringify(s)); assert.deepEqual(loaded, s); assert.deepEqual(readState(JSON.stringify(loaded)), loaded);
  const view = registrationScreen(loaded, p.id, NOW); assert.equal(view.detail!.completion.acknowledgementStatus, 'Acknowledged by customer'); assert.ok(!JSON.stringify(view).includes('compatibleExtension'));
});

test('original bank-interest and purchase contact extensions stay distinct and are not inferred from one another', () => {
  const s = handoverFixture('B-01', undefined, 'bank').s, p = s.purchases[0];
  Object.assign(p.customer, { capturedAt: BOOKED });
  Object.assign(p.loanRequest!, { compatibleExtension: 'original assistance' });
  Object.assign(p.loanRequest!.customer, { sourceLabel: 'original assistance contact' });
  const loaded = readState(JSON.stringify(s)); assert.deepEqual(loaded, s); assert.deepEqual(readState(JSON.stringify(loaded)), s);
});

for (const change of ['duplicate-case', 'wrong-owner', 'wrong-plot', 'orphan-registration', 'cross-case', 'corrupt-registration'] as const) {
  test('contradictory D09 evidence is preserved and quarantined in reads: ' + change, async () => {
    const s = completed(handoverFixture().s), d = s.registration!; s.workspace.context = setDemoMode(s, 'documents').workspace.context;
    if (change === 'duplicate-case') d.cases.push({ ...d.cases[0], id: 'DUPLICATE' });
    if (change === 'wrong-owner') d.cases[0].customerId = 'meera';
    if (change === 'wrong-plot') d.cases[0].plotId = 'B-02';
    if (change === 'orphan-registration') d.cases = [];
    if (change === 'cross-case') d.registrations[0].caseId = 'WRONG-CASE';
    if (change === 'corrupt-registration') d.registrations[0].recordedAt = '2000-01-01T00:00:00.000Z';
    const memory = new Memory(s), store = new DemoStore(memory); assert.equal(store.getSnapshot().error, ''); assert.deepEqual(store.getSnapshot().data.registration, d);
    const raw = memory.raw, list = await readRegistrationList(store, options()); assert.ok(list.ok); assert.equal(list.value[0].readiness, 'Data unavailable - needs review');
    assert.equal(registrationReadiness(store.getSnapshot().data, s.purchases[0].id, NOW).label, 'Data unavailable - needs review');
    assert.equal((await readRegistrationScreen(store, s.purchases[0].id, options())).ok, false);
    const out = applyRegistration(store.getSnapshot().data, request(store.getSnapshot().data, { kind: 'note', fields: { text: 'Must not save' } }), NOW);
    assert.equal(out.result.ok, false); assert.equal(out.state, store.getSnapshot().data); assert.equal(memory.raw, raw); assert.deepEqual(readState(raw).registration, d);
  });
}

test('legacy missing schedule and unassigned/retired checklist are never replaced to pass readiness', () => {
  const s = priorModules(); s.collections = { ...s.collections!, revisions: {}, attempts: [], payments: [], allocations: [], receipts: [], events: [], recovery: [] };
  delete s.purchases[0].schedule; delete s.attempts[0].request.paymentPlan;
  const c = s.documents.cases[0]; c.checklist = null; c.assignedAt = null; c.currentSubmissions = {}; c.currentSummaryId = null;
  s.documents.submissions = []; s.documents.reviews = []; s.documents.summaries = []; s.documents.acknowledgements = []; s.documents.events = []; s.documents.operations = [];
  for (const v of s.documents.checklists) { v.status = 'Retired'; v.retiredAt = NOW; }
  delete s.registration;
  const loaded = readState(JSON.stringify(s)), ready = registrationReadiness(loaded, s.purchases[0].id, NOW);
  assert.equal(ready.label, 'Pending items'); assert.equal(ready.conditions.documents.reason, 'Checklist not assigned.'); assert.equal(ready.conditions.financial.schedule, 'Payment schedule not configured'); assert.ok(ready.conditions.financial.outstanding! > 0);
  assert.equal(loaded.purchases[0].schedule, undefined); assert.deepEqual(loaded.documents, s.documents); assert.equal(loaded.registration!.cases.length, 0); assert.deepEqual(readState(JSON.stringify(loaded)), loaded);
});

test('unreadable and unsupported saves retain their original bytes and expose a recoverable blocker', () => {
  for (const raw of ['{broken-json', JSON.stringify({ ...handoverFixture().s, registration: { version: 99, originalValue: 'Keep for investigation' } })]) {
    const memory = new Memory(raw), store = new DemoStore(memory); assert.ok(store.getSnapshot().error); assert.equal(memory.raw, raw); assert.equal(memory.writes, 0);
    store.refresh(); assert.equal(memory.raw, raw); assert.equal(memory.writes, 0);
  }
});

test('seeded Booked inventory and empty browsing never manufacture D09 coordination records', async () => {
  const s = setDemoMode(newState(), 'documents'); delete s.registration;
  assert.ok(s.catalog.plots.some(p => p.initialStatus === 'Booked')); const store = new DemoStore(new Memory(s));
  const list = await readRegistrationList(store, options()); assert.ok(list.ok); assert.deepEqual(list.value, []); assert.deepEqual(registrationState(store.getSnapshot().data), newRegistration());
});
