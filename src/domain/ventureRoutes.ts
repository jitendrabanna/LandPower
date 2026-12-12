/** Stable public identities; page content is read from the persisted catalogue/CMS. */
export const VENTURE_ROUTES: Readonly<Record<string,string>> = {grove:'#projects/river-oaks-phase-ii','palm-springs':'#projects/palm-springs'};
export const ventureRoute=(id:string)=>VENTURE_ROUTES[id]??null;
export const ventureForRoute=(hash:string)=>Object.keys(VENTURE_ROUTES).find(id=>VENTURE_ROUTES[id]===hash.split('?')[0])??null;

/** A safe identifier is not proof of inventory; the server resolves its exact parent record. */
export function publicPlotIdentity(ventureId:string,id:string){
 if(ventureId==='grove')return /^RO-\d{3}$/.test(id)&&Number(id.slice(3))>=1&&Number(id.slice(3))<=143;
 return !!ventureRoute(ventureId)&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,139}$/.test(id)&&!/^(?:RO|A|B)-/.test(id);
}
export function ventureBrowseLink(ventureId:string|null|undefined,plotId?:string|null){
 if(!ventureId||!ventureRoute(ventureId))return '#explore';
 const q=new URLSearchParams({venture:ventureId,section:'plots'});if(plotId)q.set('plot',plotId);
 return ventureRoute(ventureId)+'?'+q;
}
