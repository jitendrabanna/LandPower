import { staffIdentity } from './staffAccess.ts';
import { authoriseRegistrationIntent, registrationTerminal, registrationIntent, registrationRequestKey, requireRequest as check } from './registrationRequests.ts';
import type { RegistrationRequest, RegistrationOutcome, RegistrationResult, RegistrationErrorCode, RegistrationOperation } from './registrationState.ts';
export type { RegistrationResult } from './registrationState.ts';
import type { ChangeEntry, DemoState } from './types.ts';
import { DOCUMENTATION } from './documents.ts';
import { registrationCaseRead } from './registrationReads.ts';
import { proposeRegistrationAppointment } from './registrationAppointments.ts';
import { proposeDemoRegistration } from './registrationCompletion.ts';
import { proposeHandoverSummary } from './handoverSummaries.ts';
import { completionSummaryScope, proposeStaffHandover, proposeHandoverAcknowledgement } from './handoverCompletion.ts';
import { demoPlainText } from '../utils/demoPlainText.ts';
import { validRequestId } from './attempts.ts';

export function registrationError(error: unknown): RegistrationResult<never> {
  const raw = error && typeof error === 'object' && 'code' in error ? String(error.code) : 'data';
  const code: RegistrationErrorCode = raw === 'transition' ? 'conflict' : ['validation','permission','stale','conflict','simulated','data','storage','cancelled','uncertain'].includes(raw) ? raw as RegistrationErrorCode : 'data';
  return { ok: false, code, message: error instanceof Error ? error.message : 'Registration data needs review.' };
}
const exact = (o: object, keys: string[]) => Object.keys(o).every(k => keys.includes(k));
export function applyRegistration(s: DemoState, r: RegistrationRequest, at: string): { state: DemoState; result: RegistrationResult<RegistrationOutcome> } {
  try {
    check(r && exact(r, ['requestId', 'generation', 'actorId', 'contextEpoch', 'bookingId', 'caseId', 'expectedCaseRevision', 'command']) && validRequestId(r.requestId), 'validation', 'Invalid registration request. Reload this purchase.');
    check(r.generation === s.generation && r.contextEpoch === s.workspace.context.epoch, 'cancelled', 'The profile or demo changed. Reload latest.');
    const { p, staff, data, matches } = authoriseRegistrationIntent(s, r);
    const previous = registrationTerminal(s, r);
    if (previous) return { state: s, result: previous };
    check(!(data.recovery ?? []).some(h => h.actorId === r.actorId && h.bookingId === r.bookingId && h.requestId !== r.requestId), 'conflict', 'Resolve the earlier request for this purchase before another action.');
    check((matches[0]?.id ?? null) === r.caseId, 'stale', 'The coordination case changed. Reload latest and review again.');
    const protectsLifecycle = ['begin', 'appointment', 'registration', 'handover'].includes(r.command.kind);
    if (protectsLifecycle) check((matches[0]?.revision ?? null) === r.expectedCaseRevision, 'stale', 'The coordination lifecycle changed. Reload latest and review again.');
    check(Number.isFinite(Date.parse(at)) && new Date(at).toISOString() === at, 'validation', 'The system timestamp is unavailable.');
    check(at >= p.createdAt && (!matches[0] || at >= matches[0].createdAt), 'validation', 'The system action time cannot precede the confirmed booking or its preparation. Check the system clock and reload latest.');
    const next = structuredClone(data), c = next.cases.find(c => c.bookingId === p.id) ?? { id: 'COORD-' + p.id, bookingId: p.id, customerId: p.profileId, ventureId: p.ventureId, plotId: p.plot.id, createdAt: at, createdBy: staffIdentity(s).id, revision: 0 };
    const fresh = !matches.length;
    if (fresh) { check(staff, 'permission', 'Staff handover must be recorded before acknowledgement.'); next.cases.push(c); }
    else registrationCaseRead(s, data, { caseId: c.id, bookingId: p.id }, at);
    const context = { requestId: r.requestId, generation: r.generation, actorId: r.actorId, contextEpoch: r.contextEpoch }, scope = { caseId: c.id, bookingId: p.id, revision: c.revision }, command = r.command;
    check(exact(command, command.kind === 'begin' || command.kind === 'note' ? ['kind', 'fields'] : ['kind', 'input']), 'validation', 'Unsupported preparation fields.');
    if ('input' in command) check(!['actorId', 'requestId', 'generation', 'contextEpoch'].some(k => Object.hasOwn(command.input, k)), 'validation', 'Actor and invocation fields cannot be supplied as editable input.');
    let unchanged = false;
    const outcome: RegistrationOutcome = { caseId: c.id, bookingId: p.id, action: command.kind === 'appointment' || command.kind === 'summary' ? command.kind + ':' + command.input.action : command.kind, at };
    switch (command.kind) {
      case 'begin': check(exact(command.fields, []), 'validation', 'Preparation has no editable identity fields.'); unchanged = !fresh; break;
      case 'note':
        check(exact(command.fields, ['text']) && demoPlainText(command.fields.text, 1000, true), 'validation', 'Enter a private plain-text note up to 1,000 characters.');
        outcome.noteId = 'REG-NOTE-' + r.requestId; outcome.noteRevision = 1;
        next.notes.push({ id: outcome.noteId, revision: 1, caseId: c.id, text: command.fields.text.trim(), at, actorId: r.actorId, requestId: r.requestId }); break;
      case 'appointment': {
        const result = proposeRegistrationAppointment(s, next.appointments, { ...scope, registrationRecorded: next.registrations.some(v => v.caseId === c.id) }, { ...command.input, ...context }, at);
        next.appointments = result.appointments;
        const a = result.appointments.find(a => a.history.at(-1)?.requestId === r.requestId)!;
        outcome.appointmentId = a.id; outcome.appointmentRevision = a.revision;
        if (result.privateNote) next.notes.push({ id: 'REG-NOTE-' + r.requestId, revision: 1, caseId: c.id, ...result.privateNote }); break;
      }
      case 'registration': {
        const result = proposeDemoRegistration(s, next.registrations, next.appointments, { ...scope, registrationRecorded: next.registrations.some(v => v.caseId === c.id) }, { ...command.input, ...context }, at);
        next.registrations.push(result.record); next.appointments = result.appointments; Object.assign(outcome, result.outcome); break;
      }
      case 'summary': {
        const result = proposeHandoverSummary(s, next.registrations, next.summaries, completionSummaryScope(s, next.registrations, next.summaries, next.completions, scope), { ...command.input, ...context }, at);
        next.summaries = result.summaries; unchanged = !!result.outcome.unchanged;
        const v = result.summaries.versions.find(v => v.id === result.outcome.versionId)!;
        Object.assign(outcome, result.outcome, { versionNumber: v.number, versionRevision: v.revision, sharedAt: v.publication?.at ?? null }); break;
      }
      case 'handover': {
        const result = proposeStaffHandover(s, next.registrations, next.summaries, next.completions, scope, { ...command.input, ...context }, at);
        next.completions = result.completions; unchanged = !!result.unchanged; Object.assign(outcome, result.outcome); break;
      }
      case 'acknowledge': {
        const result = proposeHandoverAcknowledgement(s, next.registrations, next.summaries, next.completions, scope, { ...command.input, ...context }, at);
        next.completions = result.completions; unchanged = !!result.unchanged; Object.assign(outcome, result.outcome); break;
      }
      default: check(false, 'validation', 'Unsupported registration action.');
    }
    if (unchanged) outcome.unchanged = true;
    const failed = !unchanged && data.nextAction === 'failure';
    const result: RegistrationResult<RegistrationOutcome> = failed
      ? { ok: false, code: 'simulated', message: 'Demo save failed. No business records changed. Review current information and explicitly try again with a new request.' }
      : { ok: true, value: structuredClone(outcome) };
    const operation: RegistrationOperation = { requestId: r.requestId, actorId: r.actorId, actorRole: staff ? 'documents' : 'customer', generation: r.generation, fingerprint: registrationRequestKey(r), intent: registrationIntent(r), at, status: failed ? 'Failed' : 'Succeeded', result: structuredClone(result), ...(!failed ? { outcome: structuredClone(outcome) } : {}) };
    if (failed || unchanged) return { state: { ...s, revision: s.revision + 1, registration: { ...data, nextAction: failed ? 'success' : data.nextAction, operations: [...data.operations, operation] } }, result };
    // Case revision protects lifecycle; notes and summary drafts have their own identities/revisions.
    if (['begin', 'appointment', 'registration', 'handover'].includes(command.kind)) c.revision++;
    next.nextAction = 'success';
    next.operations.push(operation);
    const action = command.kind === 'appointment' || command.kind === 'summary' ? command.kind + ':' + command.input.action : command.kind;
    const entry: ChangeEntry = { id: 'CHANGE-' + r.requestId, requestId: r.requestId, entity: 'document', entityId: c.id, action: 'D09:' + action, staff: staff ? { ...DOCUMENTATION } : { id: s.profileId, name: s.profiles.find(p => p.id === s.profileId)!.name, role: 'customer' }, at, fields: [{ field: 'Registration & Handover action', before: fresh ? 'Not started' : 'Existing preparation', after: action }] };
    return { state: { ...s, revision: s.revision + 1, registration: next, workspace: { ...s.workspace, history: [entry, ...s.workspace.history].slice(0, 50) } }, result: { ok: true, value: outcome } };
  } catch (error) { return { state: s, result: registrationError(error) }; }
}
