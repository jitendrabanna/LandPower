import type {Plot,SitePlanParcel} from '../domain/types.ts';

/** Traced against the original 714 × 1280 numbered layout supplied with PS-01.
 * Pixel coordinates are schematic image locations, never surveyed measurements.
 * Each column below records its visually checked labels; non-plot land is excluded.
 */
export const PALM_LAYOUT = {source:'palm-springs-numbered-v1',width:714,height:1280} as const;
type Point=[number,number];
const parcels:SitePlanParcel[]=[];
function column(numbers:number[],left:number,right:number,top:number,bottom:number,section:string,bottomLeft=left,bottomRight=right){
 const at=(x:number,end:number,f:number)=>x+(end-x)*f;
 numbers.forEach((number,i)=>{
  const a=i/numbers.length,b=(i+1)/numbers.length,y1=at(top,bottom,a),y2=at(top,bottom,b);
  const points:Point[]=[[at(left,bottomLeft,a),y1],[at(right,bottomRight,a),y1],[at(right,bottomRight,b),y2],[at(left,bottomLeft,b),y2]];
  parcels.push({source:PALM_LAYOUT.source,number,points,label:[points.reduce((n,p)=>n+p[0],0)/4,(y1+y2)/2],section});
 });
}
// Southern blocks, immediately above the approach road.
column([1,2,3],561,607,804,880,'South-east edge',562,610);
column([19,18,17,16,15,14,13,12,11,10,9,8,7,6,5,4],508,541,805,1105,'South-east block',507,539);
column([20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35],476,508,805,1105,'South-east block',475,507);
column([47,46,45,44,43,42,41,40,39,38,37,36],418,455,805,1105,'South central block');
column([48,49,50,51,52,53,54,55,56,57,58,59],380,418,805,1105,'South central block');
column([71,70,69,68,67,66,65,64,63,62,61,60],326,362,805,1105,'South central block');
column([72,73,74,75,76,77,78,79,80,81,82,83],289,326,805,1105,'South central block');
column([95,94,93,92,91,90,89,88,87,86,85,84],226,263,805,1105,'South-west block');
column([239,240,241,242,243,244,245,246,247,248,249,250],190,226,805,1105,'South-west block');
column([266,265,264,263,262,261,260,259,258,257,256,255,254,253,252,251],141,172,805,1105,'South-west block');
column([295,296,297,298,299,300,301,302,303,304,305,306,307,308,309,310],110,141,805,1105,'South-west block');
column([326,325,324,323,322,321,320,319,318,317,316,315,314,313,312,311],67,90,805,1105,'Western edge',74,90);
// Middle blocks between the two proposed 40 ft roads.
column([339,338,337,336,335,334,333,332,331,330,329,328,327],50,92,515,780,'Western edge',59,92);
column([281,282,283,284,285,286,287,288,289,290,291,292,293,294],110,141,515,780,'Middle-west block');
column([280,279,278,277,276,275,274,273,272,271,270,269,268,267],141,172,515,780,'Middle-west block');
column([229,230,231,232,233,234,235,236,237,238],190,226,515,780,'Middle-west block');
column([105,104,103,102,101,100,99,98,97,96],226,263,515,780,'Middle-west block');
column([106,107,108,109,110,111,112,113,114,115],289,326,515,780,'Middle central block');
column([125,124,123,122,121,120,119,118,117,116],326,362,515,780,'Middle central block');
column([126,127,128,129,130,131,132,133,134,135],380,418,515,780,'Middle central block');
column([145,144,143,142,141,140,139,138,137,136],418,455,515,780,'Middle central block');
column([146,147,148,149,150,151,152,153,154,155,156,157,158],476,509,515,780,'Middle-east block');
column([171,170,169,168,167,166,165,164,163,162,161,160,159],509,541,515,780,'Middle-east block');
// Northern blocks, below the recreation area. Plot 202 has a double-height cell.
column([173,172],560,577,447,490,'North-east edge',560,579);
column([183,182,181,180,179,178,177,176,175,174],508,541,295,490,'North-east block');
column([184,185,186,187,188,189,190,191,192,193],475,508,295,490,'North-east block');
column([201,200,199,198,197,196,195,194],417,454,290,490,'North central block');
column([202],379,417,290,340,'North central block');
column([203,204,205,206,207,208],379,417,340,490,'North central block');
column([215,214,213,212,211,210,209],326,362,312,490,'North-west block');
column([216,217,218,219,220,221,222],288,326,312,490,'North-west block');
column([225,224,223],226,263,414,490,'North-west edge');
column([226,227,228],190,226,414,490,'North-west edge');

export const PALM_PARCELS:readonly SitePlanParcel[]=parcels.sort((a,b)=>a.number-b.number);
/** Availability was explicitly requested by the owner on 12 December 2026.
 * Unknown per-plot measurements stay unrecorded; they are not inferred from pixels.
 */
export function palmSpringsPlots():Plot[]{return PALM_PARCELS.map(sitePlan=>({
 id:`PS-${String(sitePlan.number).padStart(3,'0')}`,number:String(sitePlan.number),ventureId:'palm-springs',
 area:0,dimensions:'Not recorded',facing:'Not recorded',road:0,measurementsPending:true,
 rate:0,premium:0,initialStatus:'Available',revision:1,sitePlan:structuredClone(sitePlan),
}));}
