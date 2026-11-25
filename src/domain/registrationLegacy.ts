import type { Purchase } from './types.ts';
import type { RegistrationReadModel } from './registrationReadTypes.ts';

type Milestone = 'registration' | 'handover' | 'acknowledgement';
const keys: Record<Milestone, string[]> = {
  registration: ['registration', 'registrationStatus', 'registrationState', 'registrationComplete', 'registrationCompleted', 'registrationRecorded', 'isRegistered', 'registered'],
  handover: ['handover', 'handoverStatus', 'handoverState', 'handoverComplete', 'handoverCompleted', 'handoverRecorded', 'isHandedOver', 'handedOver'],
  acknowledgement: ['handoverAcknowledgement', 'handoverAcknowledgementStatus', 'handoverAcknowledged', 'customerAcknowledged'],
};
function completed(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') return /^(true|1|complete|completed|done|registered|recorded|handed over|acknowledged|registration recorded(?: \(demo\))?|handover recorded(?: \(demo\))?|acknowledged by customer)$/i.test(value.trim());
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return ['status', 'state', 'complete', 'completed', 'recorded', 'acknowledged'].some(k => typeof v[k] !== 'object' && completed(v[k]));
}
/** Only explicitly named milestone fields are inspected, never free text, payments or loan flags.
 * Flags are retained as input evidence, not converted into D09 business records. Full frozen
 * record validation still occurs through the normal scoped registration/handover readers. */
export function legacyCompletionIssue(p: Purchase, data: RegistrationReadModel): string | null {
  const c = data.cases.find(c => c.bookingId === p.id);
  const sources = [p, ...(c ? [c] : [])] as unknown as Record<string, unknown>[];
  const claims = (Object.keys(keys) as Milestone[]).filter(m => sources.some(v => keys[m].some(k => completed(v[k]))));
  // An unversioned case-wide Complete flag cannot stand in for the final acknowledgement.
  if (c && ['complete', 'completed', 'status', 'state'].some(k => completed((c as unknown as Record<string, unknown>)[k]))) claims.push('acknowledgement');
  const r = c && data.registrations.find(r => r.caseId === c.id && r.bookingId === p.id && r.customerId === p.profileId);
  const h = r && data.completions.handovers.find(h => h.caseId === c!.id && h.bookingId === p.id && h.customerId === p.profileId && h.registration.id === r.id);
  const a = h && data.completions.acknowledgements.find(a => a.caseId === c!.id && a.bookingId === p.id && a.customerId === p.profileId && a.handoverId === h.id && a.summaryId === h.summary.id);
  if (claims.some(m => m === 'registration' ? !r : m === 'handover' ? !h : !a)) return 'A legacy registration/handover completion flag has no matching completion evidence. Original values are retained; this purchase needs review. No milestone has been inferred.';
  return null;
}
