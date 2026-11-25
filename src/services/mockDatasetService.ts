import type { DemoState } from '../domain/types.ts';
import { withoutPrivateSales } from '../domain/sales.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { runMockRequest } from './mockRuntime.ts';
import type { MockOptions } from './mockRuntime.ts';

/** One current snapshot; no independent fake records or cached response totals. */
export async function loadDemoDataset(store: DemoStore, options: MockOptions): Promise<DemoState> {
  return runMockRequest(store, options, signal => {
    const current = store.refresh().data;
    if (signal.aborted) throw new DOMException('Demo dataset was reset during loading.', 'AbortError');
    const publicDataset = structuredClone(withoutPrivateSales(current));
    // D10 records are returned only by explicit role/parent-safe Support responses.
    delete publicDataset.support;
    return publicDataset;
  }, undefined, true);
}
