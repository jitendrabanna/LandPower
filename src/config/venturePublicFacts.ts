import { riverOaksLocation } from './ventureMapLocations.ts';
import type { GeographicLayout, LngLat } from '../domain/ventureGeography.ts';

/** A small extension of venture configuration, keyed by the immutable inventory ID.
 * Review notes and withheld candidate values live in reference/i2-03-evidence.md.
 * This is public factual content, not an approval-status service or an inventory snapshot. */
type Reviewed<T> = { publication: 'PUBLISHED'; value: T; evidence: string } | { publication: 'WITHHELD' };
export interface VentureDestination { point: LngLat; label: string; url: string; address?: string; embedUrl?: string; directionsUrl?: string }
export interface NearbyPlace { name: string; category: string; description: string; url: string }
export interface VenturePublicFacts {
  ventureId: string; phaseId: string;
  location: string | null;
  layoutApproval: { authority: string; number: string; documentUrl?: string } | null;
  rera: { number: string; project: string; promoter: string; searchUrl: string } | null;
  destination: VentureDestination | null;
  geography: GeographicLayout | null;
  nearby: NearbyPlace[];
}
type ReviewedFacts = { ventureId: string; phaseId: string } & {
  [K in Exclude<keyof VenturePublicFacts, 'ventureId' | 'phaseId'>]: Reviewed<NonNullable<VenturePublicFacts[K]>>;
};
const river: ReviewedFacts = {
  ventureId: 'grove', phaseId: 'river-oaks-phase-2',
  location: { publication: 'PUBLISHED', value: 'Ragolu, Srikakulam, Andhra Pradesh', evidence: 'phase2-rera-2026-12-11' },
  rera: { publication: 'PUBLISHED', evidence: 'phase2-rera-2026-12-11', value: {
    number: 'P01190103045', project: 'RIVER OAKS PHASE 2',
    promoter: 'ORIENTAL SYNTHESIS TOURISM AND INFRASTRUCTURE DEVELOPMENT PRIVATE LIMITED',
    searchUrl: 'https://rera.ap.gov.in/RERA/Views/Reports/ApprovedProjectSearch.aspx',
  } },
  layoutApproval: { publication: 'WITHHELD' }, destination: { publication: 'PUBLISHED', value: riverOaksLocation, evidence: 'user-supplied-place-2026-12-12' },
  geography: { publication: 'WITHHELD' }, nearby: { publication: 'WITHHELD' },
};
const published = <T,>(fact: Reviewed<T>): T | null => fact.publication === 'PUBLISHED' ? fact.value : null;
/** Explicit projection: unconfirmed references and source-review notes never enter the public DTO. */
export function publicVentureFacts(ventureId: string): VenturePublicFacts | null {
  if (ventureId !== river.ventureId) return null;
  return structuredClone({ ventureId: river.ventureId, phaseId: river.phaseId, location: published(river.location),
    rera: published(river.rera), layoutApproval: published(river.layoutApproval), destination: published(river.destination),
    geography: published(river.geography), nearby: published(river.nearby) ?? [] });
}
export const publicVentureLocation = (ventureId: string): string | null => publicVentureFacts(ventureId)?.location ?? null;
