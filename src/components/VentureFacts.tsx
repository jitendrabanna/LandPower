import { VentureLocationMap } from './VentureLocationMap.tsx';
import { Icon } from './Icon.tsx';
import { usePublicText } from './usePublicText.ts';
import { useState } from 'react';
import type { VenturePublicFacts } from '../config/venturePublicFacts.ts';
import { browseContext, browseHref } from '../domain/plotBrowse.ts';

export function VentureFacts({ facts }: { facts: VenturePublicFacts | null }) {
  const t=usePublicText();
  if (!facts) return null;
  const { location, rera, layoutApproval } = facts;
  if (!location && !rera && !layoutApproval) return null;
  return <dl className="venture-facts">
    {location && <div><dt>{t("Location")}</dt><dd>{location}</dd></div>}
    {layoutApproval && <div><dt>{t('Layout approval · {authority}',{authority:layoutApproval.authority})}</dt><dd>{layoutApproval.number}</dd></div>}
    {rera && <div><dt>{t("AP RERA registration")}</dt><dd>{rera.number}</dd><dd><a href={browseHref({...browseContext('',true),ventureId:facts.ventureId,section:'documents'},'venture')} onClick={e => { e.preventDefault(); document.getElementById('venture-documents')?.scrollIntoView(); }}>{t("Registration details")}</a></dd></div>}
  </dl>;
}
export function RegistrationDetails({ facts }: { facts: VenturePublicFacts | null }) {
  const t=usePublicText();
  const [copied, setCopied] = useState('');
  async function copyRegistration() {
    try { await navigator.clipboard.writeText(facts!.rera!.number); setCopied('Registration number copied.'); }
    catch { setCopied('Select and copy the registration number shown above.'); }
  }
  if (!facts?.rera && !facts?.layoutApproval?.documentUrl) return null;
  return <div className="registration-details">
    {facts.rera && <><h3>{t("AP RERA registration")}</h3><dl><div><dt>{t("Registered project")}</dt><dd>{facts.rera.project}</dd></div><div><dt>{t("Registration number")}</dt><dd>{facts.rera.number}</dd></div><div><dt>{t("Legal promoter")}</dt><dd>{facts.rera.promoter}</dd></div></dl>
      <p>{t("Search the official AP RERA register using this registration number. The registration reference does not confirm current certificate validity, extensions or completion.")}</p>
      <div className="lp-actions"><button className="lp-button lp-button-outline" onClick={() => void copyRegistration()}>{t("Copy registration number")}</button><a className="lp-button lp-button-outline" href={facts.rera.searchUrl} target="_blank" rel="noopener noreferrer">{t("Search AP RERA register")}</a></div><p role="status">{t(copied)}</p></>}
    {facts.layoutApproval?.documentUrl && <a className="lp-button lp-button-outline" href={facts.layoutApproval.documentUrl} target="_blank" rel="noopener noreferrer">{t("View layout approval document")}</a>}
  </div>;
}
export function VentureLocation({ facts, onVisit }: { facts: VenturePublicFacts | null; onVisit(): void }) {
  const t=usePublicText(), destination=facts?.destination;
  return <section id="venture-location" className="phase-section">
    <p className="lp-eyebrow">{t("Plan your visit")}</p>
    <h2>{t("Location & connectivity")}</h2>
    {destination && <p className="venture-location-intro">{t('Find {place} and plan your site visit.',{place:destination.label})}</p>}
    <div className={destination?.embedUrl?'venture-location-grid':'phase-two-col'}>
      {destination?.embedUrl && <VentureLocationMap destination={destination}/>}
      <div className="venture-location-card">
        {destination && <h3>{destination.label}</h3>}
        {(destination?.address||facts?.location) && <p className="venture-address"><Icon name="pin"/><span>{destination?.address||facts?.location}</span></p>}
        <p className="lp-eyebrow">{t("Plan your visit")}</p>
        <div className="venture-location-actions">
          {destination?.directionsUrl && <a className="lp-button lp-button-gold" href={destination.directionsUrl} target="_blank" rel="noopener noreferrer">{t("Get directions")}</a>}
          {destination && <a className="lp-button lp-button-outline" href={destination.url} target="_blank" rel="noopener noreferrer">{t("Open in Google Maps")}</a>}
          <button className="lp-button lp-button-outline" onClick={onVisit}>{t("Book a Site Visit")}</button>
        </div>
        <p className="venture-location-help">{t("Contact our team to confirm the meeting point before travelling.")}</p>
      </div>
    </div>
    {!!facts?.nearby.length && <ul className="venture-nearby">{facts.nearby.map(place => <li key={place.url}><span className="lp-eyebrow">{t(place.category)}</span><h3>{place.name}</h3><p>{t(place.description)}</p><a href={place.url} target="_blank" rel="noopener noreferrer">{t("View location")}</a></li>)}</ul>}
  </section>;
}
