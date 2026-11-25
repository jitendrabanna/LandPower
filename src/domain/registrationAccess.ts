import { hasStaffMode } from './staffAccess.ts';
import { confirmedDocumentBooking } from './documents.ts';
import type { DemoState } from './types.ts';

export class RegistrationAccessIssue extends Error {
  code: 'permission' | 'data' | 'validation';
  constructor(code: RegistrationAccessIssue['code'], message: string) { super(message); this.code = code; }
}
export function requireRegistrationAccess(condition: unknown, code: RegistrationAccessIssue['code'], message: string): asserts condition {
  if (!condition) throw new RegistrationAccessIssue(code, message);
}
/** D09 grants only Documentation or the actual owner this narrow purchase access. */
export function registrationPurchaseAccess(s: DemoState, bookingId: string) {
  const matches = s.purchases.filter(p => p.id === bookingId), mode = s.workspace.context.mode;
  requireRegistrationAccess(matches.length && (hasStaffMode(s,'documents') || mode === 'customer' && matches.every(p => p.profileId === s.profileId)), 'permission', 'This purchase is unavailable to the active profile.');
  try { return confirmedDocumentBooking(s, bookingId); }
  catch { throw new RegistrationAccessIssue('data', 'Confirmed purchase relationships or original payment evidence need review.'); }
}
