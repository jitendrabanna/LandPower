import type { Facing, Plot, Profile, Venture } from '../domain/types.ts';
import { riverOaksPlots, RIVER_SOLD, RIVER_MORTGAGED } from './riverOaksPlan.ts';
import { RIVER_OAKS_RATE_PAISE } from './riverOaksRate.ts';

export const PROFILES: Profile[] = [
  { id: 'aarav', name: 'Aarav Demo', email: 'aarav@example.test', mobile: '+91 00000 00001' },
  { id: 'meera', name: 'Meera Demo', email: 'meera@example.test', mobile: '+91 00000 00002' },
];
export const VENTURES: Venture[] = [
  { id: 'grove', name: 'River Oaks Phase-II', lifecycleStatus: 'ongoing', portfolioLocation: 'Ragolu, Srikakulam', location: 'Client-supplied plan', region: 'Simulated prices & bookings', kind: 'real', layoutImage: '/assets/river-oaks-phase-ii.png', prefix: 'RO', rate: RIVER_OAKS_RATE_PAISE, held: [], booked: [], sold: RIVER_SOLD, restricted: RIVER_MORTGAGED },
  { id: 'meadows', name: 'Radiant Meadows', location: 'Bheemunipatnam', region: 'Visakhapatnam area', kind: 'fictional', prefix: 'B', rate: 16_500_00, held: [5, 17], booked: [10, 18], sold: [3], restricted: [7] },
];
export const BANKS = ['Demo Bank A', 'Demo Bank B'] as const;

export function plotsFor(ventureId: string): Plot[] {
  const v = VENTURES.find(v => v.id === ventureId);
  if (!v) return [];
  if (v.id === 'grove') return riverOaksPlots(v.rate);
  const facings: Facing[] = ['East', 'North', 'West', 'West', 'South'];
  const dimensions: Record<number, string> = { 150: '30 × 45', 200: '40 × 45', 240: '40 × 54', 300: '45 × 60' };
  return Array.from({ length: 20 }, (_, i): Plot => {
    const n = i + 1;
    const area = [2, 6, 16].includes(n) ? 150 : [5, 13, 19].includes(n) ? 240 : n === 20 ? 300 : 200;
    return {
      id: `${v.prefix}-${String(n).padStart(2, '0')}`, ventureId: v.id, area,
      dimensions: dimensions[area], facing: n === 12 ? 'East' : facings[(n - 1) % 5],
      road: n > 15 ? 30 : 40, rate: v.rate, premium: [12, 20].includes(n) ? 1_00_000_00 : 0,
      initialStatus: v.held.includes(n) ? 'Held' : v.booked.includes(n) ? 'Booked' : v.sold.includes(n) ? 'Sold' : v.restricted.includes(n) ? 'Restricted' : 'Available',
      ...(v.restricted.includes(n) ? { restrictionReason: 'Mortgage' as const, bankAvailability:'Not released' as const } : {}),
    };
  });
}
