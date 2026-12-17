import type {DisplayPlot} from '../domain/bookingRequest.ts';
import {usePublicText} from './usePublicText.ts';
import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { areaText, measurementLabel } from '../domain/measurements.ts';
import { BRAND } from '../config/brand.ts';
import { priceFor, offerDescription } from '../domain/pricing.ts';
import type { Plot, Profile, ProfileId, SampleOffer } from '../domain/types.ts';
import { money } from '../utils/format.ts';
import { Icon } from './Icon.tsx';
import type { IconName } from './Icon.tsx';

export function Badge({ status, label = status,localized=false }: { status: string; label?: string;localized?:boolean }) {
  const t=usePublicText();
  return <span className={`badge status-${status.toLowerCase().replaceAll(' ', '-')}`}>{localized?t(label):label}</span>;
}
export function PlotFacts({ plot, compact = false, publicView = false }: { plot:DisplayPlot; compact?: boolean; publicView?: boolean }) {
  const t=usePublicText();
  const facts: [IconName, string, string][] = [
    ['layers', plot.sourceMissing?'Unavailable':plot.area<=0?'Not recorded':`${areaText(plot.area)} sq yd`, measurementLabel(plot)], ['size', plot.sourceMissing?'Unverified':plot.dimensions==='Not recorded'?'Not recorded':plot.sourceRecord?'Four-sided plot':`${plot.dimensions} ft`, plot.sourceRecord?'Four sides':'Dimensions'],
    ['compass', plot.facing, plot.sitePlan?.source==='river-oaks-photo-v1'?'Plan-facing*':'Facing'], ['road', plot.road>0?`${plot.road} ft`:'Not recorded', 'Road'],
  ];
  if(plot.survey?.plotType)facts.push(['home',plot.survey.plotType,'Plot type']);
  if(plot.survey?.corner!==undefined)facts.push(['map',plot.survey.corner?'Yes':'No','Corner plot']);
  return <dl className={`plot-facts ${compact ? 'compact' : ''}`}>
    {facts.map(([icon, value, label]) => <div key={label}><Icon name={icon} /><span><dt>{publicView?t(label):label}</dt><dd>{publicView?t(value):value}</dd></span></div>)}
  </dl>;
}
export function PriceBreakdown({ plot, offer, label = 'Sale price', balance = false }: { plot:Plot; offer: SampleOffer; label?: string; balance?: boolean }) {
  const p = priceFor(plot, offer);
  return <div className="price-breakdown"><p className="fineprint">Area rounded for display; price uses the recorded area.</p>
    {offer.campaignId&&<p className="offer-context"><strong>{offer.title}</strong><span>{offer.scope}</span></p>}
    <div><span>Recorded base · Rate {money(plot.rate)}/sq yd</span><strong>{money(p.base)}</strong></div>
    <div><span>Fixed premium</span><strong>+{money(p.premium)}</strong></div>
    <div><span>{offer.discountBasisPoints?'Demo offer · '+offerDescription(offer):'No active campaign discount'}</span><strong className="discount">−{money(p.discount)}</strong></div>
    <div className="total"><span>{label}</span><strong>{money(p.total)}</strong></div>
    <div className="booking-price"><span>Booking amount{balance ? ' · Demo' : ''}</span><strong>{money(p.booking)}</strong></div>
    {balance && <div><span>Balance after booking</span><strong>{money(p.balance)}</strong></div>}
  </div>;
}
export function Exclusions() {
  return <p className="fineprint"><Icon name="info" />{BRAND.exclusions}</p>;
}
export function ProfileSelect({ profiles, value, onChange, label, disabled = false }: {
  profiles: Profile[]; value: ProfileId; onChange: (id: ProfileId) => void; label: string; disabled?: boolean;
}) {
  return <select aria-label={label} value={value} disabled={disabled} onChange={event => {
    const profile = profiles.find(p => p.id === event.target.value);
    if (profile) onChange(profile.id);
  }}>{profiles.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>;
}
export function Modal({ type, onClose, children, labelId='dialog-title', trapFocus=true, focusLabel=false, fallbackFocus }: { type: string; onClose: () => void; children: ReactNode; labelId?:string; trapFocus?:boolean; focusLabel?:boolean; fallbackFocus?:()=>HTMLElement|null }) {
  const ref = useRef<HTMLDialogElement>(null);
  const fallback=useRef(fallbackFocus);
  useEffect(() => {
    const dialog = ref.current;
    const restoreFallback = fallback.current;
    const previous = document.activeElement;
    // Let the native dialog choose its label on the first focus pass. Moving
    // focus afterwards would briefly focus and announce the first button.
    const heading = focusLabel ? dialog?.querySelector<HTMLElement>('#'+CSS.escape(labelId)) : null;
    if (heading) heading.autofocus = true;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (previous instanceof HTMLElement && previous.isConnected && previous!==document.body && previous.getClientRects().length>0) previous.focus({preventScroll:focusLabel});
      else restoreFallback?.()?.focus({preventScroll:focusLabel});
    };
  }, [focusLabel,labelId]);
  useEffect(() => {
    // A refreshed offer can replace the focused heading or remove its actions.
    const dialog=ref.current;
    if(focusLabel&&dialog?.open&&document.activeElement===document.body)
      dialog.querySelector<HTMLElement>('#'+CSS.escape(labelId))?.focus();
  },[children,focusLabel,labelId]);
  return <dialog ref={ref} className={`modal lp-dialog ${type}-modal`} aria-labelledby={labelId}
    onKeyDown={event=>{
      if(!trapFocus||event.key!=='Tab')return;
      const controls=[...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,[tabindex="0"]')].filter(e=>e.getClientRects().length>0);
      const first=controls[0],last=controls.at(-1);
      // The heading may follow the close button in DOM order.
      if(focusLabel&&document.activeElement?.id===labelId){
        event.preventDefault();(event.shiftKey?last:first)?.focus();
      }
      else if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
    }}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const r = event.currentTarget.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) onClose();
    }}>{children}</dialog>;
}
