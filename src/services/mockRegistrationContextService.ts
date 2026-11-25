import { registrationPurchaseContext } from '../domain/registrationPurchaseContext.ts';
import { RegistrationAccessIssue } from '../domain/registrationAccess.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { runMockRequest } from './mockRuntime.ts';
import type { MockOptions } from './mockRuntime.ts';

/** Read-only accepted purchase context; coordination actions use mockRegistrationService. */
export async function readRegistrationPurchaseContext(store: DemoStore, bookingId: string, options: MockOptions) {
  const start = store.getSnapshot().data;
  try {
    return await runMockRequest(store, options, () => {
      const latest = store.refresh();
      if (latest.error) return { ok: false as const, code: 'storage' as const, message: 'Saved purchase context is unavailable. Restore browser storage access and reload.' };
      if (latest.data.generation !== start.generation || latest.data.profileId !== start.profileId || latest.data.workspace.context.epoch !== start.workspace.context.epoch) return { ok: false as const, code: 'cancelled' as const, message: 'The active profile or demo changed. Reload this purchase.' };
      try { return { ok: true as const, value: registrationPurchaseContext(latest.data, bookingId, options.now?.()) }; }
      catch (error) { return { ok: false as const, code: error instanceof RegistrationAccessIssue ? error.code : 'data' as const, message: error instanceof RegistrationAccessIssue ? error.message : 'Saved purchase context needs review.' }; }
    }, { generation: start.generation, profileId: start.profileId, contextEpoch: start.workspace.context.epoch });
  } catch { return { ok: false as const, code: 'cancelled' as const, message: 'Loading was cancelled by a profile or demo change.' }; }
}
