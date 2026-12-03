import { staffIdentity } from '../domain/staffAccess.ts';
import { hasStaffMode } from '../domain/staffAccess.ts';
import { registrationTerminal, rememberRegistration, clearRegistrationRecovery, registrationRequestKey, requireRequest } from '../domain/registrationRequests.ts';
import type { RegistrationSampleTarget } from '../domain/registrationReadTypes.ts';
import { BRAND } from '../config/brand.ts';
import type { DemoState } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { registrationState, validateRegistrationLinks } from '../domain/registrationState.ts';
import type { RegistrationRequest, RegistrationOutcome, RegistrationIntent } from '../domain/registrationState.ts';
import { applyRegistration, registrationError } from '../domain/registrationMutations.ts';
import type { RegistrationResult } from '../domain/registrationMutations.ts';
import { registrationPurchaseAccess, requireRegistrationAccess as check } from '../domain/registrationAccess.ts';
import { registrationPurchaseContext } from '../domain/registrationPurchaseContext.ts';
import { registrationCaseRead, registrationHandoverSummaryRead, registrationPublicHistory, registrationSampleRead } from '../domain/registrationReads.ts';
import { reviewRegistrationEvidence } from '../domain/registrationEvidence.ts';
import { reviewStaffHandover } from '../domain/handoverCompletion.ts';
import { runMockRequest } from './mockRuntime.ts';
import type { MockOptions } from './mockRuntime.ts';

export function registrationScreen(s: DemoState, bookingId: string, at = new Date().toISOString()) {
  const purchase = registrationPurchaseAccess(s, bookingId);
  const data = registrationState(s), cases = data.cases.filter(c => c.bookingId === bookingId);
  validateRegistrationLinks(data, bookingId, purchase);
  check(cases.length <= 1, 'data', 'Duplicate coordination cases need review.');
  const c = cases[0], detail = c ? registrationCaseRead(s, data, { caseId: c.id, bookingId }, at) : null;
  const f = c ? data.summaries.families.find(f => f.caseId === c.id) : undefined;
  return {
    purchase: detail?.purchase ?? registrationPurchaseContext(s, bookingId, at), detail,
    staff: hasStaffMode(s,'documents') ? {
      familyRevision: f?.revision ?? null,
      appointmentRevisions: (detail?.appointments ?? []).map(a => ({ id: a.id, revision: data.appointments.find(v => v.id === a.id)!.revision })),
      notes: data.notes.filter(n => n.caseId === c?.id).map(n => ({ text: n.text, at: n.at })),
    } : null,
  };
}
export type RegistrationScreen = ReturnType<typeof registrationScreen>;
async function read<T>(store: DemoStore, options: MockOptions, select: (s: DemoState, at: string) => T): Promise<RegistrationResult<T>> {
  const start = store.getSnapshot().data;
  try { return await runMockRequest(store, options, () => {
    const latest = store.refresh();
    if (latest.error) return { ok: false as const, code: 'storage', message: latest.error };
    if (latest.data.generation !== start.generation || latest.data.workspace.context.epoch !== start.workspace.context.epoch || latest.data.profileId !== start.profileId) return { ok: false as const, code: 'cancelled', message: 'Profile changed. Reload the selected purchase.' };
    try { return { ok: true as const, value: structuredClone(select(latest.data, options.now?.() ?? new Date().toISOString())) }; } catch (error) { return registrationError(error); }
  }, { generation: start.generation, profileId: start.profileId, contextEpoch: start.workspace.context.epoch }); } catch { return { ok: false, code: 'cancelled', message: 'Loading was cancelled because the profile or demo changed.' }; }
}
export const readRegistrationScreen = (store: DemoStore, bookingId: string, options: MockOptions) => read(store, options, (s, at) => registrationScreen(s, bookingId, at));
export const readRegistrationList = (store: DemoStore, options: MockOptions) => read(store, options, (s, at) => {
  check(hasStaffMode(s,'documents'), 'permission', 'Documentation Team mode is required.');
  return s.purchases.map(p => {
    try { const v = registrationScreen(s, p.id, at); return { bookingId: p.id, ventureId: p.ventureId, customer: v.purchase.accepted.customerName, venture: v.purchase.accepted.ventureName, plot: v.purchase.accepted.plotNumber, registration: v.detail?.registration?.status ?? (v.detail ? 'Preparing' : 'Not started'), readiness: v.purchase.readiness.label, appointment: v.detail?.appointments.find(a => a.status === 'Planned')?.displayTime ?? 'No active appointment', handover: v.detail?.completion.status ?? 'Not recorded', issue: '' }; }
    catch { return { bookingId: p.id, ventureId: p.ventureId, customer: p.customer.name, venture: p.venture.name, plot: p.plot.id, registration: 'Data needs review', readiness: 'Data unavailable - needs review', appointment: 'Unavailable', handover: 'Unavailable', issue: 'Saved purchase or coordination evidence needs review. Original records are retained.' }; }
  });
});
export const readRegistrationReview = (store: DemoStore, bookingId: string, options: MockOptions) => read(store, options, (s, at) => {
  check(hasStaffMode(s,'documents'), 'permission', 'Documentation Team mode is required.');
  const screen = registrationScreen(s, bookingId, at);
  return { screen, evidence: reviewRegistrationEvidence(s, bookingId, at) };
});
export const readHandoverReview = (store: DemoStore, bookingId: string, options: MockOptions) => read(store, options, (s, at) => {
  const view = registrationScreen(s, bookingId, at), data = registrationState(s);
  check(view.detail, 'validation', 'Begin registration preparation first.');
  return reviewStaffHandover(s, data.registrations, data.summaries, data.completions, { caseId: view.detail.id, bookingId, revision: view.detail.revision }, at);
});
export const readHandoverSummary = (store: DemoStore, bookingId: string, caseId: string, summaryId: string, options: MockOptions) => read(store, options, s => registrationHandoverSummaryRead(s, registrationState(s), { caseId, bookingId }, summaryId));
export const readHandoverAcknowledgementReview = (store: DemoStore, bookingId: string, options: MockOptions) => read(store, options, s => {
  const screen = registrationScreen(s, bookingId), data = registrationState(s);
  check(s.workspace.context.mode === 'customer' && screen.detail?.completion.handover, 'permission', 'Owned recorded handover is required.');
  const h = data.completions.handovers.find(h => h.id === screen.detail!.completion.handover!.id)!;
  return { screen, terms: { caseId: h.caseId, bookingId, handoverId: h.id, handoverFingerprint: h.integrity, summaryId: h.summary.id, summaryFingerprint: h.summary.contentFingerprint } };
});

/** Explicitly scoped technical recovery; normal case/timeline/print responses never include intents. */
export const readRegistrationOutcome = (store: DemoStore, intent: RegistrationIntent, options: MockOptions) => read(store, options, s => registrationTerminal(s, intent));
export const readRegistrationRecovery = (store: DemoStore, bookingId: string, options: MockOptions) => read(store, options, s => {
  registrationPurchaseAccess(s, bookingId);
  const actorId = hasStaffMode(s,'documents') ? staffIdentity(s).id : s.profileId;
  const handles = (registrationState(s).recovery ?? []).filter(h => h.actorId === actorId && h.bookingId === bookingId);
  requireRequest(handles.length <= 1, 'data', 'Conflicting recovery handles need review.');
  return handles[0] ? { intent: handles[0], result: registrationTerminal(s, handles[0]) } : null;
});
export const readRegistrationTimeline = (store: DemoStore, bookingId: string, caseId: string, options: MockOptions) => read(store, options, (s, at) => registrationPublicHistory(s, registrationState(s), { bookingId, caseId }, at));
export const previewRegistrationSample = (store: DemoStore, bookingId: string, caseId: string, sample: RegistrationSampleTarget, options: MockOptions) => read(store, options, s => registrationSampleRead(s, registrationState(s), { bookingId, caseId }, sample));
const uncertain = (): RegistrationResult<never> => ({ ok: false, code: 'uncertain', message: 'Result not confirmed. Check this original action before starting another. No external side effect occurs independently of the coherent local save.' });

export function dismissRegistrationRecovery(store: DemoStore, request: RegistrationRequest, cancelUncommitted = false): RegistrationResult<null> {
  try {
    if(store.remote)return registrationTerminal(store.getSnapshot().data,request)||store.remote.confirmed(request)?{ok:true,value:null}:uncertain();
    let error: RegistrationResult<never> | null = null;
    store.update(s => { try { return clearRegistrationRecovery(s, request, cancelUncommitted); } catch (e) { error = registrationError(e); return s; } });
    return error ?? { ok: true, value: null };
  } catch { return uncertain(); }
}
export async function registrationMutation(store: DemoStore, request: RegistrationRequest, options: MockOptions): Promise<RegistrationResult<RegistrationOutcome>> {
  if(store.remote)return store.remote.call('registration',request,options.signal);
  // Capture immutable business input now; the signal is this invocation's active case/view token.
  const captured = structuredClone(request), start = store.getSnapshot().data;
  if (options.signal.aborted) return { ok: false, code: 'cancelled', message: 'The active view closed.' };
  try {
    let rejected: RegistrationResult<RegistrationOutcome> | null = null;
    store.update(s => {
      try {
        requireRequest(captured.contextEpoch === s.workspace.context.epoch, 'cancelled', 'The profile changed.');
        if (registrationTerminal(s, captured)) return s;
        const existing = (registrationState(s).recovery ?? []).find(h => h.requestId === captured.requestId);
        if (!existing) {
          const preview = applyRegistration(s, captured, options.now?.() ?? new Date().toISOString());
          if (!preview.result.ok && preview.result.code !== 'simulated') { rejected = preview.result; return s; }
        }
        return rememberRegistration(s, captured);
      } catch (error) { rejected = registrationError(error); return s; }
    });
    if (rejected) return rejected;
  } catch { return uncertain(); }
  try {
    return await runMockRequest(store, options, async signal => {
      const commit = (): RegistrationResult<RegistrationOutcome> => {
        if (signal.aborted) return { ok: false, code: 'cancelled', message: 'View changed. Check this action when returning to its original purchase.' };
        let result: RegistrationResult<RegistrationOutcome> = uncertain();
        store.update(s => {
          try {
            requireRequest(!signal.aborted && captured.contextEpoch === s.workspace.context.epoch && captured.generation === s.generation, 'cancelled', 'The active view, profile or demo changed.');
            const terminal = registrationTerminal(s, captured);
            if (terminal) { result = terminal; return s; }
            requireRequest((registrationState(s).recovery ?? []).some(h => h.requestId === captured.requestId && registrationRequestKey(h) === registrationRequestKey(captured)), 'cancelled', 'This uncommitted action was cancelled. Review a fresh action.');
            const proposed = applyRegistration(s, captured, options.now?.() ?? new Date().toISOString());
            result = proposed.result;
            // A known validation rejection has no terminal result or business side effect.
            return !result.ok && result.code !== 'simulated' ? clearRegistrationRecovery(proposed.state, captured, true) : proposed.state;
          } catch (error) { result = registrationError(error); return s; }
        });
        return result;
      };
      return globalThis.navigator?.locks ? navigator.locks.request(BRAND.storageKey, { signal }, commit) : commit();
    }, { generation: captured.generation, profileId: start.profileId, contextEpoch: captured.contextEpoch });
  } catch (error) {
    return error instanceof DOMException && error.name === 'AbortError'
      ? { ok: false, code: 'cancelled', message: 'View/profile changed. Resolve this original action when returning; it has not been retargeted.' }
      : uncertain();
  }
}
