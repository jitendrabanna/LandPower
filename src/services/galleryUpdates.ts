// Notifications carry only a venture/revision, never private gallery records.
const revisions = new Map<string, number>();
let appearanceRevision = 0;
export const appearanceUpdateEvent = 'land-power-appearance-changed';
export const latestAppearanceRevision = () => appearanceRevision;
export const galleryUpdateEvent = 'land-power-gallery-changed';
const channel = typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(galleryUpdateEvent) : null;
function accept(value: unknown) {
  if (!value || typeof value !== 'object') return;
  const appearance = value as { kind?: unknown; revision?: unknown };
  if (appearance.kind === 'appearance' && Number.isSafeInteger(appearance.revision) && (appearance.revision as number) >= 0) {
    appearanceRevision = Math.max(appearanceRevision, appearance.revision as number);
    window.dispatchEvent(new Event(appearanceUpdateEvent));
    return;
  }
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
/** Reuse the existing public invalidation channel; the message is not configuration authority. */
export function notifyAppearanceChanged(revision: number) {
  accept({kind:'appearance',revision});
  channel?.postMessage({kind:'appearance',revision});
}
