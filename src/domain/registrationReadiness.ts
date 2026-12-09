import { hasStaffMode } from './staffAccess.ts';
import { collectionProjection } from './collections.ts';
import { confirmedDocumentBooking, documentCase, readiness } from './documents.ts';
import type { DemoState, Purchase } from './types.ts';
import { registrationState, validateRegistrationLinks } from './registrationState.ts';
import { completionSummaryScope } from './handoverCompletion.ts';

export type ReadinessConditionState = 'met' | 'pending' | 'unavailable';
export interface RegistrationCondition {
  state: ReadinessConditionState;
  reason: string;
}
export interface RegistrationReadiness {
  bookingId: string;
  label: 'Ready for demo registration' | 'Pending items' | 'Data unavailable - needs review';
  coordinationIssue: string | null;
  conditions: {
    booking: RegistrationCondition;
    documents: RegistrationCondition & { accepted: number | null; required: number | null };
    financial: RegistrationCondition & {
      total: number | null;
      collected: number | null;
      outstanding: number | null;
      schedule: 'Configured' | 'Payment schedule not configured' | 'No instalments required' | null;
    };
  };
}
export class RegistrationReadinessDenied extends Error {}

/** This narrow projection does not grant Documentation access to collection records. */
function assertReadAccess(s: DemoState, bookingId: string): void {
  const matches = s.purchases.filter(p => p.id === bookingId);
  const mode = s.workspace.context.mode;
  if (!matches.length || (!hasStaffMode(s,'documents') && (mode !== 'customer' || matches.some(p => p.profileId !== s.profileId)))) {
    throw new RegistrationReadinessDenied('This purchase is not available to the active profile.');
  }
}

/** Fixed D09 policy; no case creation, persisted flag or new price/balance calculator. */
export function registrationReadiness(s: DemoState, bookingId: string, at = new Date().toISOString()): RegistrationReadiness {
  assertReadAccess(s, bookingId);
  if(s.serverView?.registrationReady?.[bookingId])return structuredClone(s.serverView.registrationReady[bookingId]);
  const conditions: RegistrationReadiness['conditions'] = {
    booking: { state: 'unavailable', reason: 'Confirmed booking ownership, property or original payment evidence needs review.' },
    documents: { state: 'unavailable', reason: 'Document readiness cannot be established until the purchase evidence is verified.', accepted: null, required: null },
    financial: { state: 'unavailable', reason: 'The verified whole-sale balance is unavailable. Payment records need review.', total: null, collected: null, outstanding: null, schedule: null },
  };
  let purchase: Purchase;
  try {
    purchase = confirmedDocumentBooking(s, bookingId);
    conditions.booking = { state: 'met', reason: 'Confirmed booking ownership, property and original successful booking payment are verified.' };
  } catch {
    return { bookingId, label: 'Data unavailable - needs review', coordinationIssue: null, conditions };
  }

  try {
    const cases = s.documents.cases.filter(c => c.bookingId === purchase.id);
    if (cases.length !== 1) throw new Error('A unique document case is required.');
    const c = documentCase(s, cases[0].id);
    const result = readiness(s, c);
    if (result.label === 'Checklist not assigned') {
      conditions.documents = { state: 'pending', reason: 'Checklist not assigned.', accepted: null, required: null };
    } else {
      const met = result.label === 'Ready for demo';
      conditions.documents = {
        state: met ? 'met' : 'pending',
        reason: met ? 'Every current Required sample is Accepted for demo.' : 'Required samples are missing, awaiting review or need correction.',
        accepted: result.accepted, required: result.required,
      };
    }
  } catch {
    conditions.documents.reason = 'The assigned checklist or current submission/review evidence is unavailable or inconsistent. Documents needs review.';
  }

  try {
    const result = collectionProjection(s, purchase.id, at);
    const financial = result.financial;
    if (result.issue || !financial || !Number.isSafeInteger(financial.outstanding) || financial.outstanding < 0) {
      throw new Error('The financial projection is unavailable.');
    }
    const met = financial.outstanding === 0;
    const schedule = purchase.price.balance === 0 ? 'No instalments required' :
      purchase.schedule?.selection.kind === 'selected' ? 'Configured' : 'Payment schedule not configured';
    conditions.financial = {
      state: met ? 'met' : 'pending',
      reason: met ? 'The verified outstanding balance for the entire accepted sale is zero.' :
        schedule === 'Payment schedule not configured' ? 'Payment schedule not configured. A verified sale balance remains outstanding.' :
          'A verified sale balance remains outstanding, including any future instalments.',
      total: financial.total, collected: financial.amountPaid, outstanding: financial.outstanding, schedule,
    };
  } catch {
    // Unknown evidence stays null; it is never interpreted as zero or repaired here.
  }

  let coordinationIssue: string | null = null;
  try {
    const data = registrationState(s);
    validateRegistrationLinks(data, bookingId, purchase);
    const c = data.cases.find(c => c.bookingId === bookingId);
    // Reuse frozen-evidence validation; historical completion is not repaired from live readiness.
    if (c && data.registrations.some(r => r.bookingId === bookingId)) completionSummaryScope(s, data.registrations, data.summaries, data.completions, { caseId: c.id, bookingId, revision: c.revision });
  }
  catch { coordinationIssue = 'Saved registration/handover relationships or legacy completion claims need review. Original evidence is retained; no completion has been inferred.'; }
  const states = Object.values(conditions).map(c => c.state);
  const label = coordinationIssue || states.includes('unavailable') ? 'Data unavailable - needs review' :
    states.includes('pending') ? 'Pending items' : 'Ready for demo registration';
  return { bookingId, label, coordinationIssue, conditions };
}
