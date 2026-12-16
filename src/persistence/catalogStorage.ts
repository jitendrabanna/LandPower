import {BOUNDARIES,DIRECTIONS,PLOT_TYPES,validFeet} from '../domain/plotInventory.ts';
import type {Survey} from '../domain/plotInventory.ts';
import {areaUnits} from '../domain/measurements.ts';
import {publicPlotIdentity} from '../domain/ventureRoutes.ts';
import {DEVELOPMENT_STATUSES} from '../domain/publicMarketing.ts';
import { readSourceRecord } from './sourceStorage.ts';
import { sourceDimensions } from '../domain/measurements.ts';
import { STATUSES } from '../domain/inventory.ts';
import { readMarketing } from './marketingStorage.ts';
import type { DemoBank, DemoCatalog, Facing, Plot, PlotStatus, SampleOffer, SitePlanParcel, Venture, VentureId } from '../domain/types.ts';

const INVALID = 'Saved demo catalog could not be read. Use Reset Demo to start again.';
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(INVALID);
  return value as Record<string, unknown>;
}
function text(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(INVALID);
  return value;
}
function integer(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error(INVALID);
  return value;
}
function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error(INVALID);
  return value;
}
function choice<T extends string>(value: unknown, allowed: readonly T[]): T {
  const match = allowed.find(item => item === value);
  if (!match) throw new Error(INVALID);
  return match;
}
function unique(values: string[]): void {
  if (values.length !== new Set(values).size) throw new Error(INVALID);
}
const ventureId = (value: unknown): VentureId => choice(value, ['grove', 'meadows', 'palm-springs']);

export function readVenture(value: unknown): Venture {
  const v = object(value);
  if (v.layoutImage !== undefined && !/^\/assets\/[\w.-]+$/.test(text(v.layoutImage))) throw new Error(INVALID);
  return {
    ...(v.lifecycleStatus===undefined?{}:{lifecycleStatus:choice(v.lifecycleStatus,DEVELOPMENT_STATUSES)}),
    ...(v.portfolioLocation===undefined?{}:{portfolioLocation:text(v.portfolioLocation)}),
    ...(v.inventoryMode===undefined?{}:{inventoryMode:choice(v.inventoryMode,['reference-only'] as const)}),
    ...(v.revision===undefined?{}:{revision:integer(v.revision)}),
    ...(v.description===undefined?{}:{description:typeof v.description==='string'?v.description:text(v.description)}),
    id: ventureId(v.id), name: text(v.name), location: text(v.location), region: text(v.region),
    kind: choice(v.kind, ['real', 'fictional']),
    ...(v.layoutImage === undefined ? {} : {layoutImage:text(v.layoutImage)}),
    prefix: text(v.prefix), rate: integer(v.rate),
    held: list(v.held).map(integer), booked: list(v.booked).map(integer), sold: list(v.sold).map(integer), restricted: list(v.restricted).map(integer),
  };
}

export function readPlot(value: unknown): Plot {
  const p = object(value);
  const sourceRecord=p.sourceRecord===undefined?undefined:readSourceRecord(p.sourceRecord);
  const survey:Survey={};
  if(p.survey!==undefined){
    const values=object(p.survey);
    if(Object.keys(values).some(key=>![...BOUNDARIES,'corner','plotType','originalArea','originalDimensions'].includes(key)))throw new Error(INVALID);
    for(const k of BOUNDARIES)if(values[k]!==undefined){
      const value=values[k];if(typeof value!=='string'||value.length>180)throw new Error(INVALID);
      survey[k]=value;
    }
    if(values.corner!==undefined){if(typeof values.corner!=='boolean')throw new Error(INVALID);survey.corner=values.corner;}
    if(values.plotType!==undefined)survey.plotType=choice(values.plotType,PLOT_TYPES);
    if(values.originalArea!==undefined)survey.originalArea=sourceRecord?Number(values.originalArea):integer(values.originalArea);
    if(values.originalDimensions!==undefined)survey.originalDimensions=text(values.originalDimensions);
  }
  const id=text(p.id),dimensions=text(p.dimensions);
  const area=sourceRecord||survey.originalArea!==undefined?Number(p.area):integer(p.area);
  // Preserve original geometry and source units. A reviewed area is independent of side lengths.
  const originalArea=survey.originalArea??area,originalDimensions=survey.originalDimensions??dimensions;
  if(survey.originalArea!==undefined)areaUnits(area);
  if(survey.originalDimensions!==undefined){
    const sides=dimensions.match(/^N (.+) · E (.+) · S (.+) · W (.+)$/);
    const rect=dimensions.split(' × ');
    if(sourceRecord?(!sides||!sides.slice(1).every(validFeet)):(rect.length!==2||!rect.some(validFeet)||!rect.every(n=>n==='—'||validFeet(n))))throw new Error(INVALID);
  }
  if(sourceRecord&&(originalArea!==sourceRecord.sudaArea||originalDimensions!==sourceDimensions(sourceRecord)||id!==`RO-${String(sourceRecord.number).padStart(3,'0')}`))throw new Error(INVALID);
  if(p.sourceMissing!==undefined&&p.sourceMissing!==true)throw new Error(INVALID);
  const pending=p.measurementsPending===true;
  if(p.measurementsPending!==undefined&&(!pending||p.ventureId!=='palm-springs'||sourceRecord||p.sourceMissing))throw new Error(INVALID);
  const match = originalDimensions.match(/^(\d+) × (\d+)$/);
  const palmVenture=p.ventureId==='palm-springs';
  const validId=palmVenture?publicPlotIdentity('palm-springs',id):/^(?:[AB]-\d{2,}|RO-\d{3})$/.test(id);
  const unmeasured=palmVenture&&originalArea===0&&(pending||survey.originalArea!==undefined);
  const validShape=unmeasured?originalDimensions==='Not recorded':
    originalArea>0&&(!!sourceRecord||!!match&&BigInt(match[1])*BigInt(match[2])===BigInt(originalArea)*9n);
  if(!validId||!validShape)throw new Error(INVALID);
  let sitePlan: SitePlanParcel | undefined;
  if (p.sitePlan !== undefined) {
    const plan = object(p.sitePlan);
    const number = integer(plan.number);
    const point = (value: unknown): [number, number] => {
      const pair = list(value);
      if (pair.length !== 2 || pair.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0) || Number(pair[0])>899 || Number(pair[1])>1599) throw new Error(INVALID);
      return [Number(pair[0]),Number(pair[1])];
    };
    const points = list(plan.points).map(point);
    const river=plan.source==='river-oaks-photo-v1'&&p.ventureId==='grove'&&number>=1&&number<=143&&id===`RO-${String(number).padStart(3,'0')}`;
    const palm=plan.source==='palm-springs-numbered-v1'&&p.ventureId==='palm-springs'&&number>=1&&number<=339&&id===`PS-${String(number).padStart(3,'0')}`&&points.every(([x,y])=>x<=714&&y<=1280);
    if ((!river&&!palm)||points.length<3||points.length>12) throw new Error(INVALID);
    sitePlan={source:plan.source as SitePlanParcel['source'],number,points,label:point(plan.label),section:text(plan.section),...(plan.note===undefined?{}:{note:text(plan.note)})};
  } else if (id.startsWith('RO-')) throw new Error(INVALID);
  const initialStatus: PlotStatus = choice(p.initialStatus, STATUSES);
  const bankAvailability = p.bankAvailability === undefined ? undefined : choice(p.bankAvailability, ['Not released', 'Released'] as const);
  if (p.mortgageBank !== undefined && (typeof p.mortgageBank !== 'string' || p.mortgageBank.length > 100)) throw new Error(INVALID);
  if (bankAvailability === 'Released' && (typeof p.mortgageBank !== 'string' || !p.mortgageBank.trim())) throw new Error(INVALID);
  if (p.restrictionReason !== undefined && (p.restrictionReason !== 'Mortgage' || initialStatus !== 'Restricted')) throw new Error(INVALID);
  return {
    ...(p.survey!==undefined?{survey}:{}),
    ...(pending?{measurementsPending:true as const}:{}),
    ...(p.revision===undefined?{}:{revision:integer(p.revision)}),
    ...(sourceRecord?{sourceRecord}:{}),...(p.sourceMissing===true?{sourceMissing:true as const}:{}),
    ...(p.number===undefined?{}:{number:text(p.number)}),
    ...(p.mortgageBank===undefined?{}:{mortgageBank:p.mortgageBank as string}),
    ...(bankAvailability===undefined?{}:{bankAvailability}),
    id, ventureId: ventureId(p.ventureId), area, dimensions,
    facing: choice<Facing>(p.facing, pending?[...DIRECTIONS,'Not recorded']:DIRECTIONS), road: integer(p.road),
    rate: integer(p.rate), premium: integer(p.premium), initialStatus,
    ...(p.restrictionReason === 'Mortgage' ? {restrictionReason:'Mortgage' as const} : {}),
    ...(sitePlan ? {sitePlan} : {}),
  };
}

export function readOffer(value: unknown): SampleOffer {
  const o = object(value); const discountBasisPoints = integer(o.discountBasisPoints);
  if (discountBasisPoints > 10_000 || o.appliesTo !== 'base') throw new Error(INVALID);
  const extra:Partial<SampleOffer>={};
  if(o.campaignId!==undefined){
    extra.campaignId=text(o.campaignId);extra.campaignRevision=integer(o.campaignRevision);
    extra.title=text(o.title);extra.message=text(o.message);extra.scope=text(o.scope);
  }
  return {id:text(o.id), discountBasisPoints, appliesTo:'base' as const,...extra};
}

/** Decode the saved records themselves; runtime queries never re-seed them. */
export function readCatalog(value: unknown): DemoCatalog {
  const c = object(value);
  if(c.sourceRevision!==undefined&&c.sourceRevision!=='river-oaks-source-2026-11-23')throw new Error(INVALID);
  if (c.layoutRevision !== undefined && c.layoutRevision !== 'river-oaks-photo-v1') throw new Error(INVALID);
  if (c.rateRevision !== undefined && c.rateRevision !== 'river-oaks-6500-v1') throw new Error(INVALID);
  const ventures = list(c.ventures).map(readVenture);
  unique(ventures.map(v => v.id));
  if ((ventures.length < 2 || ventures.length > 3 || !ventures.some(v=>v.id==='grove') || !ventures.some(v=>v.id==='meadows'))) throw new Error(INVALID);
  const plots = list(c.plots).map(readPlot);
  unique(plots.map(p => p.id));
  if(plots.some(p=>!ventures.some(v=>v.id===p.ventureId)))throw new Error(INVALID);
  if (ventures.some(v => v.inventoryMode!=='reference-only' && !plots.some(p => p.ventureId === v.id))) throw new Error(INVALID);
  const offers = list(c.offers).map(readOffer);
  unique(offers.map(o => o.id));
  const campaigns = list(c.campaigns).map(value => {
    const c = object(value);
    const ids = list(c.ventureIds).map(ventureId); unique(ids);
    if (!offers.some(o => o.id === c.offerId)) throw new Error(INVALID);
    return {id:text(c.id), name:text(c.name), headline:text(c.headline), offerId:text(c.offerId), ventureIds:ids};
  });
  unique(campaigns.map(c => c.id));
  if (ventures.some(v => v.inventoryMode!=='reference-only' && campaigns.filter(c => c.ventureIds.includes(v.id)).length !== 1)) throw new Error(INVALID);
  const banks = list(c.banks).map(value => choice<DemoBank>(value, ['Demo Bank A', 'Demo Bank B']));
  unique(banks);
  if (banks.length !== 2) throw new Error(INVALID);
  return {ventures, plots, campaigns, offers, banks,...(c.sourceRevision?{sourceRevision:'river-oaks-source-2026-11-23' as const}:{}),...(c.layoutRevision ? {layoutRevision:'river-oaks-photo-v1' as const} : {}),...(c.rateRevision ? {rateRevision:'river-oaks-6500-v1' as const} : {}),...(c.marketing===undefined?{}:{marketing:readMarketing(c.marketing,{plots},readOffer)})};
}
