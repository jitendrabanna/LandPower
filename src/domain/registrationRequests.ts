import { staffIdentity } from './staffAccess.ts';
import { hasStaffMode } from './staffAccess.ts';
import { registrationState, validateRegistrationLinks } from './registrationState.ts';
import type { RegistrationErrorCode, RegistrationIntent, RegistrationRequest, RegistrationResult, RegistrationOutcome } from './registrationState.ts';
import type { DemoState } from './types.ts';
import { registrationPurchaseAccess } from './registrationAccess.ts';
import { registrationCaseAccess } from './registrationReads.ts';
import { registrationFingerprint } from './registrationEvidence.ts';
import { validRequestId } from './attempts.ts';

export class RegistrationRequestIssue extends Error {
  code: RegistrationErrorCode;
  constructor(code: RegistrationErrorCode, message: string) { super(message); this.code = code; }
}
export function requireRequest(value: unknown, code: RegistrationErrorCode, message: string): asserts value { if (!value) throw new RegistrationRequestIssue(code, message); }
export function registrationIntent(r: RegistrationRequest): RegistrationIntent {
  return structuredClone({ requestId: r.requestId, generation: r.generation, actorId: r.actorId, bookingId: r.bookingId, caseId: r.caseId, expectedCaseRevision: r.expectedCaseRevision, command: r.command });
}
export function registrationRequestKey(r: RegistrationIntent) {
  return registrationFingerprint({ generation: r.generation, actorId: r.actorId, bookingId: r.bookingId, caseId: r.caseId, expectedCaseRevision: r.expectedCaseRevision, command: r.command });
}
/** Parent access is checked before replay, without rechecking today's readiness or transitions. */
export function authoriseRegistrationIntent(s: DemoState, r: RegistrationIntent) {
  requireRequest(r && validRequestId(r.requestId) && r.command && ['begin','note','appointment','registration','summary','handover','acknowledge'].includes(r.command.kind), 'validation', 'Invalid registration request. Reload this purchase.');
  requireRequest(Object.keys(r).every(k => ['requestId','generation','actorId','bookingId','caseId','expectedCaseRevision','command','contextEpoch'].includes(k)), 'validation', 'Unsupported request fields.');
  requireRequest(r.generation === s.generation, 'cancelled', 'The demo was reset. Start a fresh reviewed action.');
  const p = registrationPurchaseAccess(s, r.bookingId), staff = hasStaffMode(s,'documents');
  requireRequest(r.actorId === (staff ? staffIdentity(s).id : s.profileId) && (staff ? r.command.kind !== 'acknowledge' : r.command.kind === 'acknowledge'), 'permission', 'This request is unavailable to the active profile.');
  const d = registrationState(s); validateRegistrationLinks(d, p.id, p);
  const matches = d.cases.filter(c => c.bookingId === p.id);
  requireRequest(matches.length <= 1, 'data', 'Duplicate coordination cases need review.');
  if (matches[0]) registrationCaseAccess(s, d, { caseId: matches[0].id, bookingId: p.id });
  if (r.caseId !== null) requireRequest(matches[0]?.id === r.caseId, 'permission', 'This case does not belong to the selected purchase.');
  const child = (rows: { id: string; caseId: string; bookingId: string }[], id: string | undefined) => {
    if (id === undefined) return;
    const found = rows.filter(v => v.id === id);
    requireRequest(!!r.caseId && found.length === 1 && found[0].caseId === r.caseId && found[0].bookingId === p.id, 'permission', 'This child record does not belong to the selected case and purchase.');
  };
  const c = r.command;
  if (c.kind === 'appointment') child(d.appointments, c.input.appointmentId);
  if (c.kind === 'registration' && c.input.appointmentChoice) child(d.appointments, c.input.appointmentChoice.appointmentId);
  if (c.kind === 'summary') child(d.summaries.versions, c.input.versionId);
  if (c.kind === 'handover') { child(d.registrations, c.input.registrationId); child(d.summaries.versions, c.input.summaryId); }
  if (c.kind === 'acknowledge') { child(d.completions.handovers, c.input.handoverId); child(d.summaries.versions, c.input.summaryId); }
  return { p, staff, data: d, matches };
}
export function registrationTerminal(s: DemoState, r: RegistrationIntent): RegistrationResult<RegistrationOutcome> | null {
  const { data, staff, matches } = authoriseRegistrationIntent(s, r), rows = data.operations.filter(o => o.requestId === r.requestId);
  requireRequest(rows.length <= 1, 'data', 'Duplicate saved request outcomes need review.');
  const o = rows[0]; if (!o) return null;
  requireRequest(o.fingerprint === registrationRequestKey(r) && o.actorId === r.actorId && o.generation === r.generation, 'conflict', 'This request identity was used with different actor, action or details.');
  if (!o.status) {
    requireRequest(o.outcome && o.outcome.bookingId === r.bookingId && o.outcome.caseId === matches[0]?.id, 'data', 'Historical request relationships need review.');
    return { ok: true, value: structuredClone(o.outcome) };
  }
  requireRequest(o.intent && registrationRequestKey(o.intent) === o.fingerprint && o.intent.requestId === o.requestId && o.actorRole === (staff ? 'documents' : 'customer') && Number.isFinite(Date.parse(o.at)), 'data', 'Saved terminal request identity needs review.');
  requireRequest(['Succeeded','Failed'].includes(o.status) && o.result && (o.status === 'Succeeded' ? o.result.ok : !o.result.ok && o.result.code === 'simulated'), 'data', 'Saved terminal outcome is inconsistent.');
  if (o.result.ok) requireRequest(o.result.value.bookingId === r.bookingId && o.result.value.caseId === matches[0]?.id, 'data', 'Saved success has no matching coordination case.');
  // A failed first action intentionally has no resulting case, appointment or registration.
  return structuredClone(o.result);
}
export function rememberRegistration(s: DemoState, r: RegistrationRequest): DemoState {
  requireRequest(r.contextEpoch === s.workspace.context.epoch, 'cancelled', 'The profile changed. Reload latest.');
  const { data } = authoriseRegistrationIntent(s, r), result = registrationTerminal(s, r);
  if (result) return s;
  const handles = data.recovery ?? [], existing = handles.find(h => h.requestId === r.requestId);
  if (existing) { requireRequest(registrationRequestKey(existing) === registrationRequestKey(r), 'conflict', 'The recovery request contents changed.'); return s; }
  requireRequest(!handles.some(h => h.actorId === r.actorId && h.bookingId === r.bookingId), 'conflict', 'Check the earlier unresolved action for this purchase before starting another.');
  return { ...s, revision: s.revision + 1, registration: { ...data, recovery: [...handles, registrationIntent(r)] } };
}
/** A resolved result, or a request whose new invocation definitively failed validation, can be released.
 * Unknown requests require an explicit cancellation after the UI invocation has been aborted. */
export function clearRegistrationRecovery(s: DemoState, r: RegistrationRequest, cancelUncommitted = false): DemoState {
  requireRequest(r.contextEpoch === s.workspace.context.epoch, 'cancelled', 'The profile changed.');
  const { data } = authoriseRegistrationIntent(s, r), saved = (data.recovery ?? []).find(h => h.requestId === r.requestId);
  if (!saved) return s;
  requireRequest(registrationRequestKey(saved) === registrationRequestKey(r), 'conflict', 'Recovery contents do not match.');
  requireRequest(registrationTerminal(s, r) || cancelUncommitted, 'uncertain', 'Check or resume this unresolved request before another action.');
  return { ...s, revision: s.revision + 1, registration: { ...data, recovery: data.recovery.filter(h => h.requestId !== r.requestId) } };
}
