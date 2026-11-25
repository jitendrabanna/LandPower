import { useState } from 'react';
import type { Venture } from '../domain/types.ts';
import { Icon } from './Icon.tsx';
import { SOURCE_DATE, SOURCE_URL } from '../domain/measurements.ts';
import { Modal } from './shared.tsx';

export function VentureReference({ venture, plotCount }: { venture: Venture; plotCount: number }) {
  const [open, setOpen] = useState(false);
  if (!venture.layoutImage) return null;
  return <>
    <section className="venture-reference" aria-label="Real venture reference">
      <img src={venture.layoutImage} alt="Client-supplied River Oaks Phase-II plan" />
      <div><strong>Select a plot at its position on the River Oaks plan.</strong><p>Graphical layout with source measurements, plot status and customer details. Hover a plot or tap to open its information card.</p></div>
      <button className="button secondary" onClick={() => setOpen(true)}><Icon name="map" />View venture layout</button>
    </section>
    {open && <Modal type="plan" onClose={() => setOpen(false)}>
      <div className="modal-header"><div><span className="eyebrow">CLIENT-SUPPLIED PHOTOGRAPH · REAL VENTURE</span><h2 id="dialog-title">{venture.name} layout</h2></div><button className="icon-button" aria-label="Close venture layout" onClick={() => setOpen(false)}><Icon name="close" /></button></div>
      <div className="plan-body"><p>Historical photograph: white Available · yellow Sold · crossed Mortgage. These older markings are superseded by the <a href={SOURCE_URL} target="_blank" rel="noreferrer">online inventory snapshot</a> dated {SOURCE_DATE}.</p><figure className="reference-photo"><img src={venture.layoutImage} alt="Original photographed River Oaks Phase-II plan, showing roads, parks, white available plots, yellow sold plots and crossed mortgage plots." /></figure>
        <p className="fineprint">The interactive Layout traces {plotCount} numbered parcels from this photograph. The original image remains unchanged. Traced boundaries and facing are approximate. Current plot cards show supplied SUDA, On-Ground and Square areas plus four-sided measurements. Demo prices use SUDA area at the configured rate; transactions remain simulated.</p>
      </div>
    </Modal>}
  </>;
}
