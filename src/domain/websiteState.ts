import {readVenturePage} from './ventureContent.ts';
import {monetaryText} from './websitePresentation.ts';
import { staffIdentity } from './staffAccess.ts';
import { hasStaffMode } from './staffAccess.ts';
import type { DemoState } from './types.ts';
import { contentFingerprint } from '../utils/contentFingerprint.ts';
import { WEBSITE_ASSETS } from '../data/websiteDefaults.ts';
import type { WebsiteScope, WebsiteState, WebsiteCode, WebsiteResult, WebsiteInput, WebsiteContent, WebsiteIntent, WebsiteInvocation, WebsiteBasis, WebsiteFamily, WebsiteVersion } from './websiteTypes.ts';

export class WebsiteIssue extends Error {
  code: WebsiteCode; fields?: Record<string, string>;
  constructor(code: WebsiteCode, message: string, fields?: Record<string, string>) { super(message); this.code = code; this.fields = fields; }
}
export function websiteCheck(v: unknown, code: WebsiteCode, message: string): asserts v { if (!v) throw new WebsiteIssue(code, message); }
export const websiteError = (e: unknown): WebsiteResult<never> => ({ ok: false, code: e instanceof WebsiteIssue ? e.code : 'unavailable', message: e instanceof WebsiteIssue ? e.message : 'Website content is unavailable. Saved records are retained; retry or review this family.', ...(e instanceof WebsiteIssue && e.fields ? { fields: e.fields } : {}) });
export const websiteExact = (v: unknown, keys: string[]): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).every(k => keys.includes(k));
export const websiteInteger = (v: unknown): v is number => Number.isSafeInteger(v) && Number(v) >= 0;
export const websiteInstant = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
const canonical = (v: unknown): unknown => Array.isArray(v) ? v.map(canonical) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, canonical(x)])) : v;
export const websiteKey = (v: unknown): string => JSON.stringify(canonical(v));
export const websiteFingerprint = (v: unknown) => contentFingerprint(websiteKey(v));
export const newWebsite = (): WebsiteState => ({ schema: 1, nextAction: 'success', sequence: 0, publicGeneration: 0, families: [], versions: [], history: [], operations: [], recovery: [] });

/** Add once. Preserve unreadable upgraded state for a scoped diagnostic, not an app-wide reset. */
export function migrateWebsite(s: Record<string, unknown>): Pick<DemoState, 'websiteContentSchema' | 'websiteContent'> {
  if (!('websiteContentSchema' in s) && !('websiteContent' in s)) return { websiteContentSchema: 1, websiteContent: newWebsite() };
  return { websiteContentSchema: ('websiteContentSchema' in s ? s.websiteContentSchema : 1) as 1, websiteContent: s.websiteContent as WebsiteState };
}
export function websiteState(s: DemoState): WebsiteState {
  const d = s.websiteContent;
  websiteCheck(s.websiteContentSchema === 1 && d && d.schema === 1 && ['success', 'failure'].includes(d.nextAction) && websiteInteger(d.sequence) && websiteInteger(d.publicGeneration) && ['families','versions','history','operations','recovery'].every(k => Array.isArray(d[k as keyof WebsiteState])), 'unavailable', 'Website content data needs review. Defaults cannot replace unreadable publication evidence.');
  return d;
}
export function websiteRole(s: DemoState) {
  websiteCheck(hasStaffMode(s,'marketing'), 'permission', 'Marketing Team mode is required for website authoring.');
}
export function websiteScope(s: DemoState, raw: unknown): WebsiteScope {
  websiteCheck(websiteExact(raw, ['familyId','kind','ventureId']), 'validation', 'Choose a supported website family.');
  if (raw.kind === 'home') {
    websiteCheck(raw.familyId === 'home' && raw.ventureId === null, 'validation', 'Homepage has one fixed global family.');
    return { familyId: 'home', kind: 'home', ventureId: null };
  }
  websiteCheck(raw.kind === 'venture' && typeof raw.ventureId === 'string' && raw.familyId === `venture:${raw.ventureId}` && s.catalog.ventures.filter(v => v.id === raw.ventureId).length === 1, 'validation', 'Choose an existing venture with its own presentation family.');
  return { familyId: raw.familyId as string, kind: 'venture', ventureId: raw.ventureId };
}
export function websiteBasis(f: WebsiteFamily | undefined, draft?: WebsiteVersion): WebsiteBasis {
  return { familyRevision: f?.revision ?? 0, draftId: f?.draftId ?? null, draftRevision: draft?.revision ?? null, publishedId: f?.publishedId ?? null };
}
export function websiteIntent(r: WebsiteInvocation | WebsiteIntent): WebsiteIntent {
  return structuredClone({ operationId: r.operationId, generation: r.generation, actorId: r.actorId, action: r.action, scope: r.scope, expected: r.expected, ...(r.input !== undefined ? { input: r.input } : {}), ...(r.review !== undefined ? { review: r.review } : {}), ...(r.confirmDiscard !== undefined ? { confirmDiscard: r.confirmDiscard } : {}) });
}
export function websiteInvocation(s: DemoState, r: WebsiteInvocation) {
  websiteRole(s);
  websiteCheck(websiteExact(r, ['operationId','generation','actorId','action','scope','expected','input','review','confirmDiscard','contextEpoch']) && r.actorId === staffIdentity(s).id, 'permission', 'This website operation is unavailable to the active actor.');
  websiteCheck(r.generation === s.generation && r.contextEpoch === s.workspace.context.epoch, 'cancelled', 'The profile or demo changed. Reload the current editor.');
  websiteScope(s, r.scope);
  websiteCheck(typeof r.operationId === 'string' && /^[a-zA-Z0-9_-]{8,160}$/.test(r.operationId) && ['save','publish','discard'].includes(r.action), 'validation', 'Invalid website operation identity.');
  websiteCheck(websiteExact(r.expected, ['familyRevision','draftId','draftRevision','publishedId']) && websiteInteger(r.expected.familyRevision) && (r.expected.draftId === null || typeof r.expected.draftId === 'string') && (r.expected.draftRevision === null || websiteInteger(r.expected.draftRevision)) && (r.expected.publishedId === null || typeof r.expected.publishedId === 'string'), 'validation', 'Review the current family and Draft before saving.');
  websiteCheck(r.action === 'save' ? r.input !== undefined && r.review === undefined && r.confirmDiscard === undefined : r.action === 'publish' ? r.input === undefined && r.review !== undefined && r.confirmDiscard === undefined : r.input === undefined && r.review === undefined && r.confirmDiscard === true, 'validation', 'Unsupported fields for this website action.');
}

/** Trim boundaries only; preserve internal whitespace/newlines and render text nodes. */
export function canonicalWebsiteContent(s: DemoState, scope: WebsiteScope, input: unknown, publish = false, allowNewFaq = false): WebsiteInput {
  const errors: Record<string, string> = {};
  websiteCheck(websiteExact(input, ['heading','introduction','highlights','image','cta','faqs','page']), 'validation', 'Use the fixed website template fields only.');
  const text = (v: unknown, name: string, max: number, required: boolean): string => {
    if (typeof v !== 'string') { errors[name] = 'Enter plain text.'; return ''; }
    const value = v.trim();
    if (value.length > max || required && !value) errors[name] = `Enter ${required ? '1–' : 'up to '}${max} characters.`;
    return value;
  };
  const heading = text(input.heading, 'heading', 120, publish), introduction = text(input.introduction, 'introduction', scope.kind === 'home' ? 600 : 800, publish);
  websiteCheck(Array.isArray(input.highlights) && input.highlights.length <= 3, 'validation', 'Use up to three highlights.');
  const highlights = input.highlights.map((v, i) => text(v, `highlight-${i}`, 100, publish));
  let image: WebsiteContent['image'] = null;
  if (input.image !== null) {
    websiteCheck(websiteExact(input.image, ['assetId','alt']), 'validation', 'Choose an approved public image or None.');
    const selectedImage = input.image;
    const asset = WEBSITE_ASSETS.find(a => a.id === selectedImage.assetId);
    websiteCheck(asset && (!asset.ventureId || asset.ventureId === scope.ventureId), 'validation', 'This image is not an approved asset for this family.');
    image = { assetId: asset.id, alt: text(input.image.alt, 'imageAlt', 160, publish) };
  }
  const cta = input.cta;
  websiteCheck(websiteExact(cta, ['action','ventureId']), 'validation', 'Choose a supported internal action.');
  if (cta.action === 'NONE' || cta.action === 'EXPLORE_PLOTS') websiteCheck(!('ventureId' in cta), 'validation', 'This action takes no venture target.');
  else {
    websiteCheck(['VIEW_VENTURE_PLOTS','ENQUIRE_VENTURE'].includes(String(cta.action)) && typeof cta.ventureId === 'string' && s.catalog.ventures.filter(v => v.id === cta.ventureId).length === 1 && (scope.kind === 'home' || cta.ventureId === scope.ventureId), 'validation', 'Choose a valid action for this exact venture.');
  }
  websiteCheck(Array.isArray(input.faqs) && input.faqs.length <= (scope.kind === 'home' ? 6 : 0), 'validation', 'Only Homepage owns the global FAQ list, with up to six entries.');
  const ids = new Set<string>(), questions = new Set<string>();
  const faqs = input.faqs.map((v, i) => {
    websiteCheck(websiteExact(v, ['id','question','answer']) && (allowNewFaq && v.id === null || typeof v.id === 'string' && /^CMS-FAQ-[a-zA-Z0-9_-]+$/.test(v.id)), 'validation', 'FAQ identities must come from the current editor.');
    if (typeof v.id === 'string') { websiteCheck(!ids.has(v.id), 'validation', 'Duplicate FAQ identities are not allowed.'); ids.add(v.id); }
    const question = text(v.question, `faq-question-${i}`, 120, publish), answer = text(v.answer, `faq-answer-${i}`, 600, publish);
    const normalized = question.toLocaleLowerCase('en-IN');
    websiteCheck(!normalized || !questions.has(normalized), 'validation', 'FAQ questions must be unique after trimming and case-insensitive comparison.');
    if (normalized) questions.add(normalized);
    return { id: v.id as string | null, question, answer };
  });
  if (Object.keys(errors).length) throw new WebsiteIssue('validation', 'Review the highlighted fields.', errors);
  websiteCheck(scope.kind!=='venture'||s.catalog.ventures.find(v=>v.id===scope.ventureId)?.inventoryMode!=='reference-only'||input.page!==undefined,'validation','Keep the reference venture page sections.');
  let page:WebsiteContent['page'];
  if(input.page!==undefined){
    websiteCheck(scope.kind==='venture','validation','Project sections belong to a venture.');
    try{page=readVenturePage(input.page);}catch(e){throw new WebsiteIssue('validation',e instanceof Error?e.message:'Review project sections.');}
    websiteCheck(![heading,introduction,...highlights].some(v=>monetaryText.test(v)),'validation','Published project content cannot contain monetary figures.');
  }
  return { ...(page?{page}:{}), heading, introduction, highlights, image, cta: cta as WebsiteContent['cta'], faqs };
}
