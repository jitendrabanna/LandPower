import test from 'node:test';
import assert from 'node:assert/strict';
import { DemoStore } from '../src/persistence/demoStorage.ts';
import { setDemoMode } from '../src/domain/workspace.ts';
import { WebsiteEditorSession, mutateWebsite, loadWebsitePreview, loadWebsitePublic, loadWebsiteAuthoring, loadWebsiteOutcome, loadWebsiteRecovery, releaseWebsiteRecovery } from '../src/services/mockWebsiteService.ts';
import { websiteState, websiteKey } from '../src/domain/websiteState.ts';
import { readWebsiteAuthoring, readWebsitePreview, resolveWebsitePublic } from '../src/domain/websiteReads.ts';
import { HOME, GROVE, content, request, NOW, WebsiteMemory, sourceData } from './websiteFixture.ts';
import type { WebsiteIntent, WebsiteInvocation } from '../src/domain/websiteTypes.ts';
const immediate = async () => {};
function setup() {
  const memory = new WebsiteMemory(), store = new DemoStore(memory), editor = new WebsiteEditorSession(store, HOME);
  const options = { editor, signal: new AbortController().signal, delay: immediate, now: () => NOW };
  return { memory, store, editor, options };
}
function gate() { let release!: () => void; const promise = new Promise<void>(r => { release = r; }); return { delay: () => promise, release: () => release() }; }
async function save(h: ReturnType<typeof setup>, heading?: string) {
  const r = request(h.store.getSnapshot().data, 'save', HOME, content(heading));
  const result = await mutateWebsite(h.store, r, h.options); assert.ok(result.ok, JSON.stringify(result));
  assert.ok(releaseWebsiteRecovery(h.store, r, h.editor).ok); return { r, result };
}
async function preview(h: ReturnType<typeof setup>) {
  const a = readWebsiteAuthoring(h.store.getSnapshot().data, HOME);
  const p = await loadWebsitePreview(h.store, HOME, a.basis.draftId!, a.basis.draftRevision!, h.options); assert.ok(p.ok, JSON.stringify(p)); return p.value;
}
test('staff/public reads do not save or consume any scenario; public selectors reject preview bypasses', async () => {
  const h = setup(); h.store.update(s => ({ ...s, websiteContent: { ...websiteState(s), nextAction: 'failure' } }));
  const before = h.memory.raw, writes = h.memory.writes;
  assert.ok((await loadWebsitePublic(h.store, HOME, h.options)).ok); assert.ok((await loadWebsiteAuthoring(h.store, HOME, h.options)).ok);
  const invalid = await loadWebsitePublic(h.store, { ...HOME, preview: true } as typeof HOME, h.options); assert.equal(invalid.ok, false);
  assert.equal(h.memory.raw, before); assert.equal(h.memory.writes, writes);
});
test('a fresh publish requires a preview issued within its live editor, not a forged descriptor', async () => {
  const h = setup(); await save(h);
  const state = h.store.getSnapshot().data, a = readWebsiteAuthoring(state, HOME), raw = readWebsitePreview(state, HOME, a.basis.draftId!, a.basis.draftRevision!);
  const r = request(state, 'publish', HOME, undefined, raw.review); const denied = await mutateWebsite(h.store, r, h.options);
  assert.equal(denied.ok, false); if (!denied.ok) assert.equal(denied.code, 'conflict'); assert.equal(h.store.getSnapshot().error, '');
  await preview(h); const result = await mutateWebsite(h.store, r, h.options); assert.ok(result.ok); assert.equal(resolveWebsitePublic(h.store.getSnapshot().data, HOME).status, 'PUBLISHED');
});
test('double invocation shares an in-flight operation and creates one save/event/outcome', async () => {
  const h = setup(), pending = gate(), r = request(h.store.getSnapshot().data, 'save', HOME, content()), options = { ...h.options, delay: pending.delay };
  const one = mutateWebsite(h.store, r, options), two = mutateWebsite(h.store, r, options); assert.equal(one, two); pending.release();
  assert.deepEqual(await one, await two); const d = websiteState(h.store.getSnapshot().data);
  assert.equal(d.versions.length, 1); assert.equal(d.history.length, 1); assert.equal(d.operations.length, 1);
});
test('profile away/back invalidates a delayed mutation and preserves the independent Failure', async () => {
  const h = setup(), pending = gate(); h.store.update(s => ({ ...s, websiteContent: { ...websiteState(s), nextAction: 'failure' } }));
  const r = request(h.store.getSnapshot().data, 'save', HOME, content()), result = mutateWebsite(h.store, r, { ...h.options, delay: pending.delay });
  h.store.update(s => setDemoMode(setDemoMode(s, 'customer'), 'marketing')); pending.release();
  assert.equal((await result).ok, false); const d = websiteState(h.store.getSnapshot().data); assert.equal(d.families.length, 0); assert.equal(d.operations.length, 0); assert.equal(d.nextAction, 'failure');
});
test('editor leave/reopen and A-B-A cannot revive a delayed save or private preview', async () => {
  const h = setup(), pending = gate(), r = request(h.store.getSnapshot().data, 'save', HOME, content());
  const operation = mutateWebsite(h.store, r, { ...h.options, delay: pending.delay }); h.editor.close();
  const other = new WebsiteEditorSession(h.store, GROVE); other.close(); const fresh = new WebsiteEditorSession(h.store, HOME); pending.release();
  assert.equal((await operation).ok, false); assert.equal(websiteState(h.store.getSnapshot().data).versions.length, 0);
  assert.equal((await loadWebsiteAuthoring(h.store, HOME, h.options)).ok, false);
  const recovered = await loadWebsiteRecovery(h.store, HOME, { ...h.options, editor: fresh }); assert.ok(recovered.ok); assert.equal(recovered.value.length, 1);
  const resumed = await mutateWebsite(h.store, { ...r, contextEpoch: h.store.getSnapshot().data.workspace.context.epoch }, { ...h.options, editor: fresh }); assert.ok(resumed.ok);
});
test('reset invalidates pending work, recovery handles, old operation IDs and public responses', async () => {
  const h = setup(), pending = gate(), original = h.store.getSnapshot().data.generation;
  const r = request(h.store.getSnapshot().data, 'save', HOME, content()), p = mutateWebsite(h.store, r, { ...h.options, delay: pending.delay });
  const read = loadWebsitePublic(h.store, HOME, { ...h.options, delay: pending.delay }); h.store.reset(); pending.release();
  assert.notEqual(h.store.getSnapshot().data.generation, original); assert.equal((await p).ok, false); assert.equal((await read).ok, false);
  assert.equal(websiteState(h.store.getSnapshot().data).recovery.length, 0); assert.equal(resolveWebsitePublic(h.store.getSnapshot().data, HOME).status, 'DEFAULT');
  h.store.update(s => setDemoMode(s, 'marketing')); const fresh = new WebsiteEditorSession(h.store, HOME);
  assert.equal((await mutateWebsite(h.store, { ...r, contextEpoch: h.store.getSnapshot().data.workspace.context.epoch }, { ...h.options, editor: fresh })).ok, false);
});
test('lost publication response recovers after reload and reentry without previewing the now-published version', async () => {
  const h = setup(); await save(h); const p = await preview(h), r = request(h.store.getSnapshot().data, 'publish', HOME, undefined, p.review);
  const original = await mutateWebsite(h.store, r, h.options); assert.ok(original.ok); // Deliberately omit UI acknowledgement/recovery release.
  h.editor.close(); const store = new DemoStore(h.memory); store.update(s => setDemoMode(setDemoMode(s, 'customer'), 'marketing'));
  const editor = new WebsiteEditorSession(store, HOME), options = { ...h.options, editor };
  const handles = await loadWebsiteRecovery(store, HOME, options); assert.ok(handles.ok); assert.equal(handles.value.length, 1);
  const refreshed: WebsiteInvocation = { ...handles.value[0].intent, contextEpoch: store.getSnapshot().data.workspace.context.epoch };
  const before = h.memory.raw; assert.deepEqual(await mutateWebsite(store, refreshed, options), original); assert.equal(h.memory.raw, before);
  assert.ok((await loadWebsiteOutcome(store, r as WebsiteIntent, options)).ok);
  assert.ok(releaseWebsiteRecovery(store, r, editor).ok);
});
test('storage failure before commit exposes no optimistic domain change and resumes the same identity', async () => {
  const h = setup(), pending = gate(), r = request(h.store.getSnapshot().data, 'save', HOME, content());
  const operation = mutateWebsite(h.store, r, { ...h.options, delay: pending.delay }); h.memory.failWrite = true; pending.release();
  const result = await operation; assert.equal(result.ok, false); if (!result.ok) assert.equal(result.code, 'uncertain');
  assert.equal(websiteState(h.store.getSnapshot().data).versions.length, 0); assert.equal(websiteState(JSON.parse(h.memory.raw)).operations.length, 0);
  h.memory.failWrite = false; const resumed = await mutateWebsite(h.store, r, h.options); assert.ok(resumed.ok); assert.equal(websiteState(h.store.getSnapshot().data).versions.length, 1);
});
test('a genuine public read error is unavailable, never a fabricated DEFAULT', async () => {
  const h = setup(); h.memory.failRead = true;
  const result = await loadWebsitePublic(h.store, HOME, h.options); assert.equal(result.ok, false);
  h.memory.failRead = false; const good = await loadWebsitePublic(h.store, HOME, h.options); assert.ok(good.ok); assert.equal(good.value.status, 'DEFAULT');
});

test('a save that persists then throws remains uncertain until the same outcome is recovered, never a second publication', async () => {
  const h = setup(); await save(h); const p = await preview(h), r = request(h.store.getSnapshot().data, 'publish', HOME, undefined, p.review);
  const originalSet = h.memory.setItem.bind(h.memory); let loseResponse = true;
  h.memory.setItem = (key, value) => {
    originalSet(key, value);
    if (loseResponse && websiteState(JSON.parse(value)).versions.some(v => v.state === 'Published')) { loseResponse = false; throw Error('Controlled response loss after durable save'); }
  };
  const result = await mutateWebsite(h.store, r, h.options); assert.equal(result.ok, false); if (!result.ok) assert.equal(result.code, 'uncertain');
  assert.equal(resolveWebsitePublic(h.store.getSnapshot().data, HOME).status, 'DEFAULT');
  const raw = h.memory.raw, durable = websiteState(JSON.parse(raw)); assert.equal(durable.history.filter(e => e.action === 'publish').length, 1);
  const outcome = await loadWebsiteOutcome(h.store, r, h.options); assert.ok(outcome.ok && outcome.value?.ok);
  const recovered = await mutateWebsite(h.store, r, h.options); assert.deepEqual(recovered, outcome.value); assert.equal(h.memory.raw, raw);
  assert.equal(resolveWebsitePublic(h.store.getSnapshot().data, HOME).status, 'PUBLISHED');
});
test('a source edit during delay is preserved and does not invalidate a reviewed CMS publication', async () => {
  const h = setup(); await save(h); const p = await preview(h), pending = gate(), r = request(h.store.getSnapshot().data, 'publish', HOME, undefined, p.review);
  const result = mutateWebsite(h.store, r, { ...h.options, delay: pending.delay });
  h.store.update(s => ({ ...s, revision: s.revision + 1, catalog: { ...s.catalog, ventures: s.catalog.ventures.map(v => ({ ...v, name: 'Latest inventory name' })) } }));
  const expected = sourceData(h.store.getSnapshot().data); pending.release(); assert.ok((await result).ok); assert.deepEqual(sourceData(h.store.getSnapshot().data), expected);
});
test('historical outcomes and private reads reject other roles before returning content', async () => {
  const h = setup(), { r } = await save(h); const before = websiteKey(websiteState(h.store.getSnapshot().data));
  for (const mode of ['customer','staff','sales','finance','documents','support','management'] as const) {
    h.store.update(s => setDemoMode(s, mode)); assert.throws(() => new WebsiteEditorSession(h.store, HOME));
    assert.equal((await loadWebsiteOutcome(h.store, r, h.options)).ok, false); assert.equal((await mutateWebsite(h.store, r, h.options)).ok, false);
  }
  assert.equal(websiteKey(websiteState(h.store.getSnapshot().data)), before);
});
