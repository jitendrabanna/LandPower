// Notifications carry only a venture/revision, never private gallery records.
const revisions = new Map<string, number>();
export const galleryUpdateEvent = 'land-power-gallery-changed';
const channel = typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(galleryUpdateEvent) : null;
function accept(value: unknown) {
  if (!value || typeof value !== 'object') return;
  const { ventureId, revision } = value as { ventureId?: unknown; revision?: unknown };
  if (typeof ventureId !== 'string' || !['grove', 'meadows'].includes(ventureId) || !Number.isSafeInteger(revision)) return;
  revisions.set(ventureId, Math.max(revisions.get(ventureId) ?? 0, revision as number));
  window.dispatchEvent(new CustomEvent(galleryUpdateEvent, { detail: { ventureId } }));
}
if (channel) channel.onmessage = event => accept(event.data);
export function galleryRevision(ventureId: string) { return revisions.get(ventureId) ?? 0; }
export function notifyGalleryChanged(ventureId: string, revision: number) {
  accept({ ventureId, revision });
  channel?.postMessage({ ventureId, revision });
}
