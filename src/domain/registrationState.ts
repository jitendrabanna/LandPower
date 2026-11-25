import type { DemoState, Purchase } from './types.ts';
import { legacyCompletionIssue } from './registrationLegacy.ts';
import type { RegistrationReadModel } from './registrationReadTypes.ts';
import type { RegistrationAppointmentContext, RegistrationAppointmentRequest } from './registrationAppointments.ts';
import type { RegistrationRecordingRequest } from './registrationCompletion.ts';
import type { HandoverSummaryRequest } from './handoverSummaryTypes.ts';
import type { StaffHandoverRequest, HandoverAcknowledgementRequest } from './handoverCompletionTypes.ts';

type Business<T> = Omit<T, keyof RegistrationAppointmentContext>;
export type RegistrationCommand =
  | { kind: 'begin'; fields: Record<string, never> }
  | { kind: 'note'; fields: { text: string } }
  | { kind: 'appointment'; input: Business<RegistrationAppointmentRequest> }
  | { kind: 'registration'; input: Business<RegistrationRecordingRequest> }
  | { kind: 'summary'; input: Business<HandoverSummaryRequest> }
  | { kind: 'handover'; input: Business<StaffHandoverRequest> }
  | { kind: 'acknowledge'; input: Business<HandoverAcknowledgementRequest> };
export interface RegistrationRequest extends RegistrationAppointmentContext {
  bookingId: string; caseId: string | null; expectedCaseRevision: number | null;
  command: RegistrationCommand;
}
/** Durable identity excludes invocation counters; a resumed invocation captures a fresh counter/signal. */
export type RegistrationIntent = Omit<RegistrationRequest, 'contextEpoch'>;
export type RegistrationErrorCode = 'validation' | 'permission' | 'stale' | 'conflict' | 'simulated' | 'data' | 'storage' | 'cancelled' | 'uncertain';
export type RegistrationResult<T> = { ok: true; value: T } | { ok: false; code: RegistrationErrorCode; message: string };
export interface RegistrationOutcome {
  caseId: string; bookingId: string; unchanged?: true;
  action?: string; at?: string; recordId?: string; reference?: string; recordedAt?: string;
  appointmentId?: string; appointmentRevision?: number;
  familyId?: string; versionId?: string; versionNumber?: number; versionRevision?: number; sharedAt?: string | null;
  handoverId?: string; summaryId?: string; acknowledgementId?: string; acknowledgedAt?: string;
  noteId?: string; noteRevision?: number;
}
export interface RegistrationOperation {
  requestId: string; actorId: string; generation: string; fingerprint: string; at: string;
  /** P10 success records retain their original outcome/fingerprint without inventing missing metadata. */
  outcome?: RegistrationOutcome;
  status?: 'Succeeded' | 'Failed'; intent?: RegistrationIntent; actorRole?: 'documents' | 'customer';
  result?: RegistrationResult<RegistrationOutcome>;
}
export interface RegistrationState extends RegistrationReadModel {
  version: 1; nextAction: 'success' | 'failure';
  notes: { id?: string; revision?: number; caseId: string; appointmentId?: string; text: string; at: string; actorId: string; requestId: string }[];
  operations: RegistrationOperation[];
  recovery: RegistrationIntent[];
}
export const newRegistration = (): RegistrationState => ({ version: 1, nextAction: 'success', cases: [], appointments: [], registrations: [], summaries: { families: [], versions: [] }, completions: { handovers: [], acknowledgements: [] }, notes: [], operations: [], recovery: [] });
export const registrationState = (s: DemoState): RegistrationState => s.registration ?? newRegistration();
/** Orphan records are evidence to review, not permission to manufacture a replacement parent. */
export function validateRegistrationLinks(data: RegistrationReadModel, bookingId: string, purchase?: Purchase): void {
  const cases = data.cases.filter(c => c.bookingId === bookingId);
  if (cases.length > 1) throw new Error('Duplicate coordination cases need review.');
  const c = cases[0];
  if (c && (data.cases.filter(v => v.id === c.id).length !== 1 || purchase && (c.customerId !== purchase.profileId || c.ventureId !== purchase.ventureId || c.plotId !== purchase.plot.id))) throw new Error('Coordination case identity or ownership needs review. Original evidence is retained.');
  const children = [...data.appointments, ...data.registrations, ...data.summaries.families, ...data.summaries.versions, ...data.completions.handovers, ...data.completions.acknowledgements];
  const related = children.filter(v => v.bookingId === bookingId || c && v.caseId === c.id);
  if (related.some(v => !c || v.caseId !== c.id || v.bookingId !== bookingId)) throw new Error('Coordination records have missing or inconsistent case links. Original evidence needs review.');
  if (c && data.summaries.families.some(f => f.caseId === c.id) && !data.registrations.some(r => r.caseId === c.id)) throw new Error('Handover preparation is missing its registration evidence.');
  if (purchase) {
    const issue = legacyCompletionIssue(purchase, data);
    if (issue) throw new Error(issue);
  }
}
/** Repeatable empty extension. Existing business evidence is never seeded, assigned or repaired here. */
export function readRegistrationState(raw: unknown): RegistrationState {
  if (raw === undefined) return newRegistration();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Registration data is unreadable. Original saved data has been retained.');
  const d = raw as RegistrationState;
  if (d.version !== 1 || !['success', 'failure'].includes(d.nextAction) || ![d.cases, d.appointments, d.registrations, d.summaries?.families, d.summaries?.versions, d.completions?.handovers, d.completions?.acknowledgements, d.notes, d.operations].every(Array.isArray)) throw new Error('Unsupported registration data. Original saved data has been retained.');
  if (d.recovery !== undefined && !Array.isArray(d.recovery)) throw new Error('Unreadable registration recovery records. Original data has been retained.');
  // Relationships are checked by scoped reads and mutations; retain inconsistent evidence for review.
  return structuredClone({ ...d, recovery: d.recovery ?? [] });
}
