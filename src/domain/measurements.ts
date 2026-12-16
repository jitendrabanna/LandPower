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
/** Presentation only; never feed this rounded value into prices or filters. */
export const areaText=(area:unknown):string=>typeof area==='number'&&Number.isFinite(area)&&area>0?new Intl.NumberFormat('en-IN',{maximumFractionDigits:0}).format(area):'Unavailable';
export const areaDescription=(value:string):string=>{const m=value.trim().match(/^(\d+(?:\.\d+)?)\s*(?:sq\s*yd|sq\.?\s*yards?|square\s*yards?)$/i);return m?`${areaText(Number(m[1]))} sq yd`:value;};
export const sourceDimensions=(record:RiverSourceRecord):string=>`N ${record.north} · E ${record.east} · S ${record.south} · W ${record.west}`;
export const measurementLabel=(plot:Pick<Plot,'sourceRecord'|'sourceMissing'|'sitePlan'> & {area?:number}):string=>plot.sourceRecord&&(plot.area===undefined||plot.area===plot.sourceRecord.sudaArea)?'SUDA area':plot.sourceMissing?'Area unverified':'Area';
