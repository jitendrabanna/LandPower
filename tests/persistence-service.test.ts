import { offerForPlot, campaignsIn } from '../src/domain/offers.ts';
import { reviewedPlan } from './planFixture.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BRAND } from '../src/config/brand.ts';
import { DemoStore, readState } from '../src/persistence/demoStorage.ts';
import type { StorageAdapter } from '../src/persistence/demoStorage.ts';
import { simulateBooking } from '../src/services/mockBookingService.ts';
import type { BookingRequest, DemoState, Price } from '../src/domain/types.ts';
import { countsFor } from '../src/domain/inventory.ts';
import { plotsFor } from '../src/domain/catalog.ts';
import { priceFor } from '../src/domain/pricing.ts';
import { loadDemoDataset } from '../src/services/mockDatasetService.ts';
import { SIMULATED_DELAY_MS } from '../src/services/mockRuntime.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { bookingMessage, STORAGE_MESSAGES } from '../src/utils/customerMessages.ts';

class MemoryStorage implements StorageAdapter {
  values = new Map<string, string>();
  failWrites = false;
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  setItem(key: string, value: string): void {
    if (this.failWrites) throw new Error('Quota exceeded');
    this.values.set(key, value);
  }
}
const request = (s: DemoState): BookingRequest => ({ paymentPlan:reviewedPlan(s,'RO-012','2026-11-22T11:00:00.000Z'),requestId:createRequestId(), generation: s.generation,quote:quoteFor(s.catalog.plots.find(p=>p.id==='RO-012')!,s), ventureId: 'grove', plotId: 'RO-012', profileId: 'aarav', customer: { name: 'Aarav Demo', email: 'aarav@example.test', mobile: '+91 00000 00001' }, funding: 'bank', bank: 'Demo Bank A' });
const options = () => ({ signal: new AbortController().signal, delay: async () => {}, now: () => '2026-11-22T11:00:00.000Z' });
function deferred() {
  let release!: () => void;
  const waiting = new Promise<void>(resolve => { release = resolve; });
  return { release, delay: () => waiting };
}
test('legacy v1 purchases retain ownership and prices, with activity backfilled once', async () => {
  const raw = await readFile(new URL('./legacy-v1.json', import.meta.url), 'utf8');
  const legacy = JSON.parse(raw) as DemoState;
  const normalized = readState(raw);
  for (const [index, p] of normalized.purchases.entries()) {
    const old = legacy.purchases[index];
    assert.equal(p.id, old.id);
    assert.equal(p.profileId, old.profileId);
    assert.equal(p.receiptId, old.receiptId);
    assert.equal(p.paymentId, old.paymentId);
    assert.deepEqual(p.customer, old.customer);
    for (const key of Object.keys(p.price) as (keyof Price)[]) assert.equal(p.price[key], old.price[key] * 100);
    assert.deepEqual(p.plot, { ...old.plot, rate: old.plot.rate * 100, premium: old.plot.premium * 100 });
    assert.ok(p.events.every(e => e.occurredAt === old.createdAt));
  }
  const storage = new MemoryStorage(); storage.values.set(BRAND.storageKey, raw);
  const store = new DemoStore(storage);
  assert.equal(store.getSnapshot().error, '');
  assert.equal(store.getSnapshot().data.purchases[0].price.total, 362800000);
  assert.equal(store.getSnapshot().data.moneyUnit, 'paise');
  assert.deepEqual(store.getSnapshot().data.profiles.map(p => p.id), ['aarav', 'meera']);
  const saved = storage.getItem(BRAND.storageKey);
  const reread=readState(saved);
  // D06 shells record the real migration time of each independent load, not booking time.
  assert.deepEqual({...reread,documents:normalized.documents},normalized);
  assert.equal(reread.documents.cases[0].checklist,null);
  assert.ok(Date.parse(reread.documents.cases[0].createdAt)>=Date.parse(normalized.documents.cases[0].createdAt));
  assert.deepEqual(readState(saved),store.getSnapshot().data);
  new DemoStore(storage);
  assert.equal(storage.getItem(BRAND.storageKey), saved, 'reopening does not recreate activity');
});

test('a legacy third profile is retained only when it owns saved purchases', async () => {
  const raw = await readFile(new URL('./legacy-v1.json', import.meta.url), 'utf8');
  const legacy = JSON.parse(raw) as DemoState;
  legacy.profileId = 'arjun';
  legacy.purchases[0].profileId = 'arjun';
  legacy.purchases[0].customer = { name:'Arjun Demo', email:'arjun@example.test', mobile:'+91 00000 00003' };
  const restored = readState(JSON.stringify(legacy));
  assert.equal(restored.profileId, 'arjun');
  assert.equal(restored.profiles.length, 3);
  assert.equal(restored.purchases[0].profileId, 'arjun');
  assert.deepEqual(readState(JSON.stringify(restored)), restored);
});

test('money units and fractional or mismatched stored values are rejected', async () => {
  const raw = await readFile(new URL('./legacy-v1.json', import.meta.url), 'utf8');
  const valid = readState(raw);
  assert.throws(() => readState(JSON.stringify({...valid, moneyUnit:'rupees'})), /could not be read/);
  const fractional = structuredClone(valid);
  fractional.purchases[0].price.booking += .5;
  assert.throws(() => readState(JSON.stringify(fractional)), /could not be read/);
  const wrongUnit = structuredClone(valid);
  wrongUnit.purchases[0].price.booking /= 100;
  assert.throws(() => readState(JSON.stringify(wrongUnit)), /could not be read/);
});
test('a failed storage write cannot confirm a booking or reserve inventory', async () => {
  const storage = new MemoryStorage(); const store = new DemoStore(storage);
  const initial = storage.getItem(BRAND.storageKey);
  storage.failWrites = true;
  await assert.rejects(simulateBooking(store, request(store.getSnapshot().data), options()), /could not save/);
  assert.equal(storage.getItem(BRAND.storageKey), initial);
  assert.equal(store.getSnapshot().data.purchases.length, 0);
  assert.match(store.getSnapshot().error, /could not save or verify/);
});
test('corrupt storage is preserved until an explicit Reset Demo', () => {
  const storage = new MemoryStorage(); storage.values.set(BRAND.storageKey, '{corrupt');
  storage.values.set('unrelated-app', 'keep');
  const store = new DemoStore(storage);
  assert.match(store.getSnapshot().error, /Reset Demo/);
  assert.equal(storage.getItem(BRAND.storageKey), '{corrupt');
  store.reset();
  assert.equal(store.getSnapshot().error, '');
  assert.equal(readState(storage.getItem(BRAND.storageKey)).purchases.length, 0);
  assert.equal(storage.getItem('unrelated-app'), 'keep');
});
test('closing a booking aborts its delayed simulated payment', async () => {
  const store = new DemoStore(new MemoryStorage()); const gate = deferred();
  const controller = new AbortController();
  const pending = simulateBooking(store, request(store.getSnapshot().data), { signal: controller.signal, delay: gate.delay });
  controller.abort(); gate.release();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(store.getSnapshot().data.purchases.length, 0);
});
test('reset during processing prevents a stale request from creating a purchase', async () => {
  const store = new DemoStore(new MemoryStorage()); const gate = deferred();
  const pending = simulateBooking(store, request(store.getSnapshot().data), { ...options(), delay: gate.delay });
  store.reset(); gate.release();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(store.getSnapshot().data.purchases.length, 0);
});

test('submission captures customer, venture, plot and funding before an async delay', async () => {
  const store = new DemoStore(new MemoryStorage()); const gate = deferred();
  const submitted = request(store.getSnapshot().data);
  const pending = simulateBooking(store, submitted, {...options(), delay:gate.delay});
  submitted.profileId = 'meera'; submitted.customer.name = 'Changed form';
  submitted.ventureId = 'meadows'; submitted.plotId = 'B-12'; submitted.bank = 'Demo Bank B';
  gate.release();
  const result = await pending;
  assert.equal(result.purchase?.profileId, 'aarav');
  assert.equal(result.purchase?.customer.name, 'Aarav Demo');
  assert.equal(result.purchase?.ventureId, 'grove');
  assert.equal(result.purchase?.plot.id, 'RO-012');
  assert.equal(result.purchase?.loanRequest?.bank, 'Demo Bank A');
  assert.equal(result.purchase?.loanRequest?.customer.name, 'Aarav Demo');
});

test('changing customer during processing cancels the old request without consuming failure', async () => {
  const store = new DemoStore(new MemoryStorage()); const gate = deferred();
  store.update(s => ({...s, nextPayment:'failure'}));
  const pending = simulateBooking(store, request(store.getSnapshot().data), {...options(), delay:gate.delay});
  store.update(s => ({...s, profileId:'meera'}));
  gate.release();
  await assert.rejects(pending, {name:'AbortError'});
  assert.equal(store.getSnapshot().data.profileId, 'meera');
  assert.equal(store.getSnapshot().data.nextPayment, 'failure');
  assert.equal(store.getSnapshot().data.purchases.length, 0);
});

test('switching away and back cannot revive an earlier pending response', async () => {
  const store = new DemoStore(new MemoryStorage()); const gate = deferred();
  const pending = simulateBooking(store, request(store.getSnapshot().data), {...options(), delay:gate.delay});
  store.update(s => ({...s, profileId:'meera'}));
  store.update(s => ({...s, profileId:'aarav'}));
  gate.release();
  await assert.rejects(pending, {name:'AbortError'});
  assert.equal(store.getSnapshot().data.purchases.length, 0);
});

test('latest persisted customer is respected even before another tab emits a storage event', async () => {
  const storage = new MemoryStorage(); const a = new DemoStore(storage); const b = new DemoStore(storage); const gate = deferred();
  const pending = simulateBooking(a, request(a.getSnapshot().data), {...options(), delay:gate.delay});
  b.update(s => ({...s, profileId:'meera'}));
  gate.release();
  const result = await pending;
  assert.match(result.error ?? '', /customer changed/);
  const saved = readState(storage.getItem(BRAND.storageKey));
  assert.equal(saved.profileId, 'meera');
  assert.equal(saved.purchases.length, 0);
});

test('a cancelled old plot response cannot overwrite a newer customer and venture booking', async () => {
  const store = new DemoStore(new MemoryStorage()); const oldGate = deferred(); const newGate = deferred();
  const controller = new AbortController();
  const oldPending = simulateBooking(store, request(store.getSnapshot().data), {...options(), signal:controller.signal, delay:oldGate.delay});
  controller.abort();
  store.update(s => ({...s, profileId:'meera'}));
  const meera = store.getSnapshot().data.profiles.find(p => p.id === 'meera')!;
  const next = {...request(store.getSnapshot().data),paymentPlan:reviewedPlan(store.getSnapshot().data,'B-12','2026-11-22T11:00:00.000Z'),quote:quoteFor(store.getSnapshot().data.catalog.plots.find(p=>p.id==='B-12')!,store.getSnapshot().data), profileId:meera.id, customer:{name:meera.name,email:meera.email,mobile:meera.mobile}, ventureId:'meadows' as const, plotId:'B-12'};
  const newPending = simulateBooking(store, next, {...options(), delay:newGate.delay});
  newGate.release(); const completed = await newPending;
  oldGate.release(); await assert.rejects(oldPending, {name:'AbortError'});
  const state = store.getSnapshot().data;
  assert.equal(completed.purchase?.plot.id, 'B-12');
  assert.equal(state.profileId, 'meera');
  assert.equal(state.purchases.length, 1);
  assert.equal(state.purchases[0].loanRequest?.profileId, 'meera');
  assert.equal(countsFor('grove', state).Available, 100);
  assert.equal(countsFor('meadows', state).Available, 13);
});
test('a second local store rereads the latest inventory before committing', async () => {
  const storage = new MemoryStorage(); const a = new DemoStore(storage); const b = new DemoStore(storage);
  const submitted = request(a.getSnapshot().data);
  const first = await simulateBooking(a, submitted, options());
  const second = await simulateBooking(b, {...submitted, requestId:createRequestId()}, options());
  assert.equal(first.purchase?.id, 'RT-D01-0001');
  assert.match(second.error ?? '', /no longer available/);
  assert.equal(readState(storage.getItem(BRAND.storageKey)).purchases.length, 1);
});
test('failed payment is persisted once and a fresh store can retry it', async () => {
  const storage = new MemoryStorage(); const a = new DemoStore(storage);
  a.update(s => ({ ...s, nextPayment: 'failure' }));
  const failed = await simulateBooking(a, request(a.getSnapshot().data), options());
  assert.equal(failed.paymentFailed, true);
  const b = new DemoStore(storage);
  assert.equal(b.getSnapshot().data.nextPayment, 'success');
  assert.equal(b.getSnapshot().data.purchases.length, 0);
  const success = await simulateBooking(b, request(b.getSnapshot().data), options());
  assert.equal(success.purchase?.receiptId, 'RCT-DEMO-0001');
});
test('malformed and duplicate profile records are rejected at the storage boundary', () => {
  const store = new DemoStore(new MemoryStorage());
  const s = structuredClone(store.getSnapshot().data);
  s.profiles[1] = structuredClone(s.profiles[0]);
  assert.throws(() => readState(JSON.stringify(s)), /could not be read/);
});

test('catalog, totals, offers and bookings use the saved records rather than fixtures', async () => {
  const storage = new MemoryStorage(); const store = new DemoStore(storage);
  store.update(s => {
    const catalog = structuredClone(s.catalog);
    catalog.plots = catalog.plots.filter(p => p.id !== 'RO-143');
    catalog.marketing!.campaigns.forEach(c=>{c.targetPlotIds=c.targetPlotIds.filter(id=>id!=='RO-143');});
    catalog.plots.find(p => p.id === 'RO-012')!.rate = 19_000_00;
    catalog.marketing!.campaigns[0].discountBasisPoints = 100;
    catalog.marketing!.campaigns[0].message = 'Saved campaign headline';
    return {...s, catalog};
  });
  const reopened = new DemoStore(storage);
  const loaded = await loadDemoDataset(reopened, options());
  assert.equal(plotsFor('grove', loaded.catalog).length, 142);
  assert.equal(countsFor('grove', loaded).Available, 100);
  assert.equal(Object.values(countsFor('grove', loaded)).reduce((a, b) => a + b), 142);
  assert.equal(campaignsIn(loaded.catalog).find(c=>c.ventureId==='grove')?.message, 'Saved campaign headline');
  const plot = plotsFor('grove', loaded.catalog).find(p => p.id === 'RO-012')!;
  const expected = priceFor(plot, offerForPlot(plot,loaded.catalog,loaded.purchases));
  assert.equal(expected.total, 285875462);
  const result = await simulateBooking(reopened, request(loaded), options());
  assert.deepEqual(result.purchase?.price, expected);
  assert.equal(result.purchase?.offer.discountBasisPoints, 100);
  assert.equal(result.purchase?.plot.rate, 19_000_00);
  assert.equal(countsFor('grove', result.state).Available, 99);
  assert.deepEqual([...storage.values.keys()], [BRAND.storageKey]);
  assert.deepEqual(readState(storage.getItem(BRAND.storageKey)).purchases, result.state.purchases);
});

test('malformed catalog relationships and dimensions are rejected without reseeding', () => {
  const store = new DemoStore(new MemoryStorage());
  for (const change of [
    (s:DemoState) => { s.catalog.plots[0].dimensions = '1 × 1'; },
    (s:DemoState) => { s.catalog.campaigns[0].offerId = 'missing'; },
    (s:DemoState) => { s.catalog.offers[0].discountBasisPoints = 10_001; },
    (s:DemoState) => { s.catalog.plots[1] = s.catalog.plots[0]; },
  ]) {
    const state = structuredClone(store.getSnapshot().data); change(state);
    assert.throws(() => readState(JSON.stringify(state)), /catalog could not be read/);
  }
});

test('dataset reads and payment simulations share the same short delay', async () => {
  const store = new DemoStore(new MemoryStorage()); const delays:number[] = [];
  const timed = {...options(), delay:async (milliseconds:number) => { delays.push(milliseconds); }};
  await loadDemoDataset(store, timed);
  await simulateBooking(store, request(store.getSnapshot().data), timed);
  assert.deepEqual(delays, [SIMULATED_DELAY_MS, SIMULATED_DELAY_MS]);
  assert.ok(SIMULATED_DELAY_MS > 0 && SIMULATED_DELAY_MS <= 1000);
});

test('delayed dataset reads return current saved records and isolated response snapshots', async () => {
  const storage = new MemoryStorage(); const a = new DemoStore(storage); const b = new DemoStore(storage); const gate = deferred();
  const pending = loadDemoDataset(a, {...options(), delay:gate.delay});
  b.update(s => ({...s, profileId:'meera', nextPayment:'failure'}));
  gate.release(); const loaded = await pending;
  assert.equal(loaded.profileId, 'meera');
  assert.equal(loaded.nextPayment, 'failure');
  loaded.catalog.plots[0].rate = 0;
  assert.notEqual(a.getSnapshot().data.catalog.plots[0].rate, 0);
  assert.notEqual(readState(storage.getItem(BRAND.storageKey)).catalog.plots[0].rate, 0);
});

test('reset invalidates pending dataset reads, including another tab before its storage event', async () => {
  for (const anotherTab of [false, true]) {
    const storage = new MemoryStorage(); const store = new DemoStore(storage); const gate = deferred();
    const pending = loadDemoDataset(store, {...options(), delay:gate.delay});
    (anotherTab ? new DemoStore(storage) : store).reset();
    gate.release(); await assert.rejects(pending, {name:'AbortError'});
    const loaded = await loadDemoDataset(store, options());
    assert.equal(loaded.purchases.length, 0);
    assert.equal(loaded.generation, readState(storage.getItem(BRAND.storageKey)).generation);
  }
});

test('reset in another tab cannot resurrect old bookings before a storage event arrives', async () => {
  const storage = new MemoryStorage(); const a = new DemoStore(storage); const b = new DemoStore(storage); const gate = deferred();
  const pending = simulateBooking(a, request(a.getSnapshot().data), {...options(), delay:gate.delay});
  b.reset(); const generation = b.getSnapshot().data.generation;
  gate.release(); const result = await pending;
  assert.match(result.error ?? '', /demo was reset/);
  const current = readState(storage.getItem(BRAND.storageKey));
  assert.equal(current.generation, generation);
  assert.equal(current.purchases.length, 0);
  assert.equal(current.sequence, 0);
});

test('one Failure scenario is consumed by only one of two pending payment attempts', async () => {
  const store = new DemoStore(new MemoryStorage()); const gate = deferred();
  store.update(s => ({...s, nextPayment:'failure'}));
  const first = simulateBooking(store, request(store.getSnapshot().data), {...options(), delay:gate.delay});
  const second = simulateBooking(store, {...request(store.getSnapshot().data),paymentPlan:reviewedPlan(store.getSnapshot().data,'RO-011','2026-11-22T11:00:00.000Z'),quote:quoteFor(store.getSnapshot().data.catalog.plots.find(p=>p.id==='RO-011')!,store.getSnapshot().data), plotId:'RO-011'}, {...options(), delay:gate.delay});
  gate.release(); const results = await Promise.all([first, second]);
  assert.equal(results.filter(result => result.paymentFailed).length, 1);
  assert.equal(results.filter(result => result.purchase).length, 1);
  const current = store.getSnapshot().data;
  assert.equal(current.nextPayment, 'success');
  assert.equal(current.purchases.length, 1);
  assert.equal(current.sequence, 1);
  assert.equal(current.purchases[0].receiptId, 'RCT-DEMO-0001');
});

test('Reset Demo clears linked transactions, corrected contacts and scenarios together', async () => {
  const storage = new MemoryStorage(); const store = new DemoStore(storage);
  const initial = structuredClone(store.getSnapshot().data);
  const result = await simulateBooking(store, {...request(initial), customer:{...request(initial).customer, name:'Corrected Demo'}}, options());
  assert.ok(result.purchase?.loanRequest);
  assert.equal(result.purchase?.events.length, 4);
  store.update(s => ({...s, nextPayment:'failure', profileId:'meera'}));
  store.reset();
  const current = readState(storage.getItem(BRAND.storageKey));
  assert.notEqual(current.generation, initial.generation);
  assert.deepEqual(current, {...initial, generation:current.generation});
  assert.equal(countsFor('grove', current).Available, 100);
  assert.equal(countsFor('meadows', current).Available, 14);
});

test('browser-cleared storage establishes one fresh dataset instead of a reload loop', async () => {
  const storage = new MemoryStorage(); const store = new DemoStore(storage);
  await simulateBooking(store, request(store.getSnapshot().data), options());
  storage.values.delete(BRAND.storageKey);
  await assert.rejects(loadDemoDataset(store, options()), {name:'AbortError'});
  const current = await loadDemoDataset(store, options());
  const again = await loadDemoDataset(store, options());
  assert.equal(current.purchases.length, 0);
  assert.equal(current.generation, again.generation);
  assert.deepEqual(current, again);
  const persisted=readState(storage.getItem(BRAND.storageKey));
  assert.deepEqual(persisted, store.getSnapshot().data);
  assert.equal(persisted.generation, current.generation);
  assert.deepEqual(persisted.catalog, current.catalog);
  assert.equal(current.collections, undefined);
  assert.deepEqual(current.documents.cases, []);
  assert.ok(persisted.documents.checklists.length>0);
});

test('unexpected storage exceptions never expose technical payloads to customer screens', () => {
  const rawError = new Error('Internal adapter payload: configuration=private; trace=debug-value');
  const storage = new MemoryStorage(); let failReads = false;
  const adapter = {getItem:(key:string) => {if (failReads) throw rawError; return storage.getItem(key);}, setItem:(key:string,value:string) => storage.setItem(key,value)};
  const store = new DemoStore(adapter);
  failReads = true;
  store.refresh();
  assert.equal(store.getSnapshot().error, STORAGE_MESSAGES.unavailable);
  assert.throws(() => store.update(s => s), {message:STORAGE_MESSAGES.unavailable});
  assert.equal(new DemoStore(adapter).getSnapshot().error, STORAGE_MESSAGES.unavailable);
  assert.doesNotMatch(store.getSnapshot().error, /private|debug-value|adapter/);
});

test('booking feedback keeps known recovery guidance and hides unknown exception details', () => {
  const message = bookingMessage(new Error('Raw mock response {"internal":"secret-config"}'));
  assert.match(message, /Please retry/);
  assert.doesNotMatch(message, /Raw|internal|secret-config/);
  assert.equal(bookingMessage(new Error(STORAGE_MESSAGES.write)), STORAGE_MESSAGES.write);
});
