/** Small typed surface of the supported Maps JavaScript API. No drawing/places/routes library. */
export interface LatLng { lat(): number; lng(): number }
export interface MapListener { remove(): void }
export interface MapInstance {
  fitBounds(bounds: { west: number; east: number; south: number; north: number }, padding?: number): void;
  getCenter(): LatLng | undefined; getZoom(): number | undefined;
  setCenter(point: { lat: number; lng: number }): void; setZoom(zoom: number): void;
  addListener(name: string, callback: () => void): MapListener;
}
export interface PolygonInstance {
  setMap(map: MapInstance | null): void; setOptions(options: Record<string, unknown>): void;
  addListener(name: string, callback: () => void): MapListener;
}
interface OverlayInstance {
  onAdd(): void; draw(): void; onRemove(): void; setMap(map: MapInstance | null): void;
  getPanes(): { overlayMouseTarget: HTMLElement } | null;
  getProjection(): { fromLatLngToDivPixel(point: LatLng): { x: number; y: number } | null };
}
export interface GoogleMapsApi {
  Map: new (element: HTMLElement, options: Record<string, unknown>) => MapInstance;
  Polygon: new (options: Record<string, unknown>) => PolygonInstance;
  OverlayView: new () => OverlayInstance;
  LatLng: new (lat: number, lng: number) => LatLng;
  event: { clearInstanceListeners(instance: object): void };
}
interface MapsHost { google?: { maps?: GoogleMapsApi }; __landPowerMapsReady?: () => void; gm_authFailure?: () => void }
const host = () => window as unknown as MapsHost;
let pending: Promise<GoogleMapsApi> | undefined;
let failedAuth = false;
let authHookInstalled = false;
let rejectCurrent: (() => void) | undefined;
const failures = new Set<() => void>();
export function onMapsFailure(listener: () => void) { failures.add(listener); return () => { failures.delete(listener); }; }
export function loadGoogleMaps(key: string): Promise<GoogleMapsApi> {
  if (!key.trim()) return Promise.reject(new Error('Map unavailable'));
  if (failedAuth) return Promise.reject(new Error('Map unavailable'));
  const existing = host().google?.maps;
  if (existing?.Map && existing?.Polygon && existing?.OverlayView) return Promise.resolve(existing);
  if (pending) return pending;
  pending = new Promise<GoogleMapsApi>((resolve, reject) => {
    const script = document.createElement('script');
    let finished = false;
    const finish = (api?: GoogleMapsApi) => {
      if (finished) return;
      finished = true; clearTimeout(timer); rejectCurrent = undefined; delete host().__landPowerMapsReady;
      if (api) resolve(api); else { script.remove(); reject(new Error('Map unavailable')); }
    };
    const timer = setTimeout(() => finish(), 20000);
    rejectCurrent = () => finish();
    if (!authHookInstalled) {
      authHookInstalled = true;
      const previousAuthFailure = host().gm_authFailure;
      host().gm_authFailure = () => { failedAuth = true; rejectCurrent?.(); failures.forEach(fn => fn()); previousAuthFailure?.(); };
    }
    host().__landPowerMapsReady = () => {
      const api = host().google?.maps;
      finish(api?.Map && api?.Polygon && api?.OverlayView ? api : undefined);
    };
    const url = new URL('https://maps.googleapis.com/maps/api/js');
    url.search = new URLSearchParams({ key, v: 'quarterly', loading: 'async', callback: '__landPowerMapsReady' }).toString();
    script.src = url.href; script.async = true; script.id = 'land-power-google-maps';
    const nonce = document.querySelector('script[nonce]')?.getAttribute('nonce');
    if (nonce) script.nonce = nonce;
    script.onerror = () => finish();
    document.head.append(script);
  }).catch(error => { pending = undefined; throw error; });
  return pending;
}
