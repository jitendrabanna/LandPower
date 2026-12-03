import type { Plot } from '../domain/types.ts';
import { areaText, SOURCE_DATE, SOURCE_URL } from '../domain/measurements.ts';
import { plotNumber } from '../domain/catalog.ts';

export function PlotSourceDetails({plot,compact=false,acceptedPlot,privateDetails=false}:{plot:Plot;compact?:boolean;acceptedPlot?:Plot;privateDetails?:boolean}){
  const r=plot.sourceRecord;
  if(!r)return plot.sourceMissing?<p className="notice warning">This plot is absent from the supplied online inventory. Its size and availability need verification; booking is unavailable.</p>:null;
  const shape=r.shape?.map(([x,y])=>`${85+x*110},${43+y*110}`).join(' ');
  return <section className={`source-details ${compact?'compact':''}`} aria-label={`Source details for plot ${plotNumber(plot)}`}>
    <div className="source-area-grid">{[['SUDA area',r.sudaArea],['On-Ground',r.groundArea],['Square area',r.squareArea]].map(([label,value])=><div key={label}><span>{label}</span><strong>{areaText(value)}</strong><small>sq yd</small></div>)}</div>
    {acceptedPlot&&acceptedPlot.area!==plot.area&&<p className="notice warning">Current source measurements are shown here. The existing demo booking retains its accepted {areaText(acceptedPlot.area)} sq yd and saved price.</p>}
    <figure className="dimensions-diagram"><figcaption>On-Ground dimensions · feet & inches</figcaption><svg viewBox="0 0 280 195" role="img" aria-label={`Plot ${plotNumber(plot)}: North ${r.north}, East ${r.east}, South ${r.south}, West ${r.west}`}>
      {shape?<polygon points={shape}/>:<rect x="88" y="48" width="105" height="100" rx="7" className="illustrative-shape"/>}
      <text className="dimension-plot" x="140" y="103">{plotNumber(plot)}</text>
      <text className="direction" x="140" y="14">NORTH</text><text x="140" y="33">{r.north}</text>
      <text className="direction" x="239" y="86">EAST</text><text x="239" y="107">{r.east}</text>
      <text className="direction" x="140" y="174">SOUTH</text><text x="140" y="192">{r.south}</text>
      <text className="direction" x="40" y="86">WEST</text><text x="40" y="107">{r.west}</text>
    </svg><small>{shape?'Source shape · Not to scale':'Schematic only · Shape not provided in source'}</small></figure>
    {privateDetails&&(r.customer||r.status!=='Available')&&<div className="source-customer"><span>{r.status==='Registered'?'Registered customer':'Booked for'}</span><strong>{r.customer||'Not provided in source'}</strong>{r.documentNo&&<p><span>Document no.</span><b>{r.documentNo}</b></p>}{r.registrationDate&&<p><span>Registration date</span><b>{r.registrationDate}</b></p>}</div>}
    <p className="source-capture"><a href={SOURCE_URL} target="_blank" rel="noreferrer">Client-supplied source</a> · {SOURCE_DATE}<br/>Snapshot · Availability may change.</p>
  </section>;
}
