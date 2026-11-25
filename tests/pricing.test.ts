import test from 'node:test';
import assert from 'node:assert/strict';
import { plotsFor } from '../src/data/sampleData.ts';
import { priceFor as calculatePrice, BOOKING_AMOUNT_PAISE } from '../src/domain/pricing.ts';
import { SAMPLE_OFFER } from '../src/data/campaign.ts';
import type { Plot } from '../src/domain/types.ts';
const priceFor = (plot: Plot) => calculatePrice(plot, SAMPLE_OFFER);
import { money } from '../src/utils/format.ts';

const plot = plotsFor('grove')[11];

test('booking is capped at accepted sale price, with no negative balance', () => {
  const belowCap = priceFor({...plot, area:1, rate:10_000_00, premium:0});
  assert.equal(belowCap.total, 9_800_00);
  assert.equal(belowCap.booking, belowCap.total);
  assert.equal(belowCap.balance, 0);
  const aboveCap = priceFor(plot);
  assert.equal(aboveCap.booking, BOOKING_AMOUNT_PAISE);
  assert.equal(aboveCap.total, aboveCap.booking + aboveCap.balance);
  const zero = priceFor({...plot, rate:0, premium:0});
  assert.equal(zero.booking, 0);
  assert.equal(zero.balance, 0);
});

test('base-only discount rounds half-up to a paise without discounting the premium', () => {
  const belowHalf = priceFor({...plot, area:1, rate:24, premium:1999});
  const atHalf = priceFor({...plot, area:1, rate:25, premium:1999});
  assert.equal(belowHalf.discount, 0);
  assert.equal(atHalf.discount, 1);
  assert.equal(atHalf.total, 2023);
  assert.equal(atHalf.premium, 1999);
});

test('integer-paise formatting preserves fractional rupees and Indian grouping', () => {
  assert.equal(money(1), '₹0.01');
  assert.equal(money(100), '₹1');
  assert.equal(money(123456789), '₹12,34,567.89');
  assert.equal(money(Number.MAX_SAFE_INTEGER), '₹9,00,71,99,25,47,409.91');
  assert.throws(() => money(1.5), /integer paise/);
});

test('invalid monetary inputs and overflow fail instead of losing precision', () => {
  for (const change of [{rate:-1}, {rate:.5}, {premium:-1}, {premium:.5}, {area:0}, {area:.1234567}, {rate:Infinity}, {rate:Number.MAX_SAFE_INTEGER, area:2}]) {
    assert.throws(() => priceFor({...plot, ...change}), RangeError);
  }
});

test('large safe amounts use exact intermediates for the discount', () => {
  const price = priceFor({...plot, area:1, rate:Number.MAX_SAFE_INTEGER, premium:0});
  assert.equal(price.discount, 180143985094820);
  assert.equal(price.total, 8827055269646171);
  assert.equal(price.booking, 5000000);
});
