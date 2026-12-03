import type { ProfileId } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { staffInvocation, sameStaffInvocation } from '../domain/staffAccess.ts';

export const SIMULATED_DELAY_MS = 850;
export interface MockOptions {
  signal: AbortSignal;
  delay?: (milliseconds: number, signal: AbortSignal) => Promise<void>;
  now?: () => string;
}
export function simulatedDelay(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new DOMException('Demo request cancelled.', 'AbortError')); return; }
    const cancel = () => { clearTimeout(timer); reject(new DOMException('Demo request cancelled.', 'AbortError')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', cancel); resolve(); }, milliseconds);
    signal.addEventListener('abort', cancel, {once:true});
  });
}

/** Shared local-only latency and cancellation for every async mock service. */
export async function runMockRequest<T>(store: DemoStore, options: MockOptions, response: (signal: AbortSignal) => T | Promise<T>, context?: {generation:string; profileId:ProfileId; contextEpoch?:number}, publicRead=false): Promise<T> {
  if(store.remote)await store.remote.refresh();
  const generation = context?.generation ?? store.getSnapshot().data.generation;
  const staff = publicRead ? null : staffInvocation(store.getSnapshot().data);
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const checkContext = () => {
    const current = store.getSnapshot().data;
    if (!publicRead && !sameStaffInvocation(current,staff)) cancel();
    if (current.generation !== generation || (context && current.profileId !== context.profileId) || (context?.contextEpoch!==undefined&&context.contextEpoch!==current.workspace.context.epoch)) cancel();
  };
  options.signal.addEventListener('abort', cancel, {once:true});
  if (options.signal.aborted) cancel();
  const unsubscribe = store.subscribe(checkContext);
  checkContext();
  try {
    if(!store.remote)await (options.delay ?? simulatedDelay)(SIMULATED_DELAY_MS, controller.signal);
    if (controller.signal.aborted) throw new DOMException('Demo request cancelled because its context changed.', 'AbortError');
    const result = await response(controller.signal);
    checkContext();
    if(staff&&controller.signal.aborted)throw new DOMException('Access or view changed after the operation. Recover under current authorized context.','AbortError');
    return result;
  } finally {
    unsubscribe(); options.signal.removeEventListener('abort', cancel);
  }
}
