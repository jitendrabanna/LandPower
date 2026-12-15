/** Public projection. No account, author, operation or private settings metadata. */
export interface WebsiteAppearance { homeHeroAnimationEnabled: boolean; revision: number }
export function validAppearance(value: unknown): value is WebsiteAppearance {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<WebsiteAppearance>;
  return typeof v.homeHeroAnimationEnabled === 'boolean' && Number.isSafeInteger(v.revision) && v.revision! >= 0;
}
