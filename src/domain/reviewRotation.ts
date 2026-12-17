export const REVIEW_ROTATION_MS = 5000;
type VisibilitySource = Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'>;
type ReviewSelection = { index: number; version: number; announcementIndex: number | null };

/** One selection store and one cancellable timeout, shared by every review control. */
export function createReviewRotation(count: number) {
  if (!Number.isInteger(count) || count < 1) throw new Error('At least one review is required.');
  let snapshot: ReviewSelection = { index: 0, version: 0, announcementIndex: null };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let generation = 0;
  let source: VisibilitySource | null = null;
  let disconnect: (() => void) | undefined;
  const listeners = new Set<() => void>();

  function cancel() {
    generation++;
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  }
  function arm() {
    cancel();
    if (count === 1 || !source || source.hidden) return;
    const invocation = generation;
    timer = setTimeout(() => {
      if (invocation !== generation || !source || source.hidden) return;
      select((snapshot.index + 1) % count, false);
    }, REVIEW_ROTATION_MS);
  }
  function select(index: number, manual = true) {
    if (!Number.isInteger(index) || index < 0 || index >= count) return;
    cancel();
    snapshot = { index, version: snapshot.version + 1, announcementIndex: manual ? index : null };
    listeners.forEach(listener => listener());
    arm();
  }
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    select: (index: number) => select(index),
    next: () => select((snapshot.index + 1) % count),
    previous: () => select((snapshot.index + count - 1) % count),
    connect(document: VisibilitySource) {
      disconnect?.();
      source = document;
      let connected = true;
      const visible = () => arm();
      document.addEventListener('visibilitychange', visible);
      arm();
      disconnect = () => {
        if (!connected) return;
        connected = false;
        cancel();
        source = null;
        document.removeEventListener('visibilitychange', visible);
      };
      return disconnect;
    },
  };
}
