import type { WebsiteContent, WebsiteScope } from '../domain/websiteTypes.ts';

// Only assets already used as generic public illustrations belong here. The
// supplied logo and source plan retain their original, separate responsibilities.
export const WEBSITE_ASSETS: readonly { id: string; path: string; label: string; ventureId?: string }[] = Object.freeze([
  { id: 'community-landscape-v1', path: '/assets/landscape.svg', label: 'Illustrated community landscape · fictional' },
]);
// Preserve pre-D12 supplementary copy. Venture presentation and FAQ regions did
// not exist: their genuinely never-published defaults are deliberately absent.
export function websiteDefault(scope: WebsiteScope): WebsiteContent {
  return { heading: '', introduction: scope.kind === 'home' ? 'Discover a place to belong. Explore the customer booking demo.' : '', highlights: [], image: null, cta: { action: 'NONE' }, faqs: [] };
}
