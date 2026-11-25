import test from 'node:test';
import { reviewedPlan } from './planFixture.ts';
import assert from 'node:assert/strict';
import { BRAND } from '../src/config/brand.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { countsFor, statusFor } from '../src/domain/inventory.ts';
import { offerForPlot } from '../src/domain/offers.ts';
import { priceFor } from '../src/domain/pricing.ts';
import { DemoStore, readState } from '../src/persistence/demoStorage.ts';
import type { StorageAdapter } from '../src/persistence/demoStorage.ts';
import { simulateBooking } from '../src/services/mockBookingService.ts';
import type { BookingRequest, DemoState, PlotStatus, Purchase } from '../src/domain/types.ts';

class MemoryStorage implements StorageAdapter {
  raw: string | null = null;
  writes: string[] = [];
  loseAcknowledgment = false;
  getItem(key: string) { assert.equal(key, BRAND.storageKey); return this.raw; }
  setItem(key: string, value: string) {
    assert.equal(key, BRAND.storageKey); this.raw = value; this.writes.push(value);
    if (this.loseAcknowledgment) { this.loseAcknowledgment = false; throw new Error('Simulated lost acknowledgement'); }
  }
}
const options = () => ({signal:new AbortController().signal, delay:async () => {}, now:() => '2026-11-22T12:00:00.000Z'});
const request = (s:DemoState):BookingRequest => ({requestId:createRequestId(), generation:s.generation,paymentPlan:reviewedPlan(s,'RO-012','2026-11-22T12:00:00.000Z'),quote:quoteFor(s.catalog.plots.find(p=>p.id==='RO-012')!,s), profileId:'aarav', ventureId:'grove', plotId:'RO-012', customer:{name:'Aarav Demo',email:'aarav@example.test',mobile:'+91 00000 00001'}, funding:'bank', bank:'Demo Bank A'});
function setup() {
  const storage = new MemoryStorage(); const store = new DemoStore(storage);
  storage.writes = [];
  return {storage, store, submitted:request(store.getSnapshot().data)};
}

test('one request commits payment, receipt, events and availability in one write; replay writes nothing', async () => {
  const {storage, store, submitted} = setup();
  const first = await simulateBooking(store, submitted, options());
  assert.equal(storage.writes.length, 1);
  const saved = readState(storage.writes[0]);
  assert.equal(saved.purchases.length, 1);
  assert.equal(saved.attempts.length, 1);
  assert.equal(saved.purchases[0].requestId, submitted.requestId);
  assert.equal(saved.purchases[0].paymentId, 'PAY-DEMO-0001');
  assert.equal(saved.purchases[0].receiptId, 'RCT-DEMO-0001');
  assert.equal(saved.purchases[0].events.length, 4);
  assert.equal(statusFor(saved.purchases[0].plot, saved), 'Booked');
  const duplicate = await simulateBooking(store, structuredClone(submitted), options());
  assert.deepEqual(duplicate.purchase, first.purchase);
  assert.equal(storage.writes.length, 1);
  assert.equal(duplicate.state.revision, saved.revision);
  assert.equal(duplicate.state.sequence, 1);
});

test('concurrent calls and a reopened store replay the same successful request', async () => {
  const {storage, store, submitted} = setup();
  const results = await Promise.all([simulateBooking(store, submitted, options()), simulateBooking(store, submitted, options())]);
  assert.equal(results[0].purchase?.id, results[1].purchase?.id);
  assert.equal(storage.writes.length, 1);
  const reopened = new DemoStore(storage);
  reopened.update(s => ({...s, nextPayment:'failure'}));
  const before = storage.raw;
  const replay = await simulateBooking(reopened, submitted, options());
  assert.equal(replay.purchase?.id, results[0].purchase?.id);
  assert.equal(replay.state.nextPayment, 'failure', 'replay must not consume another payment scenario');
  assert.equal(storage.raw, before);
});

test('an uncertain write can be retried with the same ID without a second payment', async () => {
  const {storage, store, submitted} = setup();
  storage.loseAcknowledgment = true;
  await assert.rejects(simulateBooking(store, submitted, options()), /could not save/);
  const retry = await simulateBooking(store, submitted, options());
  assert.equal(retry.purchase?.id, 'RT-D01-0001');
  assert.equal(storage.writes.length, 1);
  assert.equal(store.getSnapshot().error, '');
});

test('a failed request stays failed on replay; a deliberate new attempt may succeed', async () => {
  const {storage, store, submitted} = setup();
  store.update(s => ({...s, nextPayment:'failure'}));
  const duplicates = await Promise.all([simulateBooking(store, submitted, options()), simulateBooking(store, submitted, options())]);
  assert.ok(duplicates.every(result => result.paymentFailed));
  assert.equal(store.getSnapshot().data.attempts.length, 1);
  const before = storage.raw;
  const reopened = new DemoStore(storage);
  const replay = await simulateBooking(reopened, submitted, options());
  assert.equal(replay.paymentFailed, true);
  assert.equal(replay.state.purchases.length, 0);
  assert.equal(replay.state.nextPayment, 'success');
  assert.equal(storage.raw, before);
  const retry = await simulateBooking(reopened, {...submitted, requestId:createRequestId()}, options());
  assert.equal(retry.purchase?.id, 'RT-D01-0001');
  assert.equal(retry.state.attempts.length, 2);
  const repeatedFailure = await simulateBooking(reopened, submitted, options());
  assert.equal(repeatedFailure.paymentFailed, true);
  assert.match(repeatedFailure.error!, /no longer available/);
  assert.doesNotMatch(repeatedFailure.error!, /remains Available/);
  assert.equal(repeatedFailure.state.purchases.length, 1);
});

test('a used request ID cannot be reassigned to another plot, customer, contact or funding', async () => {
  const {storage, store, submitted} = setup();
  await simulateBooking(store, submitted, options());
  for (const changed of [
    {...submitted, plotId:'RO-011'},
    {...submitted, customer:{...submitted.customer, email:'changed@example.test'}},
    {...submitted, funding:'self' as const},
    {...submitted, bank:'Demo Bank B' as const},
  ]) {
    const before = storage.raw;
    const result = await simulateBooking(store, changed, options());
    assert.match(result.error ?? '', /booking details have changed/);
    assert.equal(storage.raw, before);
  }
  store.update(s => ({...s, profileId:'meera'}));
  const result = await simulateBooking(store, {...submitted, profileId:'meera'}, options());
  assert.match(result.error ?? '', /booking details have changed/);
  assert.equal(result.state.purchases.length, 1);
});

test('latest held, booked, sold and restricted inventory is checked after the async delay', async () => {
  for (const status of ['Held','Booked','Sold','Restricted'] as PlotStatus[]) {
    const {storage, store, submitted} = setup(); const other = new DemoStore(storage);
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const pending = simulateBooking(store, submitted, {...options(), delay:() => gate});
    other.update(s => {const p=s.catalog.plots.find(p=>p.id===submitted.plotId)!;if(['Booked','Sold'].includes(status))s.catalog.marketing!.protectedOffers[p.id]=offerForPlot(p,s.catalog,s.purchases);return ({...s, nextPayment:'failure', catalog:{...s.catalog, plots:s.catalog.plots.map(p => p.id === submitted.plotId ? {...p, initialStatus:status} : p)}});});
    release(); const result = await pending;
    assert.match(result.error ?? '', /no longer available/);
    assert.equal(result.state.purchases.length, 0);
    assert.equal(result.state.attempts.length, 0);
    assert.equal(result.state.nextPayment, 'failure');
  }
});

test('another prepared customer cannot book a reserved plot with a new request ID', async () => {
  const {store, submitted} = setup();
  await simulateBooking(store, submitted, options());
  store.update(s => ({...s, profileId:'meera'}));
  const result = await simulateBooking(store, {...submitted, requestId:createRequestId(), profileId:'meera', customer:{name:'Meera Demo',email:'meera@example.test',mobile:'+91 00000 00002'}}, options());
  assert.match(result.error ?? '', /no longer available/);
  assert.equal(result.state.purchases.length, 1);
  assert.equal(result.state.purchases[0].profileId, 'aarav');
});

test('accepted snapshots survive changed prices, offers, property details and contacts after reopening', async () => {
  const {storage, store, submitted} = setup();
  const accepted = structuredClone((await simulateBooking(store, submitted, options())).purchase!);
  store.update(s => {
    const next = structuredClone(s);
    const plot = next.catalog.plots.find(p => p.id === 'RO-012')!;
    delete plot.sourceRecord; // Controlled catalogue rewrite must retain its accepted source snapshot.
    Object.assign(plot, {rate:25_000_00, premium:2_00_000_00, area:240, dimensions:'40 × 54', facing:'North', road:60});
    next.catalog.ventures[0].name = 'Updated venture description';
    next.catalog.ventures[0].location = 'Updated location';
    next.catalog.offers[0] = {id:'new-offer', discountBasisPoints:500, appliesTo:'base'};
    next.catalog.campaigns[0].offerId = 'new-offer';
    next.profiles[0].name = 'Updated Demo';
    return next;
  });
  const reopened = new DemoStore(storage);
  assert.equal(reopened.getSnapshot().error, '');
  const state = reopened.getSnapshot().data;
  assert.deepEqual(state.purchases[0], accepted);
  const current = state.catalog.plots.find(p => p.id === 'RO-012')!;
  assert.notEqual(priceFor(current, offerForPlot(current,state.catalog)).total, accepted.price.total);
  assert.equal(countsFor('grove', state).Available, 99);
  const replay = await simulateBooking(reopened, submitted, options());
  assert.deepEqual(replay.purchase, accepted);
  assert.deepEqual(readState(storage.raw).purchases[0], accepted);
});

test('inconsistent accepted price or offer snapshots are rejected rather than repaired', async () => {
  const {store, submitted} = setup();
  const result = await simulateBooking(store, submitted, options());
  for (const change of [
    (p:Purchase) => { p.offer.discountBasisPoints = 500; },
    (p:Purchase) => { p.plot.rate++; },
    (p:Purchase) => { p.price.total++; },
    (p:Purchase) => { p.plot.dimensions = '1 × 1'; },
    (p:Purchase) => { delete (p as Partial<Purchase>).offer; },
  ]) {
    const state = structuredClone(result.state); change(state.purchases[0]);
    assert.throws(() => readState(JSON.stringify(state)), /could not be read/);
  }
});

test('request ledger corruption cannot detach or duplicate a successful transaction', async () => {
  const {store, submitted} = setup();
  const result = await simulateBooking(store, submitted, options());
  for (const change of [
    (s:DemoState) => { s.attempts = []; },
    (s:DemoState) => { s.attempts.push(structuredClone(s.attempts[0])); },
    (s:DemoState) => { s.attempts[0].request.plotId = 'RO-011'; },
    (s:DemoState) => { s.attempts[0].request.customer.email = 'wrong@example.test'; },
  ]) {
    const state = structuredClone(result.state); change(state);
    assert.throws(() => readState(JSON.stringify(state)), /attempts could not be read/);
  }
});

test('pre-request-ID saves get stable linkage once without modifying accepted details', async () => {
  const {storage, store, submitted} = setup();
  const result = await simulateBooking(store, submitted, options());
  const legacy = structuredClone(result.state) as Partial<DemoState>;
  delete legacy.attempts;
  delete (legacy.purchases![0] as Partial<Purchase>).requestId;
  storage.raw = JSON.stringify(legacy);
  const reopened = new DemoStore(storage);
  const normalized = reopened.getSnapshot().data;
  assert.equal(normalized.purchases[0].requestId, 'REQ-LEGACY-RT-D01-0001');
  assert.equal(normalized.attempts.length, 1);
  assert.deepEqual(normalized.purchases[0].price, result.purchase!.price);
  assert.deepEqual(normalized.purchases[0].venture, result.purchase!.venture);
  const before = storage.raw;
  new DemoStore(storage);
  assert.equal(storage.raw, before);
});

test('reset clears request IDs and rejects old retries without recreating transactions', async () => {
  const {storage, store, submitted} = setup();
  await simulateBooking(store, submitted, options());
  store.reset(); const before = storage.raw;
  await assert.rejects(simulateBooking(store, submitted, options()), {name:'AbortError'});
  assert.equal(storage.raw, before);
  assert.equal(store.getSnapshot().data.attempts.length, 0);
  assert.equal(store.getSnapshot().data.purchases.length, 0);
});
