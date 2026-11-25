import { staffIdentity } from './staffAccess.ts';
import type { DemoState } from './types.ts';
import type { WebsiteInvocation, WebsiteIntent, WebsiteOutcome, WebsiteResult, WebsiteContent, WebsiteVersion, WebsiteFamily } from './websiteTypes.ts';
import { websiteCheck as check, websiteState, websiteInvocation, websiteIntent, websiteKey, websiteFingerprint, websiteBasis, canonicalWebsiteContent, websiteInstant, websiteError } from './websiteState.ts';
import { validatedWebsiteFamily } from './websiteReads.ts';

/** Authorise before historical replay; current Draft/lifecycle checks happen later. */
export function websiteTerminal(s: DemoState, r: WebsiteInvocation): WebsiteResult<WebsiteOutcome> | null {
  websiteInvocation(s, r);
  const d = websiteState(s), matches = d.operations.filter(o => o.intent.operationId === r.operationId);
  check(matches.length <= 1, 'unavailable', 'Duplicate saved operation evidence needs review.');
  const old = matches[0];
  if (!old) return null;
  check(old.fingerprint === websiteFingerprint(websiteIntent(r)) && old.fingerprint === websiteFingerprint(old.intent), 'conflict', 'This operation ID was already used with different content or review context.');
  check(old.intent.generation === s.generation && old.intent.actorId === staffIdentity(s).id && websiteKey(old.intent.scope) === websiteKey(r.scope), 'permission', 'The original operation belongs to another context.');
  check(websiteInstant(old.at), 'unavailable', 'The original operation result needs review.');
  if (old.result.ok) {
    const out = old.result.value, versions = d.versions.filter(v => v.id === out.versionId);
    check(out.operationId === r.operationId && out.familyId === r.scope.familyId && out.action === r.action && out.at === old.at && versions.length === 1 && versions[0].familyId === r.scope.familyId && versions[0].number === out.versionNumber && d.history.filter(e => e.operationId === r.operationId && e.versionId === out.versionId && e.familyId === r.scope.familyId && e.action === out.action && e.at === out.at).length === 1, 'unavailable', 'The original version/action relationship needs review.');
  } else check(old.result.code === 'simulated', 'unavailable', 'The saved failure result needs review.');
  return structuredClone(old.result);
}

export function applyWebsite(s: DemoState, r: WebsiteInvocation, at: string): { state: DemoState; result: WebsiteResult<WebsiteOutcome> } {
  try {
    const replay = websiteTerminal(s, r);
    if (replay) return { state: s, result: replay };
    const existing = validatedWebsiteFamily(s, r.scope), d = websiteState(s);
    check(websiteKey(r.expected) === websiteKey(websiteBasis(existing.family, existing.draft)), 'conflict', 'This family or Draft changed. Reload latest and review your retained local edits.');
    check(websiteInstant(at) && (!existing.family || at >= existing.family.createdAt) && existing.history.every(e => at >= e.at), 'validation', 'The action time precedes an existing prerequisite. Retry with the current system clock.');
    let content: ReturnType<typeof canonicalWebsiteContent> | undefined;
    if (r.action === 'save') {
      content = canonicalWebsiteContent(s, r.scope, r.input, false, true);
      const basis = existing.draft ?? existing.published;
      const allowedIds = new Set(basis?.content.faqs.map(f => f.id) ?? []);
      check(content.faqs.every(f => f.id === null || allowedIds.has(f.id)), 'validation', 'FAQ identities must belong to the reviewed content. Add new entries through the editor.');
      if (existing.draft && websiteKey(content) === websiteKey(existing.draft.content)) return { state: s, result: { ok: true, value: { operationId: r.operationId, action: 'save', familyId: r.scope.familyId, versionId: existing.draft.id, versionNumber: existing.draft.number, revision: existing.draft.revision, at: existing.draft.savedAt, unchanged: true } } };
    } else {
      check(existing.draft, 'conflict', 'There is no current saved Draft. Reload latest.');
      if (r.action === 'publish') {
        const expectedReview = { ...r.scope, ...websiteBasis(existing.family, existing.draft), fingerprint: websiteFingerprint(existing.draft.content), generation: s.generation };
        check(websiteKey(r.review) === websiteKey(expectedReview), 'conflict', 'The reviewed Draft or publication changed. Preview the current saved revision before publishing.');
        canonicalWebsiteContent(s, r.scope, existing.draft.content, true);
      }
    }
    const next = structuredClone(s), nd = websiteState(next), intent = websiteIntent(r);
    if (d.nextAction === 'failure') {
      const result: WebsiteResult<WebsiteOutcome> = { ok: false, code: 'simulated', message: 'Demo website action failed. Your saved publication and Draft are unchanged. Review and retry when ready.' };
      nd.nextAction = 'success'; nd.operations.push({ intent, fingerprint: websiteFingerprint(intent), at, result });
      return { state: next, result };
    }
    const id = (kind: string) => {
      check(Number.isSafeInteger(nd.sequence + 1), 'unavailable', 'Website identity sequence needs review.');
      return `CMS-${kind}-${s.generation.replace(/[^a-zA-Z0-9_-]/g, '')}-${++nd.sequence}`;
    };
    let family = nd.families.find(f => f.familyId === r.scope.familyId);
    if (!family) {
      family = { ...r.scope, revision: 0, draftId: null, publishedId: null, createdAt: at, createdBy: staffIdentity(s) } satisfies WebsiteFamily;
      nd.families.push(family);
    }
    let version = nd.versions.find(v => v.id === family!.draftId);
    if (r.action === 'save') {
      const canonical = { ...content!, faqs: content!.faqs.map(f => ({ ...f, id: f.id ?? id('FAQ') })) } as WebsiteContent;
      if (version) { version.content = canonical; version.contentFingerprint = websiteFingerprint(canonical); version.savedAt = at; version.savedBy = staffIdentity(s); version.revision++; }
      else {
        version = { id: id('VERSION'), familyId: family.familyId, number: Math.max(0, ...existing.versions.map(v => v.number)) + 1, schema: 1, state: 'Draft', revision: 1, content: canonical, contentFingerprint: websiteFingerprint(canonical), basisPublishedId: family.publishedId, createdAt: at, createdBy: staffIdentity(s), savedAt: at, savedBy: staffIdentity(s), publication: null, supersededAt: null, discardedAt: null } satisfies WebsiteVersion;
        nd.versions.push(version); family.draftId = version.id;
      }
    } else {
      check(version && version.state === 'Draft', 'conflict', 'The current saved Draft changed. Reload latest.');
      version.revision++;
      if (r.action === 'publish') {
        const previous = nd.versions.find(v => v.id === family!.publishedId);
        if (previous) { previous.state = 'Superseded'; previous.supersededAt = at; }
        version.state = 'Published'; version.publication = { at, actor: staffIdentity(s) };
        family.publishedId = version.id;
        check(Number.isSafeInteger(nd.publicGeneration + 1), 'unavailable', 'Website publication generation needs review.');
        nd.publicGeneration++;
      } else { version.state = 'Discarded'; version.discardedAt = at; }
      family.draftId = null;
    }
    family.revision++;
    check(Number.isSafeInteger(family.revision) && Number.isSafeInteger(version.revision), 'unavailable', 'Website revisions need review.');
    const result: WebsiteResult<WebsiteOutcome> = { ok: true, value: { operationId: r.operationId, action: r.action, familyId: family.familyId, versionId: version.id, versionNumber: version.number, revision: version.revision, at } };
    const eventId = id('EVENT');
    nd.history.push({ id: eventId, familyId: family.familyId, versionId: version.id, action: r.action, revision: version.revision, actor: staffIdentity(s), at, order: nd.sequence, operationId: r.operationId });
    nd.operations.push({ intent, fingerprint: websiteFingerprint(intent), at, result }); nd.nextAction = 'success';
    validatedWebsiteFamily(next, r.scope);
    return { state: next, result };
  } catch (e) { return { state: s, result: websiteError(e) }; }
}

export function rememberWebsite(s: DemoState, r: WebsiteInvocation): DemoState {
  if (websiteTerminal(s, r)) return s;
  const d = websiteState(s), old = d.recovery.find(h => h.operationId === r.operationId);
  if (old) { check(websiteKey(old) === websiteKey(websiteIntent(r)), 'conflict', 'The pending operation has different content. Resolve its original result.'); return s; }
  check(!d.recovery.some(h => h.scope.familyId === r.scope.familyId && h.actorId === r.actorId), 'uncertain', 'Check the earlier website action before starting another mutation in this family.');
  return { ...s, websiteContent: { ...d, recovery: [...d.recovery, websiteIntent(r)] } };
}
export function clearWebsiteRecovery(s: DemoState, r: WebsiteInvocation): DemoState {
  websiteInvocation(s, r); const d = websiteState(s);
  return d.recovery.some(h => h.operationId === r.operationId) ? { ...s, websiteContent: { ...d, recovery: d.recovery.filter(h => h.operationId !== r.operationId) } } : s;
}
export function websiteRecoveries(s: DemoState, r: WebsiteInvocation): WebsiteIntent[] {
  websiteInvocation(s, r);
  return structuredClone(websiteState(s).recovery.filter(h => h.actorId === r.actorId && h.generation === s.generation && h.scope.familyId === r.scope.familyId));
}
