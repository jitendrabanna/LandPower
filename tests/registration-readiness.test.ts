import test from 'node:test';
import assert from 'node:assert/strict';
import { confirmBooking, newState } from '../src/domain/booking.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { currentPrice } from '../src/domain/offers.ts';
import { bookingPlan, planSelection } from '../src/domain/paymentPlans.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import { applyDocument, readiness } from '../src/domain/documents.ts';
import { applyInstalment, clearRecovery, collectionProjection, paymentPreview, rememberPayment } from '../src/domain/collections.ts';
import { applyBank } from '../src/domain/bank.ts';
import { bankActor, emptyBankUpdate } from '../src/domain/bankShared.ts';
import { registrationReadiness } from '../src/domain/registrationReadiness.ts';
import { readRegistrationReadiness } from '../src/services/mockRegistrationReadinessService.ts';
import { DemoStore } from '../src/persistence/demoStorage.ts';
import type { DemoMode, DemoState } from '../src/domain/types.ts';
import type { DocumentAction } from '../src/domain/documentTypes.ts';
import type { BankAction } from '../src/domain/bankTypes.ts';

const BOOKED = '2026-11-01T06:00:00.000Z';
const NOW = '2026-11-24T09:00:00.000Z';
const bookingId = (s: DemoState) => s.purchases[0].id;
const project = (s: DemoState) => registrationReadiness(s, bookingId(s), NOW);

function purchase(total = 100000000, configured = true): DemoState {
  const s = newState();
  s.catalog.marketing!.campaigns.forEach(c => { c.status = 'Paused'; });
  const p = s.catalog.plots.find(p => p.id === 'B-01')!;
  Object.assign(p, { area: 1, dimensions: '3 × 3', rate: total, premium: 0 });
  if (!configured) {
    s.finance.versions[0].status = 'Retired';
    s.finance.defaults.forEach(d => { d.familyId = null; });
  }
  const out = confirmBooking(s, {
    requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch,
    profileId: s.profileId, customer: s.profiles.find(p => p.id === s.profileId)!,
    ventureId: p.ventureId, plotId: p.id, funding: 'self', bank: 'Demo Bank A',
    quote: quoteFor(p, s), paymentPlan: bookingPlan(planSelection(s, p.ventureId, currentPrice(p, s)), BOOKED),
  }, BOOKED);
  assert.ok(out.purchase, out.error);
  return out.state;
}

function document(s: DemoState, action: DocumentAction, fields: Record<string, unknown> = {}): DemoState {
  const c = s.documents.cases[0];
  const out = applyDocument(s, {
    requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch,
    actorId: s.workspace.context.mode === 'documents' ? 'documentation-team' : s.profileId,
    action, caseId: c.id, expectedRevision: c.revision, fields,
  }, NOW);
  assert.ok(out.result.ok, JSON.stringify(out.result));
  return out.state;
}

function acceptedSamples(s = purchase()): DemoState {
  for (const item of s.documents.cases[0].checklist!.requirements.filter(r => r.required)) {
    s = setDemoMode(s, 'customer');
    s = document(s, 'submit', { itemId: item.id, sampleAssetId: `sample-${item.category}-a` });
    const submissionId = s.documents.cases[0].currentSubmissions[item.id];
    s = setDemoMode(s, 'documents');
    s = document(s, 'review', { itemId: item.id, submissionId, decision: 'Accepted for demo', correction: '', internalNote: 'PRIVATE REVIEW NOTE' });
  }
  return setDemoMode(s, 'customer');
}

function payNext(s: DemoState): DemoState {
  const r = { intent: { ...paymentPreview(s, bookingId(s), NOW).intent, requestId: createRequestId() }, contextEpoch: s.workspace.context.epoch };
  const out = applyInstalment(rememberPayment(s, r, NOW), r, NOW);
  assert.ok(out.result.ok && out.result.value.status === 'Succeeded');
  return clearRecovery(out.state, r);
}

function settle(s: DemoState): DemoState {
  while (collectionProjection(s, bookingId(s), NOW).financial!.nextDue) s = payNext(s);
  return s;
}

test('readiness uses the whole verified balance, even when all instalments are future and currently due is zero', () => {
  const s = acceptedSamples();
  assert.equal(collectionProjection(s, bookingId(s), NOW).financial!.currentlyDue, 0);
  const result = project(s);
  assert.equal(result.label, 'Pending items');
  assert.equal(result.conditions.booking.state, 'met');
  assert.equal(result.conditions.documents.state, 'met');
  assert.deepEqual([result.conditions.financial.total, result.conditions.financial.collected, result.conditions.financial.outstanding], [100000000, 5000000, 95000000]);
  assert.deepEqual(project(setDemoMode(s, 'documents')), result);
});

test('all valid remaining collections and current Required acceptances are ready without optional submissions or summary acknowledgement', () => {
  const s = settle(acceptedSamples());
  const before = structuredClone(s);
  const result = project(s);
  assert.equal(result.label, 'Ready for demo registration');
  assert.equal(result.conditions.financial.collected, 100000000);
  assert.equal(result.conditions.financial.outstanding, 0);
  assert.deepEqual([result.conditions.documents.accepted, result.conditions.documents.required], [2, 2]);
  assert.equal(s.documents.submissions.length, 2);
  assert.equal(s.documents.summaries.length, 0);
  assert.equal(s.documents.acknowledgements.length, 0);
  assert.deepEqual(s, before);
});

test('one paise blocks readiness; a valid INR 40,000 original payment needs no instalment rows', () => {
  let tiny = acceptedSamples(purchase(5000001));
  assert.equal(project(tiny).conditions.financial.outstanding, 1);
  assert.equal(project(tiny).label, 'Pending items');
  tiny = payNext(tiny);
  assert.equal(project(tiny).label, 'Ready for demo registration');
  for (const legacy of [false, true]) {
    const small = acceptedSamples(purchase(4000000));
    if (legacy) { delete small.purchases[0].schedule; delete small.attempts[0].request.paymentPlan; }
    assert.equal(project(small).conditions.financial.schedule, 'No instalments required');
    assert.equal(project(small).label, 'Ready for demo registration');
    assert.equal(small.collections!.payments.length, 0);
  }
});

test('a missing schedule with a verified positive balance stays pending, without invented dues or rows', () => {
  const legacy = acceptedSamples(purchase());
  delete legacy.purchases[0].schedule;
  delete legacy.attempts[0].request.paymentPlan;
  const unconfigured = acceptedSamples(purchase(100000000, false));
  for (const s of [legacy, unconfigured]) {
    const result = project(s);
    assert.equal(result.label, 'Pending items');
    assert.equal(result.conditions.financial.outstanding, 95000000);
    assert.equal(result.conditions.financial.schedule, 'Payment schedule not configured');
    assert.match(result.conditions.financial.reason, /Payment schedule not configured/);
  }
});

test('unassigned and incomplete current Required samples remain pending; replacement invalidates readiness but later templates do not', () => {
  const unassigned = purchase(4000000);
  unassigned.documents.cases[0].checklist = null;
  unassigned.documents.cases[0].assignedAt = null;
  assert.equal(project(unassigned).conditions.documents.state, 'pending');
  assert.equal(project(unassigned).conditions.documents.required, null);
  let s = acceptedSamples(purchase(4000000));
  s.documents.checklists.find(v => v.ventureId === s.purchases[0].ventureId)!.name = 'Later template title';
  assert.equal(project(s).label, 'Ready for demo registration');
  const itemId = s.documents.cases[0].checklist!.requirements[0].id;
  s = document(s, 'submit', { itemId, sampleAssetId: 'sample-customer-b' });
  assert.equal(project(s).label, 'Pending items');
  assert.equal(project(s).conditions.documents.accepted, 1);
  const submissionId = s.documents.cases[0].currentSubmissions[itemId];
  s = document(setDemoMode(s, 'documents'), 'review', { itemId, submissionId, decision: 'Needs correction', correction: 'Use the fictional variant with complete context.', internalNote: '' });
  assert.equal(project(s).conditions.documents.state, 'pending');
  assert.equal(s.documents.reviews.filter(r => r.decision === 'Accepted for demo').length, 2);
});

test('invalid checklist, current submission or exact review evidence is unavailable, never an empty or foreign acceptance', () => {
  const good = acceptedSamples(purchase(4000000));
  const changes: ((s: DemoState) => void)[] = [
    s => { s.documents.cases[0].checklist!.requirements = []; },
    s => { s.documents.cases[0].checklist!.requirements.forEach(r => { r.required = false; }); },
    s => { s.documents.cases[0].currentSubmissions['meadows-customer'] = 'missing'; },
    s => { s.documents.submissions[0].actorId = 'meera'; },
    s => { s.documents.submissions[0].sampleAssetId = 'unknown'; },
    s => { s.documents.reviews[0].caseId = 'foreign-case'; },
    s => { s.documents.reviews[0].itemId = 'foreign-item'; },
    s => { s.documents.reviews[0].submissionId = 'missing-submission'; },
    s => { s.documents.cases[0].checklist!.sourceVersionId = ''; },
    s => { s.documents.reviews.push(structuredClone(s.documents.reviews[0])); },
    s => { s.documents.cases.push(structuredClone(s.documents.cases[0])); },
  ];
  for (const change of changes) {
    const s = structuredClone(good); change(s); const before = structuredClone(s);
    assert.equal(project(s).label, 'Data unavailable - needs review');
    assert.equal(project(s).conditions.documents.state, 'unavailable');
    assert.deepEqual(s, before);
  }
  const crossed = structuredClone(good); crossed.documents.reviews[0].caseId = 'foreign-case';
  assert.throws(() => readiness(crossed, crossed.documents.cases[0]), /review evidence/);
});

test('unknown payment evidence takes precedence over known pending documents and never becomes a zero balance', () => {
  const paid = payNext(purchase());
  for (const key of ['receipts', 'allocations', 'events'] as const) {
    const s = structuredClone(paid); s.collections![key] = [];
    const result = project(s);
    assert.equal(result.conditions.documents.state, 'pending');
    assert.equal(result.conditions.financial.state, 'unavailable');
    assert.equal(result.conditions.financial.outstanding, null);
    assert.equal(result.label, 'Data unavailable - needs review');
  }
  const original = purchase(); original.attempts = [];
  assert.equal(project(original).conditions.booking.state, 'unavailable');
  assert.equal(project(original).label, 'Data unavailable - needs review');
});

function bank(s: DemoState, action: BankAction, fields: Record<string, unknown> = {}): DemoState {
  const r = s.bankLoans!.referrals[0];
  const out = applyBank(s, { contextEpoch: s.workspace.context.epoch, intent: {
    requestId: createRequestId(), generation: s.generation, actorId: bankActor(s), action, fields,
    ...(action === 'create' ? { origin: { kind: 'booking' as const, id: bookingId(s) } } : { referralId: r.id, versionId: r.currentVersionId, expectedRevision: r.revision }),
  } }, NOW);
  assert.ok(out.result.ok, JSON.stringify(out.result)); return out.state;
}

test('real D08 sanction and reported disbursement do not satisfy or change the financial condition', () => {
  let s = acceptedSamples(); const expected = project(s), financial = structuredClone(s.collections);
  s = bank(s, 'create', { bankId: 'hdfc-demo', requestedAmount: 95000000, note: 'Fictional fixture' });
  s = bank(s, 'authorise-submit', { confirmed: true });
  for (const kind of ['Under review', 'Sanctioned', 'Disbursement reported'] as const) {
    s.bankLoans!.nextUpdate = { ...emptyBankUpdate(), referralId: s.bankLoans!.referrals[0].id, kind, amount: kind === 'Under review' ? null : 95000000 };
    s = bank(s, 'refresh');
  }
  assert.equal(s.bankLoans!.referrals[0].disbursement!.amount, 95000000);
  assert.deepEqual(project(s), expected);
  assert.deepEqual(s.collections, financial);
});

test('only Documentation and the owner receive readiness; seeded Booked inventory and foreign ownership confer no access', () => {
  const s = acceptedSamples();
  for (const mode of ['staff', 'marketing', 'sales', 'finance'] as DemoMode[]) assert.throws(() => project(setDemoMode(s, mode)), /active profile/);
  const foreign = structuredClone(s); foreign.profileId = 'meera';
  assert.throws(() => project(foreign), /active profile/);
  assert.throws(() => registrationReadiness(newState(), 'B-03', NOW), /active profile/);
  const duplicated = structuredClone(s); duplicated.purchases.push(structuredClone(s.purchases[0]));
  assert.equal(project(setDemoMode(duplicated, 'documents')).label, 'Data unavailable - needs review');
});

class Memory {
  raw: string; writes = 0;
  constructor(s: DemoState) { this.raw = JSON.stringify(s); }
  getItem() { return this.raw; }
  setItem(_key: string, value: string) { this.raw = value; this.writes++; }
}
const options = () => ({ signal: new AbortController().signal, delay: async () => {}, now: () => NOW });

test('readiness services return no private records, create nothing and consume no scenario', async () => {
  const s = acceptedSamples();
  s.nextPayment = s.workspace.nextSave = s.workspace.nextMarketing = s.sales.nextAction = s.finance.nextAction = s.documents.nextAction = s.collections!.nextPayment = s.bankLoans!.nextRequest = 'failure';
  const memory = new Memory(s), store = new DemoStore(memory), raw = memory.raw, writes = memory.writes;
  const result = await readRegistrationReadiness(store, bookingId(s), options());
  assert.ok(result.ok);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE|internalNote|reviewer|requestId|bankLoans|nextAction|paymentId/);
  assert.equal(memory.raw, raw); assert.equal(memory.writes, writes);
});

test('delayed readiness reads cannot populate a new customer or survive a profile switch away/back or reset', async () => {
  for (const change of ['profile', 'customer', 'reset']) {
    const s = acceptedSamples(), store = new DemoStore(new Memory(s));
    let release!: () => void;
    const pending = readRegistrationReadiness(store, bookingId(s), { ...options(), delay: () => new Promise<void>(r => { release = r; }) });
    await Promise.resolve();
    if (change === 'reset') store.reset();
    else if (change === 'profile') store.update(s => setDemoMode(setDemoMode(s, 'documents'), 'customer'));
    else store.update(s => ({ ...s, profileId: 'meera', workspace: { ...s.workspace, context: { ...s.workspace.context, epoch: s.workspace.context.epoch + 1 } } }));
    release();
    const result = await pending;
    assert.ok(!result.ok && result.code === 'cancelled');
  }
});
