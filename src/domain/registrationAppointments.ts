import { staffIdentity } from './staffAccess.ts';
import { hasStaffMode } from './staffAccess.ts';
import { validRequestId } from './attempts.ts';
import { confirmedDocumentBooking } from './documents.ts';
import { istTimestamp, visitTime } from './salesTime.ts';
import { demoPlainText } from '../utils/demoPlainText.ts';
import type { DemoState } from './types.ts';

export type RegistrationAppointmentStatus = 'Planned' | 'Completed' | 'Cancelled';
export type RegistrationAppointmentAction = 'schedule' | 'reschedule' | 'complete' | 'cancel';
export interface RegistrationSlot {
  scheduledAt: string;
  timezone: 'Asia/Kolkata';
  venue: string;
  instructions: string;
}
export interface RegistrationAppointmentChange {
  requestId: string;
  action: RegistrationAppointmentAction;
  actorId: string;
  changedAt: string;
  before: { status: RegistrationAppointmentStatus; slot: RegistrationSlot } | null;
  after: { status: RegistrationAppointmentStatus; slot: RegistrationSlot };
  reason: string;
}
export interface RegistrationAppointment {
  id: string;
  caseId: string;
  bookingId: string;
  revision: number;
  status: RegistrationAppointmentStatus;
  slot: RegistrationSlot;
  history: RegistrationAppointmentChange[];
}
export interface RegistrationAppointmentNote {
  appointmentId: string;
  requestId: string;
  actorId: string;
  at: string;
  text: string;
}
/** Internal scope must come from the latest verified coordination case, never form fields. */
export interface RegistrationAppointmentScope { caseId: string; bookingId: string; registrationRecorded: boolean }
export interface RegistrationAppointmentContext { requestId: string; generation: string; contextEpoch: number; actorId: string }
export interface RegistrationAppointmentRequest extends RegistrationAppointmentContext {
  action: RegistrationAppointmentAction;
  appointmentId?: string;
  expectedRevision?: number;
  fields: Record<string, unknown>;
}
export interface RegistrationAppointmentProposal {
  appointments: RegistrationAppointment[];
  privateNote: RegistrationAppointmentNote | null;
}
export class RegistrationAppointmentIssue extends Error {
  code: 'validation' | 'permission' | 'stale' | 'data' | 'transition' | 'cancelled';
  constructor(code: RegistrationAppointmentIssue['code'], message: string) { super(message); this.code = code; }
}
function requireAppointment(value: unknown, code: RegistrationAppointmentIssue['code'], message: string): asserts value {
  if (!value) throw new RegistrationAppointmentIssue(code, message);
}
function plain(value: unknown, max: number, required = false): string {
  requireAppointment(demoPlainText(value, max, required), 'validation', `Enter ${required ? 'nonblank ' : ''}plain text up to ${max} characters. HTML is unavailable.`);
  return value.trim();
}
function fieldsOnly(fields: Record<string, unknown>, allowed: string[]): void {
  requireAppointment(fields && typeof fields === 'object' && !Array.isArray(fields) && Object.keys(fields).every(k => allowed.includes(k)), 'validation', 'This appointment contains fields that cannot be edited.');
}
function validInstant(value: string): boolean {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}
function assertInvocation(s: DemoState, scope: RegistrationAppointmentScope, request: RegistrationAppointmentContext, at: string): void {
  requireAppointment(request.generation === s.generation && request.contextEpoch === s.workspace.context.epoch, 'cancelled', 'The profile or demo changed. Reload this purchase.');
  requireAppointment(hasStaffMode(s,'documents') && request.actorId === staffIdentity(s).id, 'permission', 'Documentation Team mode is required for appointment changes.');
  requireAppointment(validRequestId(request.requestId) && validInstant(at) && typeof scope.caseId === 'string' && !!scope.caseId && typeof scope.registrationRecorded === 'boolean', 'validation', 'Invalid appointment operation context.');
  const booking = confirmedDocumentBooking(s, scope.bookingId);
  requireAppointment(at >= booking.createdAt, 'validation', 'The appointment action time cannot precede the confirmed booking. Check the system clock.');
}
/** Internal validation; callers must authorise the case before returning a public projection. */
export function scopedAppointments(records: readonly RegistrationAppointment[], scope: RegistrationAppointmentScope): RegistrationAppointment[] {
  requireAppointment(new Set(records.map(a => a.id)).size === records.length, 'data', 'Duplicate appointment identities need review.');
  const related = records.filter(a => a.bookingId === scope.bookingId || a.caseId === scope.caseId);
  requireAppointment(related.every(a => a.caseId === scope.caseId && a.bookingId === scope.bookingId), 'data', 'Appointment case and purchase links do not match.');
  requireAppointment(related.filter(a => a.status === 'Planned').length <= 1, 'data', 'Multiple Planned appointments need review.');
  for (const a of related) {
    requireAppointment(Number.isSafeInteger(a.revision) && a.revision > 0 && a.history.length === a.revision && ['Planned', 'Completed', 'Cancelled'].includes(a.status), 'data', 'Appointment revision or history needs review.');
    requireAppointment(validInstant(a.slot.scheduledAt) && a.slot.timezone === 'Asia/Kolkata', 'data', 'The saved appointment time is invalid.');
    const last = a.history.at(-1)!;
    requireAppointment(last.after.status === a.status && JSON.stringify(last.after.slot) === JSON.stringify(a.slot), 'data', 'Current appointment does not match its saved history.');
  }
  return related;
}
function futureSlot(fields: Record<string, unknown>, at: string): RegistrationSlot {
  const scheduledAt = typeof fields.dateTime === 'string' ? istTimestamp(fields.dateTime) : null;
  requireAppointment(scheduledAt && Date.parse(scheduledAt) > Date.parse(at), 'validation', 'Choose a future appointment date and time in IST / Asia/Kolkata.');
  return { scheduledAt, timezone: 'Asia/Kolkata', venue: plain(fields.venue, 120, true), instructions: plain(fields.instructions ?? '', 500) };
}

/** Pure proposal for the final synchronous D09 mutation; it does not persist or consume a scenario. */
export function proposeRegistrationAppointment(s: DemoState, records: readonly RegistrationAppointment[], scope: RegistrationAppointmentScope, request: RegistrationAppointmentRequest, at = new Date().toISOString()): RegistrationAppointmentProposal {
  assertInvocation(s, scope, request, at);
  const related = scopedAppointments(records, scope);
  requireAppointment(!related.some(a => a.history.some(h => h.requestId === request.requestId)), 'stale', 'Resolve the original operation outcome before applying this request again.');
  const action = request.action;
  requireAppointment(['schedule', 'reschedule', 'cancel', 'complete'].includes(action), 'validation', 'Choose a supported appointment action.');
  fieldsOnly(request.fields, action === 'schedule' ? ['dateTime', 'venue', 'instructions', 'privateNote'] : action === 'reschedule' ? ['dateTime', 'venue', 'instructions', 'privateNote', 'reason'] : action === 'cancel' ? ['reason', 'privateNote'] : ['occurred', 'privateNote']);
  if (action === 'schedule' || action === 'reschedule') requireAppointment(!scope.registrationRecorded, 'transition', 'New or rescheduled appointments are unavailable after registration is recorded.');
  let current: RegistrationAppointment | undefined;
  if (action === 'schedule') {
    requireAppointment(!request.appointmentId && request.expectedRevision === undefined, 'validation', 'A new appointment cannot reopen an existing record.');
    requireAppointment(!related.some(a => a.status === 'Planned'), 'transition', 'A Planned appointment already exists, even if its time has passed. Reschedule, cancel or complete that appointment first.');
  } else {
    current = related.find(a => a.id === request.appointmentId);
    requireAppointment(current, 'permission', 'This appointment does not belong to the selected case and purchase.');
    requireAppointment(request.expectedRevision === current.revision, 'stale', 'The appointment changed. Reload latest and review its current slot.');
    requireAppointment(current.status === 'Planned', 'transition', 'Completed and Cancelled appointments cannot be changed or reopened.');
    requireAppointment(at >= current.history.at(-1)!.changedAt, 'validation', 'The appointment action time cannot precede its previous change. Check the system clock and reload latest.');
  }
  const slot = action === 'schedule' || action === 'reschedule' ? futureSlot(request.fields, at) : structuredClone(current!.slot);
  const reason = action === 'cancel' || action === 'reschedule' ? plain(request.fields.reason, 240, true) : '';
  if (action === 'complete') {
    requireAppointment(request.fields.occurred === true, 'validation', 'Explicitly confirm that the demo appointment occurred.');
    requireAppointment(Date.parse(slot.scheduledAt) <= Date.parse(at), 'transition', 'The scheduled appointment time has not arrived.');
  }
  const status = action === 'cancel' ? 'Cancelled' : action === 'complete' ? 'Completed' : 'Planned';
  const appointmentId = current?.id ?? 'REG-APPT-' + request.requestId;
  const change: RegistrationAppointmentChange = {
    requestId: request.requestId, action, actorId: staffIdentity(s).id, changedAt: at,
    before: current ? { status: current.status, slot: structuredClone(current.slot) } : null,
    after: { status, slot: structuredClone(slot) }, reason,
  };
  const next: RegistrationAppointment = {
    id: appointmentId, caseId: scope.caseId, bookingId: scope.bookingId,
    revision: (current?.revision ?? 0) + 1, status, slot,
    history: [...structuredClone(current?.history ?? []), change],
  };
  const note = plain(request.fields.privateNote ?? '', 1000);
  return {
    appointments: current ? records.map(a => a.id === current.id ? next : structuredClone(a)) : [...structuredClone(records), next],
    privateNote: note ? { appointmentId, requestId: request.requestId, actorId: staffIdentity(s).id, at, text: note } : null,
  };
}

export type RegistrationAppointmentChoice =
  | { kind: 'complete'; appointmentId: string; expectedRevision: number; occurred: boolean }
  | { kind: 'cancel'; appointmentId: string; expectedRevision: number; reason: string };

/** Called inside the future registration commit, before either registration or this proposal is saved. */
export function proposeAppointmentForRegistration(s: DemoState, records: readonly RegistrationAppointment[], scope: RegistrationAppointmentScope, context: RegistrationAppointmentContext, choice: RegistrationAppointmentChoice | null, at = new Date().toISOString()): RegistrationAppointmentProposal {
  assertInvocation(s, scope, context, at);
  const planned = scopedAppointments(records, scope).find(a => a.status === 'Planned');
  if (!planned) {
    requireAppointment(choice === null, 'stale', 'There is no Planned appointment. Reload the registration confirmation.');
    return { appointments: [...records], privateNote: null };
  }
  requireAppointment(choice && ['complete', 'cancel'].includes(choice.kind), 'validation', 'Choose explicitly whether to complete or cancel the Planned appointment.');
  requireAppointment(choice.appointmentId === planned.id, 'stale', 'The Planned appointment changed. Reload the registration confirmation.');
  return proposeRegistrationAppointment(s, records, scope, {
    ...context, action: choice.kind, appointmentId: choice.appointmentId, expectedRevision: choice.expectedRevision,
    fields: choice.kind === 'complete' ? { occurred: choice.occurred } : { reason: choice.reason },
  }, at);
}

/** Public projection only; the calling D09 read service must first verify purchase ownership. */
export function publicRegistrationAppointment(a: RegistrationAppointment, at = new Date().toISOString()) {
  const slot = (s: RegistrationSlot) => ({ scheduledAt: s.scheduledAt, timezone: s.timezone, venue: s.venue, instructions: s.instructions, displayTime: visitTime(s.scheduledAt) });
  return {
    id: a.id, status: a.status, ...slot(a.slot),
    timePassed: a.status === 'Planned' && Date.parse(a.slot.scheduledAt) <= Date.parse(at),
    history: a.history.map(h => ({ action: h.action, changedAt: h.changedAt, actor: h.actorId + ' · Historical name/role not recorded', reason: h.reason, before: h.before ? { status: h.before.status, ...slot(h.before.slot) } : null, after: { status: h.after.status, ...slot(h.after.slot) } })),
  };
}
