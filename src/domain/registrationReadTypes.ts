import type { ProfileId, VentureId } from './types.ts';
import type { RegistrationAppointment } from './registrationAppointments.ts';
import type { RegistrationRecord } from './registrationCompletion.ts';
import type { HandoverSummaries } from './handoverSummaryTypes.ts';
import type { HandoverCompletions } from './handoverCompletionTypes.ts';

export interface RegistrationCoordinationCase {
  id: string; bookingId: string; customerId: ProfileId; ventureId: VentureId; plotId: string;
  createdAt: string; createdBy: string; revision: number;
}
/** Internal selectors input from one latest saved dataset. This is not a parallel store. */
export interface RegistrationReadModel {
  cases: RegistrationCoordinationCase[];
  appointments: RegistrationAppointment[];
  registrations: RegistrationRecord[];
  summaries: HandoverSummaries;
  completions: HandoverCompletions;
}
export interface RegistrationReadTarget { caseId: string; bookingId: string }
export type RegistrationSampleTarget =
  | { kind: 'registration-confirmation'; recordId: string; assetId: string; assetVersion: number }
  | { kind: 'handover-information'; summaryId: string; assetId: string; assetVersion: number };
