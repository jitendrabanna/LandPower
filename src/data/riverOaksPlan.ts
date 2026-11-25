import type { Facing, Plot, SitePlanParcel } from '../domain/types.ts';
import { RIVER_OAKS_RATE_PAISE } from './riverOaksRate.ts';

export const RIVER_PLAN_REVISION = 'river-oaks-photo-v1' as const;
type Point = [number, number];
type TracedParcel = { number: number; points: Point[]; facing: Facing; section: string; note?: string };
const parcels: TracedParcel[] = [];
const add = (number: number, points: Point[], facing: Facing, section: string, note?: string) => parcels.push({number, points, facing, section, ...(note ? {note} : {})});

/** Image-coordinate traces, not georeferenced survey boundaries. Source: the
 * client's unchanged 899 × 1599 photograph. Keep its perspective and parcel order. */
function row(numbers: number[], top: number[], bottom: number[], topY: [number, number], bottomY: [number, number], facing: Facing, section: string) {
  const y = (index: number, ends: [number, number]) => Math.round(ends[0] + (ends[1] - ends[0]) * index / numbers.length);
  numbers.forEach((number, i) => add(number, [[top[i],y(i,topY)],[top[i+1],y(i+1,topY)],[bottom[i+1],y(i+1,bottomY)],[bottom[i],y(i,bottomY)]], facing, section));
}
const range = (start: number, end: number) => Array.from({length:Math.abs(end-start)+1},(_,i)=>start+i*(end>=start?1:-1));
const north = 'Northern block · below Green Park';
row(range(1,9), [472,506,535,563,591,619,646,674,703,739], [473,507,536,564,592,620,647,675,704,740], [389,378], [427,417], 'North', north);
row(range(18,10), [473,507,536,564,592,620,647,675,704,740], [474,508,537,565,593,621,648,676,705,742], [427,417], [467,456], 'South', north);
const nw = 'North-west block · below Children Park';
row(range(31,22), [97,136,164,192,220,247,274,301,329,356,383], [83,125,155,184,212,240,269,297,326,354,383], [518,510], [573,562], 'North', nw);
row(range(32,41), [83,125,155,184,212,240,269,297,326,354,383], [68,119,151,181,211,240,268,297,326,354,383], [573,562], [630,619], 'South', nw);
add(19,[[383,510],[436,507],[438,544],[384,547]],'East',nw);
add(20,[[384,547],[438,544],[439,578],[384,581]],'East',nw);
add(21,[[384,581],[439,578],[439,616],[384,619]],'East',nw);
const ne = 'North-east block · east of the central road';
row(range(42,50), [476,511,539,566,594,621,649,677,705,742], [477,512,540,567,595,622,650,678,706,743], [505,494], [560,550], 'North', ne);
row(range(62,54), [477,512,540,567,595,622,650,678,706,743], [478,513,541,568,596,623,651,679,707,744], [560,550], [615,604], 'South', ne);
add(53,[[743,523],[787,525],[789,603],[744,604]],'South',ne);
add(52,[[787,525],[832,530],[833,601],[789,603]],'South',ne);
add(51,[[832,530],[875,526],[874,599],[833,601]],'South',ne);
const sw = 'South-west block · west of the central road';
row(range(74,64), [59,95,128,161,194,222,250,278,306,334,362,390], [49,97,130,163,196,224,252,280,308,336,364,391], [668,655], [724,712], 'North', sw);
row(range(75,86), [47,77,108,139,170,200,229,257,285,313,340,366,391], [26,75,108,139,170,200,229,257,285,313,340,366,392], [724,712], [778,766], 'South', sw);
add(63,[[390,655],[443,653],[443,692],[391,694]],'East',sw);
add(87,[[391,694],[443,692],[444,726],[392,728]],'East',sw);
add(88,[[392,728],[444,726],[444,764],[392,766]],'East',sw);
const se = 'South-east block · east of the central road';
row(range(89,102), [480,517,545,573,600,628,656,684,712,739,766,793,820,848,873], [481,519,547,575,602,630,658,686,714,741,768,795,822,850,872], [651,636], [707,693], 'North', se);
row(range(115,103), [481,521,549,577,605,633,661,689,717,745,773,801,830,872], [482,523,551,579,607,635,663,691,719,747,775,803,832,870], [707,693], [761,748], 'South', se);
const south = 'Southern edge · below the lower 40 ft road';
add(124,[[488,801],[533,799],[533,865],[489,862]],'North',south);
add(123,[[533,799],[584,797],[575,868],[533,865]],'North',south);
add(122,[[584,797],[628,794],[627,822],[581,822]],'North',south);
add(121,[[628,794],[666,793],[667,824],[627,822]],'North',south);
add(120,[[666,793],[705,792],[705,825],[667,824]],'North',south);
add(119,[[705,792],[743,790],[742,828],[705,825]],'North',south);
add(118,[[743,790],[779,788],[778,830],[742,828]],'North',south);
add(117,[[779,788],[815,787],[814,832],[778,830]],'North',south);
add(116,[[815,787],[859,783],[850,836],[814,832]],'North',south);
row(range(133,125), [171,208,235,263,292,321,361,396,441,488], [168,207,235,264,293,322,362,397,442,489], [814,801], [864,862], 'North', south);
add(136,[[168,864],[207,864],[207,910],[168,912]],'South',south);
add(135,[[207,864],[235,864],[234,909],[207,910]],'South',south);
add(134,[[235,864],[293,864],[267,907],[234,909]],'South',south);
const corner = 'South-west corner · beside the perimeter road';
add(137,[[76,814],[130,812],[131,848],[76,850]],'East',corner);
add(138,[[76,850],[131,848],[130,878],[76,879]],'East',corner);
add(139,[[76,879],[130,878],[129,907],[75,910]],'East',corner);
add(140,[[29,816],[76,814],[76,859],[22,858]],'North',corner);
add(141,[[32,862],[76,859],[75,910],[25,914]],'South',corner);
add(142,[[40,944],[113,947],[114,958]],'North','Bottom boundary · below perimeter road','Small edge parcel: verify its number and boundary on the original plan.');
add(143,[[113,947],[180,945],[171,974],[114,958]],'North','Bottom boundary · below perimeter road');

// Photograph markings, not a live availability feed. Crosses take precedence.
export const RIVER_SOLD = [1,2,3,4,5,6,7,8,9,16,17,18,19,21,22,23,24,25,26,27,28,29,34,36,37,42,45,46,48,63,64,67,68,69,70,80,81,82,88,89,115];
export const RIVER_MORTGAGED = [74,75,...range(125,141)];
export const RIVER_PARCELS = parcels.sort((a,b)=>a.number-b.number);

export function riverOaksPlots(rate = RIVER_OAKS_RATE_PAISE): Plot[] {
  return RIVER_PARCELS.map(p => {
    const sitePlan: SitePlanParcel = {
      source:RIVER_PLAN_REVISION, number:p.number, points:structuredClone(p.points),
      label:[p.points.reduce((n,p)=>n+p[0],0)/p.points.length,p.points.reduce((n,p)=>n+p[1],0)/p.points.length],
      section:p.section, ...(p.note ? {note:p.note} : {}),
    };
    const restricted = RIVER_MORTGAGED.includes(p.number);
    return {id:`RO-${String(p.number).padStart(3,'0')}`,ventureId:'grove',
      // Commercial measurements are explicit demo inputs, not photo measurements.
      area:200,dimensions:'40 × 45',facing:p.facing,road:40,rate,premium:p.number===12?1_00_000_00:0,
      initialStatus:restricted?'Restricted':RIVER_SOLD.includes(p.number)?'Sold':'Available',
      ...(restricted?{restrictionReason:'Mortgage' as const,bankAvailability:'Not released' as const}:{}),sitePlan};
  });
}
