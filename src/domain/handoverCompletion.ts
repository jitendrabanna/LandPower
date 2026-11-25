import { staffIdentity, recordedStaffId } from './staffAccess.ts';
import { hasStaffMode } from './staffAccess.ts';
import { validRequestId } from './attempts.ts';
import { confirmedDocumentBooking } from './documents.ts';
import { projectHandoverSummary, resolveHandoverSummaryContext, validateHandoverSummaryVersion } from './handoverSummaries.ts';
import { registrationFingerprint } from './registrationEvidence.ts';
import { registrationReadiness } from './registrationReadiness.ts';
import type { DemoState } from './types.ts';
import type { RegistrationRecord } from './registrationCompletion.ts';
import type { HandoverSummaries, HandoverSummaryScope } from './handoverSummaryTypes.ts';
import type { HandoverAcknowledgement, HandoverAcknowledgementRequest, HandoverCompletions, HandoverCompletionProposal, HandoverCompletionRequest, HandoverCompletionScope, StaffHandoverRecord, StaffHandoverRequest } from './handoverCompletionTypes.ts';

export const HANDOVER_ACKNOWLEDGEMENT = Object.freeze({
  version: 'demo-handover-viewed:v1' as const,
  wording: 'I acknowledge viewing this demo handover summary.',
  warning: 'This acknowledges viewing simulated information. It is not a legal signature or possession certificate.',
});
export class HandoverCompletionIssue extends Error {
  code: 'validation' | 'permission' | 'stale' | 'data' | 'transition' | 'cancelled';
  constructor(code: HandoverCompletionIssue['code'], message: string) { super(message); this.code = code; }
}
function check(value: unknown, code: HandoverCompletionIssue['code'], message: string): asserts value {
  if (!value) throw new HandoverCompletionIssue(code, message);
}
const exact = (value: unknown, keys: string[]) => !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(k => keys.includes(k));
const instant = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const id = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 200;
const fingerprint = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const afterOrEqual = (at: string, prerequisite: string) => Date.parse(at) >= Date.parse(prerequisite);
const revision = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;

/** Hash business contents, not the invocation epoch; a fresh authorised retry may resolve history. */
function requestFingerprint(request: HandoverCompletionRequest) {
  return registrationFingerprint(Object.fromEntries(Object.entries(request).filter(([key]) => key !== 'contextEpoch')));
}
function access(s: DemoState, scope: HandoverCompletionScope) {
  const purchases = s.purchases.filter(p => p.id === scope.bookingId);
  check(purchases.length && (hasStaffMode(s,'documents') || s.workspace.context.mode === 'customer' && purchases.every(p => p.profileId === s.profileId)), 'permission', 'This handover belongs to a purchase unavailable to the active profile.');
  check(id(scope.caseId) && revision(scope.revision), 'data', 'The coordination case needs review.');
  return confirmedDocumentBooking(s, scope.bookingId);
}
function invocation(s: DemoState, scope: HandoverCompletionScope, request: HandoverCompletionRequest, at: string) {
  check(request.generation === s.generation && request.contextEpoch === s.workspace.context.epoch, 'cancelled', 'The profile or demo changed. Reload latest before resuming this request.');
  const p = access(s, scope);
  const staff = request.action === 'record-handover';
  check(staff ? hasStaffMode(s,'documents') && request.actorId === staffIdentity(s).id : request.action === 'acknowledge-handover' && s.workspace.context.mode === 'customer' && request.actorId === s.profileId && request.actorId === p.profileId, 'permission', staff ? 'Only Documentation staff can record demo handover.' : 'Only the owning customer can acknowledge their demo handover.');
  const common = ['requestId', 'generation', 'contextEpoch', 'actorId', 'action', 'caseId', 'bookingId', 'summaryId', 'summaryFingerprint', 'fields'];
  const specific = staff ? ['registrationId', 'registrationFingerprint', 'expectedCaseRevision', 'expectedFamilyRevision', 'expectedSummaryRevision'] : ['handoverId', 'handoverFingerprint'];
  check(exact(request, [...common, ...specific]) && validRequestId(request.requestId) && instant(at) && exact(request.fields, ['confirmed']) && typeof request.fields.confirmed === 'boolean' && id(request.summaryId) && fingerprint(request.summaryFingerprint), 'validation', 'Use only the reviewed handover fields and an explicit confirmation. Timestamps are system generated.');
  check(request.caseId === scope.caseId && request.bookingId === scope.bookingId, 'permission', 'The reviewed handover target does not belong to this case and purchase.');
  return p;
}

/** Frozen-record validation; never recomputes readiness or fills gaps from current records. */
export function validateStaffHandover(record: StaffHandoverRecord): void {
  try {
    const { integrity, ...body } = record;
    check(fingerprint(integrity) && integrity === registrationFingerprint(body) && record.format === 1 && [record.id, record.generation, record.caseId, record.bookingId, record.customerId, record.ventureId, record.plotId].every(id) && recordedStaffId(record.actorId) && validRequestId(record.requestId) && fingerprint(record.requestFingerprint) && instant(record.recordedAt), 'data', 'Historical staff handover content needs review.');
    const r = record.registration, q = record.summary;
    validateHandoverSummaryVersion(q);
    check(id(r.id) && r.reference.startsWith('DEMO-REG-') && instant(r.recordedAt) && fingerprint(r.fingerprint) && fingerprint(r.evidenceFingerprint), 'data', 'Historical handover registration evidence needs review.');
    check(q.status === 'Shared' && q.caseId === record.caseId && q.bookingId === record.bookingId && q.registrationId === r.id && q.content.source.customerId === record.customerId && q.content.source.ventureId === record.ventureId && q.content.source.plotId === record.plotId && q.content.source.registrationReference === r.reference && q.content.source.registrationRecordedAt === r.recordedAt, 'data', 'Historical handover does not match its exact registration and Shared summary.');
    check(q.publication && afterOrEqual(q.generatedAt, r.recordedAt) && afterOrEqual(q.publication.at, r.recordedAt) && afterOrEqual(record.recordedAt, q.publication.at), 'data', 'Historical handover chronology needs review.');
  } catch (error) {
    if (error instanceof HandoverCompletionIssue) throw error;
    throw new HandoverCompletionIssue('data', 'Historical handover evidence is malformed. Preserve the original records for review.');
  }
}
export function validateHandoverAcknowledgement(ack: HandoverAcknowledgement, handover: StaffHandoverRecord): void {
  try {
    validateStaffHandover(handover);
    const { integrity, ...body } = ack;
    check(fingerprint(integrity) && integrity === registrationFingerprint(body) && ack.format === 1 && id(ack.id) && ack.generation === handover.generation && ack.caseId === handover.caseId && ack.bookingId === handover.bookingId && ack.customerId === handover.customerId && ack.actorId === handover.customerId && ack.handoverId === handover.id && ack.summaryId === handover.summary.id && ack.handoverFingerprint === handover.integrity && ack.summaryFingerprint === handover.summary.contentFingerprint && validRequestId(ack.requestId) && fingerprint(ack.requestFingerprint), 'data', 'Historical customer acknowledgement relationships need review.');
    check(instant(ack.at) && afterOrEqual(ack.at, handover.recordedAt), 'data', 'Historical customer acknowledgement chronology needs review.');
    check(ack.wordingVersion === HANDOVER_ACKNOWLEDGEMENT.version && ack.wording === HANDOVER_ACKNOWLEDGEMENT.wording && ack.warning === HANDOVER_ACKNOWLEDGEMENT.warning, 'data', 'Historical acknowledgement wording needs review.');
  } catch (error) {
    if (error instanceof HandoverCompletionIssue) throw error;
    throw new HandoverCompletionIssue('data', 'Historical acknowledgement is malformed. Preserve the original records for review.');
  }
}
function relatedCompletions(s: DemoState, data: HandoverCompletions, scope: HandoverCompletionScope) {
  const p = access(s, scope), all = [...data.handovers, ...data.acknowledgements];
  check(new Set(all.map(v => v.id)).size === all.length && new Set(all.map(v => v.requestId)).size === all.length, 'data', 'Duplicate handover or acknowledgement identities need review.');
  const handovers = data.handovers.filter(h => h.caseId === scope.caseId || h.bookingId === scope.bookingId);
  check(handovers.length <= 1, 'data', 'Multiple staff handover records need review.');
  const h = handovers[0] ?? null;
  if (h) {
    validateStaffHandover(h);
    check(h.caseId === scope.caseId && h.bookingId === p.id && h.customerId === p.profileId && h.ventureId === p.ventureId && h.plotId === p.plot.id && h.generation === s.generation, 'data', 'Staff handover ownership or purchase links need review.');
  }
  const acknowledgements = data.acknowledgements.filter(a => a.caseId === scope.caseId || a.bookingId === scope.bookingId || !!h && a.handoverId === h.id);
  check(acknowledgements.length <= 1 && (!acknowledgements.length || !!h), 'data', 'Customer acknowledgement is duplicated or missing its staff handover.');
  const ack = acknowledgements[0] ?? null;
  if (ack) validateHandoverAcknowledgement(ack, h!);
  return { handover: h, acknowledgement: ack };
}
/** Derives the summary lock from verified saved completion evidence, never a form flag. */
export function completionSummaryScope(s: DemoState, registrations: readonly RegistrationRecord[], summaries: HandoverSummaries, data: HandoverCompletions, scope: HandoverCompletionScope): HandoverSummaryScope {
  const { handover } = relatedCompletions(s, data, scope);
  const result = { caseId: scope.caseId, bookingId: scope.bookingId, handedOverSummaryId: handover?.summary.id ?? null };
  const current = resolveHandoverSummaryContext(s, registrations, summaries, result);
  if (handover) {
    const r = current.registration, version = summaries.versions.find(v => v.id === handover.summary.id);
    check(r.id === handover.registration.id && r.reference === handover.registration.reference && r.recordedAt === handover.registration.recordedAt && r.integrity === handover.registration.fingerprint && r.evidenceFingerprint === handover.registration.evidenceFingerprint && version && registrationFingerprint(version) === registrationFingerprint(handover.summary), 'data', 'The recorded handover source no longer matches its frozen registration and summary. Preserve the original evidence for review.');
  }
  return result;
}
function existingOutcome(h: StaffHandoverRecord, ack?: HandoverAcknowledgement | null): HandoverCompletionProposal['outcome'] {
  return { handoverId: h.id, summaryId: h.summary.id, recordedAt: h.recordedAt, ...(ack ? { acknowledgementId: ack.id, acknowledgedAt: ack.at } : {}) };
}
function replay(s: DemoState, registrations: readonly RegistrationRecord[], summaries: HandoverSummaries, data: HandoverCompletions, scope: HandoverCompletionScope, request: HandoverCompletionRequest): HandoverCompletionProposal | null {
  const h = data.handovers.find(x => x.requestId === request.requestId), ack = data.acknowledgements.find(x => x.requestId === request.requestId);
  if (!h && !ack) return null;
  const old = h ?? ack!;
  check(!!h === (request.action === 'record-handover') && old.actorId === request.actorId && old.caseId === request.caseId && old.bookingId === request.bookingId && old.generation === request.generation && old.requestFingerprint === requestFingerprint(request), 'stale', 'This request ID has different handover contents. Review the current target and use a new request.');
  completionSummaryScope(s, registrations, summaries, data, scope);
  const linked = h ?? data.handovers.find(x => x.id === ack!.handoverId)!;
  return { completions: structuredClone(data), outcome: existingOutcome(linked, ack), event: null, replayed: true };
}

/** Read-only review. The confirmation starts unchecked; current follow-up is not another gate. */
export function reviewStaffHandover(s: DemoState, registrations: readonly RegistrationRecord[], summaries: HandoverSummaries, data: HandoverCompletions, scope: HandoverCompletionScope, at = new Date().toISOString()) {
  check(hasStaffMode(s,'documents'), 'permission', 'Only Documentation staff can review recording demo handover.');
  const summaryScope = completionSummaryScope(s, registrations, summaries, data, scope);
  check(summaryScope.handedOverSummaryId === null, 'transition', 'Staff handover is already recorded.');
  const { registration: r, family: f, sourceFingerprint } = resolveHandoverSummaryContext(s, registrations, summaries, summaryScope);
  check(f?.currentSharedId, 'transition', 'Share a handover summary before recording staff handover.');
  check(f.currentDraftId === null, 'transition', 'Publish or explicitly discard the unresolved Draft before recording staff handover.');
  const q = summaries.versions.find(v => v.id === f.currentSharedId)!;
  check(q.status === 'Shared' && q.publication && q.sourceFingerprint === sourceFingerprint, 'data', 'The current Shared summary does not match the frozen registration evidence.');
  return {
    summary: projectHandoverSummary(q, true), currentReadiness: registrationReadiness(s, scope.bookingId, at),
    confirmation: { checked: false as const, wording: 'I confirm recording this simulated handover. This does not certify physical possession.' },
    terms: { caseId: scope.caseId, bookingId: scope.bookingId, registrationId: r.id, registrationFingerprint: r.integrity, summaryId: q.id, summaryFingerprint: q.contentFingerprint, expectedCaseRevision: scope.revision, expectedFamilyRevision: f.revision, expectedSummaryRevision: q.revision },
  };
}

/** Pure coherent proposal. Persist record/event/outcome together before reporting success.
 * Replay precedes today's revisions, chronology and readiness; there is no readiness gate here. */
export function proposeStaffHandover(s: DemoState, registrations: readonly RegistrationRecord[], summaries: HandoverSummaries, data: HandoverCompletions, scope: HandoverCompletionScope, request: StaffHandoverRequest, at = new Date().toISOString()): HandoverCompletionProposal {
  invocation(s, scope, request, at);
  check(request.action === 'record-handover', 'validation', 'Use the staff handover action.');
  const previous = replay(s, registrations, summaries, data, scope, request);
  if (previous) return previous;
  check(request.fields.confirmed === true, 'validation', 'Explicitly confirm recording this simulated handover.');
  const review = reviewStaffHandover(s, registrations, summaries, data, scope, at), terms = review.terms;
  check(request.registrationId === terms.registrationId && request.registrationFingerprint === terms.registrationFingerprint && request.summaryId === terms.summaryId && request.summaryFingerprint === terms.summaryFingerprint && request.expectedCaseRevision === terms.expectedCaseRevision && request.expectedFamilyRevision === terms.expectedFamilyRevision && request.expectedSummaryRevision === terms.expectedSummaryRevision, 'stale', 'The reviewed registration, summary or case changed. Reload latest and confirm the exact current Shared version.');
  const r = registrations.find(r => r.id === terms.registrationId)!, q = summaries.versions.find(v => v.id === terms.summaryId)!;
  check(afterOrEqual(at, r.recordedAt) && afterOrEqual(at, q.publication!.at), 'validation', 'Staff handover time cannot precede registration or summary sharing. Reload when the system clock is consistent.');
  const body: Omit<StaffHandoverRecord, 'integrity'> = {
    id: 'STAFF-HANDOVER-' + request.requestId, format: 1, generation: s.generation,
    caseId: scope.caseId, bookingId: scope.bookingId, customerId: r.customerId, ventureId: r.ventureId, plotId: r.plotId,
    registration: { id: r.id, reference: r.reference, recordedAt: r.recordedAt, fingerprint: r.integrity, evidenceFingerprint: r.evidenceFingerprint },
    summary: structuredClone(q), recordedAt: at, actorId: staffIdentity(s).id, requestId: request.requestId, requestFingerprint: requestFingerprint(request),
  };
  const record = { ...body, integrity: registrationFingerprint(body) }; validateStaffHandover(record);
  return {
    completions: { handovers: [...structuredClone(data.handovers), record], acknowledgements: structuredClone(data.acknowledgements) },
    outcome: existingOutcome(record),
    event: { id: 'HANDOVER-RECORDED-' + request.requestId, caseId: scope.caseId, bookingId: scope.bookingId, at, kind: 'handover-recorded', handoverId: record.id, summaryId: q.id, predecessorEventId: 'HANDOVER-SHARED-' + q.publication!.requestId },
  };
}

export function proposeHandoverAcknowledgement(s: DemoState, registrations: readonly RegistrationRecord[], summaries: HandoverSummaries, data: HandoverCompletions, scope: HandoverCompletionScope, request: HandoverAcknowledgementRequest, at = new Date().toISOString()): HandoverCompletionProposal {
  invocation(s, scope, request, at);
  check(request.action === 'acknowledge-handover', 'validation', 'Use the customer handover acknowledgement action.');
  const previous = replay(s, registrations, summaries, data, scope, request);
  if (previous) return previous;
  completionSummaryScope(s, registrations, summaries, data, scope);
  const { handover: h, acknowledgement } = relatedCompletions(s, data, scope);
  check(h, 'transition', 'Staff must record demo handover before customer acknowledgement.');
  check(request.handoverId === h.id && request.handoverFingerprint === h.integrity && request.summaryId === h.summary.id && request.summaryFingerprint === h.summary.contentFingerprint, 'stale', 'Review the exact summary pinned to this recorded handover. Another version or purchase cannot be acknowledged.');
  check(request.fields.confirmed === true, 'validation', 'Select the unchecked confirmation after viewing this demo handover summary.');
  if (acknowledgement) return { completions: structuredClone(data), outcome: existingOutcome(h, acknowledgement), event: null, unchanged: true };
  check(afterOrEqual(at, h.recordedAt), 'validation', 'Acknowledgement time cannot precede staff handover. Reload when the system clock is consistent.');
  const body: Omit<HandoverAcknowledgement, 'integrity'> = {
    id: 'HANDOVER-ACK-' + request.requestId, format: 1, generation: s.generation,
    caseId: scope.caseId, bookingId: scope.bookingId, customerId: h.customerId, handoverId: h.id,
    summaryId: h.summary.id, handoverFingerprint: h.integrity, summaryFingerprint: h.summary.contentFingerprint,
    at, actorId: h.customerId, requestId: request.requestId, requestFingerprint: requestFingerprint(request),
    wordingVersion: HANDOVER_ACKNOWLEDGEMENT.version, wording: HANDOVER_ACKNOWLEDGEMENT.wording, warning: HANDOVER_ACKNOWLEDGEMENT.warning,
  };
  const ack = { ...body, integrity: registrationFingerprint(body) }; validateHandoverAcknowledgement(ack, h);
  return {
    completions: { handovers: structuredClone(data.handovers), acknowledgements: [...structuredClone(data.acknowledgements), ack] },
    outcome: existingOutcome(h, ack),
    event: { id: 'HANDOVER-ACKNOWLEDGED-' + request.requestId, caseId: scope.caseId, bookingId: scope.bookingId, at, kind: 'handover-acknowledged', handoverId: h.id, summaryId: h.summary.id, acknowledgementId: ack.id, predecessorEventId: 'HANDOVER-RECORDED-' + h.requestId },
  };
}

/** Safe tracking and pinned preview content; reads never acknowledge or create events. */
export function handoverCompletionView(s: DemoState, registrations: readonly RegistrationRecord[], summaries: HandoverSummaries, data: HandoverCompletions, scope: HandoverCompletionScope, at = new Date().toISOString()) {
  access(s, scope);
  const { handover: h, acknowledgement: ack } = relatedCompletions(s, data, scope);
  if (h) completionSummaryScope(s, registrations, summaries, data, scope);
  const currentReadiness = registrationReadiness(s, scope.bookingId, at);
  return {
    status: h ? 'Handover recorded (Demo)' as const : 'Not recorded' as const,
    handover: h ? { id: h.id, recordedAt: h.recordedAt, recordedBy: h.actorId + ' · Historical name/role not recorded', registrationReference: h.registration.reference, summaryId: h.summary.id } : null,
    acknowledgement: ack ? { id: ack.id, at: ack.at, wording: ack.wording, warning: ack.warning } : null,
    acknowledgementStatus: !h ? 'Awaiting staff handover' : ack ? 'Acknowledged by customer' : 'Awaiting your acknowledgement',
    summary: h ? projectHandoverSummary(h.summary, true) : null,
    confirmation: { checked: false as const, enabled: !!h && !ack && s.workspace.context.mode === 'customer', wording: HANDOVER_ACKNOWLEDGEMENT.wording, warning: HANDOVER_ACKNOWLEDGEMENT.warning },
    currentReadiness, followUp: h && currentReadiness.label !== 'Ready for demo registration' ? 'Current readiness needs follow-up. The recorded registration, handover and any acknowledgement remain unchanged.' : null,
  };
}
