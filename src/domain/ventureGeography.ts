/** Owner-supplied WGS84 geometry only. This module never derives boundaries from imagery. */
export type LngLat = readonly [longitude: number, latitude: number];
export interface GeographicLayout {
  ventureId: string; phaseId: string; revision: string; crs: 'EPSG:4326';
  source: string; checkedAt: string; independentCheck: string;
  bounds: { west: number; east: number; south: number; north: number };
  parcels: { plotId: string; ring: LngLat[]; label: LngLat }[];
}
export type GeographyResult =
  | { status: 'UNAVAILABLE'; diagnostics: string[] }
  | { status: 'READY'; layout: GeographicLayout; diagnostics: string[] };
const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const text = (x: unknown): x is string => typeof x === 'string' && x.trim().length > 0;
export const validLngLat = (x: unknown): x is LngLat => Array.isArray(x) && x.length === 2
  && x.every(v => typeof v === 'number' && Number.isFinite(v)) && Math.abs(x[0]) <= 180 && Math.abs(x[1]) <= 90;
function inside(point: LngLat, ring: LngLat[]) {
  let result = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > point[1]) !== (b[1] > point[1]) && point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) result = !result;
  }
  return result;
}
/** Reject ambiguous relationships. Missing inventory shapes remain in the plan/list. */
export function validateGeography(input: unknown, ventureId: string, phaseId: string, inventory: readonly { id: string; ventureId: string }[]): GeographyResult {
  const fail = (message: string): GeographyResult => ({ status: 'UNAVAILABLE', diagnostics: [message] });
  if (!record(input) || input.ventureId !== ventureId || input.phaseId !== phaseId) return fail('Wrong or missing venture/phase association.');
  if (input.crs !== 'EPSG:4326' || !text(input.revision) || !text(input.source) || !text(input.independentCheck)
    || !text(input.checkedAt) || !Number.isFinite(Date.parse(input.checkedAt))) return fail('Missing coordinate system or independent review evidence.');
  const b = input.bounds;
  if (!record(b) || !validLngLat([b.west, b.south]) || !validLngLat([b.east, b.north])
    || Number(b.east) <= Number(b.west) || Number(b.north) <= Number(b.south)
    || Number(b.east) - Number(b.west) > .2 || Number(b.north) - Number(b.south) > .2) return fail('Invalid phase bounds; geographic review required.');
  const inBounds = (p: LngLat) => p[0] >= Number(b.west) && p[0] <= Number(b.east) && p[1] >= Number(b.south) && p[1] <= Number(b.north);
  if (!Array.isArray(input.parcels) || !input.parcels.length) return fail('No confirmed parcel geometry.');
  const seen = new Set<string>(), ids = new Set(inventory.filter(p => p.ventureId === ventureId).map(p => p.id));
  for (const p of input.parcels) {
    if (!record(p) || !text(p.plotId) || !ids.has(p.plotId) || seen.has(p.plotId)) return fail('Unmatched or duplicate stable plot ID.');
    seen.add(p.plotId);
    if (!Array.isArray(p.ring) || p.ring.length < 4 || p.ring.length > 2000 || !p.ring.every(validLngLat)
      || !validLngLat(p.label) || !inBounds(p.label) || !p.ring.every(inBounds)) return fail('Invalid parcel coordinates.');
    const ring = p.ring as LngLat[], first = ring[0], last = ring[ring.length - 1];
    const area = ring.slice(1).reduce((sum, v, i) => sum + (ring[i][0]-first[0]) * (v[1]-first[1]) - (v[0]-first[0]) * (ring[i][1]-first[1]), 0);
    if (first[0] !== last[0] || first[1] !== last[1] || Math.abs(area) < 1e-12 || !inside(p.label, ring)) return fail('Parcel ring is unclosed/degenerate or its label is outside.');
  }
  return { status: 'READY', layout: input as unknown as GeographicLayout,
    diagnostics: inventory.filter(p => p.ventureId === ventureId && !seen.has(p.id)).map(p => `No geographic shape for ${p.id}; use plan/list.`) };
}

export function satelliteStyle(status: string, selected: boolean, matching: boolean) {
  const colours: Record<string, string> = { Available: '#26d56a', Held: '#fb923c', Booked: '#facc15', Sold: '#c084fc', Registered: '#f65b59', Restricted: '#94a3b8' };
  return { fillColor: colours[status] ?? colours.Restricted, fillOpacity: matching ? .38 : .08,
    strokeColor: selected ? '#ffda55' : '#102f24', strokeOpacity: matching ? 1 : .35,
    strokeWeight: selected ? 4 : 1.5, clickable: matching, zIndex: selected ? 3 : 1 };
}
