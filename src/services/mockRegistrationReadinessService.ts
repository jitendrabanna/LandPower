import { registrationReadiness, RegistrationReadinessDenied } from '../domain/registrationReadiness.ts';
import type { RegistrationReadiness } from '../domain/registrationReadiness.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { runMockRequest } from './mockRuntime.ts';
import type { MockOptions } from './mockRuntime.ts';

export type RegistrationReadinessResult =
  | { ok: true; value: RegistrationReadiness }
  | { ok: false; code: 'permission' | 'storage' | 'cancelled' | 'data'; message: string };

/** Customer-safe readiness only. No financial ledger, private note or D09 case writes. */
export async function readRegistrationReadiness(store: DemoStore, bookingId: string, options: MockOptions): Promise<RegistrationReadinessResult> {
  const start = store.getSnapshot().data;
  try {
    return await runMockRequest(store, options, (): RegistrationReadinessResult => {
      const latest = store.refresh();
      if (latest.error) return { ok: false, code: 'storage', message: latest.error };
      if (latest.data.generation !== start.generation || latest.data.profileId !== start.profileId || latest.data.workspace.context.epoch !== start.workspace.context.epoch) {
        return { ok: false, code: 'cancelled', message: 'The active profile or demo changed. Reload this purchase.' };
      }
      try {
        return { ok: true, value: registrationReadiness(latest.data, bookingId, options.now?.()) };
      } catch (error) {
        return error instanceof RegistrationReadinessDenied ?
          { ok: false, code: 'permission', message: error.message } :
          { ok: false, code: 'data', message: 'Readiness information is unavailable. The saved records need review.' };
      }
    }, { generation: start.generation, profileId: start.profileId, contextEpoch: start.workspace.context.epoch });
  } catch {
    return { ok: false, code: 'cancelled', message: 'Loading was cancelled by a profile or demo change.' };
  }
}
