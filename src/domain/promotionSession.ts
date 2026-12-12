export interface SessionStorageLike {getItem(key:string):string|null;setItem(key:string,value:string):void}
const KEY='land-power-promotion-session-v2';
/** Per-campaign, meaningful content revision. No user IDs, cookies or timestamp resets. */
export class PromotionSession {
 private skipped=false; private decisions=new Set<string>();
 storage:()=>SessionStorageLike|null;
 constructor(storage:()=>SessionStorageLike|null){this.storage=storage;}
 used(){return this.skipped;}
 skip(){this.skipped=true;}
 claim(id:string,revision:number){
  if(this.skipped)return false;
  try{const saved=JSON.parse(this.storage()?.getItem(KEY)||'[]');if(Array.isArray(saved))for(const key of saved)if(typeof key==='string')this.decisions.add(key);const old=JSON.parse(this.storage()?.getItem('land-power-promotion-session-v1')||'null');if(old?.id&&Number.isInteger(old.revision))this.decisions.add(old.id+':'+old.revision);}catch{/* Memory fallback. */}
  const key=id+':'+revision;if(this.decisions.has(key))return false;this.decisions.add(key);
  try{this.storage()?.setItem(KEY,JSON.stringify([...this.decisions].slice(-100)));}catch{/* Memory fallback. */}return true;
 }
}
export const promotionSession=new PromotionSession(()=>typeof window==='undefined'?null:window.sessionStorage);
export const isPromotionHome=(hash:string,path='/',base='/')=>(hash===''||hash==='#home')&&(path===base||path===base.replace(/\/$/,''));
let origin:{ventureId:string;campaignId:string}|null=null;
export function rememberPromotionOrigin(ventureId:string,campaignId:string){origin={ventureId,campaignId};}
export function promotionOrigin(ventureId:string){return origin?.ventureId===ventureId?origin.campaignId:undefined;}
