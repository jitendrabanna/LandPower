import {DIRECTIONS} from './plotInventory.ts';
import {ventureRoute,ventureForRoute,publicPlotIdentity} from './ventureRoutes.ts';
import type { Plot, PlotFilters, PlotStatus, Price, SampleOffer, Venture } from './types.ts';
import type { PublicPromotion } from './campaignPromotion.ts';
import { EMPTY_FILTERS, STATUSES } from './inventory.ts';
import { plotNumber } from './catalog.ts';


export type BrowseStatus = PlotStatus | 'Needs review';
export type PublicVenture = Pick<Venture,'id'|'name'|'location'|'region'|'description'|'kind'|'layoutImage'|'inventoryMode'> & { publicFacts?: import('../config/venturePublicFacts.ts').VenturePublicFacts | null };
export interface PlotFact {status:BrowseStatus;bookable:boolean;price:Price|null;issue:string|null}
export interface BrowseSnapshot {
  venture:PublicVenture; ventures:PublicVenture[]; plots:Plot[]; offers:Record<string,SampleOffer>;
  facts:Record<string,PlotFact>; campaigns:PublicPromotion[]; capturedAt:string; revision:number;
  sourceDate:string|null; simulation:boolean;
  campaignAvailability?: {id:string;reason:'no-eligible-plots'|'paused'|'ended'|'unavailable'}[];
}
export interface BrowseContext {ventureId:string;plotId:string;view:'layout'|'list';filters:PlotFilters;query:string;sort:'number'|'price-asc'|'area-asc';campaignId:string;section:string;error:string}
export function browseContext(hash:string,publicVenture=false):BrowseContext {
  const q=new URLSearchParams(hash.split('?')[1]);
  const c:BrowseContext={ventureId:q.get('venture')??ventureForRoute(hash)??'grove',plotId:q.get('plot')??'',view:q.get('view')==='list'?'list':'layout',filters:{...EMPTY_FILTERS},query:q.get('q')??'',sort:(q.get('sort')??'number') as BrowseContext['sort'],campaignId:q.get('campaign')??'',section:q.get('section')??'',error:''};
  for(const key of ['status','area','facing','price'] as const)c.filters[key]=q.get(key)??'';
  if(hash.split('?')[0]==='#explore/available')c.filters.status='Available';
  const validId=(s:string)=>/^[A-Za-z0-9_-]{1,140}$/.test(s);
  if(!validId(c.ventureId)||(publicVenture&&ventureForRoute(hash)!==c.ventureId)||(c.plotId&&!validId(c.plotId))||(c.campaignId&&!validId(c.campaignId)))c.error='This venture or plot link is invalid. Choose a venture to continue.';
  if((c.filters.status&&!([...STATUSES,'Needs review'] as string[]).includes(c.filters.status))||(c.filters.facing&&!DIRECTIONS.some(d=>d===c.filters.facing))||(c.filters.area&&!/^\d+(?:\.\d{1,6})?$/.test(c.filters.area))||(c.filters.price&&!['under','mid','over'].includes(c.filters.price))||!['number','price-asc','area-asc'].includes(c.sort)||c.query.length>40||(q.has('view')&&!['layout','list'].includes(q.get('view')!)))c.error='This browsing filter is invalid. Clear filters to continue.';
  return c;
}
export function browseHref(c:BrowseContext,where:'explore'|'venture'='explore') {
  const q=new URLSearchParams({venture:c.ventureId});
  if(c.plotId)q.set('plot',c.plotId);
  q.set('view',c.view);
  for(const k of ['status','area','facing','price'] as const)if(c.filters[k])q.set(k,c.filters[k]);
  if(c.query)q.set('q',c.query);if(c.sort!=='number')q.set('sort',c.sort);if(c.campaignId)q.set('campaign',c.campaignId);
  if(where==='venture'&&c.section)q.set('section',c.section);
  return (where==='venture'?(ventureRoute(c.ventureId)??'#projects'):'#explore')+'?'+q;
}
export function safeBrowseReturn(value:unknown):string|null {
  if(typeof value!=='string'||value.length>1200||!/^#(?:explore|projects\/(?:river-oaks-phase-ii|palm-springs))(?:\?|$)/.test(value))return null;
  const publicVenture=!!ventureForRoute(value),c=browseContext(value,publicVenture);
  if(c.error||!['grove','meadows','palm-springs'].includes(c.ventureId))return null;
  return browseHref(c,publicVenture?'venture':'explore');
}
export function bookingHref(c:BrowseContext,where:'explore'|'venture') {
  return (import.meta.env?.BASE_URL??'/')+'portal?'+new URLSearchParams({entry:'customer',book:c.plotId,venture:c.ventureId,returnTo:browseHref(c,where)});
}
export function bookingContext(search:string){
  const q=new URLSearchParams(search),plotId=q.get('book'),ventureId=q.get('venture')??'grove';
  if(!plotId)return {plotId:null,ventureId,error:q.has('book')?'Choose a valid plot.':''};
  const back=q.get('returnTo'),safe=safeBrowseReturn(back),context=safe?browseContext(safe):null;
  const error=!publicPlotIdentity(ventureId,plotId)?'This plot does not belong to the supported booking venture.':back&&(!safe||context?.plotId!==plotId||context?.ventureId!==ventureId)?'The booking return context is invalid. Select the plot again.':'';
  return {plotId,ventureId,error};
}
export function matchingPlots(data:BrowseSnapshot,c:BrowseContext):Plot[] {
  if(c.error)return [];
  const f=c.filters;
  return data.plots.filter(p=>{
    const fact=data.facts[p.id],total=fact?.price?.total;
    return (!f.status||fact?.status===f.status)&&(!f.area||!p.sourceMissing&&p.area===Number(f.area))&&(!f.facing||p.facing===f.facing)&&(!c.query||plotNumber(p).toLowerCase().includes(c.query.trim().toLowerCase()))&&(!f.price||total!==undefined&&total!==null&&(f.price==='under'?total<350000000:f.price==='mid'?total>=350000000&&total<=450000000:total>450000000));
  }).sort((a,b)=>{const n=c.sort==='price-asc'?(data.facts[a.id].price?.total??Infinity)-(data.facts[b.id].price?.total??Infinity):c.sort==='area-asc'?(a.sourceMissing?Infinity:a.area)-(b.sourceMissing?Infinity:b.area):0;return (!Number.isNaN(n)&&n!==0?n:0)||plotNumber(a).localeCompare(plotNumber(b),'en',{numeric:true})||a.id.localeCompare(b.id);});
}
export function browseCounts(data:Pick<import('./websiteViews.ts').WebsiteBrowse,'plots'|'facts'>){
  const plots=[...new Map(data.plots.map(p=>[p.id,p])).values()];
  const statuses=Object.fromEntries([...STATUSES,'Needs review'].map(s=>[s,plots.filter(p=>data.facts[p.id]?.status===s).length]));
  return {plots:plots.length,mapped:plots.filter(p=>p.sitePlan).length,matched:plots.filter(p=>p.sourceRecord).length,unmatched:plots.filter(p=>p.sourceMissing).length,available:plots.filter(p=>data.facts[p.id]?.bookable).length,statuses};
}

/** Website links retire financial filters without discarding the selected parcel. */
export function websiteBrowseContext(hash:string,publicVenture=false):BrowseContext {
  const [path,query]=hash.split('?'),q=new URLSearchParams(query);q.delete('price');if(q.get('sort')==='price-asc')q.delete('sort');
  return browseContext(path+'?'+q,publicVenture);
}
export function websiteMatchingPlots(data:import('./websiteViews.ts').WebsiteBrowse,c:BrowseContext):import('./bookingRequest.ts').DisplayPlot[]{
  if(c.error)return [];const f=c.filters;
  return data.plots.filter(p=>(!f.status||data.facts[p.id]?.status===f.status)&&(!f.area||!p.sourceMissing&&p.area===Number(f.area))&&(!f.facing||p.facing===f.facing)&&(!c.query||plotNumber(p).toLowerCase().includes(c.query.trim().toLowerCase())))
    .sort((a,b)=>(c.sort==='area-asc'?(a.sourceMissing?Infinity:a.area)-(b.sourceMissing?Infinity:b.area):0)||plotNumber(a).localeCompare(plotNumber(b),'en',{numeric:true})||a.id.localeCompare(b.id));
}

export function customerLoginHref(hash:string){const back=safeBrowseReturn(hash);return '/portal?'+new URLSearchParams({entry:'customer',...(back?{returnTo:back}:{})});}
