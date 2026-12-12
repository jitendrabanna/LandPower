import type {VenturePageContent} from './ventureContent.ts';
import type { StaffIdentity } from './staffAccess.ts';

export type WebsiteKind = 'home' | 'venture';
export interface WebsiteScope { familyId: string; kind: WebsiteKind; ventureId: string | null }
export type WebsiteCta = { action: 'NONE' | 'EXPLORE_PLOTS' } | { action: 'VIEW_VENTURE_PLOTS' | 'ENQUIRE_VENTURE'; ventureId: string };
export interface WebsiteFaq { id: string; question: string; answer: string }
export interface WebsiteContent {
  page?:VenturePageContent;
  heading: string; introduction: string; highlights: string[];
  image: { assetId: string; alt: string } | null; cta: WebsiteCta; faqs: WebsiteFaq[];
}
export type WebsiteInput = Omit<WebsiteContent, 'faqs'> & { faqs: (Omit<WebsiteFaq, 'id'> & { id: string | null })[] };
export type WebsiteActor = StaffIdentity;
export interface WebsiteFamily extends WebsiteScope {
  revision: number; draftId: string | null; publishedId: string | null;
  createdAt: string; createdBy: WebsiteActor;
}
export interface WebsiteVersion {
  id: string; familyId: string; number: number; schema: 1; state: 'Draft' | 'Published' | 'Superseded' | 'Discarded';
  revision: number; content: WebsiteContent; contentFingerprint: string; basisPublishedId: string | null;
  createdAt: string; createdBy: WebsiteActor; savedAt: string; savedBy: WebsiteActor;
  publication: { at: string; actor: WebsiteActor } | null;
  supersededAt: string | null; discardedAt: string | null;
}
export interface WebsiteBasis { familyRevision: number; draftId: string | null; draftRevision: number | null; publishedId: string | null }
export interface WebsiteReview extends WebsiteScope, WebsiteBasis { fingerprint: string; generation: string }
export type WebsiteAction = 'save' | 'publish' | 'discard';
export interface WebsiteIntent {
  operationId: string; generation: string; actorId: string; action: WebsiteAction; scope: WebsiteScope; expected: WebsiteBasis;
  input?: WebsiteInput; review?: WebsiteReview; confirmDiscard?: true;
}
export interface WebsiteInvocation extends WebsiteIntent { contextEpoch: number }
export type WebsiteCode = 'permission' | 'validation' | 'conflict' | 'unavailable' | 'cancelled' | 'simulated' | 'uncertain';
export type WebsiteResult<T> = { ok: true; value: T } | { ok: false; code: WebsiteCode; message: string; fields?: Record<string, string> };
export interface WebsiteOutcome { operationId: string; action: WebsiteAction; familyId: string; versionId: string; versionNumber: number; revision: number; at: string; unchanged?: true }
export interface WebsiteOperation { intent: WebsiteIntent; fingerprint: string; at: string; result: WebsiteResult<WebsiteOutcome> }
export interface WebsiteEvent { id: string; familyId: string; versionId: string; action: WebsiteAction; revision: number; actor: WebsiteActor; at: string; order: number; operationId: string }
export interface WebsiteState {
  schema: 1; nextAction: 'success' | 'failure'; sequence: number; publicGeneration: number;
  families: WebsiteFamily[]; versions: WebsiteVersion[]; history: WebsiteEvent[]; operations: WebsiteOperation[];
  recovery: WebsiteIntent[];
}
export interface WebsitePublicDto extends WebsiteScope {
  scope: 'PUBLIC'; status: 'DEFAULT' | 'PUBLISHED' | 'UNAVAILABLE'; generation: string; publicGeneration: number;
  cacheKey: string; content: WebsiteContent | null;
}
export interface WebsitePreviewDto extends WebsiteScope {
  scope: 'STAFF_PREVIEW'; label: 'Staff preview - not published'; versionNumber: number;
  content: WebsiteContent; review: WebsiteReview; validation: Record<string, string>;
}
export interface WebsiteAuthoringDto extends WebsiteScope {
  basis: WebsiteBasis; status: 'Using existing website content' | 'Draft' | 'Published' | 'Published with a draft';
  content: WebsiteContent; currentVenture: { id: string; name: string; location: string; region: string; description: string } | null;
}
