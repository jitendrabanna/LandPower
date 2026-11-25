import { staffIdentity, recordedStaffId } from './staffAccess.ts';
import { hasStaffMode } from './staffAccess.ts';
import { BRAND } from '../config/brand.ts';
import { demoPlainText } from '../utils/demoPlainText.ts';
import { HANDOVER_INFORMATION_SAMPLES } from '../data/handoverSamples.ts';
import { validRequestId } from './attempts.ts';
import { confirmedDocumentBooking } from './documents.ts';
import { validateRegistrationRecord } from './registrationCompletion.ts';
import { registrationFingerprint } from './registrationEvidence.ts';
import type { RegistrationRecord } from './registrationCompletion.ts';
import type { DemoState } from './types.ts';
import type { HandoverInformationSample, HandoverSummaries, HandoverSummaryContent, HandoverSummaryFamily, HandoverSummaryProposal, HandoverSummaryRequest, HandoverSummaryScope, HandoverSummarySource, HandoverSummaryVersion } from './handoverSummaryTypes.ts';

export const HANDOVER_SUMMARY_WARNING = 'Demo handover summary - simulated coordination only. This does not certify legal transfer or physical possession.';
export class HandoverSummaryIssue extends Error {
  code: 'validation' | 'permission' | 'stale' | 'data' | 'transition' | 'cancelled';
  constructor(code: HandoverSummaryIssue['code'], message: string) { super(message); this.code = code; }
}
function check(value: unknown, code: HandoverSummaryIssue['code'], message: string): asserts value {
  if (!value) throw new HandoverSummaryIssue(code, message);
}
const exact = (value: unknown, keys: string[]) => !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(k => keys.includes(k));
const instant = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const text = (value: unknown, limit: number, required = false): value is string => typeof value === 'string' && value.length <= limit && (!required || !!value.trim());
const revision = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;

function access(s: DemoState, scope: HandoverSummaryScope) {
  const matches = s.purchases.filter(p => p.id === scope.bookingId);
  check(matches.length > 0 && (hasStaffMode(s,'documents') || s.workspace.context.mode === 'customer' && matches.every(p => p.profileId === s.profileId)), 'permission', 'This handover summary is not available to the active profile.');
  return confirmedDocumentBooking(s, scope.bookingId);
}
function registration(s: DemoState, records: readonly RegistrationRecord[], scope: HandoverSummaryScope) {
  const p = access(s, scope);
  const related = records.filter(r => r.caseId === scope.caseId || r.bookingId === scope.bookingId);
  check(related.length === 1, related.length ? 'data' : 'transition', related.length ? 'Duplicate registration records need review.' : 'Record valid demo registration before preparing a handover summary.');
  const r = related[0];
  check(r.caseId === scope.caseId && r.bookingId === p.id && r.customerId === p.profileId && r.ventureId === p.ventureId && r.plotId === p.plot.id && r.generation === s.generation, 'data', 'Registration and purchase relationships need review.');
  validateRegistrationRecord(r);
  return r;
}
/** Accepted purchase details copied at registration; never today's catalogue or readiness. */
function sourceFrom(r: RegistrationRecord): HandoverSummarySource {
  const a = r.evidence.accepted;
  return {
    bookingId: r.bookingId, customerId: r.customerId, customerName: a.customer.name,
    ventureId: r.ventureId, ventureName: a.ventureName, propertyLocation: a.location,
    plotId: r.plotId, plotNumber: a.plotNumber, area: a.area, dimensions: a.dimensions,
    registrationId: r.id, registrationReference: r.reference, registrationRecordedAt: r.recordedAt,
  };
}
function selectedSample(value: unknown): HandoverInformationSample | null {
  if (value === null) return null;
  check(exact(value, ['id', 'version']), 'validation', 'Choose an allowlisted fictional information sample. Paths, URLs and uploads are unavailable.');
  const selected = value as { id: unknown; version: unknown };
  const found = HANDOVER_INFORMATION_SAMPLES.find(a => a.id === selected.id && a.version === selected.version);
  check(found, 'validation', 'This fictional information sample version is unavailable.');
  return { id: found.id, version: found.version, label: found.label, text: found.text };
}
function validateContent(v: HandoverSummaryVersion): void {
  const c = v.content, p = c.source;
  check(exact(c, ['format', 'brand', 'descriptor', 'credit', 'title', 'warning', 'simulationLabel', 'source', 'publicNote', 'location', 'sample']) && c.format === 1 && [c.brand, c.descriptor, c.credit, c.title, c.warning, c.simulationLabel].every(x => text(x, 500, true)), 'data', 'Saved handover presentation content needs review.');
  check(exact(p, ['bookingId', 'customerId', 'customerName', 'ventureId', 'ventureName', 'propertyLocation', 'plotId', 'plotNumber', 'area', 'dimensions', 'registrationId', 'registrationReference', 'registrationRecordedAt']) && p.bookingId === v.bookingId && p.registrationId === v.registrationId && [p.customerId, p.customerName, p.ventureId, p.ventureName, p.propertyLocation, p.plotId, p.plotNumber, p.dimensions].every(x => text(x, 500, true)) && Number.isFinite(p.area) && p.area > 0 && p.registrationReference.startsWith('DEMO-REG-') && instant(p.registrationRecordedAt), 'data', 'Saved handover source identity needs review.');
  check(text(c.publicNote, 500) && text(c.location, 120), 'data', 'Saved handover preparation fields need review.');
  if (c.sample) check(exact(c.sample, ['id', 'version', 'label', 'text']) && text(c.sample.id, 100, true) && Number.isSafeInteger(c.sample.version) && c.sample.version > 0 && text(c.sample.label, 120, true) && text(c.sample.text, 1000, true) && c.sample.text.startsWith('DEMO SAMPLE - NOT A REAL DOCUMENT'), 'data', 'Saved fictional information sample needs review.');
  check(v.sourceFingerprint === registrationFingerprint(p) && v.contentFingerprint === registrationFingerprint(c), 'data', 'Saved handover content does not match its recorded version.');
}
/** Checks actual publication evidence, not merely a status label. No live readiness gate. */
export function validateHandoverSummaryVersion(v: HandoverSummaryVersion): void {
  try {
    check([v.id, v.familyId, v.caseId, v.bookingId, v.registrationId].every(x => text(x, 180, true)) && Number.isSafeInteger(v.number) && v.number > 0 && revision(v.revision) && instant(v.generatedAt) && recordedStaffId(v.generatedBy) && validRequestId(v.creationRequestId), 'data', 'Saved handover version identity needs review.');
    validateContent(v);
    if (v.status === 'Shared' || v.status === 'Superseded') {
      const p = v.publication;
      check(p && instant(p.at) && p.at >= v.generatedAt && recordedStaffId(p.actorId) && validRequestId(p.requestId) && p.customerId === v.content.source.customerId && p.contentFingerprint === v.contentFingerprint && v.discard === null, 'data', 'This handover version has no consistent publication evidence.');
      check(v.status === 'Shared' ? v.supersession === null : !!v.supersession && instant(v.supersession.at) && v.supersession.at >= p.at && validRequestId(v.supersession.requestId) && text(v.supersession.byVersionId, 180, true) && v.supersession.byVersionId !== v.id, 'data', 'Handover publication history needs review.');
    } else {
      check((v.status === 'Draft' || v.status === 'Discarded') && v.publication === null && v.supersession === null, 'data', 'An unpublished handover version has inconsistent lifecycle evidence.');
      check(v.status === 'Draft' ? v.discard === null : !!v.discard && instant(v.discard.at) && v.discard.at >= v.generatedAt && recordedStaffId(v.discard.actorId) && validRequestId(v.discard.requestId), 'data', 'Discarded Draft history needs review.');
    }
  } catch (error) {
    if (error instanceof HandoverSummaryIssue) throw error;
    throw new HandoverSummaryIssue('data', 'Saved handover content is malformed. Preserve the original records for review.');
  }
}
function familyFor(data: HandoverSummaries, scope: HandoverSummaryScope, r: RegistrationRecord): HandoverSummaryFamily | null {
  check(new Set(data.families.map(f => f.id)).size === data.families.length && new Set(data.versions.map(v => v.id)).size === data.versions.length, 'data', 'Duplicate handover identities need review.');
  const families = data.families.filter(f => f.caseId === scope.caseId || f.bookingId === scope.bookingId);
  check(families.length <= 1, 'data', 'Multiple handover families for this purchase need review.');
  const f = families[0] ?? null;
  const versions = data.versions.filter(v => v.caseId === scope.caseId || v.bookingId === scope.bookingId || !!f && v.familyId === f.id);
  if (!f) {
    check(!versions.length && scope.handedOverSummaryId === null, 'data', 'Handover records are missing their family.');
    return null;
  }
  check(f.caseId === scope.caseId && f.bookingId === scope.bookingId && f.registrationId === r.id && revision(f.revision), 'data', 'Handover family relationships need review.');
  check(new Set(versions.map(v => v.number)).size === versions.length, 'data', 'Duplicate handover version numbers need review.');
  for (const v of versions) {
    validateHandoverSummaryVersion(v);
    check(v.familyId === f.id && v.caseId === f.caseId && v.bookingId === f.bookingId && v.registrationId === f.registrationId && v.content.source.customerId === r.customerId && v.content.source.ventureId === r.ventureId && v.content.source.plotId === r.plotId, 'data', 'Handover version belongs to a different case or purchase.');
    if (v.supersession) {
      const replacement = versions.find(x => x.id === v.supersession!.byVersionId);
      check(replacement?.publication && replacement.number > v.number && replacement.publication.at === v.supersession.at && replacement.publication.requestId === v.supersession.requestId, 'data', 'Handover supersession links need review.');
    }
  }
  const drafts = versions.filter(v => v.status === 'Draft'), shared = versions.filter(v => v.status === 'Shared');
  check(drafts.length <= 1 && shared.length <= 1 && f.currentDraftId === (drafts[0]?.id ?? null) && f.currentSharedId === (shared[0]?.id ?? null), 'data', 'Handover Draft or Shared pointers need review.');
  check(scope.handedOverSummaryId === null || scope.handedOverSummaryId === f.currentSharedId && f.currentDraftId === null, 'data', 'The completed handover does not match its fixed Shared version.');
  return f;
}

/** Internal verified context for D09 mutations; never a normal service response. */
export function resolveHandoverSummaryContext(s: DemoState, registrations: readonly RegistrationRecord[], data: HandoverSummaries, scope: HandoverSummaryScope) {
  const record = registration(s, registrations, scope);
  return { registration: record, family: familyFor(data, scope, record), sourceFingerprint: registrationFingerprint(sourceFrom(record)) };
}

/** Pure final proposal. The D09 service must resolve authorised durable replay first,
 * then save families/versions, audit/event and operation outcome in ONE store update. */
export function proposeHandoverSummary(s: DemoState, registrations: readonly RegistrationRecord[], data: HandoverSummaries, scope: HandoverSummaryScope, request: HandoverSummaryRequest, at = new Date().toISOString()): HandoverSummaryProposal {
  check(request.generation === s.generation && request.contextEpoch === s.workspace.context.epoch, 'cancelled', 'The profile or demo changed. Reload latest.');
  check(hasStaffMode(s,'documents') && request.actorId === staffIdentity(s).id, 'permission', 'Only Documentation Team can prepare or share a handover summary.');
  const allowed = { generate: [], replace: [], save: ['publicNote', 'location', 'sample'], share: [], discard: ['confirmed'] };
  check(exact(request, ['requestId', 'generation', 'contextEpoch', 'actorId', 'action', 'expectedFamilyRevision', 'versionId', 'expectedVersionRevision', 'fields']) && validRequestId(request.requestId) && instant(at) && Object.hasOwn(allowed, request.action) && exact(request.fields, allowed[request.action]), 'validation', 'This handover action contains unsupported fields. Derived identity and evidence are read-only.');
  const r = registration(s, registrations, scope), f = familyFor(data, scope, r);
  check(at >= r.recordedAt, 'validation', 'The handover action time cannot precede its recorded registration.');
  check(scope.handedOverSummaryId === null, 'transition', 'Staff handover is already recorded. Its exact Shared version is fixed; changes are unavailable.');
  const unchanged = (v: HandoverSummaryVersion): HandoverSummaryProposal => ({ summaries: structuredClone(data), outcome: { familyId: v.familyId, versionId: v.id, unchanged: true }, publicEvent: null, audit: null });
  const creating = request.action === 'generate' || request.action === 'replace';
  if (creating) {
    check(request.versionId === undefined && request.expectedVersionRevision === undefined, 'validation', 'Generate or open the case Draft without selecting an older version.');
    if (f?.currentDraftId) return unchanged(data.versions.find(v => v.id === f.currentDraftId)!);
  }
  check(request.expectedFamilyRevision === (f?.revision ?? null), 'stale', 'The handover family changed. Reload latest and retain your unsaved text for review.');
  const next = structuredClone(data);
  let family = f ? next.families.find(x => x.id === f.id)! : null;
  let v: HandoverSummaryVersion;
  let publicEvent: HandoverSummaryProposal['publicEvent'] = null;
  if (creating) {
    check(request.action === 'replace' ? !!f?.currentSharedId : !f?.currentSharedId, 'transition', 'Use Create replacement for a Shared handover summary.');
    if (!family) {
      family = { id: 'HANDOVER-FAMILY-' + scope.caseId, caseId: scope.caseId, bookingId: scope.bookingId, registrationId: r.id, revision: 0, currentDraftId: null, currentSharedId: null };
      next.families.push(family);
    }
    const prior = family.currentSharedId ? next.versions.find(x => x.id === family!.currentSharedId)! : null;
    const source = sourceFrom(r);
    const content: HandoverSummaryContent = {
      format: 1, brand: BRAND.name, descriptor: BRAND.descriptor, credit: BRAND.credit,
      title: 'Demo handover summary', warning: HANDOVER_SUMMARY_WARNING, simulationLabel: 'Demo / Simulated', source,
      publicNote: prior?.content.publicNote ?? '', location: prior?.content.location ?? '', sample: prior?.content.sample ? structuredClone(prior.content.sample) : null,
    };
    v = {
      id: 'HANDOVER-SUMMARY-' + request.requestId, familyId: family.id, caseId: scope.caseId, bookingId: scope.bookingId, registrationId: r.id,
      number: 1 + Math.max(0, ...next.versions.filter(x => x.familyId === family!.id).map(x => x.number)), revision: 0, status: 'Draft',
      generatedAt: at, generatedBy: staffIdentity(s).id, creationRequestId: request.requestId, content,
      contentFingerprint: registrationFingerprint(content), sourceFingerprint: registrationFingerprint(source), publication: null, supersession: null, discard: null,
    };
    check(!next.versions.some(x => x.id === v.id), 'stale', 'Resolve the original request outcome before reusing this identity.');
    next.versions.push(v); family.currentDraftId = v.id;
  } else {
    check(family, 'transition', 'Generate a handover Draft after registration first.');
    const found = next.versions.find(x => x.id === request.versionId);
    check(found && found.familyId === family.id && found.caseId === scope.caseId && found.bookingId === scope.bookingId, 'permission', 'This handover version does not belong to the selected case.');
    v = found;
    check(v.status === 'Draft' && family.currentDraftId === v.id && v.revision === request.expectedVersionRevision, 'stale', 'The current Draft changed. Reload latest and compare your retained input.');
    if (request.action === 'save') {
      if (Object.hasOwn(request.fields, 'publicNote')) { check(demoPlainText(request.fields.publicNote, 500), 'validation', 'Use a plain-text public handover note up to 500 characters; HTML is unavailable.'); v.content.publicNote = request.fields.publicNote.trim(); }
      if (Object.hasOwn(request.fields, 'location')) { check(demoPlainText(request.fields.location, 120), 'validation', 'Use a plain-text fictional handover location up to 120 characters; HTML is unavailable.'); v.content.location = request.fields.location.trim(); }
      if (Object.hasOwn(request.fields, 'sample')) v.content.sample = selectedSample(request.fields.sample);
      const fingerprint = registrationFingerprint(v.content);
      if (fingerprint === v.contentFingerprint) return unchanged(found);
      v.contentFingerprint = fingerprint;
    } else if (request.action === 'discard') {
      check(request.fields.confirmed === true, 'validation', 'Explicitly confirm discarding this unpublished Draft.');
      v.status = 'Discarded'; v.discard = { at, actorId: staffIdentity(s).id, requestId: request.requestId }; family.currentDraftId = null;
    } else {
      check(v.sourceFingerprint === registrationFingerprint(sourceFrom(r)), 'data', 'The frozen registration source changed unexpectedly. Sharing is blocked; preserve the original evidence for review.');
      const previous = next.versions.find(x => x.id === family!.currentSharedId);
      if (previous) { previous.status = 'Superseded'; previous.supersession = { at, requestId: request.requestId, byVersionId: v.id }; previous.revision++; }
      v.status = 'Shared'; v.publication = { at, actorId: staffIdentity(s).id, requestId: request.requestId, customerId: r.customerId, contentFingerprint: v.contentFingerprint };
      family.currentSharedId = v.id; family.currentDraftId = null;
      publicEvent = { id: 'HANDOVER-SHARED-' + request.requestId, caseId: scope.caseId, bookingId: scope.bookingId, summaryId: v.id, at, kind: 'handover-summary-shared' };
    }
    v.revision++;
  }
  family.revision++;
  familyFor(next, scope, r);
  return { summaries: next, outcome: { familyId: family.id, versionId: v.id }, publicEvent, audit: { requestId: request.requestId, actorId: staffIdentity(s).id, caseId: scope.caseId, summaryId: v.id, action: request.action, at } };
}

/** Shared by detail, preview and print lookups; no state changes and no private histories. */
export function handoverSummaryView(s: DemoState, registrations: readonly RegistrationRecord[], data: HandoverSummaries, scope: HandoverSummaryScope, versionId: string) {
  const p = access(s, scope);
  const v = data.versions.find(x => x.id === versionId);
  check(v && v.caseId === scope.caseId && v.bookingId === scope.bookingId, 'permission', 'This handover version does not belong to the selected case and purchase.');
  check(hasStaffMode(s,'documents') || (v.status === 'Shared' || v.status === 'Superseded') && v.publication?.customerId === p.profileId, 'permission', 'Only your actually published handover summaries are available.');
  const r = registration(s, registrations, scope), f = familyFor(data, scope, r);
  check(f && v.familyId === f.id, 'data', 'Handover family is unavailable.');
  return projectHandoverSummary(v, f.currentSharedId === v.id);
}

/** Explicit fields only. Caller must authorise the case/version and validate evidence first. */
export function projectHandoverSummary(v: HandoverSummaryVersion, current: boolean) {
  const c = v.content, source = c.source;
  return {
    id: v.id, number: v.number, revision: v.revision, status: v.status, current,
    generatedAt: v.generatedAt, sharedAt: v.publication?.at ?? null,
    label: v.status === 'Draft' ? 'Draft - not shared' : v.status === 'Discarded' ? 'Discarded - not shared' : v.status === 'Superseded' ? 'Superseded - previously shared' : 'Current Shared version',
    content: {
      format: c.format, brand: c.brand, descriptor: c.descriptor, credit: c.credit, title: c.title, warning: c.warning, simulationLabel: c.simulationLabel,
      source: { bookingId: source.bookingId, customerName: source.customerName, ventureName: source.ventureName, propertyLocation: source.propertyLocation, plotNumber: source.plotNumber, area: source.area, dimensions: source.dimensions, registrationReference: source.registrationReference, registrationRecordedAt: source.registrationRecordedAt },
      publicNote: c.publicNote, location: c.location,
      sample: c.sample ? { id: c.sample.id, version: c.sample.version, label: c.sample.label, text: c.sample.text } : null,
    },
  };
}
export type HandoverSummaryView = ReturnType<typeof handoverSummaryView>;

export function handoverSummaryHistory(s: DemoState, registrations: readonly RegistrationRecord[], data: HandoverSummaries, scope: HandoverSummaryScope) {
  const p = access(s, scope), staff = hasStaffMode(s,'documents');
  return data.versions.filter(v => v.caseId === scope.caseId && v.bookingId === scope.bookingId && (staff || (v.status === 'Shared' || v.status === 'Superseded') && v.publication?.customerId === p.profileId))
    .sort((a, b) => b.number - a.number).map(v => handoverSummaryView(s, registrations, data, scope, v.id));
}
