export const SUPPORT = { id: 'support-team', name: 'Customer Support Team (Demo)', role: 'support-editor' } as const;
export type SupportStatus = 'New' | 'In progress' | 'Awaiting customer' | 'Resolved' | 'Closed';
export type SupportRole = 'customer' | 'support';
export interface SupportActor { id: string; role: SupportRole; name: string }
export interface SupportCategory { id: string; revision: number; name: string; description: string; active: boolean; createdAt: string; changedAt: string; actor: SupportActor }
export interface SupportCategorySnapshot { id: string; revision: number; name: string; description: string }
export interface SupportContext { customerName: string; ventureName: string; plot: string; confirmedAt: string }
export interface SupportRequest {
  id: string; reference: string; bookingId: string; customerId: string; ventureId: string; plotId: string;
  context: SupportContext; category: SupportCategorySnapshot; subject: string; initialMessageId: string;
  relatedClosedRequestId: string | null; status: SupportStatus; createdAt: string; createdBy: SupportActor;
  publicRevision: number; lastPublicAt: string; currentResolutionId: string | null; closureId: string | null;
}
export interface SupportMessage { id: string; requestId: string; actor: SupportActor; at: string; order: number; kind: 'initial' | 'reply' | 'question' | 'resolution' | 'reopen'; body: string }
export interface SupportEvent { id: string; requestId: string; actor: SupportActor; at: string; order: number; kind: 'submit' | 'start' | 'reply' | 'ask' | 'resolve' | 'reopen' | 'close'; messageId: string | null; status: SupportStatus; resolutionId: string | null }
export interface SupportNote { id: string; requestId: string; actor: SupportActor; at: string; order: number; body: string }
export interface SupportResolution { id: string; requestId: string; messageId: string; actor: SupportActor; at: string; reviewedRevision: number }
export interface SupportClosure { id: string; requestId: string; resolutionId: string; actor: SupportActor; at: string; reviewedRevision: number }
export interface SupportReopening extends SupportClosure { messageId: string }
export interface ProjectUpdateFields { title: string; body: string; targetDate: string; correctionReason: string }
export interface ProjectUpdateFamily { id: string; ventureId: string; revision: number; createdAt: string; actor: SupportActor; draftId: string | null; publishedId: string | null }
export interface ProjectUpdateVersion extends ProjectUpdateFields { id: string; familyId: string; number: number; revision: number; state: 'Draft' | 'Published' | 'Superseded' | 'Discarded'; createdAt: string; changedAt: string; actor: SupportActor; replacesId: string | null; publication: { at: string; actor: SupportActor; order: number } | null }
export type SupportAction = 'category-create' | 'category-save' | 'request-create' | 'start' | 'reply' | 'ask' | 'resolve' | 'reopen' | 'close' | 'note' | 'update-create' | 'update-save' | 'update-correct' | 'update-publish' | 'update-discard';
export interface SupportTarget { bookingId?: string; requestId?: string; categoryId?: string; ventureId?: string; familyId?: string; versionId?: string }
export interface SupportExpected { publicRevision?: number; categoryRevision?: number; familyRevision?: number; versionRevision?: number; resolutionId?: string | null }
export interface SupportIntent { operationId: string; generation: string; actorId: string; role: SupportRole; action: SupportAction; target: SupportTarget; expected: SupportExpected; fields: Record<string, unknown> }
export interface SupportInvocation extends SupportIntent { contextEpoch: number }
export type SupportCode = 'permission' | 'validation' | 'unavailable' | 'stale' | 'conflict' | 'simulated' | 'cancelled' | 'uncertain';
export type SupportResult<T> = { ok: true; value: T } | { ok: false; code: SupportCode; message: string };
export interface SupportOutcome { operationId: string; action: SupportAction; at: string; requestId?: string; reference?: string; categoryId?: string; familyId?: string; versionId?: string; messageId?: string; resolutionId?: string; closureId?: string; noteId?: string; unchanged?: boolean }
export interface SupportOperation { intent: SupportIntent; fingerprint: string; at: string; status: 'Succeeded' | 'Failed'; result: SupportResult<SupportOutcome> }
export interface SupportAudit { id: string; actor: SupportActor; at: string; action: SupportAction; target: SupportTarget; before: unknown; after: unknown }
export interface SupportState {
  version: 1; profile: typeof SUPPORT; nextAction: 'success' | 'failure'; sequence: number; order: number;
  categories: SupportCategory[]; requests: SupportRequest[]; messages: SupportMessage[]; events: SupportEvent[];
  notes: SupportNote[]; resolutions: SupportResolution[]; closures: SupportClosure[]; reopenings: SupportReopening[];
  families: ProjectUpdateFamily[]; versions: ProjectUpdateVersion[]; publications: { id: string; familyId: string; versionId: string; at: string; order: number }[];
  audit: SupportAudit[]; operations: SupportOperation[]; recovery: SupportIntent[];
}
