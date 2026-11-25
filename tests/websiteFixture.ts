import assert from 'node:assert/strict';
import { newState } from '../src/domain/booking.ts';
import { setDemoMode, MARKETING } from '../src/domain/workspace.ts';
import { createRequestId } from '../src/domain/attempts.ts';
import { readWebsiteAuthoring, readWebsitePreview } from '../src/domain/websiteReads.ts';
import { applyWebsite } from '../src/domain/websiteMutations.ts';
import type { DemoState } from '../src/domain/types.ts';
import type { WebsiteScope, WebsiteInput, WebsiteInvocation, WebsiteAction, WebsiteReview } from '../src/domain/websiteTypes.ts';
export const NOW = '2030-01-10T06:00:00.000Z';
export const HOME: WebsiteScope = { familyId: 'home', kind: 'home', ventureId: null };
export const GROVE: WebsiteScope = { familyId: 'venture:grove', kind: 'venture', ventureId: 'grove' };
export const MEADOWS: WebsiteScope = { familyId: 'venture:meadows', kind: 'venture', ventureId: 'meadows' };
export const content = (heading = 'Explore this fictional demonstration'): WebsiteInput => ({ heading, introduction: 'Learn how the simulated purchase journey works.', highlights: [], image: null, cta: { action: 'NONE' }, faqs: [] });
export const authorState = () => setDemoMode(newState(), 'marketing');
export function request(s: DemoState, action: WebsiteAction, scope = HOME, input?: WebsiteInput, review?: WebsiteReview): WebsiteInvocation {
  return { operationId: createRequestId(), generation: s.generation, actorId: MARKETING.id, contextEpoch: s.workspace.context.epoch, action, scope, expected: readWebsiteAuthoring(s, scope).basis, ...(input ? { input } : {}), ...(review ? { review } : {}), ...(action === 'discard' ? { confirmDiscard: true } : {}) };
}
export function harness(initial = authorState()) {
  let state = initial;
  const h = { get s() { return state; }, set s(v: DemoState) { state = v; }, run(r: WebsiteInvocation, at = NOW) { const result = applyWebsite(state, r, at); state = result.state; return result.result; }, ok(r: WebsiteInvocation, at = NOW) { const result = h.run(r, at); assert.ok(result.ok, JSON.stringify(result)); return result.value; },
    save(input = content(), scope = HOME) { const r = request(state, 'save', scope, input); return { r, out: h.ok(r) }; },
    preview(scope = HOME) { const a = readWebsiteAuthoring(state, scope); return readWebsitePreview(state, scope, a.basis.draftId!, a.basis.draftRevision!); },
    publish(scope = HOME) { const r = request(state, 'publish', scope, undefined, h.preview(scope).review); return { r, out: h.ok(r) }; }
  }; return h;
}
export function sourceData(s: DemoState) { const copy = structuredClone(s); delete copy.websiteContent; delete copy.websiteContentSchema; return copy; }
export class WebsiteMemory { raw: string; failRead = false; failWrite = false; writes = 0; constructor(s = authorState()) { this.raw = JSON.stringify(s); } getItem() { if (this.failRead) throw Error('Controlled read failure'); return this.raw; } setItem(_k: string, v: string) { if (this.failWrite) throw Error('Controlled write failure'); this.raw = v; this.writes++; } }
