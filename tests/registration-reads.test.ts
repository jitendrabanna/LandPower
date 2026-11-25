import test from 'node:test';
import assert from 'node:assert/strict';
import { handoverFixture } from './handoverFixture.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import { applySales } from '../src/domain/sales.ts';
import { applyBank } from '../src/domain/bank.ts';
import { bankActor, emptyBankUpdate } from '../src/domain/bankShared.ts';
import { bankDetail } from '../src/domain/bankViews.ts';
import { collectionAccess } from '../src/domain/collections.ts';
import { registrationPurchaseContext } from '../src/domain/registrationPurchaseContext.ts';
import { registrationAcknowledgementRead, registrationAppointmentRead, registrationCaseList, registrationCaseRead, registrationConfirmationRead, registrationHandoverSummaryRead, registrationPublicHistory, registrationSampleRead, registrationStaffHandoverRead } from '../src/domain/registrationReads.ts';
import { proposeRegistrationAppointment } from '../src/domain/registrationAppointments.ts';
import { proposeDemoRegistration } from '../src/domain/registrationCompletion.ts';
import { reviewRegistrationEvidence } from '../src/domain/registrationEvidence.ts';
import { proposeHandoverSummary } from '../src/domain/handoverSummaries.ts';
import { proposeHandoverAcknowledgement, proposeStaffHandover, reviewStaffHandover } from '../src/domain/handoverCompletion.ts';
import { readRegistrationPurchaseContext } from '../src/services/mockRegistrationContextService.ts';
import { DemoStore } from '../src/persistence/demoStorage.ts';
import { demoPlainText } from '../src/utils/demoPlainText.ts';
import type { DemoMode, DemoState } from '../src/domain/types.ts';
import type { BankAction, BankRequest, ReferralOrigin } from '../src/domain/bankTypes.ts';
import type { RegistrationReadModel, RegistrationSampleTarget } from '../src/domain/registrationReadTypes.ts';
import type { HandoverSummaryAction } from '../src/domain/handoverSummaryTypes.ts';

const NOW = '2026-11-24T10:00:00.000Z', DONE = '2026-11-24T12:00:00.000Z';
function fixture(plotId = 'B-01', base?: DemoState) {
  const f = handoverFixture(plotId, base), p = f.s.purchases.find(p => p.id === f.scope.bookingId)!;
  const target = { caseId: f.scope.caseId, bookingId: f.scope.bookingId };
  const data: RegistrationReadModel = { cases: [{ id: target.caseId, bookingId: p.id, customerId: p.profileId, ventureId: p.ventureId, plotId: p.plot.id, createdAt: NOW, createdBy: 'documentation-team', revision: 0 }], appointments: [], registrations: [], summaries: { families: [], versions: [] }, completions: { handovers: [], acknowledgements: [] } };
  const scope = { ...target, registrationRecorded: false };
  const context = () => ({ requestId: createRequestId(), generation: f.s.generation, contextEpoch: f.s.workspace.context.epoch, actorId: 'documentation-team' });
  data.appointments = proposeRegistrationAppointment(f.s, [], scope, { ...context(), action: 'schedule', fields: { dateTime: '2026-11-25T10:00', venue: 'Fictional appointment room', instructions: 'PUBLIC MEETING INSTRUCTION', privateNote: 'PRIVATE APPOINTMENT NOTE' } }, NOW).appointments;
  const a = data.appointments[0];
  const registered = proposeDemoRegistration(f.s, [], data.appointments, { ...scope, revision: 0 }, { ...context(), expectedCaseRevision: 0, evidenceFingerprint: reviewRegistrationEvidence(f.s, p.id, DONE).fingerprint, appointmentChoice: { kind: 'cancel', appointmentId: a.id, expectedRevision: a.revision, reason: 'PUBLIC UNUSED SLOT REASON' }, fields: { confirmed: true, confirmationSample: { id: 'demo-registration-confirmation', version: 1 } } }, DONE);
  data.registrations = [registered.record]; data.appointments = registered.appointments;
  return { s: f.s, data, target };
}
type Fixture = ReturnType<typeof fixture>;
function summary(f: Fixture, action: HandoverSummaryAction, fields = {}) {
  const family = f.data.summaries.families.find(v => v.caseId === f.target.caseId), v = f.data.summaries.versions.find(v => v.id === family?.currentDraftId);
  f.data.summaries = proposeHandoverSummary(f.s, f.data.registrations, f.data.summaries, { ...f.target, handedOverSummaryId: null }, {
    requestId: createRequestId(), generation: f.s.generation, contextEpoch: f.s.workspace.context.epoch, actorId: 'documentation-team', action,
    expectedFamilyRevision: family?.revision ?? null, ...(action === 'generate' || action === 'replace' ? {} : { versionId: v?.id, expectedVersionRevision: v?.revision }), fields,
  }, DONE).summaries;
}
function published(f = fixture()): Fixture {
  summary(f, 'generate'); summary(f, 'save', { publicNote: 'PUBLIC HANDOVER NOTE', sample: { id: 'demo-handover-information', version: 1 } }); summary(f, 'share'); return f;
}
function completed(f = published()): Fixture {
  const scope = { ...f.target, revision: 0 }, terms = reviewStaffHandover(f.s, f.data.registrations, f.data.summaries, f.data.completions, scope, DONE).terms;
  f.data.completions = proposeStaffHandover(f.s, f.data.registrations, f.data.summaries, f.data.completions, scope, { ...terms, requestId: createRequestId(), generation: f.s.generation, contextEpoch: f.s.workspace.context.epoch, actorId: 'documentation-team', action: 'record-handover', fields: { confirmed: true } }, DONE).completions;
  f.s = setDemoMode(f.s, 'customer'); const h = f.data.completions.handovers[0];
  f.data.completions = proposeHandoverAcknowledgement(f.s, f.data.registrations, f.data.summaries, f.data.completions, scope, { ...f.target, requestId: createRequestId(), generation: f.s.generation, contextEpoch: f.s.workspace.context.epoch, actorId: f.s.profileId, action: 'acknowledge-handover', handoverId: h.id, handoverFingerprint: h.integrity, summaryId: h.summary.id, summaryFingerprint: h.summary.contentFingerprint, fields: { confirmed: true } }, DONE).completions;
  return f;
}
function bank(s: DemoState, action: BankAction, fields = {}, referralId?: string, origin?: ReferralOrigin) {
  const r = s.bankLoans!.referrals.find(r => r.id === referralId);
  const request: BankRequest = { contextEpoch: s.workspace.context.epoch, intent: { requestId: createRequestId(), generation: s.generation, actorId: bankActor(s), action, fields, ...(origin ? { origin } : {}), ...(r ? { referralId: r.id, versionId: r.currentVersionId, expectedRevision: r.revision } : {}) } };
  const out = applyBank(s, request, DONE); assert.ok(out.result.ok, JSON.stringify(out.result));
  return { s: out.state, id: out.result.value.referralId };
}
function addBank(s: DemoState, origin: ReferralOrigin, bankId = 'hdfc-demo') {
  return bank(setDemoMode(s, 'customer'), 'create', { bankId, requestedAmount: 1000000, note: 'BANK PACKET PRIVATE TO D09' }, undefined, origin);
}
function update(s: DemoState, id: string, kind: NonNullable<DemoState['bankLoans']>['nextUpdate']['kind']) {
  s = structuredClone(s); s.bankLoans!.nextUpdate = { ...emptyBankUpdate(), referralId: id, kind, amount: 1000000, question: 'QUERY CONTENT NOT FOR D09', reason: 'DECISION REASON NOT FOR D09' };
  return bank(s, 'refresh', {}, id).s;
}
function enquiry(s: DemoState) {
  s = setDemoMode(s, 'customer'); const p = s.purchases[0];
  const customer = s.profiles.find(p => p.id === s.profileId)!;
  const out = applySales(s, { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, actorId: s.profileId, action: 'create', fields: { customerId: s.profileId, ventureId: p.ventureId, plotId: p.plot.id, contact: { name: customer.name, email: customer.email, mobile: customer.mobile }, message: 'Private-to-Sales context' } }, DONE);
  assert.ok(out.result.ok, JSON.stringify(out.result)); return { s: out.state, id: out.result.value.enquiryId };
}

test('D09 context contains only accepted identity, narrow verified finances and per-bank public status', () => {
  const f = fixture(); let created = addBank(f.s, { kind: 'booking', id: f.target.bookingId });
  let s = bank(created.s, 'authorise-submit', { confirmed: true }, created.id).s;
  s = update(s, created.id, 'Under review'); s = update(s, created.id, 'More information required');
  const firstId = created.id; created = addBank(s, { kind: 'booking', id: f.target.bookingId }, 'idbi-demo');
  s = bank(created.s, 'authorise-submit', { confirmed: true }, created.id).s;
  s = update(s, created.id, 'Under review'); s = update(s, created.id, 'Sanctioned'); s = update(s, created.id, 'Disbursement reported'); s = update(s, created.id, 'Unavailable');
  s = bank(setDemoMode(s, 'finance'), 'note', { text: 'PRIVATE FINANCE BANK NOTE' }, firstId).s;
  s = setDemoMode(s, 'documents'); const before = structuredClone(s), view = registrationPurchaseContext(s, f.target.bookingId, DONE);
  assert.deepEqual([view.financial.acceptedSaleAmount, view.financial.verifiedCollected, view.financial.verifiedOutstanding], [4000000, 4000000, 0]);
  assert.equal(view.financial.evidenceValid, true); assert.equal(view.banks.referrals.length, 2);
  assert.equal(view.banks.referrals[0].stage, 'More information required (Demo)');
  assert.equal(view.banks.referrals[1].stage, 'Sanctioned (Demo)'); assert.equal(view.banks.referrals[1].availability, 'Latest update unavailable');
  assert.equal(view.banks.referrals[1].lastKnownUpdate!.at, DONE);
  assert.doesNotMatch(JSON.stringify(view), /BANK PACKET|QUERY CONTENT|PRIVATE|DECISION REASON|requestedAmount|disbursement|sanctioned|bankReference|grant|queryId|paymentId|receiptId|allocations|recovery|requestId/);
  assert.throws(() => bankDetail(s, firstId), /profile/); assert.throws(() => collectionAccess(s, f.target.bookingId), /Finance|profile/);
  assert.deepEqual(s, before);
});

test('same customer’s other purchase and unlinked enquiry referrals never enter a purchase bank summary', () => {
  const f = fixture(), second = handoverFixture('B-02', f.s);
  let out = addBank(second.s, { kind: 'booking', id: f.target.bookingId }); const wanted = out.id;
  out = addBank(out.s, { kind: 'booking', id: second.scope.bookingId });
  const e = enquiry(out.s); out = addBank(e.s, { kind: 'enquiry', id: e.id }, 'idbi-demo');
  let s = setDemoMode(out.s, 'documents');
  assert.deepEqual(registrationPurchaseContext(s, f.target.bookingId, DONE).banks.referrals.map(r => r.referralId), [wanted]);
  assert.equal(registrationPurchaseContext(s, second.scope.bookingId, DONE).banks.referrals.length, 1);
  s = bank(setDemoMode(s, 'finance'), 'link', { bookingId: f.target.bookingId }, out.id).s;
  const refs = registrationPurchaseContext(setDemoMode(s, 'documents'), f.target.bookingId, DONE).banks.referrals;
  assert.deepEqual(refs.map(r => r.referralId), [wanted, out.id]);
});

test('invalid ownership or conflicting referral links are withheld without leaking the affected packet', () => {
  const f = fixture(), other = handoverFixture('B-02', f.s), added = addBank(other.s, { kind: 'booking', id: f.target.bookingId });
  const s = setDemoMode(added.s, 'documents'), first = s.bankLoans!.referrals[0];
  first.bookingLink = { bookingId: other.scope.bookingId, at: DONE, actorId: 'finance-team' };
  const view = registrationPurchaseContext(s, f.target.bookingId, DONE);
  assert.equal(view.banks.referrals.length, 0); assert.ok(view.banks.issue); assert.equal(view.financial.verifiedOutstanding, 0);
  assert.doesNotMatch(JSON.stringify(view), /BANK PACKET|bankReference|requestedAmount/);
  first.bookingLink = null; first.customerId = 'meera';
  const invalid = registrationPurchaseContext(s, f.target.bookingId, DONE);
  assert.equal(invalid.banks.referrals.length, 0); assert.ok(invalid.banks.issue);
});

test('D04 verified enquiry conversion supplies the purchase alias; broken one-sided links do not grant access', () => {
  const f = fixture(), e = enquiry(f.s), created = addBank(e.s, { kind: 'enquiry', id: e.id });
  assert.equal(registrationPurchaseContext(setDemoMode(created.s, 'documents'), f.target.bookingId, DONE).banks.referrals.length, 0);
  const sales = setDemoMode(created.s, 'sales'), enquiryRecord = sales.sales.enquiries.find(v => v.id === e.id)!;
  const linked = applySales(sales, { requestId: createRequestId(), generation: sales.generation, contextEpoch: sales.workspace.context.epoch, actorId: 'sales-team', action: 'link', enquiryId: e.id, expectedRevision: enquiryRecord.revision, fields: { purchaseId: f.target.bookingId } }, DONE);
  assert.ok(linked.result.ok, JSON.stringify(linked.result));
  const s = setDemoMode(linked.state, 'documents'), before = structuredClone(s);
  assert.deepEqual(registrationPurchaseContext(s, f.target.bookingId, DONE).banks.referrals.map(v => v.referralId), [created.id]);
  assert.deepEqual(s, before);
  delete s.purchases[0].enquiryId;
  const broken = registrationPurchaseContext(s, f.target.bookingId, DONE);
  assert.equal(broken.banks.referrals.length, 0); assert.ok(broken.banks.issue);
});

test('legacy assistance remains a historical fictional bank choice, not inferred authorisation or submission', () => {
  const f = handoverFixture('B-01', undefined, 'bank'), s = f.s, before = structuredClone(s);
  const context = registrationPurchaseContext(s, f.scope.bookingId, DONE);
  assert.equal(context.banks.legacyAssistance!.bank, 'Demo Bank A'); assert.match(context.banks.legacyAssistance!.label, /does not establish bank submission/);
  assert.equal(context.banks.referrals.length, 0); assert.equal(s.bankLoans!.grants.length, 0); assert.deepEqual(s, before);
});

test('readiness and financial projection distinguish unknown evidence from valid zero; no ledger is returned', () => {
  const f = fixture(); f.s.collections!.revisions[f.target.bookingId] = 7;
  const view = registrationPurchaseContext(f.s, f.target.bookingId, DONE);
  assert.equal(view.financial.evidenceValid, false); assert.equal(view.financial.verifiedCollected, null); assert.equal(view.financial.verifiedOutstanding, null);
  assert.equal(view.readiness.label, 'Data unavailable - needs review'); assert.doesNotMatch(JSON.stringify(view), /receipts|attempts|payments|allocations/);
});

test('case, direct detail, print and every child lookup enforce role and owner before returning protected data', () => {
  const f = completed(), d = f.data, t = f.target;
  const calls = (s: DemoState, target = t) => [
    () => registrationCaseRead(s, d, target, DONE), () => registrationPublicHistory(s, d, target, DONE),
    () => registrationAppointmentRead(s, d, target, d.appointments[0].id, DONE),
    () => registrationConfirmationRead(s, d, target, d.registrations[0].id, DONE),
    () => registrationHandoverSummaryRead(s, d, target, d.summaries.versions[0].id),
    () => registrationStaffHandoverRead(s, d, target, d.completions.handovers[0].id, DONE),
    () => registrationAcknowledgementRead(s, d, target, d.completions.acknowledgements[0].id, DONE),
    () => registrationSampleRead(s, d, target, { kind: 'handover-information', summaryId: d.summaries.versions[0].id, assetId: 'demo-handover-information', assetVersion: 1 }),
  ];
  for (const read of calls(f.s)) assert.doesNotThrow(read);
  for (const mode of ['staff', 'marketing', 'sales', 'finance'] as DemoMode[]) for (const read of calls(setDemoMode(f.s, mode))) assert.throws(read, /unavailable/);
  const other = structuredClone(f.s); other.profileId = 'meera'; for (const read of calls(other)) assert.throws(read, /unavailable/);
  for (const read of calls(f.s, { ...t, caseId: 'foreign-case' })) assert.throws(read, /selected purchase/);
});

test('two purchases of the same customer cannot substitute any child or fixture across cases', () => {
  const a = completed(), b = completed(published(fixture('B-02', a.s)));
  const d: RegistrationReadModel = { cases: [...a.data.cases, ...b.data.cases], appointments: [...a.data.appointments, ...b.data.appointments], registrations: [...a.data.registrations, ...b.data.registrations], summaries: { families: [...a.data.summaries.families, ...b.data.summaries.families], versions: [...a.data.summaries.versions, ...b.data.summaries.versions] }, completions: { handovers: [...a.data.completions.handovers, ...b.data.completions.handovers], acknowledgements: [...a.data.completions.acknowledgements, ...b.data.completions.acknowledgements] } };
  assert.notEqual(a.target.bookingId, b.target.bookingId);
  assert.throws(() => registrationAppointmentRead(b.s, d, a.target, b.data.appointments[0].id), /selected case/);
  assert.throws(() => registrationConfirmationRead(b.s, d, a.target, b.data.registrations[0].id), /selected case/);
  assert.throws(() => registrationHandoverSummaryRead(b.s, d, a.target, b.data.summaries.versions[0].id), /selected case/);
  assert.throws(() => registrationStaffHandoverRead(b.s, d, a.target, b.data.completions.handovers[0].id), /selected case/);
  assert.throws(() => registrationAcknowledgementRead(b.s, d, a.target, b.data.completions.acknowledgements[0].id), /selected case/);
  assert.throws(() => registrationSampleRead(b.s, d, a.target, { kind: 'handover-information', summaryId: b.data.summaries.versions[0].id, assetId: 'demo-handover-information', assetVersion: 1 }), /selected case/);
  assert.throws(() => registrationCaseRead(b.s, d, { caseId: a.target.caseId, bookingId: b.target.bookingId }), /selected purchase/);
});

test('customer projections and allowlisted timeline exclude private notes, request data, Drafts and discarded summaries', () => {
  const f = published(); summary(f, 'replace'); summary(f, 'save', { publicNote: 'DISCARDED PRIVATE DRAFT' }); summary(f, 'discard', { confirmed: true });
  summary(f, 'replace'); summary(f, 'save', { publicNote: 'UNPUBLISHED PRIVATE DRAFT' });
  Object.assign(f.data.cases[0], { privateNote: 'CASE PRIVATE NOTE', recovery: { requestId: 'SECRET' }, audit: 'PRIVATE AUDIT' });
  Object.assign(f.data.appointments[0], { privateNote: 'APPOINTMENT PRIVATE NOTE' });
  const s = setDemoMode(f.s, 'customer'), before = structuredClone(f);
  const view = registrationCaseRead(s, f.data, f.target, DONE);
  assert.equal(view.summaries.length, 1); assert.match(JSON.stringify(view), /PUBLIC HANDOVER NOTE/);
  assert.match(JSON.stringify(view.appointments), /PUBLIC UNUSED SLOT REASON|PUBLIC MEETING INSTRUCTION/);
  assert.doesNotMatch(JSON.stringify(view), /PRIVATE|requestId|recovery|audit|fingerprint|evidenceFingerprint|integrity|paymentId|receiptId/);
  assert.equal(view.timeline.filter(e => e.kind === 'handover-summary-shared').length, 1);
  assert.equal(view.timeline.some(e => e.kind === 'handover-recorded'), false);
  assert.deepEqual(f, before);
});

test('public history respects equal-time causal ordering and contains only controlled real business actions', () => {
  const f = completed(), before = structuredClone(f);
  const events = registrationPublicHistory(f.s, f.data, f.target, DONE);
  assert.deepEqual(events.map(e => e.kind), ['appointment-scheduled', 'appointment-cancelled', 'registration-recorded', 'handover-summary-shared', 'handover-recorded', 'handover-acknowledged']);
  assert.equal(events[1].publicReason, 'PUBLIC UNUSED SLOT REASON');
  assert.doesNotMatch(JSON.stringify(events), /PRIVATE|requestId|actorId|summaryFingerprint|bank|allocation/);
  assert.deepEqual(f, before);
});

test('contextual fixture previews require an owned permitted version and exact allowlisted ID/version', () => {
  const f = published(), q = f.data.summaries.versions[0], r = f.data.registrations[0], customer = setDemoMode(f.s, 'customer');
  for (const sample of [{ kind: 'registration-confirmation' as const, recordId: r.id, assetId: 'demo-registration-confirmation', assetVersion: 1 }, { kind: 'handover-information' as const, summaryId: q.id, assetId: 'demo-handover-information', assetVersion: 1 }]) {
    assert.match(registrationSampleRead(customer, f.data, f.target, sample).text, /^DEMO SAMPLE - NOT A REAL DOCUMENT/);
    for (const change of [{ assetVersion: 2 }, { assetId: 'https://example.invalid/sample' }, { assetId: 'C:\\private.txt' }, { bytes: 'upload' }]) assert.throws(() => registrationSampleRead(customer, f.data, f.target, { ...sample, ...change } as RegistrationSampleTarget), /fixture|reference|unavailable/);
  }
  summary(f, 'replace'); const draft = f.data.summaries.versions[1];
  assert.throws(() => registrationSampleRead(customer, f.data, f.target, { kind: 'handover-information', summaryId: draft.id, assetId: 'demo-handover-information', assetVersion: 1 }), /actually published/);
});

test('duplicate cases and cross-case or broken history references fail closed without repairs', () => {
  const f = fixture(), before = structuredClone(f);
  f.data.cases.push({ ...f.data.cases[0], id: 'duplicate-case' });
  assert.throws(() => registrationCaseList(f.s, f.data, DONE), /Duplicate coordination/);
  f.data.cases.pop(); f.data.appointments[0].history[1].before!.slot.venue = 'Unrecorded prior venue';
  assert.throws(() => registrationPublicHistory(f.s, f.data, f.target, DONE), /inconsistent predecessor/);
  assert.equal(f.data.appointments[0].history[1].before!.slot.venue, 'Unrecorded prior venue');
  assert.notDeepEqual(f, before);
  const inconsistent = fixture(); inconsistent.data.appointments[0].history[1].action = 'complete';
  assert.throws(() => registrationPublicHistory(inconsistent.s, inconsistent.data, inconsistent.target, DONE), /outcome history do not agree/);
});

test('Not started list projections create no case, completion or history', () => {
  const f = handoverFixture(), model: RegistrationReadModel = { cases: [], appointments: [], registrations: [], summaries: { families: [], versions: [] }, completions: { handovers: [], acknowledgements: [] } }, before = structuredClone(f.s);
  const list = registrationCaseList(f.s, model, DONE); assert.equal(list.length, 1); assert.equal(list[0].case, null);
  assert.deepEqual(model.cases, []); assert.deepEqual(f.s, before);
});

test('D09 form text rejects HTML/rich content but preserves ordinary plain characters', () => {
  for (const value of ['<script>alert(1)</script>', '<img src=x onerror=x>', '<!-- comment -->', '<!DOCTYPE html>', { html: '<p>text</p>' }]) assert.equal(demoPlainText(value, 500), false);
  assert.equal(demoPlainText('A & B < 5; fictional context', 500), true);
  const f = published(); summary(f, 'replace');
  assert.throws(() => summary(f, 'save', { publicNote: '<b>HTML</b>' }), /HTML is unavailable/);
  const a = f.data.appointments[0];
  assert.throws(() => proposeRegistrationAppointment(f.s, [], { ...f.target, registrationRecorded: false }, { requestId: createRequestId(), generation: f.s.generation, contextEpoch: f.s.workspace.context.epoch, actorId: 'documentation-team', action: 'schedule', fields: { dateTime: '2026-11-25T10:00', venue: '<b>Room</b>' } }, NOW), /HTML is unavailable/);
  assert.equal(a.status, 'Cancelled');
});

class Memory {
  raw: string; writes = 0; unavailable = false;
  constructor(s: DemoState) { this.raw = JSON.stringify(s); }
  getItem() { if (this.unavailable) throw Error('PRIVATE storage diagnostics'); return this.raw; }
  setItem(_key: string, value: string) { this.raw = value; this.writes++; }
}
const options = () => ({ signal: new AbortController().signal, delay: async () => {}, now: () => DONE });
test('async context service rechecks ownership, creates no history and consumes no scenario', async () => {
  const f = fixture(), s = f.s;
  s.nextPayment = s.workspace.nextSave = s.workspace.nextMarketing = s.sales.nextAction = s.finance.nextAction = s.documents.nextAction = s.collections!.nextPayment = s.bankLoans!.nextRequest = 'failure';
  const memory = new Memory(s), store = new DemoStore(memory), raw = memory.raw, writes = memory.writes;
  const out = await readRegistrationPurchaseContext(store, f.target.bookingId, options()); assert.ok(out.ok);
  assert.equal(memory.raw, raw); assert.equal(memory.writes, writes); assert.doesNotMatch(JSON.stringify(out), /nextAction|nextRequest|PRIVATE|requestId|bankLoans/);
  store.update(s => setDemoMode(s, 'finance'));
  const denied = await readRegistrationPurchaseContext(store, f.target.bookingId, options()); assert.ok(!denied.ok && denied.code === 'permission');
  memory.unavailable = true; const failed = await readRegistrationPurchaseContext(store, f.target.bookingId, options());
  assert.ok(!failed.ok && failed.code === 'storage'); assert.doesNotMatch(JSON.stringify(failed), /PRIVATE/);
});
test('delayed context reads cannot show the previous profile after owner switch, away/back or reset', async () => {
  for (const change of ['customer', 'profile', 'reset', 'abort']) {
    const f = fixture(), store = new DemoStore(new Memory(f.s)), controller = new AbortController(); let release!: () => void;
    const pending = readRegistrationPurchaseContext(store, f.target.bookingId, { ...options(), signal: controller.signal, delay: () => new Promise<void>(r => { release = r; }) });
    await Promise.resolve();
    if (change === 'reset') store.reset();
    else if (change === 'profile') store.update(s => setDemoMode(setDemoMode(s, 'finance'), 'documents'));
    else if (change === 'customer') store.update(s => ({ ...s, profileId: 'meera', workspace: { ...s.workspace, context: { ...s.workspace.context, epoch: s.workspace.context.epoch + 1 } } }));
    else controller.abort();
    release(); const result = await pending; assert.ok(!result.ok && result.code === 'cancelled');
    assert.doesNotMatch(JSON.stringify(result), /customerName|verifiedCollected|reference/);
  }
});
