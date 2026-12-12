import type { VentureDestination } from '../config/venturePublicFacts.ts';
import { usePublicText } from './usePublicText.ts';

/** The supplied Google share embed is independent of the JavaScript API key.
 * Never place schematic parcels over this cross-origin location-only iframe. */
export function VentureLocationMap({ destination }: { destination: VentureDestination }) {
  const t = usePublicText();
  if (!destination.embedUrl) return null;
  return <div className="venture-location-map">
    <iframe src={destination.embedUrl} title={t('{place} location on Google Maps', { place: destination.label })}
      width="600" height="450" loading="lazy" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
  </div>;
}
