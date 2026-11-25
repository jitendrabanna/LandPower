import { recordedStaffId } from './staffAccess.ts';
import { hasStaffMode } from './staffAccess.ts';
import { REGISTRATION_CONFIRMATION_SAMPLES } from '../data/registrationSamples.ts';
import { HANDOVER_INFORMATION_SAMPLES } from '../data/handoverSamples.ts';
import { registrationPurchaseAccess, requireRegistrationAccess as check, RegistrationAccessIssue } from './registrationAccess.ts';
import { registrationPurchaseContext } from './registrationPurchaseContext.ts';
import { publicRegistrationAppointment, scopedAppointments } from './registrationAppointments.ts';
import { registrationRecordView } from './registrationCompletion.ts';
import { handoverSummaryView, handoverSummaryHistory } from './handoverSummaries.ts';
import { completionSummaryScope, handoverCompletionView } from './handoverCompletion.ts';
import type { DemoState } from './types.ts';
import type { RegistrationReadModel, RegistrationReadTarget, RegistrationSampleTarget } from './registrationReadTypes.ts';
import { validateRegistrationLinks } from './registrationState.ts';

/** Every child lookup resolves the real case → confirmed booking → owner before its projection. */
export function registrationCaseAccess(s: DemoState, data: RegistrationReadModel, target: RegistrationReadTarget) {
  const p = registrationPurchaseAccess(s, target.bookingId);
  validateRegistrationLinks(data, p.id, p);
  const matches = data.cases.filter(c => c.id === target.caseId);
  check(matches.length === 1 && matches[0].bookingId === p.id, 'permission', 'This coordination case does not belong to the selected purchase.');
  const c = matches[0];
  check(data.cases.filter(v => v.bookingId === p.id).length === 1 && c.customerId === p.profileId && c.ventureId === p.ventureId && c.plotId === p.plot.id && recordedStaffId(c.createdBy) && Number.isFinite(Date.parse(c.createdAt)) && Number.isSafeInteger(c.revision) && c.revision >= 0, 'data', 'Coordination case identity or ownership needs review.');
  return c;
}
function scopeFor(s: DemoState, data: RegistrationReadModel, target: RegistrationReadTarget) {
  const c = registrationCaseAccess(s, data, target);
  return { caseId: c.id, bookingId: c.bookingId, revision: c.revision };
}
function relatedRegistrations(s: DemoState, data: RegistrationReadModel, target: RegistrationReadTarget) {
  registrationCaseAccess(s, data, target);
  const records = data.registrations.filter(r => r.caseId === target.caseId || r.bookingId === target.bookingId);
  check(records.length <= 1 && records.every(r => r.caseId === target.caseId && r.bookingId === target.bookingId && r.generation === s.generation), 'data', 'Registration record relationships need review.');
  return records;
}
function appointmentsFor(s: DemoState, data: RegistrationReadModel, target: RegistrationReadTarget) {
  registrationCaseAccess(s, data, target);
  const appointments = scopedAppointments(data.appointments, { ...target, registrationRecorded: relatedRegistrations(s, data, target).length === 1 });
  for (const a of appointments) for (let i = 0; i < a.history.length; i++) {
    const h = a.history[i], previous = a.history[i - 1];
    check(recordedStaffId(h.actorId) && Number.isFinite(Date.parse(h.changedAt)) && ['schedule', 'reschedule', 'cancel', 'complete'].includes(h.action) && typeof h.reason === 'string' && h.reason.length <= 240, 'data', 'Appointment history needs review.');
    check(i === 0 ? h.action === 'schedule' && h.before === null : !!h.before && h.before.status === 'Planned' && h.before.status === previous.after.status && h.before.slot.scheduledAt === previous.after.slot.scheduledAt && h.before.slot.timezone === previous.after.slot.timezone && h.before.slot.venue === previous.after.slot.venue && h.before.slot.instructions === previous.after.slot.instructions && Date.parse(h.changedAt) >= Date.parse(previous.changedAt), 'data', 'Appointment history has an inconsistent predecessor.');
    check(h.after.slot.timezone === 'Asia/Kolkata' && Number.isFinite(Date.parse(h.after.slot.scheduledAt)) && typeof h.after.slot.venue === 'string' && !!h.after.slot.venue.trim() && h.after.slot.venue.length <= 120 && typeof h.after.slot.instructions === 'string' && h.after.slot.instructions.length <= 500, 'data', 'Public appointment details need review.');
    const expectedStatus = h.action === 'complete' ? 'Completed' : h.action === 'cancel' ? 'Cancelled' : 'Planned';
    check(h.after.status === expectedStatus && (h.action === 'cancel' || h.action === 'reschedule' ? !!h.reason.trim() : h.reason === ''), 'data', 'Appointment action and outcome history do not agree.');
    if (h.action === 'schedule' || h.action === 'reschedule') check(Date.parse(h.after.slot.scheduledAt) > Date.parse(h.changedAt), 'data', 'A saved appointment was not future-dated when arranged.');
    if (h.action === 'complete') check(Date.parse(h.after.slot.scheduledAt) <= Date.parse(h.changedAt), 'data', 'Saved appointment completion precedes its scheduled time.');
  }
  return appointments;
}
export function registrationAppointmentRead(s: DemoState, data: RegistrationReadModel, target: RegistrationReadTarget, appointmentId: string, at = new Date().toISOString()) {
  registrationCaseAccess(s, data, target);
  const a = data.appointments.find(a => a.id === appointmentId);
  check(a && a.caseId === target.caseId && a.bookingId === target.bookingId, 'permission', 'This appointment does not belong to the selected case.');
  appointmentsFor(s, data, target);
  return publicRegistrationAppointment(a, at);
}
export function registrationConfirmationRead(s: DemoState, data: RegistrationReadModel, target: RegistrationReadTarget, recordId: string, at = new Date().toISOString()) {
  registrationCaseAccess(s, data, target);
  const r = data.registrations.find(r => r.id === recordId);
  check(r && r.caseId === target.caseId && r.bookingId === target.bookingId, 'permission', 'This registration record does not belong to the selected case.');
  relatedRegistrations(s, data, target);
  return registrationRecordView(s, r, target.caseId, target.bookingId, at);
}
export function registrationHandoverSummaryRead(s: DemoState, data: RegistrationReadModel, target: RegistrationReadTarget, summaryId: string) {
  const scope = scopeFor(s, data, target);
  const q = data.summaries.versions.find(q => q.id === summaryId);
  check(q && q.caseId === scope.caseId && q.bookingId === scope.bookingId, 'permission', 'This handover version does not belong to the selected case.');
  return handoverSummaryView(s, data.registrations, data.summaries, completionSummaryScope(s, data.registrations, data.summaries, data.completions, scope), summaryId);
}
export function registrationStaffHandoverRead(s: DemoState, data: RegistrationReadModel, target: RegistrationReadTarget, handoverId: string, at = new Date().toISOString()) {
  const scope = scopeFor(s, data, target), h = data.completions.handovers.find(h => h.id === handoverId);
  check(h && h.caseId === scope.caseId && h.bookingId === scope.bookingId, 'permission', 'This staff handover does not belong to the selected case.');
  return handoverCompletionView(s, data.registrations, data.summaries, data.completions, scope, at);
}
export function registrationAcknowledgementRead(s: DemoState, data: RegistrationReadModel, target: RegistrationReadTarget, acknowledgementId: string, at = new Date().toISOString()) {
  const scope = scopeFor(s, data, target), a = data.completions.acknowledgements.find(a => a.id === acknowledgementId);
  check(a && a.caseId === scope.caseId && a.bookingId === scope.bookingId, 'permission', 'This acknowledgement does not belong to the selected case.');
  const view = registrationStaffHandoverRead(s, data, target, a.handoverId, at);
  check(view.acknowledgement?.id === acknowledgementId, 'data', 'Acknowledgement evidence needs review.');
  return { acknowledgement: view.acknowledgement, summary: view.summary };
}
export function registrationSampleRead(s: DemoState, data: RegistrationReadModel, target: RegistrationReadTarget, sample: RegistrationSampleTarget) {
  registrationCaseAccess(s, data, target);
  const keys = sample.kind === 'registration-confirmation' ? ['kind', 'recordId', 'assetId', 'assetVersion'] : ['kind', 'summaryId', 'assetId', 'assetVersion'];
  check(Object.keys(sample).every(k => keys.includes(k)) && ['registration-confirmation', 'handover-information'].includes(sample.kind), 'validation', 'Choose a permitted fictional fixture reference. Paths, URLs and uploads are unavailable.');
  if (sample.kind === 'registration-confirmation') {
    const r = registrationConfirmationRead(s, data, target, sample.recordId), selected = r.confirmationSample;
    check(selected && selected.id === sample.assetId && selected.version === sample.assetVersion, 'permission', 'This fixture is not attached to the selected registration.');
    const asset = REGISTRATION_CONFIRMATION_SAMPLES.find(a => a.id === selected.id && a.version === selected.version);
    check(asset, 'data', 'The saved fictional confirmation fixture is unavailable.');
    return { id: asset.id, version: asset.version, label: asset.label, text: asset.text };
  }
  const q = registrationHandoverSummaryRead(s, data, target, sample.summaryId), selected = q.content.sample;
  check(selected && selected.id === sample.assetId && selected.version === sample.assetVersion, 'permission', 'This fixture is not attached to the permitted handover version.');
  const asset = HANDOVER_INFORMATION_SAMPLES.find(a => a.id === selected.id && a.version === selected.version);
  check(asset && selected.label === asset.label && selected.text === asset.text, 'data', 'The saved fictional information fixture is unavailable or inconsistent.');
  return { id: selected.id, version: selected.version, label: selected.label, text: selected.text };
}

type TimelineEntry = { id: string; at: string; kind: 'preparation-started' | 'appointment-scheduled' | 'appointment-rescheduled' | 'appointment-cancelled' | 'appointment-completed' | 'registration-recorded' | 'handover-summary-shared' | 'handover-recorded' | 'handover-acknowledged'; text: string; publicReason?: string };
/** Derive only controlled public events from validated business evidence, never generic audit text. */
export function registrationPublicHistory(s: DemoState, data: RegistrationReadModel, target: RegistrationReadTarget, at = new Date().toISOString()): TimelineEntry[] {
  const c = registrationCaseAccess(s, data, target), events: (TimelineEntry & { rank: number })[] = [];
  if (hasStaffMode(s,'documents')) events.push({ id: 'preparation-' + c.id, at: c.createdAt, kind: 'preparation-started', text: 'Demo registration preparation started.', rank: 0 });
  const kinds = { schedule: 'appointment-scheduled', reschedule: 'appointment-rescheduled', cancel: 'appointment-cancelled', complete: 'appointment-completed' } as const;
  const labels = { schedule: 'Demo registration appointment planned.', reschedule: 'Demo registration appointment rescheduled.', cancel: 'Demo registration appointment cancelled.', complete: 'Demo registration appointment completed.' };
  for (const a of appointmentsFor(s, data, target)) a.history.forEach((h, index) => events.push({ id: 'appointment-' + a.id + '-' + index, at: h.changedAt, kind: kinds[h.action], text: labels[h.action], ...(h.reason ? { publicReason: h.reason } : {}), rank: 1 }));
  const registrations = relatedRegistrations(s, data, target);
  for (const r of registrations) {
    const v = registrationConfirmationRead(s, data, target, r.id, at);
    events.push({ id: 'registration-' + r.id, at: v.recordedAt, kind: 'registration-recorded', text: 'Demo registration recorded: ' + v.reference, rank: 2 });
  }
  if (registrations.length) {
    const scope = scopeFor(s, data, target), summaryScope = completionSummaryScope(s, data.registrations, data.summaries, data.completions, scope);
    const published = handoverSummaryHistory(s, data.registrations, data.summaries, summaryScope).filter(q => q.sharedAt !== null).sort((a, b) => a.number - b.number);
    for (const q of published) events.push({ id: 'shared-' + q.id, at: q.sharedAt!, kind: 'handover-summary-shared', text: 'Demo handover summary shared: version ' + q.number + '.', rank: 3 });
  } else check(!data.summaries.versions.some(q => q.caseId === c.id || q.bookingId === c.bookingId), 'data', 'Handover history is missing its registration record.');
  const completion = handoverCompletionView(s, data.registrations, data.summaries, data.completions, scopeFor(s, data, target), at);
  if (completion.handover) events.push({ id: 'handover-' + completion.handover.id, at: completion.handover.recordedAt, kind: 'handover-recorded', text: 'Staff recorded demo handover.', rank: 4 });
  if (completion.acknowledgement) events.push({ id: 'acknowledgement-' + completion.acknowledgement.id, at: completion.acknowledgement.at, kind: 'handover-acknowledged', text: 'Customer acknowledged viewing the demo handover summary.', rank: 5 });
  return events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.rank - b.rank).map(e => ({ id: e.id, at: e.at, kind: e.kind, text: e.text, ...(e.publicReason ? { publicReason: e.publicReason } : {}) }));
}
export function registrationCaseRead(s: DemoState, data: RegistrationReadModel, target: RegistrationReadTarget, at = new Date().toISOString()) {
  const c = registrationCaseAccess(s, data, target), records = relatedRegistrations(s, data, target);
  const scope = scopeFor(s, data, target);
  return {
    id: c.id, createdAt: c.createdAt, revision: c.revision,
    purchase: registrationPurchaseContext(s, c.bookingId, at),
    appointments: appointmentsFor(s, data, target).map(a => publicRegistrationAppointment(a, at)),
    registration: records[0] ? registrationConfirmationRead(s, data, target, records[0].id, at) : null,
    summaries: records.length ? handoverSummaryHistory(s, data.registrations, data.summaries, completionSummaryScope(s, data.registrations, data.summaries, data.completions, scope)) : [],
    completion: handoverCompletionView(s, data.registrations, data.summaries, data.completions, scope, at),
    timeline: registrationPublicHistory(s, data, target, at),
  };
}
export function registrationCaseList(s: DemoState, data: RegistrationReadModel, at = new Date().toISOString()) {
  check(hasStaffMode(s,'documents') || s.workspace.context.mode === 'customer', 'permission', 'Registration coordination is unavailable to this profile.');
  return s.purchases.filter(p => hasStaffMode(s,'documents') || p.profileId === s.profileId).map(p => {
    const cases = data.cases.filter(c => c.bookingId === p.id);
    if (cases.length > 1) throw new RegistrationAccessIssue('data', 'Duplicate coordination cases need review.');
    return { purchase: registrationPurchaseContext(s, p.id, at), case: cases[0] ? { id: registrationCaseAccess(s, data, { caseId: cases[0].id, bookingId: p.id }).id, createdAt: cases[0].createdAt } : null };
  });
}
