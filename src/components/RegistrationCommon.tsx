import { staffIdentity } from '../domain/staffAccess.ts';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MockOptions } from '../services/mockRuntime.ts';
import type { RegistrationResult } from '../domain/registrationMutations.ts';
import type { RegistrationCommand, RegistrationRequest, RegistrationIntent, RegistrationOutcome } from '../domain/registrationState.ts';
import type { RegistrationScreen } from '../services/mockRegistrationService.ts';
import { registrationMutation, readRegistrationRecovery, readRegistrationOutcome, dismissRegistrationRecovery } from '../services/mockRegistrationService.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { createRequestId } from '../domain/attempts.ts';
import { RegistrationViewGeneration } from '../services/registrationView.ts';

export function useRegistrationView(key: string) {
  // The object identity also distinguishes A → B → A before a previous reply renders.
  const view = useMemo(() => ({ key, lifetime: new RegistrationViewGeneration() }), [key]);
  useLayoutEffect(() => () => view.lifetime.invalidate(), [view]);
  return view;
}

/** Key comparison happens during render, so an old profile/purchase never flashes before effects run. */
export function useRegistrationRead<T>(key: string, revision: number, reader: (o: MockOptions) => Promise<RegistrationResult<T>>) {
  const view = useRegistrationView(key);
  const [result, setResult] = useState<{ view: typeof view | null; revision: number; value: T | null; error: string }>({ view: null, revision: -1, value: null, error: '' });
  const [retry, setRetry] = useState(0), [pending, setPending] = useState(true), ref = useRef(reader); ref.current = reader;
  useLayoutEffect(() => {
    const invocation = view.lifetime.capture(); setPending(true);
    void ref.current({ signal: invocation.signal }).then(r => {
      if (!invocation.current()) return;
      setResult({ view, revision, value: r.ok ? r.value : null, error: r.ok ? '' : r.message }); setPending(false);
    }).finally(() => {
      invocation.finish();
    });
    return () => { invocation.controller.abort(); invocation.finish(); };
  }, [view, revision, retry]);
  return { value: result.view === view ? result.value : null, error: result.view === view ? result.error : '', loading: pending || result.view !== view || result.revision !== revision, reload: () => setRetry(n => n + 1) };
}
export function useRegistrationAction(store: DemoStore, bookingId: string) {
  const state = store.getSnapshot().data;
  const key = state.generation + ':' + state.workspace.context.epoch + ':' + bookingId;
  const view = useRegistrationView(key);
  type UI = { view: typeof view; busy: boolean; error: string; success: string; local: RegistrationRequest | null; checked: { id: string; result: RegistrationResult<RegistrationOutcome> | null } | null };
  const empty = (): UI => ({ view, busy: false, error: '', success: '', local: null, checked: null });
  const [savedUI, setUI] = useState<UI>(empty);
  const ui = savedUI.view === view ? savedUI : empty();
  const { busy, error, success, local, checked } = ui;
  const patch = (fields: Partial<UI>) => setUI(previous => ({ ...(previous.view === view ? previous : empty()), ...fields }));
  const pending = useRef<ReturnType<RegistrationViewGeneration['capture']> | null>(null);
  const recovery = useRegistrationRead(key, state.revision, o => readRegistrationRecovery(store, bookingId, o));
  const intent = local ?? recovery.value?.intent ?? null;
  const result = intent && checked?.id === intent.requestId ? checked.result : recovery.value?.result ?? null;
  const hasChecked = !!intent && (checked?.id === intent.requestId || recovery.value?.intent.requestId === intent.requestId && !recovery.loading && !recovery.error);
  useLayoutEffect(() => () => { pending.current?.controller.abort(); pending.current = null; }, [view]);
  const invoke = (i: RegistrationIntent): RegistrationRequest => ({ ...i, contextEpoch: store.getSnapshot().data.workspace.context.epoch });
  async function execute(request: RegistrationRequest) {
    if (pending.current?.current()) return false;
    const s = store.getSnapshot().data, invocation = view.lifetime.capture();
    pending.current = invocation; patch({ busy: true, error: '', success: '', local: request, checked: null });
    const current = () => {
      const latest = store.getSnapshot().data;
      return invocation.current() && latest.generation === s.generation && latest.workspace.context.epoch === s.workspace.context.epoch && latest.profileId === s.profileId;
    };
    try {
      const result = await registrationMutation(store, request, { signal: invocation.signal });
      if (!current()) return false;
      if (!result.ok && ['uncertain','storage','cancelled'].includes(result.code)) { patch({ error: result.message }); recovery.reload(); return false; }
      const cleared = dismissRegistrationRecovery(store, request, !result.ok && result.code !== 'simulated');
      if (!cleared.ok) { patch({ error: cleared.message }); recovery.reload(); return false; }
      patch({ local: null }); recovery.reload();
      if (!result.ok) { patch({ error: result.message }); return false; }
      patch({ success: result.value.unchanged ? 'Existing saved record opened.' : 'Saved in this demo.' }); return true;
    } finally {
      if (current() && pending.current === invocation) { pending.current = null; patch({ busy: false }); }
      invocation.finish();
    }
  }
  const blocked = busy || recovery.loading || !!recovery.error || !!intent;
  async function run(source: RegistrationScreen, command: RegistrationCommand) {
    if (blocked || source.purchase.accepted.bookingId !== bookingId) return false;
    const s = store.getSnapshot().data;
    return execute({ requestId: createRequestId(), generation: s.generation, contextEpoch: s.workspace.context.epoch, actorId: s.workspace.context.mode === 'documents' ? staffIdentity(s).id : s.profileId, bookingId, caseId: source.detail?.id ?? null, expectedCaseRevision: source.detail?.revision ?? null, command });
  }
  async function checkOutcome() {
    if (!intent) { recovery.reload(); return; }
    if (pending.current?.current()) return;
    const s = store.getSnapshot().data, invocation = view.lifetime.capture();
    pending.current = invocation; patch({ busy: true });
    try {
      const r = await readRegistrationOutcome(store, intent, { signal: invocation.signal });
      const latest = store.getSnapshot().data;
      if (!invocation.current() || latest.generation !== s.generation || latest.workspace.context.epoch !== s.workspace.context.epoch || latest.profileId !== s.profileId) return;
      if (r.ok) patch({ checked: { id: intent.requestId, result: r.value }, error: '' });
      else patch({ error: r.message });
      recovery.reload();
    } finally {
      if (invocation.current() && pending.current === invocation) { pending.current = null; patch({ busy: false }); }
      invocation.finish();
    }
  }
  function release() {
    if (!intent || busy || !hasChecked || recovery.error) return false;
    const r = dismissRegistrationRecovery(store, invoke(intent), !result);
    if (!r.ok) { patch({ error: r.message }); return false; }
    patch({ local: null, checked: null, error: '', success: result ? (result.ok ? 'Original saved result confirmed.' : 'Original failure confirmed. Review current information before trying again.') : 'Unsaved action cancelled. Review current information before starting a new action.' });
    recovery.reload();
    return true;
  }
  return { run, busy, blocked, error, success, setError: (error: string) => patch({ error }), recovery: {
    visible: !!intent || !!recovery.error, loading: recovery.loading, error: recovery.error,
    checked: hasChecked, result, check: checkOutcome, release,
    resume: async () => intent && hasChecked && !result && !recovery.error ? execute(invoke(intent)) : false,
  } };
}

export function RegistrationRecovery({ action, onResolved }: { action: ReturnType<typeof useRegistrationAction>; onResolved: () => void }) {
  const r = action.recovery;
  if (!r.visible || action.busy) return null;
  return <section className="notice warning" aria-label="Check interrupted action"><strong>{r.result ? (r.result.ok ? 'Original action saved' : 'Original demo action failed') : 'Result not confirmed — check this action'}</strong><p>{r.result ? 'This is the original result. Checking it does not repeat the action. Current purchase information loads separately.' : 'Resolve this purchase’s earlier action before starting another. No external effect occurs independently of the local save.'}</p>{r.error&&<p role="alert">{r.error}</p>}
    <div className="document-actions"><button className="button secondary" disabled={action.busy||r.loading} onClick={()=>void r.check()}>Check this action</button>{r.checked&&!r.error&&!r.loading&&(r.result?<button className="button primary" onClick={()=>{if(r.release())onResolved();}}>Close resolved action</button>:<><button className="button primary" onClick={()=>void r.resume().then(ok=>{if(ok)onResolved();})}>Resume original reviewed action</button><button className="button secondary" onClick={()=>{if(r.release())onResolved();}}>Cancel unsaved action</button></>)}</div>
  </section>;
}
