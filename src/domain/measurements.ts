import type { Plot, RiverSourceRecord } from './types.ts';

export const SOURCE_URL='https://river-oaks-plot-map.samvitdurga.chatgpt.site/';
export const SOURCE_DATE='23 Nov 2026';
export const AREA_SCALE=1_000_000n;
/** Six source decimal places, converted without floating-point multiplication. */
export function areaUnits(area:number):bigint {
  if(!Number.isFinite(area)||area<=0||area>1_000_000)throw new RangeError('Invalid area.');
  const text=String(area);
  if(!/^\d+(?:\.\d{1,6})?$/.test(text))throw new RangeError('Area supports at most six decimal places.');
  const [whole,fraction='']=text.split('.');
  return BigInt(whole)*AREA_SCALE+BigInt(fraction.padEnd(6,'0'));
}
export const areaText=(area:number):string=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:6}).format(area);
export const sourceDimensions=(record:RiverSourceRecord):string=>`N ${record.north} · E ${record.east} · S ${record.south} · W ${record.west}`;
export const measurementLabel=(plot:Plot):string=>plot.sourceRecord?'SUDA area':plot.sourceMissing?'Area unverified':plot.sitePlan?'Area · demo':'Area';
