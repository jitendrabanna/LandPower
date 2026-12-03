import { handoverFixture as fixture } from './handoverFixture.ts';
import { BRAND } from '../src/config/brand.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequestId } from '../src/domain/attempts.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import { applyDocument } from '../src/domain/documents.ts';
import { registrationFingerprint } from '../src/domain/registrationEvidence.ts';
import { registrationReadiness } from '../src/domain/registrationReadiness.ts';
import { handoverSummaryHistory, handoverSummaryView, proposeHandoverSummary, validateHandoverSummaryVersion } from '../src/domain/handoverSummaries.ts';
import type { DemoMode } from '../src/domain/types.ts';
import type { HandoverSummaries, HandoverSummaryAction, HandoverSummaryRequest } from '../src/domain/handoverSummaryTypes.ts';

const NOW = '2026-11-24T10:00:00.000Z', LATER = '2026-11-24T11:00:00.000Z';
const empty = (): HandoverSummaries => ({ families: [], versions: [] });
type Fixture = ReturnType<typeof fixture>;
function request(f: Fixture, data: HandoverSummaries, action: HandoverSummaryAction, fields = {}, versionId?: string): HandoverSummaryRequest {
  const family = data.families.find(x => x.caseId === f.scope.caseId);
  const v = data.versions.find(x => x.id === (versionId ?? family?.currentDraftId));
  return { requestId: createRequestId(), generation: f.s.generation, contextEpoch: f.s.workspace.context.epoch, actorId: 'documentation-team', action, expectedFamilyRevision: family?.revision ?? null, ...(action === 'generate' || action === 'replace' ? {} : { versionId: v?.id, expectedVersionRevision: v?.revision }), fields };
}
function act(f: Fixture, data: HandoverSummaries, action: HandoverSummaryAction, fields = {}, at = NOW) {
  return proposeHandoverSummary(f.s, f.registrations, data, f.scope, request(f, data, action, fields), at);
}
function shared(f: Fixture) { const draft = act(f, empty(), 'generate').summaries; return act(f, draft, 'share').summaries; }
function view(f: Fixture, data: HandoverSummaries, id = data.families[0].currentSharedId!, customer = true) {
  return handoverSummaryView(customer ? setDemoMode(f.s, 'customer') : f.s, f.registrations, data, f.scope, id);
}

test('handover generation requires recorded registration; read/preview and existing-Draft returns create nothing', () => {
  const f = fixture(), initial = structuredClone(f), data = empty();
  assert.deepEqual(handoverSummaryHistory(f.s, f.registrations, data, f.scope), []);
  assert.throws(() => proposeHandoverSummary(f.s, [], data, f.scope, request(f, data, 'generate'), NOW), /Record valid demo registration/);
  const made = act(f, data, 'generate');
  assert.equal(made.summaries.versions.length, 1); assert.equal(made.publicEvent, null);
  const opened = act(f, made.summaries, 'generate');
  assert.equal(opened.outcome.unchanged, true); assert.equal(opened.audit, null);
  assert.deepEqual(opened.summaries, made.summaries);
  const read = view(f, made.summaries, made.outcome.versionId, false);
  assert.equal(read.label, 'Draft - not shared'); assert.equal(read.content.brand, BRAND.name);
  assert.equal(read.content.credit, BRAND.credit);
  assert.equal(read.content.source.customerName, f.registrations[0].evidence.accepted.customer.name);
  assert.equal(read.content.source.registrationReference, f.registrations[0].reference);
  assert.deepEqual(data, empty()); assert.deepEqual(f, initial);
});

test('only preparation fields are editable, bounded and patched; samples are exact allowlisted versions', () => {
  const f = fixture(), draft = act(f, empty(), 'generate').summaries;
  const saved = act(f, draft, 'save', { publicNote: '  Fictional context A & B < 5  ', location: 'Example room', sample: { id: 'demo-handover-information', version: 1 } }).summaries;
  assert.equal(saved.versions[0].content.publicNote, 'Fictional context A & B < 5');
  assert.match(saved.versions[0].content.sample!.text, /^DEMO SAMPLE - NOT A REAL DOCUMENT/);
  const patch = act(f, saved, 'save', { location: 'Another fictional room' }).summaries;
  assert.equal(patch.versions[0].content.publicNote, saved.versions[0].content.publicNote);
  assert.deepEqual(patch.versions[0].content.sample, saved.versions[0].content.sample);
  assert.equal(act(f, patch, 'save', {}).outcome.unchanged, true);
  for (const fields of [{ publicNote: 'x'.repeat(501) }, { location: 'x'.repeat(121) }, { publicNote: 10 }, { source: {} }, { customerName: 'Other person' }, { status: 'Shared' }, { sample: { id: 'https://example.invalid/sample', version: 1 } }, { sample: { id: 'demo-handover-information', version: 2 } }, { sample: { id: 'demo-handover-information', version: 1, bytes: 'upload' } }]) {
    assert.throws(() => act(f, draft, 'save', fields), /fields|characters|sample|uploads/);
  }
  const cleared = act(f, saved, 'save', { sample: null }).summaries;
  assert.equal(cleared.versions[0].content.sample, null); assert.equal(draft.versions[0].content.publicNote, '');
});

test('family and Draft revisions reject competing edits without creating another editable version', () => {
  const f = fixture(), first = request(f, empty(), 'generate');
  const generated = proposeHandoverSummary(f.s, f.registrations, empty(), f.scope, first, NOW).summaries;
  const competingCreate = proposeHandoverSummary(f.s, f.registrations, generated, f.scope, { ...first, requestId: createRequestId() }, NOW);
  assert.equal(competingCreate.outcome.unchanged, true); assert.equal(competingCreate.summaries.versions.length, 1);
  const stale = request(f, generated, 'save', { publicNote: 'Old editor' });
  const saved = act(f, generated, 'save', { publicNote: 'Latest saved content' }).summaries;
  assert.throws(() => proposeHandoverSummary(f.s, f.registrations, saved, f.scope, stale, NOW), /family changed/);
  assert.throws(() => proposeHandoverSummary(f.s, f.registrations, saved, f.scope, { ...stale, expectedFamilyRevision: saved.families[0].revision }, NOW), /Draft changed/);
  assert.equal(saved.versions[0].content.publicNote, 'Latest saved content');
});

test('Share freezes the exact saved Draft and advances publication and pointers together only', () => {
  const f = fixture(), draft = act(f, empty(), 'generate').summaries;
  const saved = act(f, draft, 'save', { publicNote: 'Public fictional context', location: 'Demo room' }).summaries;
  const before = structuredClone(saved), stateBefore = structuredClone(f.s);
  const result = act(f, saved, 'share', {}, LATER), q = result.summaries.versions[0];
  assert.equal(q.status, 'Shared'); assert.equal(q.publication!.at, LATER);
  assert.equal(q.publication!.actorId, 'documentation-team'); assert.equal(q.publication!.customerId, f.s.profileId);
  assert.deepEqual(q.content, saved.versions[0].content); assert.equal(q.publication!.contentFingerprint, q.contentFingerprint);
  assert.equal(result.summaries.families[0].currentDraftId, null); assert.equal(result.summaries.families[0].currentSharedId, q.id);
  assert.equal(result.publicEvent!.kind, 'handover-summary-shared');
  assert.deepEqual(saved, before); assert.deepEqual(f.s, stateBefore);
  assert.equal(f.scope.handedOverSummaryId, null);
  assert.doesNotMatch(JSON.stringify(result), /handover-recorded|acknowledgement/);
});

test('replacement stays private until share; supersession preserves every prior published content and timestamp', () => {
  const f = fixture(), first = shared(f), firstBody = structuredClone(first.versions[0]);
  const replacement = act(f, first, 'replace').summaries;
  const draftId = replacement.families[0].currentDraftId!;
  assert.equal(view(f, replacement).id, firstBody.id);
  assert.throws(() => view(f, replacement, draftId), /actually published/);
  assert.equal(handoverSummaryHistory(setDemoMode(f.s, 'customer'), f.registrations, replacement, f.scope).length, 1);
  const saved = act(f, replacement, 'save', { publicNote: 'Replacement sample note' }).summaries;
  const result = act(f, saved, 'share', {}, LATER).summaries;
  const old = result.versions[0], current = result.versions[1];
  assert.equal(old.status, 'Superseded'); assert.equal(current.status, 'Shared');
  assert.equal(old.supersession!.byVersionId, current.id);
  assert.deepEqual(old.content, firstBody.content); assert.deepEqual(old.publication, firstBody.publication);
  assert.equal(old.generatedAt, firstBody.generatedAt); assert.equal(old.contentFingerprint, firstBody.contentFingerprint);
  assert.equal(view(f, result, old.id).label, 'Superseded - previously shared');
  assert.equal(view(f, result).content.publicNote, 'Replacement sample note');
  assert.deepEqual(first.versions[0], firstBody);
  for (const action of ['save', 'share', 'discard'] as const) {
    const r = request(f, result, action, action === 'discard' ? { confirmed: true } : {}, old.id);
    assert.throws(() => proposeHandoverSummary(f.s, f.registrations, result, f.scope, r, LATER), /Draft changed/);
  }
});

test('Discard is explicit, private and retained; it preserves the current publication and never reuses version numbers', () => {
  const f = fixture(), first = shared(f), replacement = act(f, first, 'replace').summaries;
  assert.throws(() => act(f, replacement, 'discard', { confirmed: false }), /Explicitly confirm/);
  const discarded = act(f, replacement, 'discard', { confirmed: true }, LATER);
  assert.equal(discarded.publicEvent, null); assert.equal(discarded.audit!.action, 'discard');
  const oldDraft = discarded.summaries.versions[1];
  assert.equal(oldDraft.status, 'Discarded'); assert.equal(oldDraft.discard!.requestId, discarded.audit!.requestId);
  assert.equal(discarded.summaries.families[0].currentDraftId, null);
  assert.equal(discarded.summaries.families[0].currentSharedId, first.versions[0].id);
  assert.throws(() => view(f, discarded.summaries, oldDraft.id), /actually published/);
  assert.equal(view(f, discarded.summaries, oldDraft.id, false).label, 'Discarded - not shared');
  const next = act(f, discarded.summaries, 'replace', {}, LATER).summaries;
  assert.deepEqual(next.versions[1], oldDraft); assert.equal(next.versions[2].number, 3);
  const initial = act(f, empty(), 'generate').summaries;
  const abandoned = act(f, initial, 'discard', { confirmed: true }).summaries;
  assert.equal(act(f, abandoned, 'generate').summaries.versions[1].number, 2);
});

test('after staff handover every version mutation is blocked while the fixed Shared document stays readable', () => {
  const f = fixture(), data = shared(f); f.scope.handedOverSummaryId = data.families[0].currentSharedId;
  for (const action of ['generate', 'replace', 'save', 'share', 'discard'] as const) {
    assert.throws(() => act(f, data, action, action === 'discard' ? { confirmed: true } : {}), /exact Shared version is fixed/);
  }
  assert.equal(view(f, data).current, true);
  const badScope = { ...f.scope, handedOverSummaryId: 'foreign-summary' };
  assert.throws(() => handoverSummaryView(f.s, f.registrations, data, badScope, data.versions[0].id), /fixed Shared version/);
});

test('later Required replacement, live labels, templates and bank/financial controls do not rewrite or gate the summary', () => {
  const f = fixture(), data = shared(f), initial = view(f, data);
  f.s = setDemoMode(f.s, 'customer'); const c = f.s.documents.cases[0];
  const changed = applyDocument(f.s, { requestId: createRequestId(), generation: f.s.generation, contextEpoch: f.s.workspace.context.epoch, actorId: f.s.profileId, action: 'submit', caseId: c.id, expectedRevision: c.revision, fields: { itemId: 'meadows-customer', sampleAssetId: 'sample-customer-b' } }, LATER);
  assert.ok(changed.result.ok); f.s = setDemoMode(changed.state, 'documents');
  f.s.catalog.ventures[0].name = 'Changed live catalogue'; f.s.profiles[0].name = 'Changed live profile';
  f.s.documents.checklists[0].name = 'New template'; f.s.bankLoans!.nextUpdate.kind = 'Unavailable'; f.s.revision += 30;
  assert.equal(registrationReadiness(f.s, f.scope.bookingId, LATER).label, 'Pending items');
  assert.deepEqual(view(f, data), initial);
  const replacement = act(f, data, 'replace', {}, LATER).summaries;
  assert.deepEqual(replacement.versions[1].content.source, data.versions[0].content.source);
  assert.doesNotThrow(() => act(f, replacement, 'share', {}, LATER));
});

test('customer and print/detail projections exclude private data, Drafts, discarded records and another owner/case', () => {
  const f = fixture(), data = shared(f), q = data.versions[0], customer = setDemoMode(f.s, 'customer');
  const safe = view(f, data); assert.doesNotMatch(JSON.stringify(safe), /PRIVATE REVIEW NOTE|internalNote|allocationId|paymentId|contentFingerprint|creationRequestId|audit|customerId|registrationId/);
  const otherOwner = structuredClone(customer); otherOwner.profileId = 'meera';
  assert.throws(() => handoverSummaryView(otherOwner, f.registrations, data, f.scope, q.id), /not available/);
  assert.throws(() => handoverSummaryView(customer, f.registrations, data, { ...f.scope, caseId: 'other-case' }, q.id), /selected case/);
  const foreign = fixture('B-02', f.s);
  assert.equal(foreign.s.purchases.length, 2); assert.notEqual(foreign.scope.bookingId, f.scope.bookingId);
  assert.throws(() => handoverSummaryView(foreign.s, foreign.registrations, data, foreign.scope, q.id), /selected case/);
  for (const mode of ['staff', 'marketing', 'sales', 'finance'] as DemoMode[]) {
    assert.throws(() => handoverSummaryView(setDemoMode(f.s, mode), f.registrations, data, f.scope, q.id), /not available/);
  }
  const forged = act(f, empty(), 'generate').summaries; forged.versions[0].status = 'Superseded';
  assert.throws(() => view(f, forged, forged.versions[0].id), /actually published/);
});

test('pending profile/reset contexts and non-Documentation actors cannot prepare or publish', () => {
  const f = fixture(), data = act(f, empty(), 'generate').summaries, r = request(f, data, 'share');
  const switched = setDemoMode(setDemoMode(f.s, 'finance'), 'documents');
  assert.throws(() => proposeHandoverSummary(switched, f.registrations, data, f.scope, r, NOW), /profile or demo changed/);
  assert.throws(() => proposeHandoverSummary(f.s, f.registrations, data, f.scope, { ...r, generation: 'old-reset' }, NOW), /profile or demo changed/);
  for (const mode of ['customer', 'staff', 'marketing', 'sales', 'finance'] as DemoMode[]) {
    const s = setDemoMode(f.s, mode);
    assert.throws(() => proposeHandoverSummary(s, f.registrations, data, f.scope, { ...r, contextEpoch: s.workspace.context.epoch }, NOW), /Only Documentation/);
  }
  assert.throws(() => proposeHandoverSummary(f.s, f.registrations, data, f.scope, { ...r, actorId: 'sales-team' }, NOW), /Only Documentation/);
});

test('inconsistent pointers, multiple current versions and missing publication evidence preserve the original data', () => {
  const f = fixture(), good = shared(f);
  const changes: ((d: HandoverSummaries) => void)[] = [
    d => { d.families[0].currentSharedId = null; },
    d => { d.versions.push({ ...structuredClone(d.versions[0]), id: 'duplicate-shared', number: 2 }); },
    d => { d.versions[0].publication = null; },
    d => { d.families.push({ ...d.families[0], id: 'other-family' }); },
    d => { d.versions[0].bookingId = 'foreign-booking'; },
  ];
  for (const change of changes) {
    const bad = structuredClone(good); change(bad); const before = structuredClone(bad);
    assert.throws(() => act(f, bad, 'replace'), /review|different case|publication evidence/); assert.deepEqual(bad, before);
  }
  const draft = act(f, good, 'replace').summaries;
  draft.versions.push({ ...structuredClone(draft.versions[1]), id: 'duplicate-draft', number: 3 });
  assert.throws(() => act(f, draft, 'replace'), /pointers need review/);
});

test('changed frozen registration or content blocks sharing; malformed history is not rebuilt from live sources', () => {
  const f = fixture(), draft = act(f, empty(), 'generate').summaries;
  const changed = structuredClone(f.registrations);
  changed[0].reference = 'DEMO-REG-CHANGED'; const body = { ...changed[0], integrity: undefined };
  changed[0].integrity = registrationFingerprint(body);
  assert.throws(() => proposeHandoverSummary(f.s, changed, draft, f.scope, request(f, draft, 'share'), NOW), /frozen registration source changed/);
  const corrupt = structuredClone(draft); corrupt.versions[0].content.source.customerName = 'Fabricated name';
  const before = structuredClone(corrupt);
  assert.throws(() => act(f, corrupt, 'share'), /recorded version/); assert.deepEqual(corrupt, before);
  const published = shared(f).versions[0]; published.content.publicNote = 'Changed after publication';
  assert.throws(() => validateHandoverSummaryVersion(published), /recorded version/);
});

test('preview/history is side-effect free and handover operations leave earlier modules and scenarios untouched', () => {
  const f = fixture(), data = shared(f), before = structuredClone(f), stored = structuredClone(data);
  for (let i = 0; i < 3; i++) { view(f, data); handoverSummaryHistory(f.s, f.registrations, data, f.scope); }
  const replacement = act(f, data, 'replace').summaries;
  act(f, replacement, 'save', { publicNote: 'Another fictional note' });
  act(f, replacement, 'discard', { confirmed: true });
  assert.deepEqual(data, stored); assert.deepEqual(f, before);
  assert.equal(f.s.documents.summaries.length, 0); assert.equal(f.s.documents.acknowledgements.length, 0);
});
