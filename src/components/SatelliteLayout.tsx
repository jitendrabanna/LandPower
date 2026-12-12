import { VentureLocationMap } from './VentureLocationMap.tsx';
import {publicText} from '../domain/publicLocale.ts';
import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { GeographicLayout } from '../domain/ventureGeography.ts';
import { satelliteStyle } from '../domain/ventureGeography.ts';
import type { VentureDestination } from '../config/venturePublicFacts.ts';
import { loadGoogleMaps, onMapsFailure } from '../services/googleMaps.ts';
import type { GoogleMapsApi, MapInstance, PolygonInstance } from '../services/googleMaps.ts';
import { MAP_LABELS } from '../domain/mapLocale.ts';
import { useHeaderLocale } from './useHeaderLocale.ts';

export interface SatelliteViewport { ventureId: string; revision: string; center: { lat: number; lng: number }; zoom: number }
interface Props {
  ventureId: string; geometry: GeographicLayout | null; destination: VentureDestination | null;
  parcels: { id: string; number: string; status: string; matching: boolean }[]; selectedId?: string;
  onSelect(id: string): void; onPlan(): void;
  viewport: RefObject<SatelliteViewport | null>;
  locateId?: string; locateSequence: number;
}
export function SatelliteLayout(props: Props) {
  const [locale] = useHeaderLocale(), copy = MAP_LABELS[locale];
  const [attempt, setAttempt] = useState(0), [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [visible, setVisible] = useState(true);
  const element = useRef<HTMLDivElement>(null), current = useRef(props);
  const runtime = useRef<{ api: GoogleMapsApi; map: MapInstance; polygons: Map<string, { polygon: PolygonInstance; label: HTMLButtonElement }> } | null>(null);
  useEffect(() => { current.current = props; });
  const { ventureId, geometry, destination, viewport } = props;
  const showSiteEmbed = !!destination?.embedUrl && (!geometry || !import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim());
  const revision = geometry?.revision ?? 'location';
  const identity = JSON.stringify([ventureId, geometry, destination]);
  useEffect(() => {
    if (showSiteEmbed || (!geometry && !destination)) return;
    let active = true, dispose: (() => void) | undefined;
    const off = onMapsFailure(() => { if (active) { dispose?.(); runtime.current = null; setState('error'); } });
    loadGoogleMaps(import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '').then(api => {
      if (!active || !element.current) return;
      const container = element.current;
      const map = new api.Map(container, { mapTypeId: 'satellite', tilt: 0, heading: 0, gestureHandling: 'cooperative',
        mapTypeControl: false, streetViewControl: false, fullscreenControl: false, zoomControl: true,
        ...(destination ? { center: { lat: destination.point[1], lng: destination.point[0] }, zoom: 17 } : {}) });
      const saved = viewport.current;
      if (saved?.ventureId === ventureId && saved.revision === revision) { map.setCenter(saved.center); map.setZoom(saved.zoom); }
      else if (geometry) map.fitBounds(geometry.bounds, 32);
      const polygons = new Map<string, { polygon: PolygonInstance; label: HTMLButtonElement }>();
      const cleanups: (() => void)[] = [];
      const idle = map.addListener('idle', () => {
        const center = map.getCenter(), zoom = map.getZoom();
        if (active && center && zoom !== undefined) viewport.current = { ventureId, revision, center: { lat: center.lat(), lng: center.lng() }, zoom };
      });
      cleanups.push(() => idle.remove());
      if (!geometry && destination) {
        const pin = document.createElement('div'); pin.className = 'satellite-site-pin'; pin.textContent = destination.label;
        const overlay = new api.OverlayView();
        overlay.onAdd = () => overlay.getPanes()?.overlayMouseTarget.append(pin);
        overlay.draw = () => {
          const p = overlay.getProjection().fromLatLngToDivPixel(new api.LatLng(destination.point[1], destination.point[0]));
          if (p) { pin.style.left = `${p.x}px`; pin.style.top = `${p.y}px`; }
        };
        overlay.onRemove = () => pin.remove(); overlay.setMap(map);
        cleanups.push(() => overlay.setMap(null));
      }
      for (const parcel of geometry?.parcels ?? []) {
        const polygon = new api.Polygon({ map, paths: parcel.ring.map(([lng, lat]) => ({ lat, lng })),
          draggable: false, editable: false, ...satelliteStyle('Restricted', false, false) });
        const select = () => { if (current.current.parcels.some(p => p.id === parcel.plotId && p.matching)) current.current.onSelect(parcel.plotId); };
        const click = polygon.addListener('click', select);
        const label = document.createElement('button'); label.type = 'button'; label.className = 'satellite-parcel-label'; label.onclick = select;
        const overlay = new api.OverlayView();
        overlay.onAdd = () => overlay.getPanes()?.overlayMouseTarget.append(label);
        overlay.draw = () => {
          const p = overlay.getProjection().fromLatLngToDivPixel(new api.LatLng(parcel.label[1], parcel.label[0]));
          if (p) { label.style.left = `${p.x}px`; label.style.top = `${p.y}px`; }
        };
        overlay.onRemove = () => label.remove(); overlay.setMap(map);
        polygons.set(parcel.plotId, { polygon, label });
        cleanups.push(() => { click.remove(); polygon.setMap(null); overlay.setMap(null); label.onclick = null; });
      }
      runtime.current = { api, map, polygons };
      dispose = () => { cleanups.forEach(fn => fn()); api.event.clearInstanceListeners(map); container.replaceChildren(); };
      setState('ready');
    }).catch(() => { if (active) setState('error'); });
    return () => { active = false; off(); dispose?.(); runtime.current = null; };
    // Identity is stable across price/status/selection updates; those must not refit the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity, attempt, showSiteEmbed]);
  useEffect(() => {
    if (!runtime.current || state !== 'ready') return;
    for (const [id, { polygon, label }] of runtime.current.polygons) {
      const parcel = props.parcels.find(p => p.id === id), selected = props.selectedId === id;
      polygon.setOptions({ ...satelliteStyle(parcel?.status ?? 'Restricted', selected, !!parcel?.matching), visible });
      label.textContent = parcel?.number ?? ''; label.title = publicText(locale,'Plot {plotNumber}',{plotNumber:parcel?.number??''})+' · '+publicText(locale,parcel?.status??'Restricted');
      label.setAttribute('aria-label', label.title); label.setAttribute('aria-pressed', String(selected));
      label.disabled = !parcel?.matching; label.hidden = !visible || !parcel?.matching;
      label.classList.toggle('selected', selected);
    }
  }, [props.parcels, props.selectedId, visible, state, locale]);
  useEffect(() => {
    const parcel = geometry?.parcels.find(p => p.plotId === props.locateId);
    if (parcel && runtime.current) { runtime.current.map.setCenter({ lat: parcel.label[1], lng: parcel.label[0] }); runtime.current.map.setZoom(19); }
    // A fresh inventory object or selection alone must not reset the user's viewport.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.locateSequence, props.locateId, state]);
  if (showSiteEmbed && destination) return <div className="satellite-layout satellite-location-only">
    <p className="satellite-note">{copy.locationOnly}</p>
    <VentureLocationMap destination={destination}/>
    <div className="satellite-tools"><button className="button secondary" onClick={props.onPlan}>{publicText(locale,'View the plot layout')}</button>
      <a className="button secondary" href={destination.url} target="_blank" rel="noopener noreferrer">{copy.directions}</a>
    </div>
  </div>;
  const directions = destination && <a className="button secondary" href={destination.url} target="_blank" rel="noopener noreferrer">{copy.directions}</a>;
  if (!geometry && !destination) return <div className="satellite-fallback" role="status"><p>{copy.geography}</p><button className="button secondary" onClick={props.onPlan}>{copy.plan}</button></div>;
  return <div className="satellite-layout">
    {!geometry && <p className="satellite-note">{copy.locationOnly}</p>}
    <div className="satellite-map" ref={element} role="region" aria-label={geometry ? publicText(locale,'Satellite plot layout') : destination?.label}/>
    {state !== 'ready' && <div className="satellite-fallback" role="status"><p>{state === 'loading' ? copy.loading : copy.unavailable}</p>
      {state === 'error' && <button className="button secondary" onClick={() => { setState('loading'); setAttempt(n => n + 1); }}>{copy.retry}</button>}
      <button className="button secondary" onClick={props.onPlan}>{copy.plan}</button>{directions}</div>}
    {state === 'ready' && <div className="satellite-tools">{geometry && <><button className="button secondary" onClick={() => runtime.current?.map.fitBounds(geometry.bounds, 32)}>{copy.fit}</button><label><input type="checkbox" checked={visible} onChange={e => setVisible(e.target.checked)}/>{copy.overlays}</label></>}{directions}</div>}
  </div>;
}
