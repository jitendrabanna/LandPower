import { BRAND } from '../config/brand.ts';
import { confirmBooking } from '../domain/booking.ts';
import { sameBookingRequest } from '../domain/attempts.ts';
import type { BookingRequest, BookingResult } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { runMockRequest } from './mockRuntime.ts';
import type { MockOptions } from './mockRuntime.ts';

export async function simulateBooking(store: DemoStore, request: BookingRequest, options: MockOptions): Promise<BookingResult> {
  const submitted = structuredClone(request);
  const initial=store.getSnapshot().data;
  const replay=initial.generation===submitted.generation&&initial.profileId===submitted.profileId&&initial.workspace.context.mode==='customer'&&initial.attempts.some(a=>a.request.requestId===submitted.requestId&&sameBookingRequest(a.request,submitted));
  return runMockRequest(store, options, async signal => {
    const commit = (): BookingResult => {
      if (signal.aborted) throw new DOMException('Booking cancelled.', 'AbortError');
      let result: BookingResult | undefined;
      store.update(current => {
        // Reread the dataset at commit, including reset generation, current
        // customer, availability and the one-shot payment scenario.
        result = current.profileId !== submitted.profileId
          ? {state:current, error:'The demo customer changed. Review the current customer before booking.'}
          : confirmBooking(current, submitted, options.now?.());
        return result.state;
      });
      if (!result) throw new Error('The simulated booking could not be completed.');
      return result;
    };
    // Best-effort local serialization; never a production concurrency guarantee.
    return typeof navigator !== 'undefined' && navigator.locks
      ? navigator.locks.request(BRAND.storageKey, {signal}, commit)
      : commit();
  }, {generation:submitted.generation, profileId:submitted.profileId,contextEpoch:replay?initial.workspace.context.epoch:submitted.contextEpoch??initial.workspace.context.epoch});
}
