import type {DisplayPlot} from '../domain/bookingRequest.ts';
import { usePublicText } from './usePublicText.ts';
import type { Plot } from '../domain/types.ts';
import { areaText, sourceDimensions, SOURCE_DATE, SOURCE_URL } from '../domain/measurements.ts';
import { plotNumber } from '../domain/catalog.ts';

export function PlotSourceDetails({plot,compact=false,acceptedPlot,privateDetails=false,publicView=false}:{plot:DisplayPlot;compact?:boolean;acceptedPlot?:Plot;privateDetails?:boolean;publicView?:boolean}){
  const t=usePublicText();
  const r=plot.sourceRecord;
  if(!r&&plot.measurementsPending)return <p>{t(plot.area>0||plot.road>0||plot.dimensions!=='Not recorded'?'Some measurements are still pending.':'Measurements have not been recorded. Please contact our team for details.')}</p>;
  if(!r)return plot.sourceMissing?<p className="notice warning">{t("This plot’s size and availability need verification. Booking is unavailable.")}</p>:null;
  const shape=r.shape?.map(([x,y])=>`${85+x*110},${43+y*110}`).join(' ');
  return <section className={`source-details ${compact?'compact':''}`} aria-label={publicView?t('Measurements for plot {plotNumber}',{plotNumber:plotNumber(plot)}):`Source details for plot ${plotNumber(plot)}`}>
    {plot.dimensions!==sourceDimensions(r)&&<p><strong>{t('Dimensions')}</strong> · {plot.dimensions} {t('ft')}</p>}
    <div className="source-area-grid">{[['SUDA area',r.sudaArea],['On-Ground',r.groundArea],['Square area',r.squareArea]].map(([label,value])=><div key={label}><span>{t(String(label))}</span><strong>{areaText(value)}</strong><small>{t("sq yd")}</small></div>)}</div>
    {acceptedPlot&&acceptedPlot.area!==plot.area&&<p className="notice warning">{t("Current source measurements are shown here. The existing demo booking retains its accepted {area} sq yd and saved price.",{area:areaText(acceptedPlot.area)})}</p>}
    <figure className="dimensions-diagram"><figcaption>{t("On-Ground dimensions · feet & inches")}</figcaption><svg viewBox="0 0 280 195" role="img" aria-label={t('Plot {plotNumber}: North {north}, East {east}, South {south}, West {west}',{plotNumber:plotNumber(plot),north:r.north,east:r.east,south:r.south,west:r.west})}>
      {shape?<polygon points={shape}/>:<rect x="88" y="48" width="105" height="100" rx="7" className="illustrative-shape"/>}
      <text className="dimension-plot" x="140" y="103">{plotNumber(plot)}</text>
      <text className="direction" x="140" y="14">{t("NORTH")}</text><text x="140" y="33">{r.north}</text>
      <text className="direction" x="239" y="86">{t("EAST")}</text><text x="239" y="107">{r.east}</text>
      <text className="direction" x="140" y="174">{t("SOUTH")}</text><text x="140" y="192">{r.south}</text>
      <text className="direction" x="40" y="86">{t("WEST")}</text><text x="40" y="107">{r.west}</text>
    </svg><small>{t(shape?(publicView?'Recorded outline · Not to scale':'Source shape · Not to scale'):(publicView?'Schematic only · Outline unverified':'Schematic only · Shape not provided in source'))}</small></figure>
    {privateDetails&&(r.customer||r.status!=='Available')&&<div className="source-customer"><span>{r.status==='Registered'?'Registered customer':'Booked for'}</span><strong>{r.customer||'Not provided in source'}</strong>{r.documentNo&&<p><span>{t("Document no.")}</span><b>{r.documentNo}</b></p>}{r.registrationDate&&<p><span>{t("Registration date")}</span><b>{r.registrationDate}</b></p>}</div>}
    {publicView?<p className="source-capture">{t("Recorded measurements · Not a surveyed plan. Confirm boundaries and measurements with the team.")}</p>:<p className="source-capture"><a href={SOURCE_URL} target="_blank" rel="noreferrer">{t("Client-supplied source")}</a> · {SOURCE_DATE}<br/>{t("Snapshot · Availability may change.")}</p>}
  </section>;
}
