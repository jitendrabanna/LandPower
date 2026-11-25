import type { Plot, Price, SampleOffer } from './types.ts';
import { areaUnits, AREA_SCALE } from './measurements.ts';

export const BOOKING_AMOUNT_PAISE = 50_000_00;
export const offerPercent = (offer: SampleOffer): string => `${offer.discountBasisPoints / 100}%`;
export const offerDescription = (offer: SampleOffer): string => `${offerPercent(offer)} of base only`;

function exactAmount(value: bigint): number {
  if (value < 0n || value > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Money must be non-negative safe integer paise.');
  return Number(value);
}

export function priceFor(plot: Plot, offer: SampleOffer): Price {
  if (!Number.isFinite(plot.area) || plot.area <= 0 || !Number.isSafeInteger(plot.rate) || plot.rate < 0 || !Number.isSafeInteger(plot.premium) || plot.premium < 0) {
    throw new RangeError('Use positive areas to six decimal places and non-negative integer paise.');
  }
  if (!Number.isSafeInteger(offer.discountBasisPoints) || offer.discountBasisPoints < 0 || offer.discountBasisPoints > 10_000 || offer.appliesTo !== 'base') throw new RangeError('Invalid base-only sample offer.');
  // BigInt intermediates keep multiplication and rounding exact, even near safe limits.
  const base = (areaUnits(plot.area) * BigInt(plot.rate) + AREA_SCALE/2n) / AREA_SCALE;
  // Round half-up to the nearest paise, once, on the base-only discount.
  const discount = (base * BigInt(offer.discountBasisPoints) + 5_000n) / 10_000n;
  const total = base + BigInt(plot.premium) - discount;
  const booking = total < BigInt(BOOKING_AMOUNT_PAISE) ? total : BigInt(BOOKING_AMOUNT_PAISE);
  return { base: exactAmount(base), premium: plot.premium, discount: exactAmount(discount), total: exactAmount(total), booking: exactAmount(booking), balance: exactAmount(total - booking) };
}
