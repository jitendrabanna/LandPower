import {readMembership} from '../domain/membershipCampaign.ts';
import { readPresentation } from '../domain/campaignPresentation.ts';
import type { Campaign, CampaignStatus, DemoCatalog, SampleOffer, VentureId } from '../domain/types.ts';

const invalid=():never=>{throw new Error('Saved campaign data could not be read. Existing data has been retained.');};
export const record=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:invalid();
export function readCampaign(value:unknown):Campaign {
  const c=record(value);
  if(typeof c.id!=='string'||!/^[\w-]{1,140}$/.test(c.id)||!Number.isSafeInteger(c.revision)||Number(c.revision)<0)invalid();
  if(typeof c.title!=='string'||!c.title.trim()||c.title.length>100||typeof c.message!=='string'||c.message.length>400)invalid();
  if(c.ventureId!==null&&c.ventureId!=='grove'&&c.ventureId!=='meadows'&&c.ventureId!=='palm-springs')invalid();
  if(!Array.isArray(c.targetPlotIds)||c.targetPlotIds.some(id=>typeof id!=='string')||new Set(c.targetPlotIds).size!==c.targetPlotIds.length)invalid();
  if(c.discountBasisPoints!==null&&(!Number.isSafeInteger(c.discountBasisPoints)||Number(c.discountBasisPoints)<=0||Number(c.discountBasisPoints)>=10000))invalid();
  if(!['Draft','Active','Paused','Ended'].includes(String(c.status))||!Number.isFinite(Date.parse(String(c.createdAt)))||!Number.isFinite(Date.parse(String(c.updatedAt))))invalid();
  if(c.kind!==undefined&&!['property','membership'].includes(String(c.kind)))invalid();
  if(c.kind==='membership'){readMembership(c.membership);if(c.discountBasisPoints!==null||(c.targetPlotIds as string[]).length||!c.ventureId)invalid();}else if(c.membership!==undefined)invalid();
  if(c.status==='Active'&&c.kind!=='membership'&&(!c.ventureId||!(c.message as string).trim()||c.discountBasisPoints===null||!(c.targetPlotIds as string[]).length))invalid();
  if(c.legacyOfferId!==undefined&&(typeof c.legacyOfferId!=='string'||!c.legacyOfferId))invalid();
  return {...(c.kind?{kind:c.kind as Campaign['kind']} :{}),...(c.kind==='membership'?{membership:readMembership(c.membership)}:{}),...(c.presentation!==undefined?{presentation:readPresentation(c.presentation)}:{}),id:c.id as string,revision:Number(c.revision),title:c.title as string,message:c.message as string,ventureId:c.ventureId as VentureId|null,targetPlotIds:c.targetPlotIds as string[],discountBasisPoints:c.discountBasisPoints as number|null,status:c.status as CampaignStatus,createdAt:c.createdAt as string,updatedAt:c.updatedAt as string,...(c.legacyOfferId?{legacyOfferId:c.legacyOfferId as string}:{})};
}
export function readMarketing(value:unknown,catalog:Pick<DemoCatalog,'plots'>,readOffer:(v:unknown)=>SampleOffer):NonNullable<DemoCatalog['marketing']> {
  const m=record(value);if(m.version!==1||!Array.isArray(m.campaigns))invalid();
  const campaigns=(m.campaigns as unknown[]).map(readCampaign);
  if(new Set(campaigns.map(c=>c.id)).size!==campaigns.length)invalid();
  const active=new Set<string>();
  for(const c of campaigns)for(const id of c.targetPlotIds){
    if(!catalog.plots.some(p=>p.id===id&&p.ventureId===c.ventureId))invalid();
    if(c.status==='Active'){if(active.has(id))invalid();active.add(id);}
  }
  const protectedOffers:Record<string,SampleOffer>={};
  for(const [id,offer] of Object.entries(record(m.protectedOffers))){
    if(!catalog.plots.some(p=>p.id===id))invalid();protectedOffers[id]=readOffer(offer);
  }
  if(catalog.plots.some(p=>['Booked','Sold','Registered'].includes(p.initialStatus)&&!protectedOffers[p.id]))invalid();
  return {version:1,campaigns,protectedOffers};
}
