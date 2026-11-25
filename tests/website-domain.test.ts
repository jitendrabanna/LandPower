import test from 'node:test';
import assert from 'node:assert/strict';
import { HOME, GROVE, MEADOWS, content, harness, request, sourceData, authorState, NOW } from './websiteFixture.ts';
import { readWebsiteAuthoring, readWebsitePreview, readWebsiteHistory, readWebsiteVersion, resolveWebsitePublic } from '../src/domain/websiteReads.ts';
import { canonicalWebsiteContent, websiteState, websiteKey } from '../src/domain/websiteState.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import { readState } from '../src/persistence/demoStorage.ts';
import type { WebsiteInput, WebsiteScope } from '../src/domain/websiteTypes.ts';

test('virtual never-published reads preserve the existing copy without materializing a family', () => {
  const h = harness(), before = websiteKey(h.s);
  assert.match(resolveWebsitePublic(h.s, HOME).content!.introduction, /Discover a place/);
  assert.equal(resolveWebsitePublic(h.s, GROVE).content!.introduction, '');
  assert.equal(readWebsiteAuthoring(h.s, HOME).basis.familyRevision, 0);
  assert.deepEqual(readWebsiteHistory(h.s, HOME), []);
  assert.equal(websiteKey(h.s), before);
});
test('bounded draft values canonicalize; incomplete drafts survive but cannot publish', () => {
  const h = harness(); h.save({ ...content('  '), introduction: '  Paragraph\n  second line  ', highlights: [''], faqs: [{ id: null, question: '', answer: '' }] });
  assert.equal(h.preview().content.introduction, 'Paragraph\n  second line');
  assert.ok(h.preview().validation.heading);
  assert.equal(h.run(request(h.s, 'publish', HOME, undefined, h.preview().review)).ok, false);
  for (const input of [{ ...content(), heading: 'x'.repeat(121) }, { ...content(), introduction: 'x'.repeat(601) }, { ...content(), highlights: ['a','b','c','d'] }, { ...content(), faqs: Array.from({ length: 7 }, () => ({ id: null, question: '', answer: '' })) }]) assert.throws(() => canonicalWebsiteContent(h.s, HOME, input, false, true));
  assert.doesNotThrow(() => canonicalWebsiteContent(h.s, GROVE, { ...content(), introduction: 'x'.repeat(800) }));
});
test('FAQ IDs are allocated by save, retained on corrections and reject duplicates or foreign IDs', () => {
  const h = harness(); h.save({ ...content(), faqs: [{ id: null, question: '  What is this demo?  ', answer: 'A fictional walkthrough.' }, { id: null, question: 'Where can I explore?', answer: 'Use Explore Plots.' }] });
  const a = h.preview().content, ids = a.faqs.map(f => f.id); assert.notEqual(ids[0], ids[1]); h.publish();
  const next = { ...a, faqs: [...a.faqs].reverse() }; h.save(next); assert.deepEqual(h.preview().content.faqs.map(f => f.id), [...ids].reverse());
  for (const faqs of [[a.faqs[0], a.faqs[0]], [{ ...a.faqs[0], question: ' SAME ' }, { ...a.faqs[1], question: 'same' }]]) assert.equal(h.run(request(h.s, 'save', HOME, { ...a, faqs })).ok, false);
  assert.equal(h.run(request(h.s, 'save', HOME, { ...a, faqs: [{ ...a.faqs[0], id: 'CMS-FAQ-foreign' }] })).ok, false);
});
test('strict fixed families, image references and semantic CTAs reject injected targets and payloads', () => {
  const h = harness();
  for (const scope of [{ ...HOME, familyId: 'another-page' }, { ...GROVE, ventureId: 'meadows' }, { ...HOME, preview: true }, { ...GROVE, familyId: 'venture:unknown', ventureId: 'unknown' }]) assert.throws(() => readWebsiteAuthoring(h.s, scope as WebsiteScope));
  for (const cta of [{ action: 'https://example.test' }, { action: 'EXPLORE_PLOTS', ventureId: 'grove' }, { action: 'ENQUIRE_VENTURE', ventureId: 'meadows' }, { action: 'ENQUIRE_VENTURE', ventureId: 'grove', customerId: 'meera' }]) assert.throws(() => canonicalWebsiteContent(h.s, GROVE, { ...content(), cta }));
  for (const assetId of ['https://example.test/a.png','data:image/png;base64,AA','/assets/land-power-logo.png','D:\\private.png','receipt-1']) assert.throws(() => canonicalWebsiteContent(h.s, HOME, { ...content(), image: { assetId, alt: 'Example' } }));
  assert.throws(() => canonicalWebsiteContent(h.s, HOME, { ...content(), price: 5 }));
  h.save({ ...content(), image: { assetId: 'community-landscape-v1', alt: 'Fictional illustration' } }); h.publish();
});
test('scoped revisions, no-op saves and competing first saves never duplicate a Draft', () => {
  const h = harness(), r1 = request(h.s, 'save', HOME, content()), r2 = request(h.s, 'save', HOME, content('Other editor'));
  const out = h.ok(r1); assert.deepEqual(h.ok(r1), out);
  assert.equal(h.run(r2).ok, false); assert.equal(websiteState(h.s).versions.length, 1);
  websiteState(h.s).nextAction = 'failure'; const before = websiteKey(h.s);
  assert.ok(h.ok(request(h.s, 'save', HOME, h.preview().content)).unchanged);
  assert.equal(websiteKey(h.s), before);
});
test('preview binds exact saved revision and family while unrelated operational changes do not conflict', () => {
  const h = harness(); h.save(); const reviewed = h.preview(); h.save(content('Changed'));
  assert.equal(h.run(request(h.s, 'publish', HOME, undefined, reviewed.review)).ok, false);
  const current = request(h.s, 'publish', HOME, undefined, h.preview().review);
  h.s.catalog.ventures[0].name = 'Current inventory name'; h.s.revision += 100;
  h.ok(current);
  h.save(content('Grove presentation'), GROVE);
  assert.throws(() => readWebsitePreview(h.s, MEADOWS, h.preview(GROVE).review.draftId!, h.preview(GROVE).review.draftRevision!));
});
test('publication is complete, immutable across corrections, and old replay never reinstalls it', () => {
  const h = harness(); h.save({ ...content(), highlights: ['First'], faqs: [{ id: null, question: 'First?', answer: 'First.' }] }); const v1 = h.publish();
  const original = structuredClone(websiteState(h.s).versions[0]); h.save(content('Correction'));
  assert.equal(resolveWebsitePublic(h.s, HOME).content!.heading, original.content.heading);
  h.publish(); const before = websiteKey(h.s); assert.deepEqual(h.ok(v1.r), v1.out); assert.equal(websiteKey(h.s), before);
  const prior = websiteState(h.s).versions[0]; assert.equal(prior.state, 'Superseded'); assert.deepEqual(prior.content, original.content); assert.deepEqual(prior.publication, original.publication);
  const pub = resolveWebsitePublic(h.s, HOME); assert.equal(pub.content!.heading, 'Correction'); assert.deepEqual(pub.content!.faqs, []); assert.deepEqual(pub.content!.highlights, []); assert.equal(pub.content!.image, null); assert.deepEqual(pub.content!.cta, { action: 'NONE' });
});
test('discard keeps internal saved content and cannot discard a publication', () => {
  const h = harness(); h.save(); const old = structuredClone(h.preview().content); h.ok(request(h.s, 'discard'));
  assert.equal(resolveWebsitePublic(h.s, HOME).status, 'DEFAULT'); assert.equal(websiteState(h.s).versions[0].state, 'Discarded'); assert.deepEqual(websiteState(h.s).versions[0].content, old);
  h.save(); h.publish(); assert.equal(h.run(request(h.s, 'discard')).ok, false); assert.equal(resolveWebsitePublic(h.s, HOME).status, 'PUBLISHED');
});
test('broken publication evidence never revives defaults, superseded content or another venture', () => {
  const h = harness(); h.save(); h.publish(); const valid = structuredClone(h.s);
  const corruptions = [
    () => { websiteState(h.s).families[0].publishedId = null; },
    () => { websiteState(h.s).families[0].publishedId = 'missing'; },
    () => { websiteState(h.s).versions[0].content.heading = ''; },
    () => { websiteState(h.s).versions[0].content.image = { assetId: 'removed-asset', alt: 'Missing' }; },
    () => { websiteState(h.s).versions.push(structuredClone(websiteState(h.s).versions[0])); },
    () => { websiteState(h.s).versions[0].familyId = GROVE.familyId; },
    () => { websiteState(h.s).versions[0].publication!.at = '2020-01-01T00:00:00.000Z'; },
    () => { websiteState(h.s).versions[0].state = 'Superseded'; websiteState(h.s).versions[0].supersededAt = NOW; websiteState(h.s).families[0].publishedId = null; },
  ];
  for (const corrupt of corruptions) { h.s = structuredClone(valid); corrupt(); assert.equal(resolveWebsitePublic(h.s, HOME).status, 'UNAVAILABLE'); }
});
test('public DTO is minimal even in staff mode and all private reads require Marketing', () => {
  const h = harness(); h.save(content('Private Draft')); const draft = h.preview().review.draftId!;
  const pub = JSON.stringify(resolveWebsitePublic(h.s, HOME)); assert.ok(!pub.includes('Private Draft')); assert.ok(!pub.includes('marketing-team')); assert.ok(!pub.includes('operationId'));
  for (const mode of ['customer','staff','sales','finance','documents','support','management'] as const) {
    h.s = setDemoMode(h.s, mode);
    assert.throws(() => readWebsiteAuthoring(h.s, HOME)); assert.throws(() => readWebsiteHistory(h.s, HOME)); assert.throws(() => readWebsiteVersion(h.s, HOME, draft));
    assert.equal(resolveWebsitePublic(h.s, HOME).status, 'DEFAULT');
  }
});
test('simulated first-create failure replays without a family, while changed requests conflict', () => {
  const h = harness(); websiteState(h.s).nextAction = 'failure'; const r = request(h.s, 'save', HOME, content());
  const failure = h.run(r); assert.equal(failure.ok, false); assert.equal(websiteState(h.s).families.length, 0); assert.equal(websiteState(h.s).history.length, 0);
  websiteState(h.s).nextAction = 'failure'; const before = websiteKey(h.s); assert.deepEqual(h.run(r), failure); assert.equal(websiteKey(h.s), before);
  assert.equal(h.run({ ...r, input: content('Changed payload') }).ok, false);
  websiteState(h.s).nextAction = 'success'; h.save();
});
test('mutation failures preserve domain history, versions and pointers through every lifecycle action', () => {
  const h = harness(); h.save(); h.publish();
  const actions = [() => request(h.s, 'save', HOME, content('Correction')), () => request(h.s, 'save', HOME, content('Edited correction')), () => request(h.s, 'publish', HOME, undefined, h.preview().review), () => request(h.s, 'discard')];
  for (let i = 0; i < actions.length; i++) {
    if (i === 1) h.save(content('Correction'));
    websiteState(h.s).nextAction = 'failure'; const d = websiteState(h.s), before = websiteKey({ families: d.families, versions: d.versions, history: d.history, sequence: d.sequence, publicGeneration: d.publicGeneration });
    assert.equal(h.run(actions[i]()).ok, false); const after = websiteState(h.s);
    assert.equal(websiteKey({ families: after.families, versions: after.versions, history: after.history, sequence: after.sequence, publicGeneration: after.publicGeneration }), before);
  }
});
test('migration is additive/idempotent and upgraded missing data remains unavailable', () => {
  const older = authorState(); delete older.websiteContent; delete older.websiteContentSchema;
  const migrated = readState(JSON.stringify(older)); assert.deepEqual(sourceData(migrated), sourceData(older)); assert.equal(resolveWebsitePublic(migrated, HOME).status, 'DEFAULT');
  const h = harness(migrated); h.save(); h.publish(); const round = readState(JSON.stringify(h.s)); assert.deepEqual(round, h.s);
  delete round.websiteContent; const broken = readState(JSON.stringify(round)); assert.equal(broken.websiteContent, undefined); assert.equal(resolveWebsitePublic(broken, HOME).status, 'UNAVAILABLE');
});
test('all CMS actions preserve earlier sources/scenarios; raw text remains text in canonical payload', () => {
  const h = harness(), before = sourceData(h.s); const raw = '<script>fictional example</script> **plain text**';
  h.save(content(raw)); h.publish(); h.save(content('Correction')); h.ok(request(h.s, 'discard'));
  readWebsiteHistory(h.s, HOME); resolveWebsitePublic(h.s, HOME);
  assert.deepEqual(sourceData(h.s), before); assert.equal(resolveWebsitePublic(h.s, HOME).content!.heading, raw);
  assert.throws(() => canonicalWebsiteContent(h.s, GROVE, { ...content(), faqs: [{ id: null, question: 'No venture FAQ', answer: 'No' }] } as WebsiteInput, false, true));
});
