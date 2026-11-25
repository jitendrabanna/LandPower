import { historicalStaff } from './staffAccess.ts';
import type { DemoState } from './types.ts';
import { websiteDefault } from '../data/websiteDefaults.ts';
import type { WebsiteScope, WebsiteFamily, WebsiteAuthoringDto, WebsitePreviewDto, WebsitePublicDto, WebsiteContent } from './websiteTypes.ts';
import { websiteCheck as check, websiteState, websiteScope, websiteRole, websiteKey, websiteInteger, websiteInstant, canonicalWebsiteContent, websiteBasis, websiteFingerprint, websiteError } from './websiteState.ts';

/** Validate this exact family; another family's broken content does not substitute here. */
export function validatedWebsiteFamily(s: DemoState, input: WebsiteScope) {
  const scope = websiteScope(s, input), d = websiteState(s);
  const families = d.families.filter(f => f.familyId === scope.familyId);
  // Family IDs are relationship keys, never mutable titles or routes.
  check(d.families.every(f => f && typeof f.familyId === 'string') && families.length <= 1, 'unavailable', 'Duplicate or invalid website family identities need review.');
  const family: WebsiteFamily | undefined = families[0];
  const versions = d.versions.filter(v => v.familyId === scope.familyId), history = d.history.filter(e => e.familyId === scope.familyId);
  const publicationEvidence = versions.some(v => v.publication !== null || v.state === 'Published' || v.state === 'Superseded') || history.some(e => e.action === 'publish') || !!family?.publishedId;
  if (!family) {
    check(!versions.length && !history.length && !publicationEvidence, 'unavailable', 'Orphan website version or publication evidence needs review.');
    return { scope, family, draft: undefined, published: undefined, versions, history };
  }
  check(family.kind === scope.kind && family.ventureId === scope.ventureId && websiteInteger(family.revision) && family.revision > 0 && websiteInstant(family.createdAt) && historicalStaff(family.createdBy,'campaign-editor') && (family.draftId === null || typeof family.draftId === 'string') && (family.publishedId === null || typeof family.publishedId === 'string'), 'unavailable', 'The website family relationship or revision needs review.');
  check(new Set(versions.map(v => v.number)).size === versions.length && versions.length > 0, 'unavailable', 'Website version numbering needs review.');
  for (const v of versions) {
    check(typeof v.id === 'string' && d.versions.filter(x => x.id === v.id).length === 1 && v.schema === 1 && websiteInteger(v.number) && v.number > 0 && websiteInteger(v.revision) && v.revision > 0 && ['Draft','Published','Superseded','Discarded'].includes(v.state) && websiteInstant(v.createdAt) && websiteInstant(v.savedAt) && v.savedAt >= v.createdAt && v.createdAt >= family.createdAt && historicalStaff(v.createdBy,'campaign-editor') && historicalStaff(v.savedBy,'campaign-editor'), 'unavailable', 'Website version identity, schema or authorship needs review.');
    const canonical = canonicalWebsiteContent(s, scope, v.content, v.state === 'Published' || v.state === 'Superseded');
    check(websiteKey(canonical) === websiteKey(v.content) && v.contentFingerprint === websiteFingerprint(v.content), 'unavailable', 'Saved website content is not canonical or its fingerprint changed. Review the affected family.');
    check(v.basisPublishedId === null || versions.some(p => p.id === v.basisPublishedId && p.publication && p.number < v.number), 'unavailable', 'The correction publication basis needs review.');
    if (v.state === 'Published' || v.state === 'Superseded') {
      check(v.publication && websiteInstant(v.publication.at) && v.publication.at >= v.savedAt && historicalStaff(v.publication.actor,'campaign-editor') && v.discardedAt === null, 'unavailable', 'Publication evidence is missing or inconsistent.');
      const events = history.filter(e => e.action === 'publish' && e.versionId === v.id);
      check(events.length === 1 && events[0].at === v.publication.at, 'unavailable', 'Publication history is missing or inconsistent.');
      check(v.state === 'Published' ? v.supersededAt === null : websiteInstant(v.supersededAt) && v.supersededAt >= v.publication.at, 'unavailable', 'Publication lifecycle evidence needs review.');
    } else {
      check(v.publication === null && v.supersededAt === null && (v.state === 'Draft' ? v.discardedAt === null : websiteInstant(v.discardedAt) && v.discardedAt >= v.savedAt && history.filter(e => e.action === 'discard' && e.versionId === v.id && e.at === v.discardedAt).length === 1), 'unavailable', 'Draft lifecycle evidence needs review.');
    }
  }
  for (const e of history) {
    const version = versions.find(v => v.id === e.versionId);
    const operation = d.operations.filter(o => o.intent.operationId === e.operationId);
    check(operation.length === 1 && operation[0].fingerprint === websiteFingerprint(operation[0].intent) && websiteKey(operation[0].intent.scope) === websiteKey(scope) && operation[0].intent.generation === s.generation, 'unavailable', 'Website history operation relationships need review.');
    check(version && typeof e.id === 'string' && d.history.filter(h => h.id === e.id).length === 1 && websiteInteger(e.order) && e.order > 0 && websiteInteger(e.revision) && e.revision > 0 && e.revision <= version.revision && websiteInstant(e.at) && e.at >= version.createdAt && historicalStaff(e.actor,'campaign-editor') && ['save','publish','discard'].includes(e.action) && operation.length === 1 && operation[0].result.ok && operation[0].result.value.versionId === version.id && operation[0].result.value.action === e.action && operation[0].result.value.at === e.at, 'unavailable', 'Website action history needs review.');
  }
  const drafts = versions.filter(v => v.state === 'Draft'), publications = versions.filter(v => v.state === 'Published');
  check(drafts.length <= 1 && publications.length <= 1 && (family.draftId === null ? !drafts.length : drafts.length === 1 && drafts[0].id === family.draftId) && (family.publishedId === null ? !publications.length && !publicationEvidence : publications.length === 1 && publications[0].id === family.publishedId), 'unavailable', 'The current Draft or Published pointer needs review. Defaults cannot replace prior publication evidence.');
  if (drafts[0]) check(drafts[0].basisPublishedId === family.publishedId, 'unavailable', 'The saved Draft has an inconsistent publication basis.');
  return { scope, family, draft: drafts[0], published: publications[0], versions, history };
}

export function readWebsiteAuthoring(s: DemoState, scope: WebsiteScope): WebsiteAuthoringDto {
  websiteRole(s);
  const f = validatedWebsiteFamily(s, scope), venture = s.catalog.ventures.find(v => v.id === scope.ventureId);
  return structuredClone({ ...f.scope, basis: websiteBasis(f.family, f.draft), status: f.published ? f.draft ? 'Published with a draft' : 'Published' : f.draft ? 'Draft' : 'Using existing website content', content: f.draft?.content ?? f.published?.content ?? websiteDefault(scope), currentVenture: venture ? { id: venture.id, name: venture.name, location: venture.location, region: venture.region, description: venture.description ?? '' } : null });
}
export function readWebsitePreview(s: DemoState, scope: WebsiteScope, versionId: string, revision: number): WebsitePreviewDto {
  websiteRole(s);
  const f = validatedWebsiteFamily(s, scope), v = f.draft;
  check(v && v.id === versionId && v.revision === revision, 'conflict', 'The saved Draft changed. Reload latest and preview the current revision.');
  let validation: Record<string, string> = {};
  try { canonicalWebsiteContent(s, scope, v.content, true); } catch (e) { const result = websiteError(e); if (!result.ok) validation = result.fields ?? { content: result.message }; }
  return { ...f.scope, scope: 'STAFF_PREVIEW', label: 'Staff preview - not published', versionNumber: v.number, content: structuredClone(v.content), review: { ...f.scope, ...websiteBasis(f.family, v), fingerprint: websiteFingerprint(v.content), generation: s.generation }, validation };
}
export function readWebsiteHistory(s: DemoState, scope: WebsiteScope) {
  websiteRole(s); const f = validatedWebsiteFamily(s, scope);
  return f.history.slice().sort((a, b) => b.order - a.order).map(e => ({ action: e.action, versionId: e.versionId, versionNumber: f.versions.find(v => v.id === e.versionId)!.number, revision: e.revision, actor: e.actor.name, at: e.at, state: f.versions.find(v => v.id === e.versionId)!.state }));
}
export function readWebsiteVersion(s: DemoState, scope: WebsiteScope, versionId: string) {
  websiteRole(s); const f = validatedWebsiteFamily(s, scope), v = f.versions.find(v => v.id === versionId);
  check(v, 'permission', 'This version is unavailable in the selected family.');
  return { ...f.scope, scope: 'STAFF_HISTORY' as const, versionNumber: v.number, state: v.state, content: structuredClone(v.content), createdAt: v.createdAt, createdBy: v.createdBy.name, savedAt: v.savedAt, savedBy: v.savedBy.name, publishedAt: v.publication?.at ?? null, publishedBy: v.publication?.actor.name ?? null };
}
export function resolveWebsitePublic(s: DemoState, raw: WebsiteScope): WebsitePublicDto {
  const scope = websiteScope(s, raw);
  try {
    const f = validatedWebsiteFamily(s, scope), d = websiteState(s);
    const content = f.published?.content ?? websiteDefault(scope);
    return { ...scope, scope: 'PUBLIC', status: f.published ? 'PUBLISHED' : 'DEFAULT', generation: s.generation, publicGeneration: d.publicGeneration, cacheKey: websiteFingerprint([s.generation, scope.familyId, f.published?.id ?? 'default', f.published?.revision ?? 0]), content: structuredClone(content) as WebsiteContent };
  } catch {
    return { ...scope, scope: 'PUBLIC', status: 'UNAVAILABLE', generation: s.generation, publicGeneration: 0, cacheKey: '', content: null };
  }
}
