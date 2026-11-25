import type { WebsiteScope } from './websiteTypes.ts';

/** Public request lifetime is separate from private review and durable operation identity. */
export class WebsitePublicReadGuard {
  private sequence = 0;
  begin(scope: WebsiteScope, generation: string, publicationGeneration: number) {
    const sequence = ++this.sequence;
    return { current: (currentScope: WebsiteScope, currentGeneration: string, currentPublicationGeneration: number) => sequence === this.sequence && scope.familyId === currentScope.familyId && scope.kind === currentScope.kind && scope.ventureId === currentScope.ventureId && generation === currentGeneration && publicationGeneration === currentPublicationGeneration };
  }
  invalidate() { this.sequence++; }
}
