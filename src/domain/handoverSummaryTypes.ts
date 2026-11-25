import type { RegistrationAppointmentContext } from './registrationAppointments.ts';
import type { ProfileId, VentureId } from './types.ts';

export interface HandoverSummarySource {
  bookingId: string; customerId: ProfileId; customerName: string;
  ventureId: VentureId; ventureName: string; propertyLocation: string;
  plotId: string; plotNumber: string; area: number; dimensions: string;
  registrationId: string; registrationReference: string; registrationRecordedAt: string;
}
export interface HandoverInformationSample { id: string; version: number; label: string; text: string }
export interface HandoverSummaryContent {
  format: 1; brand: string; descriptor: string; credit: string;
  title: string; warning: string; simulationLabel: string;
  source: HandoverSummarySource;
  publicNote: string; location: string; sample: HandoverInformationSample | null;
}
export interface HandoverSummaryFamily {
  id: string; caseId: string; bookingId: string; registrationId: string;
  revision: number; currentDraftId: string | null; currentSharedId: string | null;
}
export interface HandoverSummaryVersion {
  id: string; familyId: string; caseId: string; bookingId: string; registrationId: string;
  number: number; revision: number; status: 'Draft' | 'Shared' | 'Superseded' | 'Discarded';
  generatedAt: string; generatedBy: string; creationRequestId: string;
  content: HandoverSummaryContent; contentFingerprint: string; sourceFingerprint: string;
  publication: null | { at: string; actorId: string; requestId: string; customerId: ProfileId; contentFingerprint: string };
  supersession: null | { at: string; requestId: string; byVersionId: string };
  discard: null | { at: string; actorId: string; requestId: string };
}
export interface HandoverSummaries { families: HandoverSummaryFamily[]; versions: HandoverSummaryVersion[] }
/** Internal scope must be resolved from the latest case and immutable staff handover record. */
export interface HandoverSummaryScope { caseId: string; bookingId: string; handedOverSummaryId: string | null }
export type HandoverSummaryAction = 'generate' | 'replace' | 'save' | 'share' | 'discard';
export interface HandoverSummaryRequest extends RegistrationAppointmentContext {
  action: HandoverSummaryAction; expectedFamilyRevision: number | null;
  versionId?: string; expectedVersionRevision?: number;
  fields: Record<string, unknown>;
}
export interface HandoverSummaryProposal {
  summaries: HandoverSummaries;
  outcome: { familyId: string; versionId: string; unchanged?: true };
  publicEvent: null | { id: string; caseId: string; bookingId: string; summaryId: string; at: string; kind: 'handover-summary-shared' };
  audit: null | { requestId: string; actorId: string; caseId: string; summaryId: string; action: HandoverSummaryAction; at: string };
}
