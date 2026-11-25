import type { RegistrationAppointmentContext } from './registrationAppointments.ts';
import type { HandoverSummaryVersion } from './handoverSummaryTypes.ts';
import type { ProfileId, VentureId } from './types.ts';

export interface StaffHandoverRecord {
  id: string; format: 1; generation: string;
  caseId: string; bookingId: string; customerId: ProfileId; ventureId: VentureId; plotId: string;
  registration: { id: string; reference: string; recordedAt: string; fingerprint: string; evidenceFingerprint: string };
  summary: HandoverSummaryVersion;
  recordedAt: string; actorId: string; requestId: string; requestFingerprint: string;
  integrity: string;
}
export interface HandoverAcknowledgement {
  id: string; format: 1; generation: string;
  caseId: string; bookingId: string; customerId: ProfileId;
  handoverId: string; summaryId: string; handoverFingerprint: string; summaryFingerprint: string;
  at: string; actorId: ProfileId; requestId: string; requestFingerprint: string;
  wordingVersion: 'demo-handover-viewed:v1'; wording: string; warning: string; integrity: string;
}
export interface HandoverCompletions { handovers: StaffHandoverRecord[]; acknowledgements: HandoverAcknowledgement[] }
/** Resolve this from the latest coordination case, never editable form fields. */
export interface HandoverCompletionScope { caseId: string; bookingId: string; revision: number }
export interface StaffHandoverRequest extends RegistrationAppointmentContext {
  action: 'record-handover'; caseId: string; bookingId: string;
  registrationId: string; registrationFingerprint: string;
  summaryId: string; summaryFingerprint: string;
  expectedCaseRevision: number; expectedFamilyRevision: number; expectedSummaryRevision: number;
  fields: { confirmed: boolean };
}
export interface HandoverAcknowledgementRequest extends RegistrationAppointmentContext {
  action: 'acknowledge-handover'; caseId: string; bookingId: string;
  handoverId: string; handoverFingerprint: string; summaryId: string; summaryFingerprint: string;
  fields: { confirmed: boolean };
}
export type HandoverCompletionRequest = StaffHandoverRequest | HandoverAcknowledgementRequest;
export interface HandoverCompletionEvent {
  id: string; caseId: string; bookingId: string; at: string;
  kind: 'handover-recorded' | 'handover-acknowledged';
  handoverId: string; summaryId: string; acknowledgementId?: string;
  /** Preserve this causal link and append order when prerequisite timestamps are equal. */
  predecessorEventId: string;
}
export interface HandoverCompletionProposal {
  completions: HandoverCompletions;
  outcome: { handoverId: string; summaryId: string; recordedAt: string; acknowledgementId?: string; acknowledgedAt?: string };
  event: HandoverCompletionEvent | null;
  replayed?: true; unchanged?: true;
}
