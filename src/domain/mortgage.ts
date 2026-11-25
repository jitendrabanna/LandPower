import type { Plot } from './types.ts';

export const BANK_AVAILABILITY = ['Not released', 'Released'] as const;
export const hasMortgage = (plot: Plot): boolean => plot.restrictionReason === 'Mortgage' || plot.bankAvailability !== undefined;
export const bankAvailabilityFor = (plot: Plot): 'Not released' | 'Released' => plot.bankAvailability ?? 'Not released';
