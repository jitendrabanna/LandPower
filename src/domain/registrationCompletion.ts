import { staffIdentity, recordedStaffId } from './staffAccess.ts';
import { hasStaffMode } from './staffAccess.ts';
import { REGISTRATION_CONFIRMATION_SAMPLES } from '../data/registrationSamples.ts';
import { validRequestId } from './attempts.ts';
import { checklistIssues, confirmedDocumentBooking } from './documents.ts';
import { registrationEvidence, registrationFingerprint, REGISTRATION_POLICY } from './registrationEvidence.ts';
import { registrationReadiness } from './registrationReadiness.ts';
import { proposeAppointmentForRegistration } from './registrationAppointments.ts';
import type { RegistrationEvidence } from './registrationEvidence.ts';
import type { RegistrationAppointment, RegistrationAppointmentChange, RegistrationAppointmentChoice, RegistrationAppointmentContext, RegistrationAppointmentScope } from './registrationAppointments.ts';
import type { DemoState, ProfileId, VentureId } from './types.ts';

export interface RegistrationRecord {
  id: string; reference: string; format: 1; policy: typeof REGISTRATION_POLICY;
  generation: string; caseId: string; bookingId: string; customerId: ProfileId; ventureId: VentureId; plotId: string;
  recordedAt: string; actorId: string; requestId: string;
  evidence: RegistrationEvidence; evidenceFingerprint: string;
  confirmationSample: { id: string; version: number; label: string } | null;
  appointmentOutcome: { appointmentId: string; change: RegistrationAppointmentChange } | null;
  integrity: string;
}
export interface RegistrationRecordingScope extends RegistrationAppointmentScope { revision: number }
export interface RegistrationRecordingRequest extends RegistrationAppointmentContext {
  expectedCaseRevision: number;
  evidenceFingerprint: string;
  appointmentChoice: RegistrationAppointmentChoice | null;
  fields: { confirmed: boolean; confirmationSample?: { id: string; version: number } | null };
}
export class RegistrationRecordIssue extends Error {
  code: 'validation' | 'permission' | 'stale' | 'data' | 'transition' | 'cancelled';
  constructor(code: RegistrationRecordIssue['code'], message: string) { super(message); this.code = code; }
}
function requireRecord(condition: unknown, code: RegistrationRecordIssue['code'], message: string): asserts condition {
  if (!condition) throw new RegistrationRecordIssue(code, message);
}
const instant = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const paise = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;
const exactFields = (value: unknown, fields: string[]): boolean => !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(k => fields.includes(k));
function sampleSelection(value: RegistrationRecordingRequest['fields']['confirmationSample']) {
  if (value === undefined || value === null) return null;
  requireRecord(exactFields(value, ['id', 'version']), 'validation', 'Choose only a bundled fictional confirmation sample. Uploads and external paths are unavailable.');
  const sample = REGISTRATION_CONFIRMATION_SAMPLES.find(s => s.id === value.id && s.version === value.version);
  requireRecord(sample, 'validation', 'The selected fictional confirmation sample version is unavailable.');
  return { id: sample.id, version: sample.version, label: sample.label };
}

/** Verifies frozen content itself; no current catalogue, document pointer or live payment join. */
export function validateRegistrationRecord(record: RegistrationRecord): void {
  try {
    const { integrity, ...body } = record;
    requireRecord(integrity === registrationFingerprint(body), 'data', 'Historical registration content needs review.');
    const e = record.evidence, accepted = e.accepted, financial = e.financial;
    requireRecord(record.format === 1 && record.policy === REGISTRATION_POLICY && e.policy === record.policy && record.reference.startsWith('DEMO-REG-') && validRequestId(record.requestId) && recordedStaffId(record.actorId) && instant(record.recordedAt), 'data', 'Historical registration identity or format is inconsistent.');
    requireRecord(record.evidenceFingerprint === registrationFingerprint(e) && record.bookingId === accepted.bookingId && record.customerId === e.customerId && record.ventureId === accepted.ventureId && record.plotId === accepted.plotId, 'data', 'Historical registration evidence relationships are inconsistent.');
    const prerequisiteTimes = [accepted.confirmedAt, e.checklist.assignedAt,
      ...e.required.flatMap(r => [r.submission.submittedAt, r.review.at]),
      financial.bookingPayment.at, financial.bookingPayment.attemptAt,
      ...financial.subsequent.flatMap(x => [x.payment.at, x.receipt.at, x.outcome.at, x.event.at]),
      ...financial.legacy.payments.map(p => p.recordedAt)];
    requireRecord(prerequisiteTimes.every(t => instant(t) && t <= record.recordedAt), 'data', 'Registration time cannot precede its booking, checklist acceptance or successful payment evidence. Check the system clock; preserve inconsistent historical evidence for review.');
    requireRecord(!checklistIssues(e.checklist.snapshot, true).length && !!e.checklist.snapshot.sourceVersionId && instant(e.checklist.assignedAt), 'data', 'Historical assigned checklist is inconsistent.');
    const required = e.checklist.snapshot.requirements.filter(r => r.required);
    requireRecord(required.length > 0 && e.required.length === required.length && new Set(e.required.map(r => r.requirementId)).size === required.length, 'data', 'Historical Required acceptance evidence is incomplete.');
    for (const r of required) {
      const found = e.required.find(v => v.requirementId === r.id);
      requireRecord(found && found.submission.caseId === e.checklist.documentCaseId && found.submission.itemId === r.id && found.submission.actorId === record.customerId && instant(found.submission.submittedAt) && found.review.submissionId === found.submission.id && found.review.caseId === found.submission.caseId && found.review.itemId === r.id && recordedStaffId(found.review.actorId) && found.review.decision === 'Accepted for demo' && instant(found.review.at), 'data', 'Historical review does not match its exact Required submission.');
    }
    requireRecord([financial.total, financial.collected, financial.outstanding, financial.bookingPayment.amount].every(paise) && financial.total > 0 && financial.total === accepted.price.total && financial.total === financial.collected && financial.outstanding === 0 && financial.bookingPayment.amount > 0 && financial.bookingPayment.amount === accepted.price.booking && financial.bookingPayment.id === accepted.paymentId && financial.bookingPayment.receiptId === accepted.receiptId && financial.bookingPayment.actorId === record.customerId && financial.collectionRevision === financial.subsequent.length, 'data', 'Historical financial evidence is inconsistent.');
    const paymentIds = [financial.bookingPayment.id, ...financial.subsequent.map(x => x.payment.id), ...financial.legacy.payments.map(x => x.id)];
    requireRecord(new Set(paymentIds).size === paymentIds.length, 'data', 'Historical payment evidence is duplicated.');
    let collected = BigInt(financial.bookingPayment.amount);
    for (const x of financial.subsequent) {
      requireRecord(paise(x.payment.amount) && x.payment.amount > 0 && x.payment.bookingId === record.bookingId && x.payment.customerId === record.customerId && x.payment.currency === 'INR' && x.allocation.paymentId === x.payment.id && x.allocation.bookingId === record.bookingId && x.allocation.rowId === x.payment.rowId && x.allocation.scheduleId === x.payment.scheduleId && x.allocation.amount === x.payment.amount && x.receipt.paymentId === x.payment.id && x.receipt.bookingId === record.bookingId && x.receipt.amount === x.payment.amount && x.outcome.status === 'Succeeded' && x.outcome.paymentId === x.payment.id && x.outcome.requestId === x.payment.requestId && x.outcome.allocationId === x.allocation.id && x.outcome.receiptId === x.receipt.id && x.event.paymentId === x.payment.id && x.event.bookingId === record.bookingId, 'data', 'Historical collection references do not agree.');
      collected += BigInt(x.payment.amount);
    }
    for (const p of financial.legacy.payments) {
      requireRecord(paise(p.amount) && p.amount > 0 && p.bookingId === record.bookingId && p.customerId === record.customerId && p.status === 'success', 'data', 'Historical earlier collection is invalid.');
      const allocations = financial.legacy.allocations.filter(a => a.paymentId === p.id);
      requireRecord(allocations.every(a => a.bookingId === record.bookingId && paise(a.amount) && a.amount > 0) && allocations.reduce((sum, a) => sum + BigInt(a.amount), 0n) === BigInt(p.amount), 'data', 'Historical earlier collection allocation is inconsistent.');
      collected += BigInt(p.amount);
    }
    requireRecord(collected === BigInt(financial.total), 'data', 'Historical collection total does not cover the accepted sale exactly.');
    if (record.confirmationSample) requireRecord(!!record.confirmationSample.id && Number.isSafeInteger(record.confirmationSample.version) && record.confirmationSample.version > 0 && !!record.confirmationSample.label, 'data', 'Historical fictional fixture reference is invalid.');
    if (record.appointmentOutcome) {
      const a = record.appointmentOutcome.change;
      requireRecord(a.requestId === record.requestId && a.changedAt === record.recordedAt && a.actorId === record.actorId && a.before?.status === 'Planned' && ((a.action === 'complete' && a.after.status === 'Completed' && Date.parse(a.after.slot.scheduledAt) <= Date.parse(record.recordedAt)) || (a.action === 'cancel' && a.after.status === 'Cancelled' && !!a.reason.trim())), 'data', 'Historical appointment outcome is inconsistent.');
    }
  } catch (error) {
    if (error instanceof RegistrationRecordIssue) throw error;
    throw new RegistrationRecordIssue('data', 'Historical registration content is malformed. Original evidence must be retained for review.');
  }
}

/** A final synchronous proposal. The caller must replay known requests first and persist
 * this record, appointment outcome, event and operation result in ONE update. */
export function proposeDemoRegistration(s: DemoState, records: readonly RegistrationRecord[], appointments: readonly RegistrationAppointment[], scope: RegistrationRecordingScope, request: RegistrationRecordingRequest, at = new Date().toISOString()) {
  requireRecord(request.generation === s.generation && request.contextEpoch === s.workspace.context.epoch, 'cancelled', 'The profile or demo changed. Reload latest.');
  requireRecord(hasStaffMode(s,'documents') && request.actorId === staffIdentity(s).id, 'permission', 'Only Documentation Team can record demo registration.');
  requireRecord(validRequestId(request.requestId) && instant(at) && exactFields(request, ['requestId', 'generation', 'contextEpoch', 'actorId', 'expectedCaseRevision', 'evidenceFingerprint', 'appointmentChoice', 'fields']) && exactFields(request.fields, ['confirmed', 'confirmationSample']) && request.fields.confirmed === true, 'validation', 'Explicitly confirm this simulated registration outcome using only the permitted fields.');
  const p = confirmedDocumentBooking(s, scope.bookingId);
  const existing = records.filter(r => r.bookingId === p.id || r.caseId === scope.caseId);
  requireRecord(existing.length <= 1 && existing.every(r => r.bookingId === p.id && r.caseId === scope.caseId), 'data', 'Duplicate or inconsistent registration records need review.');
  existing.forEach(validateRegistrationRecord);
  requireRecord(!existing.length && !scope.registrationRecorded, 'transition', 'Demo registration is already recorded. Resolve an earlier request through its original outcome; completed records cannot be edited.');
  requireRecord(Number.isSafeInteger(scope.revision) && scope.revision >= 0 && request.expectedCaseRevision === scope.revision, 'stale', 'The coordination case changed. Reload latest and review the confirmation again.');
  const evidence = registrationEvidence(s, p.id, at);
  const evidenceFingerprint = registrationFingerprint(evidence);
  requireRecord(request.evidenceFingerprint === evidenceFingerprint, 'stale', 'Material registration evidence changed. Reload latest and review again, even if the current conditions pass.');
  const confirmationSample = sampleSelection(request.fields.confirmationSample);
  const appointment = proposeAppointmentForRegistration(s, appointments, scope, request, request.appointmentChoice, at);
  const changedAppointment = appointment.appointments.find(a => a.history.at(-1)?.requestId === request.requestId);
  const body: Omit<RegistrationRecord, 'integrity'> = {
    id: 'REGISTRATION-' + request.requestId, reference: 'DEMO-REG-' + p.id.replace('RT-D01-', '') + '-' + request.requestId.slice(-8),
    format: 1, policy: REGISTRATION_POLICY, generation: s.generation,
    caseId: scope.caseId, bookingId: p.id, customerId: p.profileId, ventureId: p.ventureId, plotId: p.plot.id,
    recordedAt: at, actorId: staffIdentity(s).id, requestId: request.requestId,
    evidence: structuredClone(evidence), evidenceFingerprint, confirmationSample,
    appointmentOutcome: changedAppointment ? { appointmentId: changedAppointment.id, change: structuredClone(changedAppointment.history.at(-1)!) } : null,
  };
  const record: RegistrationRecord = { ...body, integrity: registrationFingerprint(body) };
  validateRegistrationRecord(record);
  return {
    record, appointments: appointment.appointments,
    event: { id: 'REGISTRATION-EVENT-' + request.requestId, caseId: scope.caseId, bookingId: p.id, at, kind: 'registration-recorded' as const, reference: record.reference },
    outcome: { recordId: record.id, reference: record.reference, recordedAt: at },
  };
}

/** Narrow historic view: display frozen content; current readiness is explicitly separate. */
export function registrationRecordView(s: DemoState, record: RegistrationRecord, caseId: string, bookingId: string, at = new Date().toISOString()) {
  requireRecord(record.caseId === caseId && record.bookingId === bookingId, 'permission', 'This registration does not belong to the selected case and purchase.');
  const p = confirmedDocumentBooking(s, bookingId);
  requireRecord(p.profileId === record.customerId && p.ventureId === record.ventureId && p.plot.id === record.plotId && (hasStaffMode(s,'documents') || s.workspace.context.mode === 'customer' && s.profileId === p.profileId), 'permission', 'This registration is not available to the active profile.');
  validateRegistrationRecord(record);
  const e = record.evidence, currentReadiness = registrationReadiness(s, bookingId, at);
  return {
    id: record.id, reference: record.reference, status: 'Registration recorded (Demo)' as const,
    recordedAt: record.recordedAt, recordedBy: record.actorId + ' · Historical name/role not recorded',
    accepted: { customerName: e.accepted.customer.name, venture: e.accepted.ventureName, location: e.accepted.location, plot: e.accepted.plotNumber, area: e.accepted.area, dimensions: e.accepted.dimensions },
    atRegistration: { saleAmount: e.financial.total, collected: e.financial.collected, outstanding: e.financial.outstanding, requiredAccepted: e.required.length, requiredTotal: e.required.length },
    confirmationSample: record.confirmationSample ? structuredClone(record.confirmationSample) : null,
    currentReadiness,
    followUp: currentReadiness.label === 'Ready for demo registration' ? null : 'Current readiness needs follow-up. The earlier registration reference, time and accepted evidence remain unchanged.',
  };
}
