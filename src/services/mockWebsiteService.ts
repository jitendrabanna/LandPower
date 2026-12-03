import { staffInvocation, sameStaffInvocation, staffIdentity } from '../domain/staffAccess.ts';
import type { StaffInvocation } from '../domain/staffAccess.ts';
import { BRAND } from '../config/brand.ts';
import type { DemoState } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import type { WebsiteScope, WebsiteInvocation, WebsiteOutcome, WebsiteResult, WebsitePreviewDto, WebsiteIntent } from '../domain/websiteTypes.ts';
import { WebsiteIssue, websiteCheck as check, websiteRole, websiteScope, websiteState, websiteKey, websiteError } from '../domain/websiteState.ts';
import { readWebsiteAuthoring, readWebsiteHistory, readWebsitePreview, readWebsiteVersion, resolveWebsitePublic } from '../domain/websiteReads.ts';
import { applyWebsite, websiteTerminal, rememberWebsite, clearWebsiteRecovery } from '../domain/websiteMutations.ts';
import { runMockRequest } from './mockRuntime.ts';
import type { MockOptions } from './mockRuntime.ts';

/** An ephemeral, exact editor lifetime; closing it clears private review grants. */
export class WebsiteEditorSession {
  readonly viewId = crypto.randomUUID();
  private access:StaffInvocation|null;
  private unsubscribe:(()=>void)|undefined;
  readonly scope: WebsiteScope; readonly epoch: number; readonly generation: string;
  private store: DemoStore; private controller = new AbortController(); private reviews = new Set<string>();
  constructor(store: DemoStore, scope: WebsiteScope) {
    const s = store.getSnapshot().data; websiteRole(s);
    this.access=staffInvocation(s); this.store = store; this.scope = websiteScope(s, scope); this.epoch = s.workspace.context.epoch; this.generation = s.generation;
    this.unsubscribe=store.subscribe(()=>{try{this.assert(store,store.getSnapshot().data,this.scope);}catch{this.close();}});
  }
  get signal() { return this.controller.signal; }
  close() { this.controller.abort(); this.reviews.clear(); this.unsubscribe?.(); }
  assert(store: DemoStore, s: DemoState, scope: WebsiteScope) {
    websiteRole(s);
    check(sameStaffInvocation(s,this.access) && store === this.store && !this.signal.aborted && this.generation === s.generation && this.epoch === s.workspace.context.epoch && websiteKey(this.scope) === websiteKey(scope), 'cancelled', 'This editor is no longer current. Reopen the selected family.');
  }
  review(preview: WebsitePreviewDto) { this.reviews.add(websiteKey(preview.review)); }
  reviewed(r: WebsiteInvocation) { return this.reviews.has(websiteKey(r.review)); }
  invalidateReview() { this.reviews.clear(); }
}
interface WebsiteStaffOptions extends MockOptions { editor: WebsiteEditorSession }
const unavailable = (): WebsiteResult<never> => ({ ok: false, code: 'uncertain', message: 'Result not confirmed — check this original website action before another save. No publication occurs independently of the coherent local commit.' });
const error = (e: unknown): WebsiteResult<never> => e instanceof DOMException && e.name === 'AbortError' ? { ok: false, code: 'cancelled', message: 'The website view changed. Reload current information.' } : websiteError(e);
const combine = (options: WebsiteStaffOptions): MockOptions => ({ ...options, signal: AbortSignal.any([options.signal, options.editor.signal]) });
async function staffRead<T>(store: DemoStore, scope: WebsiteScope, options: WebsiteStaffOptions, selector: (s: DemoState) => T): Promise<WebsiteResult<T>> {
  const start = store.getSnapshot().data;
  try {
    options.editor.assert(store, start, scope);
    return await runMockRequest(store, combine(options), () => {
      const s = store.readForReport(); options.editor.assert(store, s, scope);
      return { ok: true, value: structuredClone(selector(s)) } as const;
    }, { generation: start.generation, profileId: start.profileId, contextEpoch: start.workspace.context.epoch });
  } catch (e) { return error(e); }
}
export const loadWebsiteAuthoring = (store: DemoStore, scope: WebsiteScope, options: WebsiteStaffOptions) => staffRead(store, scope, options, s => readWebsiteAuthoring(s, scope));
export const loadWebsiteHistory = (store: DemoStore, scope: WebsiteScope, options: WebsiteStaffOptions) => staffRead(store, scope, options, s => readWebsiteHistory(s, scope));
export const loadWebsiteVersion = (store: DemoStore, scope: WebsiteScope, versionId: string, options: WebsiteStaffOptions) => staffRead(store, scope, options, s => readWebsiteVersion(s, scope, versionId));
export async function loadWebsitePreview(store: DemoStore, scope: WebsiteScope, versionId: string, revision: number, options: WebsiteStaffOptions) {
  const result = await staffRead(store, scope, options, s => readWebsitePreview(s, scope, versionId, revision));
  if (result.ok) { try { options.editor.assert(store, store.getSnapshot().data, scope); options.editor.review(result.value); } catch (e) { return error(e); } }
  return result;
}
export const loadWebsiteRecovery = (store: DemoStore, scope: WebsiteScope, options: WebsiteStaffOptions) => staffRead(store, scope, options, s => websiteState(s).recovery.filter(h => h.generation === s.generation && h.scope.familyId === scope.familyId && h.actorId === staffIdentity(s).id).map(intent => ({ intent: structuredClone(intent), outcome: websiteTerminal(s, { ...intent, contextEpoch: s.workspace.context.epoch }) })));
export const loadWebsiteOutcome = (store: DemoStore, intent: WebsiteIntent, options: WebsiteStaffOptions) => staffRead(store, intent.scope, options, s => websiteTerminal(s, { ...intent, contextEpoch: s.workspace.context.epoch }));

const inFlight = new WeakMap<DemoStore, Map<string, { key: string; editor: WebsiteEditorSession; promise: Promise<WebsiteResult<WebsiteOutcome>> }>>();
export function mutateWebsite(store: DemoStore, input: WebsiteInvocation, options: WebsiteStaffOptions): Promise<WebsiteResult<WebsiteOutcome>> {
  if(store.remote){try{options.editor.assert(store,store.getSnapshot().data,input.scope);if(input.action==='publish'&&!options.editor.reviewed(input))return Promise.resolve({ok:false,code:'conflict',message:'Preview this exact saved Draft before publishing.'});return store.remote.call('website',input,options.signal);}catch(e){return Promise.resolve(error(e));}}
  let running = inFlight.get(store); if (!running) { running = new Map(); inFlight.set(store, running); }
  const key = websiteKey(input), old = running.get(input.operationId);
  if (old) {
    if (old.key !== key) return Promise.resolve({ ok: false, code: 'conflict', message: 'This pending operation ID has different content.' });
    if (old.editor === options.editor && !options.editor.signal.aborted) return old.promise;
  }
  const promise = executeWebsite(store, input, options).finally(() => { if (running!.get(input.operationId)?.promise === promise) running!.delete(input.operationId); });
  running.set(input.operationId, { key, editor: options.editor, promise }); return promise;
}
async function executeWebsite(store: DemoStore, input: WebsiteInvocation, options: WebsiteStaffOptions): Promise<WebsiteResult<WebsiteOutcome>> {
  const r = structuredClone(input), start = store.getSnapshot().data;
  try {
    options.editor.assert(store, start, r.scope); check(!options.signal.aborted, 'cancelled', 'This editor request was cancelled.');
    let initial: WebsiteResult<WebsiteOutcome> | null = null;
    store.update(s => {
      try {
      options.editor.assert(store, s, r.scope);
      const replay = websiteTerminal(s, r); if (replay) return s;
      if (r.action === 'publish') check(options.editor.reviewed(r), 'conflict', 'Preview this exact saved Draft before publishing.');
      const preview = applyWebsite(s, r, options.now?.() ?? new Date().toISOString());
      if (!preview.result.ok && preview.result.code !== 'simulated' || preview.result.ok && preview.result.value.unchanged) { initial = preview.result; return s; }
      return rememberWebsite(s, r);
      } catch (e) { if (e instanceof WebsiteIssue) { initial = websiteError(e); return s; } throw e; }
    }, { requireExisting: true });
    if (initial) return initial;
    return await runMockRequest(store, combine(options), signal => {
      const commit = () => {
        let result: WebsiteResult<WebsiteOutcome> = { ok: false, code: 'unavailable', message: 'Website save is unavailable.' };
        store.update(s => {
          try {
          check(!signal.aborted, 'cancelled', 'This editor is no longer current.'); options.editor.assert(store, s, r.scope);
          const replay = websiteTerminal(s, r);
          if (replay) { result = replay; return s; }
          if (r.action === 'publish') check(options.editor.reviewed(r), 'conflict', 'Preview this saved Draft again before publishing.');
          const next = applyWebsite(s, r, options.now?.() ?? new Date().toISOString()); result = next.result;
          return !result.ok && result.code !== 'simulated' ? clearWebsiteRecovery(s, r) : next.state;
          } catch (e) { if (e instanceof WebsiteIssue) { result = websiteError(e); return s; } throw e; }
        }, { requireExisting: true });
        return result;
      };
      return globalThis.navigator?.locks ? navigator.locks.request(BRAND.storageKey, { signal }, commit) : commit();
    }, { generation: r.generation, profileId: start.profileId, contextEpoch: r.contextEpoch });
  } catch (e) { return store.getSnapshot().error ? unavailable() : error(e); }
}
export function releaseWebsiteRecovery(store: DemoStore, intent: WebsiteIntent, editor: WebsiteEditorSession): WebsiteResult<true> {
  try { if(store.remote){editor.assert(store,store.getSnapshot().data,intent.scope);return websiteTerminal(store.getSnapshot().data,{...intent,contextEpoch:store.getSnapshot().data.workspace.context.epoch})||store.remote.confirmed(intent)?{ok:true,value:true}:unavailable();} store.update(s => { editor.assert(store, s, intent.scope); return clearWebsiteRecovery(s, { ...intent, contextEpoch: s.workspace.context.epoch }); }, { requireExisting: true }); return { ok: true, value: true }; } catch (e) { return store.getSnapshot().error ? unavailable() : error(e); }
}

/** No staff selectors, version IDs, preview flags or customer context are accepted. */
export async function loadWebsitePublic(store: DemoStore, scope: WebsiteScope, options: MockOptions) {
  const start = store.getSnapshot().data;
  try {
    websiteScope(start, scope);
    return await runMockRequest(store, options, () => {
      const s = store.readForReport(); check(s.generation === start.generation, 'cancelled', 'The demo was reset. Retry current content.');
      return { ok: true, value: resolveWebsitePublic(s, scope) } as const;
    }, { generation: start.generation, profileId: start.profileId, contextEpoch: start.workspace.context.epoch }, true);
  } catch (e) { return error(e); }
}
/** Demo Controls is the existing technical simulation surface, separate from DTOs. */
export function setWebsiteScenario(s: DemoState, value: unknown): DemoState {
  check(value === 'success' || value === 'failure', 'validation', 'Choose Success or Failure.');
  const d = websiteState(s); return d.nextAction === value ? s : { ...s, websiteContent: { ...d, nextAction: value } };
}
