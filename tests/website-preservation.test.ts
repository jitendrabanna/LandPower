import test from 'node:test';
import assert from 'node:assert/strict';
import { newState, confirmBooking } from '../src/domain/booking.ts';
import { applyStaffSave, entityRevision, MARKETING, STAFF, setDemoMode } from '../src/domain/workspace.ts';
import { applyMarketing } from '../src/domain/marketing.ts';
import { currentPrice, offerForPlot } from '../src/domain/offers.ts';
import { statusFor } from '../src/domain/inventory.ts';
import { applySales } from '../src/domain/sales.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { reviewedPlan } from './planFixture.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { DemoStore, readState } from '../src/persistence/demoStorage.ts';
import { migrateWebsite } from '../src/domain/websiteState.ts';
import { readWebsiteAuthoring, readWebsiteHistory, resolveWebsitePublic } from '../src/domain/websiteReads.ts';
import { websiteDestination } from '../src/domain/websiteNavigation.ts';
import { WebsitePublicReadGuard } from '../src/domain/websitePublicView.ts';
import { buildManagementSnapshot } from '../src/domain/managementSnapshot.ts';
import { managementOverview } from '../src/domain/managementReports.ts';
import { joinedFixture } from './managementFixture.ts';
import { handoverFixture } from './handoverFixture.ts';
import { applyRegistration } from '../src/domain/registrationMutations.ts';
import { reviewRegistrationEvidence } from '../src/domain/registrationEvidence.ts';
import { reviewStaffHandover } from '../src/domain/handoverCompletion.ts';
import { harness as supportHarness } from './supportFixture.ts';
import { getProjectUpdateVersion } from '../src/domain/supportReads.ts';
import { harness, content, request, HOME, MEADOWS, NOW, sourceData, WebsiteMemory } from './websiteFixture.ts';
import type { DemoState, BookingRequest } from '../src/domain/types.ts';
import type { RegistrationCommand } from '../src/domain/registrationState.ts';

function completeHandover(initial: DemoState) {
  let s = initial;
  const bookingId = s.purchases.at(-1)!.id;
  function act(command: RegistrationCommand) {
    const c = s.registration!.cases.find(c => c.bookingId === bookingId);
    const out = applyRegistration(s, { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, actorId: s.workspace.context.mode === 'documents' ? 'documentation-team' : s.profileId, bookingId, caseId: c?.id ?? null, expectedCaseRevision: c?.revision ?? null, command }, NOW);
    assert.ok(out.result.ok, JSON.stringify(out.result)); s = out.state;
  }
  s = setDemoMode(s, 'documents');
  act({ kind: 'registration', input: { expectedCaseRevision: 0, evidenceFingerprint: reviewRegistrationEvidence(s, bookingId, NOW).fingerprint, appointmentChoice: null, fields: { confirmed: true } } });
  act({ kind: 'summary', input: { action: 'generate', expectedFamilyRevision: null, fields: {} } });
  const family = s.registration!.summaries.families[0], version = s.registration!.summaries.versions[0];
  act({ kind: 'summary', input: { action: 'share', expectedFamilyRevision: family.revision, versionId: version.id, expectedVersionRevision: version.revision, fields: {} } });
  const d = s.registration!, c = d.cases[0];
  const reviewed = reviewStaffHandover(s, d.registrations, d.summaries, d.completions, { caseId: c.id, bookingId, revision: c.revision }, NOW);
  act({ kind: 'handover', input: { action: 'record-handover', ...reviewed.terms, fields: { confirmed: true } } });
  s = setDemoMode(s, 'customer'); const h = s.registration!.completions.handovers[0];
  act({ kind: 'acknowledge', input: { action: 'acknowledge-handover', caseId: c.id, bookingId, handoverId: h.id, handoverFingerprint: h.integrity, summaryId: h.summary.id, summaryFingerprint: h.summary.contentFingerprint, fields: { confirmed: true } } });
  return s;
}

test('populated D01–D11 records, all report populations/metrics and independent controls survive CMS lifecycle and repeated migration', () => {
  const joined = joinedFixture();
  // Remove the numeric fixture's reporting-only inventory overlay; retain all
  // ordinary bookings/collections/support evidence for the full-store contract.
  const catalogue = newState().catalog.plots;
  joined.catalog.plots.forEach(p => { p.initialStatus = catalogue.find(seed => seed.id === p.id)!.initialStatus; });
  joined.catalog.plots.push(...catalogue.filter(p => !joined.catalog.plots.some(saved => saved.id === p.id)));
  const base = handoverFixture('B-12', joined).s;
  const completed = completeHandover(base), support = supportHarness(completed);
  support.mode('support');
  const update = support.update('meadows');
  support.ok(support.version('update-save', update.familyId!, { title: 'PRIVATE-D10-FEED', body: 'PURCHASE-GATED-D10-COPY', targetDate: '2031-01-01', correctionReason: '' }));
  support.ok(support.version('update-publish', update.familyId!));
  const h = harness(setDemoMode(support.s, 'marketing'));
  h.s.nextPayment = 'failure'; h.s.workspace.nextSave = 'failure'; h.s.workspace.nextMarketing = 'failure';
  h.s.documents.nextAction = 'failure'; h.s.support!.nextAction = 'failure'; h.s.registration!.nextAction = 'failure';
  const before = sourceData(h.s), report = buildManagementSnapshot(h.s, NOW, 'same-capture');
  assert.equal(report.reports.purchases.length, 4); assert.equal(report.reports.banks.length, 2); assert.equal(report.reports.support.length, 3);
  assert.equal(managementOverview(report, '').progress.find(x => x.predicate === 'acknowledged')!.count, 1);
  h.save(content()); h.preview(); const first = h.publish();
  h.save(content('Replacement fictional copy')); h.publish(); h.ok({ ...first.r, contextEpoch: h.s.workspace.context.epoch });
  h.save(content('Unpublished draft retained internally')); h.ok(request(h.s, 'discard'));
  readWebsiteHistory(h.s, HOME); resolveWebsitePublic(h.s, HOME); resolveWebsitePublic(h.s, MEADOWS);
  assert.deepEqual(sourceData(h.s), before);
  assert.deepEqual(buildManagementSnapshot(h.s, NOW, 'same-capture'), report);
  const migrated = { ...h.s, ...migrateWebsite(h.s as unknown as Record<string, unknown>) };
  assert.deepEqual(sourceData(migrated), before); assert.deepEqual(migrateWebsite(migrated as unknown as Record<string, unknown>), migrateWebsite(h.s as unknown as Record<string, unknown>));
  assert.deepEqual(migrated.websiteContent, h.s.websiteContent);
  // Numeric coverage fixtures include a deliberately altered legacy schedule.
  // The existing decoder blocks its contradictory attempt snapshot and preserves bytes.
  const memory = new WebsiteMemory(h.s), raw = memory.raw;
  assert.ok(new DemoStore(memory).getSnapshot().error); assert.equal(memory.raw, raw);
  const publicText = JSON.stringify(resolveWebsitePublic(h.s, HOME));
  for (const secret of ['PRIVATE-D10-FEED', 'PURCHASE-GATED-D10-COPY', 'PRIVATE REVIEW NOTE', 'registration', 'allocations']) assert.ok(!publicText.includes(secret));
  assert.throws(() => getProjectUpdateVersion(h.s, update.familyId!, support.s.support!.versions[0].id));
  assert.equal(resolveWebsitePublic(h.s, HOME).content!.heading, 'Replacement fictional copy');
});

test('supported saved completed purchase and customer-only publication migrate repeatedly without rewriting either module', () => {
  const support = supportHarness(completeHandover(handoverFixture().s));
  const update = support.update('meadows'); support.ok(support.version('update-publish', update.familyId!));
  const h = harness(setDemoMode(support.s, 'marketing')); h.save(content()); h.publish();
  const before = sourceData(h.s), first = readState(JSON.stringify(h.s)), second = readState(JSON.stringify(first));
  assert.deepEqual(sourceData(first), before); assert.deepEqual(second, first); assert.deepEqual(first.websiteContent, h.s.websiteContent);
});

test('D02 master edits and D03 current campaigns remain authoritative beside immutable CMS and accepted booking snapshots', () => {
  let s = handoverFixture().s;
  const h = harness(setDemoMode(s, 'marketing')); h.save(content('Supplementary only'), MEADOWS); h.publish(MEADOWS);
  const cms = structuredClone(h.s.websiteContent), purchases = structuredClone(h.s.purchases);
  s = setDemoMode(h.s, 'staff'); const venture = s.catalog.ventures.find(v => v.id === 'meadows')!;
  const changed = applyStaffSave(s, { requestId: createRequestId(), generation: s.generation, actorId: STAFF.id, contextEpoch: s.workspace.context.epoch, entity: 'venture', entityId: 'meadows', expectedRevision: entityRevision(venture), changes: { name: 'Meadows current name', location: 'Fictional locality', description: 'Current Inventory description.' } }, NOW);
  assert.ok(changed.result.ok, JSON.stringify(changed.result)); s = changed.state;
  assert.deepEqual(s.websiteContent, cms); assert.deepEqual(s.purchases, purchases);
  assert.equal(readWebsiteAuthoring(setDemoMode(s, 'marketing'), MEADOWS).currentVenture!.description, 'Current Inventory description.');
  const p = s.catalog.plots.find(p => p.id === 'B-02')!, booked = s.catalog.plots.find(p => p.id === 'B-01')!;
  s = setDemoMode(s, 'marketing');
  const campaignId = s.catalog.marketing!.campaigns.find(c => c.ventureId === 'meadows')!.id;
  const originalTotal = currentPrice(p, s).total;
  for (const action of ['resume', 'pause', 'resume', 'end'] as const) {
    const campaign = s.catalog.marketing!.campaigns.find(c => c.id === campaignId)!;
    const out = applyMarketing(s, { requestId: createRequestId(), generation: s.generation, actorId: MARKETING.id, contextEpoch: s.workspace.context.epoch, campaignId, expectedRevision: campaign.revision, action, changes: {} }, NOW);
    assert.ok(out.result.ok, JSON.stringify(out.result)); s = out.state;
    assert.equal(offerForPlot(p, s.catalog, s.purchases).discountBasisPoints > 0, action === 'resume');
    assert.equal(currentPrice(p, s).total < originalTotal, action === 'resume');
    assert.equal(statusFor(booked, s), 'Booked');
    assert.deepEqual(s.websiteContent, cms); assert.deepEqual(s.purchases, purchases);
    assert.equal(resolveWebsitePublic(s, MEADOWS).content!.heading, 'Supplementary only');
  }
});

test('semantic CMS navigation is read-only; actual enquiries retain owner, deduplication and unattributed acquisition; stale quotes still reject', () => {
  let s = newState(); const before = structuredClone(s);
  const target = websiteDestination(s, MEADOWS, { action: 'ENQUIRE_VENTURE', ventureId: 'meadows' });
  assert.deepEqual(s, before); assert.deepEqual(target, { action: 'ENQUIRE_VENTURE', ventureId: 'meadows' });
  assert.throws(() => websiteDestination(s, MEADOWS, { action: 'ENQUIRE_VENTURE', ventureId: 'grove' }));
  const customer = s.profiles.find(p => p.id === s.profileId)!;
  const create = () => ({ requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, actorId: s.profileId, action: 'create' as const, fields: { customerId: s.profileId, ventureId: 'meadows', plotId: null, contact: { name: customer.name, email: customer.email, mobile: customer.mobile }, message: 'Fictional enquiry reached from website navigation.' } });
  const first = applySales(s, create(), NOW); assert.ok(first.result.ok, JSON.stringify(first.result)); s = first.state;
  const accepted = structuredClone(s.sales.enquiries[0]); const repeated = applySales(s, create(), NOW); assert.ok(repeated.result.ok, JSON.stringify(repeated.result)); s = repeated.state;
  assert.equal(s.sales.enquiries.length, 1); assert.deepEqual(s.sales.enquiries[0], accepted);
  const report = buildManagementSnapshot(s, NOW, 'cms-navigation'); assert.match(String(report.reports.marketing.find(r => r.cells.kind === 'Enquiry acquisition')!.cells.source), /Unattributed/);
  assert.equal(s.purchases.length, 0); assert.equal(s.attempts.length, 0);
  const forged = create(); forged.fields.customerId = s.profiles.find(p => p.id !== s.profileId)!.id;
  assert.equal(applySales(s, forged, NOW).result.ok, false);
  const p = s.catalog.plots.find(p => p.id === 'B-02')!;
  const booking: BookingRequest = { requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, profileId: s.profileId, customer, ventureId: p.ventureId, plotId: p.id, quote: quoteFor(p, s), paymentPlan: reviewedPlan(s, p.id, NOW), funding: 'self', bank: 'Demo Bank A' };
  const changed = structuredClone(s); changed.catalog.plots.find(p => p.id === 'B-02')!.rate += 100;
  assert.ok(confirmBooking(changed, booking, NOW).error); assert.equal(confirmBooking(changed, booking, NOW).state.purchases.length, 0);
});

test('public read tickets reject overlap, A→B→A, later publication, leave/reopen and reset without private cache reuse', () => {
  const guard = new WebsitePublicReadGuard(), initial = guard.begin(HOME, 'reset-one', 0);
  const second = guard.begin(MEADOWS, 'reset-one', 0), returned = guard.begin(HOME, 'reset-one', 0);
  assert.equal(initial.current(HOME, 'reset-one', 0), false); assert.equal(second.current(MEADOWS, 'reset-one', 0), false);
  assert.equal(returned.current(HOME, 'reset-one', 0), true); assert.equal(returned.current(HOME, 'reset-one', 1), false);
  assert.equal(returned.current(HOME, 'reset-two', 0), false); guard.invalidate(); assert.equal(returned.current(HOME, 'reset-one', 0), false);
  const fresh = guard.begin(HOME, 'reset-one', 1); assert.equal(fresh.current(HOME, 'reset-one', 1), true);
  const h = harness(); h.save(content('PRIVATE-DRAFT')); const preview = h.preview();
  assert.equal(preview.scope, 'STAFF_PREVIEW'); assert.equal(resolveWebsitePublic(h.s, HOME).scope, 'PUBLIC');
  assert.ok(!JSON.stringify(resolveWebsitePublic(h.s, HOME)).includes('PRIVATE-DRAFT'));
});
