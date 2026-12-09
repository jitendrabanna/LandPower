import { linkedPurchase, sourceOwner } from './bankAccess.ts';
import { bankRoute, bankState } from './bankShared.ts';
import { readBankState } from '../persistence/bankStorage.ts';
import { plotNumber } from './catalog.ts';
import { registrationReadiness } from './registrationReadiness.ts';
import { registrationPurchaseAccess } from './registrationAccess.ts';
import type { DemoState, Purchase } from './types.ts';
import type { BankReferral, LoanStage } from './bankTypes.ts';

/** Only identity/stage/update information crosses the D08 → D09 boundary. */
export interface RegistrationBankStatus {
  referralId: string; reference: string; bank: { name: string; marker: 'Demo routing' };
  stage: string; lastKnownUpdate: { at: string; source: 'Mock bank adapter' } | null;
  availability: 'Not submitted' | 'Last known update available' | 'Latest update unavailable';
  lastRefreshAt: string | null;
}
function bankStatus(s: DemoState, r: BankReferral): RegistrationBankStatus {
  const d = bankState(s), events = d.bankEvents.filter(e => e.referralId === r.id).sort((a, b) => a.sourceSequence - b.sourceSequence);
  const transitions: Record<string, LoanStage> = { 'submission-accepted': 'Submitted', 'review-started': 'Under review', 'query-raised': 'More information required', 'query-response-accepted': 'Under review', sanctioned: 'Sanctioned', declined: 'Declined' };
  const stateEvent = events.findLast(e => e.data.type !== 'disbursement-reported');
  if (r.stage !== (stateEvent ? transitions[stateEvent.data.type] : 'Draft')) throw Error('Bank stage evidence is inconsistent.');
  if (events.length ? r.lastBankUpdate?.source !== 'Mock bank adapter' || r.lastBankUpdate.at !== events.at(-1)!.occurredAt : r.lastBankUpdate !== null) throw Error('Bank update evidence is inconsistent.');
  if (r.lastRefresh && (!Number.isFinite(Date.parse(r.lastRefresh.at)) || !['Updated', 'No new update', 'Unavailable'].includes(r.lastRefresh.result))) throw Error('Bank refresh evidence is inconsistent.');
  const route = bankRoute(r.bankId);
  return {
    referralId: r.id, reference: r.reference, bank: { name: route.name, marker: route.marker },
    stage: r.stage === 'Draft' ? 'Draft - bank referral not submitted' : r.stage + ' (Demo)',
    lastKnownUpdate: r.lastBankUpdate ? { at: r.lastBankUpdate.at, source: 'Mock bank adapter' } : null,
    availability: r.lastRefresh?.result === 'Unavailable' ? 'Latest update unavailable' : r.stage === 'Draft' ? 'Not submitted' : 'Last known update available',
    lastRefreshAt: r.lastRefresh?.at ?? null,
  };
}
export function registrationBankStatuses(s: DemoState, bookingId: string) {
  return validatedPurchaseBankStatuses(s, registrationPurchaseAccess(s, bookingId));
}
/** Internal evidence projection. Call only after the module's explicit parent/owner access check. */
export function validatedPurchaseBankStatuses(s: DemoState, p: Purchase):ReturnType<typeof computeBankStatuses> {
  if(s.serverView?.bankStatuses?.[p.id])return structuredClone(s.serverView.bankStatuses[p.id]);
  return computeBankStatuses(s,p);
}
function computeBankStatuses(s:DemoState,p:Purchase){
  const refs: RegistrationBankStatus[] = [];
  let issue: string | null = null;
  try {
    // Reuse existing D08 evidence validation, without changing the role or calling a broad bank read.
    readBankState(s.bankLoans);
    const candidates = bankState(s).referrals.filter(r => r.origin.kind === 'booking' && r.origin.id === p.id || r.bookingLink?.bookingId === p.id || r.origin.kind === 'enquiry' && (r.origin.id === p.enquiryId || s.sales.enquiries.some(e => e.id === r.origin.id && e.linkedPurchaseId === p.id)));
    for (const r of candidates) {
      try {
        const owner = sourceOwner(s, r.origin), linked = linkedPurchase(s, r);
        if (owner.customerId !== r.customerId || owner.ventureId !== r.ventureId || owner.plotId !== r.plotId || linked?.id !== p.id || linked.profileId !== p.profileId || r.origin.kind === 'booking' && r.origin.id !== p.id) throw Error('Invalid referral relationship.');
        refs.push(bankStatus(s, r));
      } catch { issue = 'Some linked bank status is unavailable - relationships or saved evidence need review.'; }
    }
  } catch { issue = 'Bank status is unavailable - saved referral evidence needs review.'; }
  const legacy = p.loanRequest;
  const validLegacy = legacy && legacy.bookingId === p.id && legacy.profileId === p.profileId && legacy.ventureId === p.ventureId && legacy.plotId === p.plot.id && ['Demo Bank A', 'Demo Bank B'].includes(legacy.bank) && Number.isFinite(Date.parse(legacy.createdAt));
  return {
    referrals: refs, issue,
    legacyAssistance: validLegacy ? { bank: legacy.bank, requestedAt: legacy.createdAt, label: 'Assistance requested - this legacy record does not establish bank submission.' } : null,
    legacyIssue: legacy && !validLegacy ? 'Legacy assistance context needs review.' : null,
  };
}
/** Accepted context and narrow D07/D08 summaries, never a purchase/ledger/packet object. */
export function registrationPurchaseContext(s: DemoState, bookingId: string, at = new Date().toISOString()) {
  const p = registrationPurchaseAccess(s, bookingId), ready = registrationReadiness(s, bookingId, at), f = ready.conditions.financial;
  const absent = 'Not captured in original booking';
  return {
    accepted: { bookingId: p.id, confirmedAt: p.createdAt, customerName: p.customer?.name || absent, ventureName: p.venture?.name || p.ventureId, propertyLocation: p.venture?.location || absent, plotNumber: plotNumber(p.plot) || p.plot.id, area: p.plot.area, dimensions: p.plot.dimensions || absent },
    financial: { acceptedSaleAmount: f.total, verifiedCollected: f.collected, verifiedOutstanding: f.outstanding, evidenceValid: f.state !== 'unavailable', schedule: f.schedule, reason: f.reason },
    readiness: ready, banks: registrationBankStatuses(s, bookingId),
  };
}
