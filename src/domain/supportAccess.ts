import { recordedStaffId } from './staffAccess.ts';
import { hasStaffMode } from './staffAccess.ts';
import type { DemoState, Purchase } from './types.ts';
import type { SupportRequest, SupportIntent, ProjectUpdateFamily } from './supportTypes.ts';
import { confirmedDocumentBooking } from './documents.ts';
import { supportCheck as check, supportState, supportActor, exact, integer, instant, plain, calendarDate, supportKey } from './supportState.ts';
import { validRequestId } from './attempts.ts';

export function supportRole(s: DemoState) { check((s.workspace.context.mode==='customer'||hasStaffMode(s,'support')), 'permission', 'Support information is unavailable to this profile.'); return hasStaffMode(s,'support'); }
export function supportPurchase(s: DemoState, id: string, staffThroughRequest = false): Purchase {
  const staff = supportRole(s), p = s.purchases.find(p => p.id === id);
  check(p && (staff ? staffThroughRequest : p.profileId === s.profileId), 'permission', 'This purchase is unavailable to the active profile.');
  try { return confirmedDocumentBooking(s, id); } catch { check(false, 'unavailable', 'Confirmed purchase identity or original booking evidence needs review.'); }
}
export function supportRequestAccess(s: DemoState, bookingId: string, requestId: string): SupportRequest {
  const p = supportPurchase(s, bookingId, true), d = supportState(s), rs = d.requests.filter(r => r.id === requestId);
  check(rs.length === 1 && rs[0].bookingId === p.id, 'permission', 'This request is unavailable for the selected purchase.');
  const r = rs[0];
  check(r.customerId === p.profileId && r.ventureId === p.ventureId && r.plotId === p.plot.id, 'unavailable', 'Support ownership or property relationships need review. Original records are retained.');
  if (r.relatedClosedRequestId) {
    const parents = d.requests.filter(x => x.id === r.relatedClosedRequestId);
    check(parents.length === 1 && parents[0].bookingId === p.id && parents[0].customerId === p.profileId && parents[0].ventureId === p.ventureId && parents[0].plotId === p.plot.id && parents[0].status === 'Closed', 'unavailable', 'The related Closed request relationship needs review.');
  }
  return r;
}
export function validateSupportRequest(s: DemoState, r: SupportRequest) {
  const d = supportState(s), messages = d.messages.filter(m => m.requestId === r.id), events = d.events.filter(e => e.requestId === r.id).sort((a,b) => a.order-b.order);
  const validActor = (a: {id:string;role:string;name:string}) => a && plain(a.name,120,true) && (a.role === 'support' ? recordedStaffId(a.id) : a.role === 'customer' && a.id === r.customerId);
  check(['New','In progress','Awaiting customer','Resolved','Closed'].includes(r.status) && instant(r.createdAt) && instant(r.lastPublicAt) && integer(r.publicRevision) && r.publicRevision > 0 && plain(r.subject,120,true) && validActor(r.createdBy) && r.createdBy.role === 'customer', 'unavailable', 'Saved request status, identity or chronology needs review.');
  check(r.context && ['customerName','ventureName','plot','confirmedAt'].every(k => typeof r.context[k as keyof typeof r.context] === 'string') && r.category && typeof r.category.id === 'string' && integer(r.category.revision) && plain(r.category.name,60,true) && plain(r.category.description,240), 'unavailable', 'Accepted request or category snapshot needs review.');
  check(messages.length > 0 && new Set(messages.map(m => m.id)).size === messages.length && events.length === r.publicRevision && new Set(events.map(e => e.id)).size === events.length && new Set(events.map(e => e.order)).size === events.length, 'unavailable', 'Public conversation identities or revisions need review.');
  check(messages.filter(m => m.kind === 'initial' && m.id === r.initialMessageId && m.actor.role === 'customer' && m.at === r.createdAt).length === 1, 'unavailable', 'The initial public message needs review.');
  let previous = r.createdAt;
  for (const e of events) {
    check(instant(e.at) && e.at >= previous && integer(e.order) && validActor(e.actor) && ['submit','start','reply','ask','resolve','reopen','close'].includes(e.kind), 'unavailable', 'Public event chronology or actor needs review.'); previous = e.at;
    if (e.messageId) { const ms = messages.filter(m => m.id === e.messageId); check(ms.length === 1 && ms[0].at === e.at && ms[0].order === e.order && supportKey(ms[0].actor) === supportKey(e.actor), 'unavailable', 'Public message/event relationship needs review.'); }
    else check(['start','close'].includes(e.kind), 'unavailable', 'A public action is missing its message.');
  }
  check(events[0].kind === 'submit' && events[0].status === 'New' && events.at(-1)!.status === r.status && events.at(-1)!.at === r.lastPublicAt, 'unavailable', 'Current request state disagrees with its history.');
  for (const m of messages) check(plain(m.body,1500,true) && validActor(m.actor) && events.filter(e => e.messageId === m.id).length === 1, 'unavailable', 'Saved public conversation needs review.');
  const resolutions = d.resolutions.filter(x => x.requestId === r.id);
  check(new Set(resolutions.map(v=>v.id)).size===resolutions.length,'unavailable','Duplicate resolution evidence needs review.');
  for (const v of resolutions) check(validActor(v.actor) && v.actor.role === 'support' && messages.some(m => m.id === v.messageId && m.kind === 'resolution' && m.at === v.at) && integer(v.reviewedRevision) && events.some(e => e.kind === 'resolve' && e.resolutionId === v.id && e.messageId === v.messageId), 'unavailable', 'Resolution evidence needs review.');
  // Replay the public lifecycle as evidence, never trusting a plausible-looking final flag.
  let status:SupportRequest['status']='New',head:string|null=null;
  for(const [index,e] of events.entries()){
    const staff=e.actor.role==='support',open=['New','In progress','Awaiting customer'].includes(status);
    const kind={submit:'initial',reply:'reply',ask:'question',resolve:'resolution',reopen:'reopen'}[e.kind as 'submit'|'reply'|'ask'|'resolve'|'reopen'];
    if(e.messageId)check(messages.find(m=>m.id===e.messageId)?.kind===kind,'unavailable','Message kind disagrees with its public action.');
    if(e.kind==='submit')check(index===0&&!staff&&e.at===r.createdAt&&e.messageId===r.initialMessageId,'unavailable','Initial request evidence needs review.');
    else check(index>0,'unavailable','A request must begin with its initial message.');
    if(e.kind==='start'){check(staff&&status==='New','unavailable','Start-work evidence needs review.');status='In progress';}
    if(e.kind==='reply'){check(open,'unavailable','A reply follows a terminal resolution without reopening.');if(staff&&status==='New'||!staff&&status==='Awaiting customer')status='In progress';}
    if(e.kind==='ask'){check(staff&&['New','In progress'].includes(status),'unavailable','Customer-question evidence needs review.');status='Awaiting customer';}
    if(e.kind==='resolve'){const v=resolutions.find(v=>v.id===e.resolutionId);check(staff&&open&&v&&v.reviewedRevision===index&&v.at===e.at&&supportKey(v.actor)===supportKey(e.actor),'unavailable','Resolution cycle evidence needs review.');head=e.resolutionId;status='Resolved';}
    if(e.kind==='close'||e.kind==='reopen'){
      check(!staff&&status==='Resolved'&&head===e.resolutionId,'unavailable','The owner action targets a different resolution cycle.');
      const records=e.kind==='close'?d.closures:d.reopenings,found=records.filter(v=>v.requestId===r.id&&v.resolutionId===head&&v.at===e.at&&v.reviewedRevision===index);
      check(found.length===1&&supportKey(found[0].actor)===supportKey(e.actor),'unavailable','Owner resolution evidence needs review.');
      status=e.kind==='close'?'Closed':'In progress';if(e.kind==='reopen')head=null;
    }
    check(e.status===status,'unavailable','Public history contains an unsupported transition.');
  }
  check(head===r.currentResolutionId,'unavailable','The current resolution does not match its latest cycle.');
  if (r.status === 'Resolved' || r.status === 'Closed') check(resolutions.filter(v => v.id === r.currentResolutionId).length === 1, 'unavailable', 'The current resolution is unavailable.');
  else check(r.currentResolutionId === null, 'unavailable', 'The current resolution pointer is inconsistent.');
  const closures = d.closures.filter(c => c.requestId === r.id);
  check(r.status === 'Closed' ? closures.length === 1 && closures[0].id === r.closureId && closures[0].resolutionId === r.currentResolutionId && closures[0].actor.id === r.customerId && closures[0].actor.role === 'customer' && events.at(-1)!.kind === 'close' && closures[0].at === r.lastPublicAt : closures.length === 0 && r.closureId === null, 'unavailable', 'Closure evidence needs review.');
  for (const x of d.reopenings.filter(x => x.requestId === r.id)) check(x.actor.id === r.customerId && x.actor.role === 'customer' && resolutions.some(v => v.id === x.resolutionId && v.at <= x.at) && messages.some(m => m.id === x.messageId && m.kind === 'reopen') && events.some(e => e.kind === 'reopen' && e.resolutionId === x.resolutionId && e.messageId === x.messageId), 'unavailable', 'Reopening evidence needs review.');
}
export function updateAccess(s: DemoState, familyId: string, bookingId?: string): ProjectUpdateFamily {
  const staff = supportRole(s), fs = supportState(s).families.filter(f => f.id === familyId);
  check(fs.length === 1, 'permission', 'This update is unavailable to the active profile.'); const f = fs[0];
  if (!staff) {
    const purchases = bookingId ? [supportPurchase(s, bookingId)] : s.purchases.filter(p => p.profileId === s.profileId && p.ventureId === f.ventureId);
    check(purchases.some(p => { try { return p.ventureId === f.ventureId && confirmedDocumentBooking(s,p.id).profileId === s.profileId; } catch { return false; } }), 'permission', 'This update is unavailable for the selected purchase.');
  }
  check(s.catalog.ventures.some(v => v.id === f.ventureId), 'unavailable', 'The update venture relationship needs review.'); return f;
}
export function validateUpdate(s: DemoState, f: ProjectUpdateFamily) {
  const d = supportState(s), vs = d.versions.filter(v => v.familyId === f.id), drafts = vs.filter(v => v.state === 'Draft'), published = vs.filter(v => v.state === 'Published');
  check(integer(f.revision) && instant(f.createdAt) && drafts.length <= 1 && published.length <= 1 && (drafts[0]?.id ?? null) === f.draftId && (published[0]?.id ?? null) === f.publishedId && new Set(vs.map(v => v.id)).size === vs.length && new Set(vs.map(v => v.number)).size === vs.length, 'unavailable', 'Update version pointers need review. Original records are retained.');
  for (const v of vs) {
    check(['Draft','Published','Superseded','Discarded'].includes(v.state) && integer(v.number) && v.number > 0 && integer(v.revision) && instant(v.createdAt) && instant(v.changedAt) && v.changedAt >= v.createdAt && plain(v.title,120,true) && plain(v.body,1500,true) && calendarDate(v.targetDate) && plain(v.correctionReason,240), 'unavailable', 'Saved update content or chronology needs review.');
    const ps = d.publications.filter(p => p.versionId === v.id);
    if (['Published','Superseded'].includes(v.state)) check(v.publication && instant(v.publication.at) && v.publication.at >= v.createdAt && recordedStaffId(v.publication.actor.id) && ps.length === 1 && ps[0].familyId === f.id && ps[0].at === v.publication.at && ps[0].order === v.publication.order && (!v.replacesId || !!v.correctionReason.trim()), 'unavailable', 'This version is missing valid publication evidence.');
    else check(!v.publication && !ps.length, 'unavailable', 'Unpublished work has contradictory publication evidence.');
    if (v.replacesId) check(vs.some(p => p.id === v.replacesId && p.publication && p.number < v.number), 'unavailable', 'The correction predecessor needs review.');
  }
}
export function authoriseSupport(s: DemoState, r: SupportIntent) {
  const staff = supportRole(s), a = supportActor(s);
  check(exact(r,['operationId','generation','actorId','role','action','target','expected','fields','contextEpoch']) && validRequestId(r.operationId) && r.generation === s.generation, 'cancelled', 'The action identity or demo generation changed. Reload latest.');
  check(r.actorId === a.id && r.role === a.role, 'permission', 'The action does not belong to the active profile.');
  check(exact(r.target,['bookingId','requestId','categoryId','ventureId','familyId','versionId']) && Object.values(r.target).every(v => typeof v === 'string' && v.length > 0 && v.length < 200) && exact(r.expected,['publicRevision','categoryRevision','familyRevision','versionRevision','resolutionId']) && exact(r.fields,Object.keys(r.fields ?? {})), 'validation', 'Invalid support action fields.');
  const customerOnly = ['request-create','close','reopen'], either = ['reply'];
  check(['category-create','category-save','request-create','start','reply','ask','resolve','reopen','close','note','update-create','update-save','update-correct','update-publish','update-discard'].includes(r.action), 'validation', 'Unsupported support action.');
  check(customerOnly.includes(r.action) ? !staff : either.includes(r.action) || staff, 'permission', 'This action is unavailable to the active profile.');
  if (r.action === 'request-create') supportPurchase(s,r.target.bookingId ?? '');
  else if (['start','reply','ask','resolve','reopen','close','note'].includes(r.action)) supportRequestAccess(s,r.target.bookingId ?? '',r.target.requestId ?? '');
  else if (r.action.startsWith('update-')) {
    if (r.action === 'update-create') check(s.catalog.ventures.some(v => v.id === r.target.ventureId), 'validation', 'Select an existing venture.');
    else { const f = updateAccess(s,r.target.familyId ?? ''); check(f.ventureId === r.target.ventureId, 'permission', 'This update belongs to another venture.'); if (r.target.versionId) check(supportState(s).versions.some(v => v.id === r.target.versionId && v.familyId === f.id), 'permission', 'This version belongs to another update.'); }
  }
}
