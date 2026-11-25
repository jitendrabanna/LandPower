import { historicalStaff } from './staffAccess.ts';
import { staffIdentity } from './staffAccess.ts';
import { hasStaffMode } from './staffAccess.ts';
import type { DemoState } from './types.ts';
import { SUPPORT } from './supportTypes.ts';
import type { SupportState, SupportCode, SupportResult, SupportActor, SupportIntent } from './supportTypes.ts';
import { demoPlainText } from '../utils/demoPlainText.ts';

export const supportActor = (s: DemoState): SupportActor => hasStaffMode(s,'support') ? { id: staffIdentity(s).id, role: 'support', name: staffIdentity(s).name } : { id: s.profileId, role: 'customer', name: s.profiles.find(p => p.id === s.profileId)?.name ?? '' };
export class SupportIssue extends Error { code: SupportCode; constructor(code: SupportCode, message: string) { super(message); this.code = code; } }
export function supportCheck(value: unknown, code: SupportCode, message: string): asserts value { if (!value) throw new SupportIssue(code, message); }
export const supportError = (e: unknown): SupportResult<never> => ({ ok: false, code: e instanceof SupportIssue ? e.code : 'unavailable', message: e instanceof SupportIssue ? e.message : 'Saved support information is unavailable and needs review. Original records are retained.' });
export const plain = (v: unknown, max: number, required = false): v is string => demoPlainText(v, max, required) && !/(?:https?:\/\/|file:\/\/|data:|[a-z]:\\|\\\\)/i.test(v);
export const exact = (v: unknown, keys: string[]): boolean => !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).every(k => keys.includes(k));
export const integer = (v: unknown): v is number => Number.isSafeInteger(v) && Number(v) >= 0;
export const instant = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
export const calendarDate = (v: unknown): v is string => typeof v === 'string' && (v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v) && v.slice(0, 4) !== '0000' && Number.isFinite(Date.parse(v + 'T12:00:00Z')) && new Date(v + 'T12:00:00Z').toISOString().slice(0, 10) === v);
export const normalName = (v: string) => v.trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-IN');
const canonical = (v: unknown): unknown => Array.isArray(v) ? v.map(canonical) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, canonical(x)])) : v;
export const supportKey = (v: unknown): string => JSON.stringify(canonical(v));
export const supportIntent = (r: SupportIntent): SupportIntent => structuredClone({ operationId: r.operationId, generation: r.generation, actorId: r.actorId, role: r.role, action: r.action, target: r.target, expected: r.expected, fields: r.fields });
export const recoveryScope = (r: SupportIntent) => r.target.requestId ? 'request:' + r.target.requestId : r.target.familyId ? 'update:' + r.target.familyId : r.target.bookingId ? 'purchase:' + r.target.bookingId : r.target.categoryId ? 'category:' + r.target.categoryId : r.target.ventureId ? 'venture:' + r.target.ventureId : 'categories';
// This fictional configuration was authored once at this instant. Reset restores the
// same seed; it does not pretend a staff edit occurred on every load. User-created
// categories and all subsequent changes use the actual injected commit clock.
export const SUPPORT_SEED_CREATED_AT = '2026-11-25T01:15:29.000Z';
export function newSupport(at = SUPPORT_SEED_CREATED_AT): SupportState {
  const actor: SupportActor = { id: SUPPORT.id, role: 'support', name: SUPPORT.name };
  return { version: 1, profile: { ...SUPPORT }, nextAction: 'success', sequence: 0, order: 0,
    categories: [['documents', 'Documents'], ['payments', 'Payments'], ['bank-loans', 'Bank & Loans'], ['registration-handover', 'Registration & Handover'], ['project-updates', 'Project Updates'], ['general', 'General']].map(([id, name]) => ({ id: 'support-category-' + id, name, description: '', active: true, revision: 0, createdAt: at, changedAt: at, actor })),
    requests: [], messages: [], events: [], notes: [], resolutions: [], closures: [], reopenings: [], families: [], versions: [], publications: [], audit: [], operations: [], recovery: [] };
}
export function readSupportState(raw: unknown): SupportState {
  if (raw === undefined) return newSupport();
  supportCheck(raw && typeof raw === 'object' && !Array.isArray(raw), 'unavailable', 'Support data is unreadable. Original data is retained.');
  const d = raw as SupportState;
  supportCheck(d.version === 1 && ['success', 'failure'].includes(d.nextAction) && integer(d.sequence) && integer(d.order) && ['categories','requests','messages','events','notes','resolutions','closures','reopenings','families','versions','publications','audit','operations','recovery'].every(k => Array.isArray(d[k as keyof SupportState])), 'unavailable', 'Unsupported support data. Original data is retained.');
  // Scoped readers flag bad business evidence; migration never fabricates replacement records.
  supportCheck(d.profile === undefined || historicalStaff(d.profile), 'unavailable', 'The saved Support identity needs review.');
  return structuredClone({ ...d, profile: d.profile ?? { ...SUPPORT } });
}
export const supportState = (s: DemoState): SupportState => s.support ?? newSupport();
export function validateSupportCategories(d:SupportState){
  supportCheck(new Set(d.categories.map(c=>c.id)).size===d.categories.length,'unavailable','Category identities need review.');
  for(const c of d.categories)supportCheck(typeof c.id==='string'&&integer(c.revision)&&plain(c.name,60,true)&&plain(c.description,240)&&typeof c.active==='boolean'&&instant(c.createdAt)&&instant(c.changedAt)&&c.changedAt>=c.createdAt,'unavailable','The category catalogue is unavailable and needs review. Existing requests remain usable.');
  supportCheck(new Set(d.categories.map(c=>normalName(c.name))).size===d.categories.length,'unavailable','Duplicate category names need review.');
}
