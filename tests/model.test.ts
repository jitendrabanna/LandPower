import { reviewedPlan } from './planFixture.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BRAND } from '../src/config/brand.ts';
import { PROFILES, VENTURES, BANKS, plotsFor } from '../src/data/sampleData.ts';
import { DEMO_CAMPAIGN, SAMPLE_OFFER } from '../src/data/campaign.ts';
import { campaignsIn } from '../src/domain/offers.ts';
import { prepareBankAssistance } from '../src/domain/funding.ts';
import { priceFor as calculatePrice } from '../src/domain/pricing.ts';
import { money } from '../src/utils/format.ts';
import { newState, confirmBooking } from '../src/domain/booking.ts';
import { readState } from '../src/persistence/demoStorage.ts';
import { statusFor, countsFor, matchesFilters, EMPTY_FILTERS, plotStatusLabel } from '../src/domain/inventory.ts';
import { validateCustomer } from '../src/domain/validation.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import type { DemoState, BookingRequest, Plot } from '../src/domain/types.ts';
import { quoteFor } from '../src/domain/quote.ts';
const priceFor = (plot: Plot) => calculatePrice(plot, SAMPLE_OFFER);
const request = (state: DemoState, overrides: Record<string, unknown> = {}): BookingRequest => ({ paymentPlan:reviewedPlan(state,String(overrides.plotId??'RO-012'),typeof overrides.at==='string'?overrides.at:undefined),requestId:createRequestId(), generation: state.generation, quote:quoteFor(state.catalog.plots.find(p=>p.id===(overrides.plotId??'RO-012'))??state.catalog.plots[11],state),ventureId: 'grove', plotId: 'RO-012', profileId: 'aarav', customer: { name: 'Aarav Demo', email: 'aarav@example.test', mobile: '+91 00000 00001' }, funding: 'bank', bank: 'Demo Bank A', ...overrides } as BookingRequest);
test('initial demo inventory has stable IDs and distinct real and fictional ventures', () => {
  const s = newState();
  assert.deepEqual(countsFor('grove', s), {Available:100, Held:0, Booked:5, Sold:0, Registered:36, Restricted:2});
  assert.deepEqual(countsFor('meadows', s), {Available:14, Held:2, Booked:2, Sold:1, Registered:0, Restricted:1});
  assert.equal(new Set(VENTURES.flatMap(v => plotsFor(v.id)).map(p => p.id)).size, 163);
  assert.deepEqual(PROFILES.map(p => p.id), ['aarav', 'meera']);
  assert.ok(PROFILES.every(p => p.email.endsWith('@example.test')));
  assert.equal(BANKS.length, 2);
  assert.equal(VENTURES[0].name, 'River Oaks Phase-II');
  assert.equal(VENTURES[0].kind, 'real');
  assert.equal(VENTURES[1].kind, 'fictional');
  assert.equal(DEMO_CAMPAIGN.offerId, SAMPLE_OFFER.id);
  assert.deepEqual([...DEMO_CAMPAIGN.ventureIds], VENTURES.map(v => v.id));
  assert.equal(campaignsIn(newState().catalog).find(c=>c.ventureId==='grove')?.legacyOfferId, SAMPLE_OFFER.id);
  assert.equal(campaignsIn(newState().catalog).find(c=>c.ventureId==='meadows')?.legacyOfferId, SAMPLE_OFFER.id);
  assert.equal(campaignsIn(newState().catalog).find(c=>String(c.ventureId)==='unknown'), undefined);
});
test('RO-012 calculates the exact reference price and excludes premium from the discount', () => {
  assert.deepEqual(priceFor(plotsFor('grove')[11]), {base:130000000, premium:10000000, discount:2600000, total:137400000, booking:5000000, balance:132400000});
  assert.equal(money(137400000), '₹13,74,000');
});
test('all plot dimensions agree with their square-yard areas', () => {
  for (const v of VENTURES) for (const p of plotsFor(v.id)) {
    const [width, length] = p.dimensions.split(' × ').map(Number);
    assert.equal(width * length / 9, p.area);
    const price = priceFor(p);
    assert.equal(price.total - price.booking, price.balance);
    assert.equal(price.discount * 50, price.base);
    assert.ok(Object.values(price).every(Number.isSafeInteger));
  }
});
test('bank success atomically creates matching references and reserves inventory', () => {
  const s = newState();
  const result = confirmBooking(s, request(s,{at:'2026-11-22T11:00:00.000Z'}), '2026-11-22T11:00:00.000Z');
  assert.equal(result.purchase!.id, 'RT-D01-0001');
  assert.equal(result.purchase!.paymentId, 'PAY-DEMO-0001');
  assert.equal(result.purchase!.receiptId, 'RCT-DEMO-0001');
  assert.equal(result.purchase!.bank, 'Demo Bank A');
  assert.equal(result.purchase!.loanRequest?.id, 'LOAN-DEMO-0001');
  assert.equal(result.purchase!.loanRequest?.bookingId, result.purchase!.id);
  assert.equal(result.purchase!.loanRequest?.plotId, 'RO-012');
  assert.equal(result.purchase!.loanRequest?.status, 'Pending');
  assert.deepEqual(result.purchase!.loanRequest?.customer, result.purchase!.customer);
  assert.equal(countsFor('grove', result.state).Available, 99);
  assert.equal(countsFor('grove', result.state).Booked, 6);
  assert.equal(countsFor('grove', result.state).Registered, 36, 'booking payment never implies a completed sale');
  assert.equal(s.purchases.length, 0, 'source state remains immutable');
});
test('failure creates no purchase, payment, receipt, or loan and resets the next result', () => {
  const s = newState(); s.nextPayment = 'failure';
  const result = confirmBooking(s, request(s));
  assert.equal(result.paymentFailed, true);
  assert.equal(result.state.purchases.length, 0);
  assert.equal(result.state.sequence, 0);
  assert.equal(result.state.nextPayment, 'success');
  assert.equal(statusFor(plotsFor('grove')[11], result.state), 'Available');
  assert.equal(confirmBooking(result.state, request(result.state)).purchase!.id, 'RT-D01-0001');
});
test('repeated confirmation cannot book the same plot twice', () => {
  const s = newState(); const r = request(s);
  const first = confirmBooking(s, r);
  const duplicate = confirmBooking(first.state, r);
  assert.equal(duplicate.purchase?.id, first.purchase?.id);
  assert.strictEqual(duplicate.state, first.state);
  assert.equal(duplicate.state.purchases.length, 1);
  assert.equal(duplicate.state.sequence, 1);
});
test('Held, Booked, Sold and mortgage-restricted plots all reject booking', () => {
  const s = newState();
  for (const plotId of ['RO-001', 'RO-008', 'RO-142', 'B-05', 'B-10']) assert.match(confirmBooking(s, request(s, {plotId,ventureId:plotId.startsWith('B')?'meadows':'grove'})).error ?? '', /no longer available/);
});
test('mortgage restrictions and sold inventory have distinct labels and filters', () => {
  const state = newState();
  const plots = plotsFor('grove');
  assert.equal(plotStatusLabel(plots[73], state), 'Mortgage · Restricted');
  assert.equal(plots.filter(p => matchesFilters(p, {...EMPTY_FILTERS, status:'Sold'}, state)).length, 41);
  assert.equal(plots.filter(p => matchesFilters(p, {...EMPTY_FILTERS, status:'Restricted'}, state)).length, 19);
  const availableEast200 = plots.filter(p => matchesFilters(p, {...EMPTY_FILTERS, status:'Available', area:'200', facing:'East', price:'under'}, state));
  assert.deepEqual(availableEast200.map(p => p.id), ['RO-020', 'RO-087']);
});
test('success saves an ordered timeline with stable IDs and commit timestamps', () => {
  const state = newState();
  const timestamp = '2026-11-22T11:00:00.000Z';
  const bank = confirmBooking(state, request(state,{at:timestamp}), timestamp).purchase!;
  assert.deepEqual(bank.events.map(e => e.kind), ['booking-confirmed', 'payment-recorded', 'receipt-created', 'bank-requested']);
  assert.equal(new Set(bank.events.map(e => e.id)).size, 4);
  assert.ok(bank.events.every(e => e.occurredAt === timestamp));
  const self = confirmBooking(state, request(state, {funding:'self',at:timestamp}), timestamp).purchase!;
  assert.equal(self.events.at(-1)?.kind, 'self-funded');
});
test('saved activity cannot silently become a different milestone on refresh', () => {
  const state = newState();
  const saved = confirmBooking(state, request(state)).state;
  saved.purchases[0].events[3].kind = 'self-funded';
  assert.throws(() => readState(JSON.stringify(saved)), /could not be read/);
});
test('prepared profiles share inventory and own their respective purchases', () => {
  let s = newState(); s = confirmBooking(s, request(s)).state;
  assert.ok(confirmBooking(s, request(s, {profileId:'meera'})).error);
  const meera = PROFILES[1]; s={...s,profileId:meera.id};
  s = confirmBooking(s, request(s, {plotId:'RO-011', profileId:meera.id, customer:{name:meera.name, email:meera.email, mobile:meera.mobile}, funding:'self'})).state;
  assert.equal(s.purchases.length, 2);
  assert.equal(s.purchases.filter(p => p.profileId === 'aarav').length, 1);
  assert.equal(s.purchases.filter(p => p.profileId === 'meera').length, 1);
  assert.equal(s.purchases[1].id, 'RT-D01-0002');
  assert.equal(s.purchases[1].bank, null);
  assert.equal(s.purchases[1].loanRequest, null);
});

test('prepared bank assistance reuses form details without creating a saved loan', () => {
  const state = newState(); const draft = request(state);
  const loan = prepareBankAssistance({...draft, plot:plotsFor('grove')[11]});
  assert.equal(loan?.profileId, draft.profileId);
  assert.equal(loan?.plotId, draft.plotId);
  assert.equal(loan?.status, 'Pending');
  assert.deepEqual(loan?.customer, draft.customer);
  draft.customer.name = 'Edited afterwards';
  assert.equal(loan?.customer.name, 'Aarav Demo');
  assert.equal(state.purchases.length, 0);
  assert.equal(prepareBankAssistance({...draft, funding:'self', plot:plotsFor('grove')[11]}), null);
});

test('a captured purchase is rejected after customer context changes', () => {
  const state = newState(); const submitted = request(state);
  state.profileId = 'meera';
  const saved = confirmBooking(state, submitted);
  assert.equal(saved.purchase, undefined); assert.ok(saved.error);
  assert.equal(saved.state.profileId, 'meera');
});

test('saved pending loan identity and contact cannot diverge from its booking', () => {
  const state = newState(); const purchase = confirmBooking(state, request(state)).state;
  purchase.purchases[0].loanRequest!.customer.email = 'wrong@example.test';
  assert.throws(() => readState(JSON.stringify(purchase)), /could not be read/);
});
test('accepted customer and price snapshots survive later profile changes', () => {
  const s = newState(); const result = confirmBooking(s, request(s));
  result.state.profiles[0].name = 'Updated Demo';
  assert.equal(result.purchase!.customer.name, 'Aarav Demo');
  assert.equal(result.purchase!.price.total, 103425130);
});
test('customer validation handles blank names, malformed emails and mobile numbers', () => {
  assert.deepEqual(validateCustomer(request(newState()).customer), {});
  assert.deepEqual(Object.keys(validateCustomer({name:' ',email:'aarav',mobile:'abc'})), ['name','email','mobile']);
  assert.ok(validateCustomer({name:'Aarav',email:'a@b.test',mobile:'12345'}).mobile);
});
test('invalid funding, bank and customer are rejected without consuming a payment result', () => {
  const s = newState(); s.nextPayment = 'failure';
  for (const change of [{requestId:''}, {requestId:'bad request id'}, {funding:'loan'}, {bank:'Real Bank'}, {profileId:'missing'}, {customer:{name:'',email:'x',mobile:'x'}}]) {
    const result = confirmBooking(s, request(s, change));
    assert.ok(result.error); assert.equal(result.state.nextPayment, 'failure'); assert.equal(result.state.sequence, 0);
  }
});
test('a reset invalidates any pending request', () => {
  const old = newState('before'); const reset = newState('after');
  assert.match(confirmBooking(reset, request(old)).error ?? '', /reset/);
  assert.equal(reset.purchases.length, 0);
  assert.equal(reset.profileId, 'aarav');
});
test('storage round-trip preserves purchase, receipt, profile and pending loan', () => {
  const s = newState(); const result = confirmBooking(s, request(s, {bank:'Demo Bank B'}));
  assert.deepEqual(readState(JSON.stringify(result.state)), result.state);
});
test('corrupt or incompatible storage is rejected', () => {
  for (const raw of ['{broken', '{}', JSON.stringify({...newState(),version:2}), JSON.stringify({...newState(),profiles:[{}]})]) assert.throws(() => readState(raw));
  const s = newState(); const booked = confirmBooking(s, request(s)).state;
  booked.purchases[0].price.total = 1;
  assert.throws(() => readState(JSON.stringify(booked)));
});
test('brand and project documentation use the shared specification', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
  for (const field of ['name','descriptor','tagline','credit','internalId','packageName','storageKey'] as const) assert.ok(readme.includes(BRAND[field]), field);
});
