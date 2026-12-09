export interface SessionStorageLike {getItem(key:string):string|null;setItem(key:string,value:string):void}
const KEY='land-power-promotion-session-v1';
/** Per-tab decision; no persistent cookies, user IDs or tracking. Storage may be blocked. */
export class PromotionSession {
  private shown=false;
  storage:()=>SessionStorageLike|null;
  constructor(storage:()=>SessionStorageLike|null){this.storage=storage;}
  used(){try{this.shown=this.shown||Boolean(this.storage()?.getItem(KEY));}catch{/* Keep the in-memory decision. */}return this.shown;}
  skip(){if(this.used())return;this.shown=true;try{this.storage()?.setItem(KEY,JSON.stringify({decision:'skipped-for-interaction'}));}catch{/* Memory fallback. */}}
  claim(id:string,revision:number){if(this.used())return false;this.shown=true;try{this.storage()?.setItem(KEY,JSON.stringify({id,revision}));}catch{/* Once per loaded tab even when storage is blocked. */}return true;}
}
export const promotionSession=new PromotionSession(()=>typeof window==='undefined'?null:window.sessionStorage);
export const isPromotionHome=(hash:string,path='/',base='/')=>(hash===''||hash==='#home')&&(path===base||path===base.replace(/\/$/,''));
let origin:{ventureId:string;campaignId:string}|null=null;
/** Deliberate Explore context, never parsed from a public query string or used as price authority. */
export function rememberPromotionOrigin(ventureId:string,campaignId:string){origin={ventureId,campaignId};}
export function promotionOrigin(ventureId:string){return origin?.ventureId===ventureId?origin.campaignId:undefined;}
