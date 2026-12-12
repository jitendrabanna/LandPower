import {ventureRoute,ventureForRoute} from './ventureRoutes.ts';
import type { WebsiteBrowse as BrowseSnapshot } from './websiteViews.ts';
import { browseContext } from './plotBrowse.ts';
import { publicVentureFacts } from '../config/venturePublicFacts.ts';
import { currentOffer, offerTerms } from './publicOffer.ts';
import { plotNumber } from './catalog.ts';

export const FAQS=[
  {id:'FAQ-01',key:'ventures',dependency:'choices',action:'projects'},
  {id:'FAQ-02',key:'location',dependency:'facts',action:'location'},
  {id:'FAQ-03',key:'availability',dependency:'inventory',action:'plots'},
  {id:'FAQ-04',key:'sizes',dependency:'process',action:'plots'},
  {id:'FAQ-05',key:'pricing',dependency:'inventory',action:'details'},
  {id:'FAQ-06',key:'offers',dependency:'inventory',action:'offers'},
  {id:'FAQ-07',key:'visit',dependency:'process',action:'visit'},
  {id:'FAQ-08',key:'pickup',dependency:'process',action:'pickup'},
  {id:'FAQ-09',key:'documents',dependency:'facts',action:'documents'},
  {id:'FAQ-10',key:'callback',dependency:'process',action:'callback'},
] as const;
export type FaqId=typeof FAQS[number]['id'];
export type ChatIntent='question'|'topic'|'callback'|'site-visit'|'pickup';
export interface ChatOrigin {topicId:FaqId|null;intent:ChatIntent}
export interface ChatContext {ventureId:string|null;plotId:string|null;campaignId:string|null}
export interface ChatVenture {id:string;name:string;kind:'real'|'fictional';href:string}
export const GENERAL_CHAT_CONTEXT:ChatContext={ventureId:null,plotId:null,campaignId:null};
export function validChatOrigin(value:unknown,kind:'enquiry'|'visit'):value is ChatOrigin {
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const v=value as Record<string,unknown>;
  if(Object.keys(v).length!==2||!Object.hasOwn(v,'topicId')||!Object.hasOwn(v,'intent'))return false;
  if(kind==='visit')return v.intent==='site-visit'&&v.topicId==='FAQ-07'||v.intent==='pickup'&&v.topicId==='FAQ-08';
  return v.intent==='question'&&v.topicId===null||v.intent==='callback'&&v.topicId==='FAQ-10'||v.intent==='topic'&&FAQS.some(f=>f.id===v.topicId&&f.id!=='FAQ-10');
}
export function chatRouteContext(hash:string):ChatContext {
  const path=hash.split('?')[0],venture=!!ventureForRoute(path);
  if(!venture&&!/^#explore(?:\/available)?$/.test(path))return {...GENERAL_CHAT_CONTEXT};
  const c=browseContext(hash,venture);
  return c.error?{...GENERAL_CHAT_CONTEXT}:{ventureId:c.ventureId,plotId:c.plotId||null,campaignId:c.campaignId||null};
}
export function changeChatVenture(ventureId:string|null):ChatContext{return {ventureId,plotId:null,campaignId:null};}
export function chatHref(c:ChatContext,section='plots'){
  if(!c.ventureId)return '#projects';
  const query=new URLSearchParams({venture:c.ventureId,section});
  if(c.plotId)query.set('plot',c.plotId);
  if(c.campaignId)query.set('campaign',c.campaignId);
  return (ventureRoute(c.ventureId)??'#explore')+'?'+query;
}
export function chatPublicFacts(id:string|null){return id?publicVentureFacts(id):null;}
/** Never substitute a different venture/plot. A response is useful only for its exact context. */
export function chatData(data:BrowseSnapshot|null,c:ChatContext){
  if(!data||data.venture.id!==c.ventureId)return null;
  const plot=c.plotId?data.plots.find(p=>p.id===c.plotId):undefined;
  return {data,plot,label:plot?plotNumber(plot):null,fact:plot?data.facts[plot.id]:null};
}
export function chatOffer(data:BrowseSnapshot,c:ChatContext):{state:'active'|'none'|'unavailable'|'ineligible';title?:string;detail?:string;campaignId?:string}{
  if(data.venture.id!==c.ventureId||c.plotId&&!data.plots.some(p=>p.id===c.plotId))return {state:'unavailable'};
  const view=currentOffer(data,c.campaignId??'',c.plotId??'');
  if(view.ineligible)return {state:'ineligible'};
  if(view.promotion){const terms=offerTerms({...view.promotion,simulated:data.simulation||view.promotion.simulated});return terms.available?{state:'active',title:view.promotion.headline,detail:terms.detail,campaignId:view.promotion.id}:{state:'unavailable'};}
  return {state:view.unavailable||view.linked==='unavailable'?'unavailable':'none'};
}
/** Used by public reads only; no actor or private DTO cache. */
export function createChatReadGuard(){let sequence=0;return {begin(){const current=++sequence;return ()=>current===sequence;},invalidate(){sequence++;}};}
