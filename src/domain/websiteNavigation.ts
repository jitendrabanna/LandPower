import type { DemoState } from './types.ts';
import type { WebsiteCta, WebsiteScope } from './websiteTypes.ts';
import { websiteDefault } from '../data/websiteDefaults.ts';
import { canonicalWebsiteContent, websiteScope } from './websiteState.ts';

/** Resolve semantic actions through current public references, never arbitrary routes. */
export function websiteDestination(s: DemoState, scope: WebsiteScope, cta: WebsiteCta) {
  const valid = websiteScope(s, scope);
  return canonicalWebsiteContent(s, valid, { ...websiteDefault(valid), cta }).cta;
}
