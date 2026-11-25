import type { DemoState } from './types.ts';
import type { SupportIntent, SupportInvocation, SupportResult, SupportOutcome, SupportAction, ProjectUpdateFields, ProjectUpdateVersion, SupportEvent } from './supportTypes.ts';
import { authoriseSupport, supportPurchase, supportRequestAccess, validateSupportRequest, updateAccess, validateUpdate } from './supportAccess.ts';
import { supportState, supportCheck as check, supportError, supportActor, supportKey, supportIntent, recoveryScope, plain, exact, normalName, instant, calendarDate, validateSupportCategories } from './supportState.ts';
import { plotNumber } from './catalog.ts';

const fields: Record<SupportAction,string[]> = {
  'category-create':['name','description','active'], 'category-save':['name','description','active'],
  'request-create':['subject','description','relatedClosedRequestId'], start:[], reply:['body'], ask:['body'], resolve:['body'], reopen:['body'], close:[], note:['body'],
  'update-create':['title','body','targetDate','correctionReason'], 'update-save':['title','body','targetDate','correctionReason'], 'update-correct':[], 'update-publish':[], 'update-discard':['confirmed'],
};
const targetKeys: Record<SupportAction,string[]> = {
  'category-create':[], 'category-save':['categoryId'], 'request-create':['bookingId','categoryId'], start:['bookingId','requestId'], reply:['bookingId','requestId'], ask:['bookingId','requestId'], resolve:['bookingId','requestId'], reopen:['bookingId','requestId'], close:['bookingId','requestId'], note:['bookingId','requestId'],
  'update-create':['ventureId'], 'update-save':['ventureId','familyId','versionId'], 'update-correct':['ventureId','familyId'], 'update-publish':['ventureId','familyId','versionId'], 'update-discard':['ventureId','familyId','versionId'],
};
export function supportTerminal(s: DemoState, r: SupportIntent): SupportResult<SupportOutcome> | null {
  authoriseSupport(s,r); const outcomes = supportState(s).operations.filter(o => o.intent.operationId === r.operationId);
  check(outcomes.length <= 1,'unavailable','Duplicate operation evidence needs review.'); const o = outcomes[0]; if (!o) return null;
  check(o.fingerprint === supportKey(supportIntent(r)) && supportKey(o.intent) === o.fingerprint,'conflict','This operation ID was used with different contents. Start a newly reviewed action.');
  check(instant(o.at) && o.result && (o.status === 'Succeeded' ? o.result.ok : o.status === 'Failed' && !o.result.ok && o.result.code === 'simulated'),'unavailable','The saved operation outcome needs review.');
  return structuredClone(o.result);
}
function updateFields(input: Record<string,unknown>): ProjectUpdateFields {
  check(plain(input.title,120,true) && plain(input.body,1500,true) && calendarDate(input.targetDate) && plain(input.correctionReason,240),'validation','Enter a plain-text title (1–120), body (1–1,500), optional valid target date and correction reason (up to 240).');
  return { title:input.title.trim(), body:input.body.trim(), targetDate:input.targetDate, correctionReason:input.correctionReason.trim() };
}
export function applySupport(s: DemoState, r: SupportInvocation, at: string): { state: DemoState; result: SupportResult<SupportOutcome> } {
  try {
    check(r.contextEpoch === s.workspace.context.epoch,'cancelled','The profile changed. Reload latest.'); authoriseSupport(s,r);
    const prior = supportTerminal(s,r); if (prior) return { state:s, result:prior };
    check(exact(r.fields,fields[r.action]) && exact(r.target,targetKeys[r.action]),'validation','Unsupported editable fields or target.');
    const before = supportState(s);
    check(!before.recovery.some(h => h.actorId === r.actorId && recoveryScope(h) === recoveryScope(r) && h.operationId !== r.operationId && !before.operations.some(o => o.intent.operationId === h.operationId)),'conflict','Check the earlier unresolved action before another action in this context.');
    check(instant(at),'validation','The system clock is unavailable.');
    const d = structuredClone(before), a = supportActor(s), out: SupportOutcome = { operationId:r.operationId, action:r.action, at };
    const chronology = (...times: (string | undefined)[]) => check(times.every(t => !t || instant(t) && at >= t),'validation','The system action time precedes its prerequisite. Reload latest after checking the clock.');
    let unchanged = false;
    if (r.action.startsWith('category-')) {
      validateSupportCategories(d);
      check(exact(r.expected,r.action === 'category-save' ? ['categoryRevision'] : []) && plain(r.fields.name,60,true) && plain(r.fields.description,240) && typeof r.fields.active === 'boolean','validation','Enter a category name (1–60), public description (up to 240) and Active/Inactive choice.');
      const c = d.categories.find(c => c.id === r.target.categoryId), name = r.fields.name.trim().replace(/\s+/g,' '), description = r.fields.description.trim(), active = r.fields.active;
      check(!d.categories.some(x => x.id !== c?.id && normalName(x.name) === normalName(name)),'validation','A category with this name already exists, including inactive categories.');
      if (r.action === 'category-create') { out.categoryId = 'CAT-' + r.operationId; d.categories.push({ id:out.categoryId, revision:0,name,description,active,createdAt:at,changedAt:at,actor:a }); }
      else { check(c,'unavailable','The selected category is unavailable.'); check(c.revision === r.expected.categoryRevision,'stale','The category changed. Reload latest; keep your unsaved text for review.'); chronology(c.changedAt); out.categoryId=c.id; unchanged=c.name===name && c.description===description && c.active===active; if (!unchanged) Object.assign(c,{name,description,active,revision:c.revision+1,changedAt:at,actor:a}); }
    } else if (r.action === 'request-create') {
      validateSupportCategories(d);
      check(exact(r.expected,['categoryRevision']) && plain(r.fields.subject,120,true) && plain(r.fields.description,1500,true) && (r.fields.relatedClosedRequestId === undefined || typeof r.fields.relatedClosedRequestId === 'string'),'validation','Enter a subject (1–120) and description (1–1,500 plain-text characters).');
      const p = supportPurchase(s,r.target.bookingId!), categories = d.categories.filter(c => c.id === r.target.categoryId), c=categories[0];
      check(categories.length===1 && c.active && c.revision===r.expected.categoryRevision,'stale','The category changed or is unavailable. Review current Active choices; your subject and description are retained.');
      chronology(p.createdAt,c.changedAt);
      if (r.fields.relatedClosedRequestId) { const parent = supportRequestAccess(s,p.id,r.fields.relatedClosedRequestId); validateSupportRequest(s,parent); check(parent.status === 'Closed','validation','A follow-up requires a Closed request on this same purchase.'); chronology(parent.lastPublicAt); }
      d.sequence++; const id='SUP-'+r.operationId, reference='DEMO-SUP-'+String(d.sequence).padStart(5,'0'), messageId='SUP-MSG-'+r.operationId; d.order++;
      d.requests.push({id,reference,bookingId:p.id,customerId:p.profileId,ventureId:p.ventureId,plotId:p.plot.id,context:{customerName:p.customer.name,ventureName:p.venture.name,plot:plotNumber(p.plot),confirmedAt:p.createdAt},category:{id:c.id,revision:c.revision,name:c.name,description:c.description},subject:r.fields.subject.trim(),initialMessageId:messageId,relatedClosedRequestId:(r.fields.relatedClosedRequestId as string)||null,status:'New',createdAt:at,createdBy:a,publicRevision:1,lastPublicAt:at,currentResolutionId:null,closureId:null});
      d.messages.push({id:messageId,requestId:id,actor:a,at,order:d.order,kind:'initial',body:r.fields.description.trim()});
      d.events.push({id:'SUP-EVT-'+r.operationId,requestId:id,actor:a,at,order:d.order,kind:'submit',messageId,status:'New',resolutionId:null}); Object.assign(out,{requestId:id,reference,messageId});
    } else if (['start','reply','ask','resolve','reopen','close','note'].includes(r.action)) {
      const original=supportRequestAccess(s,r.target.bookingId!,r.target.requestId!); validateSupportRequest(s,original); const q=d.requests.find(x=>x.id===original.id)!;
      check(q.status!=='Closed','conflict','Closed requests are read-only. Create a separate follow-up for a new issue.'); Object.assign(out,{requestId:q.id,reference:q.reference});
      if (r.action==='note') {
        check(exact(r.expected,[]) && plain(r.fields.body,1500,true),'validation','Enter a private plain-text note up to 1,500 characters.'); chronology(q.lastPublicAt,...d.notes.filter(n=>n.requestId===q.id).map(n=>n.at));
        out.noteId='SUP-NOTE-'+r.operationId; d.notes.push({id:out.noteId,requestId:q.id,actor:a,at,order:++d.order,body:r.fields.body.trim()});
      } else {
        check(exact(r.expected,['publicRevision',...(['close','reopen'].includes(r.action)?['resolutionId']:[])]) && r.expected.publicRevision===q.publicRevision,'stale','New public information arrived. Reload latest and review it; your text is retained.'); chronology(q.lastPublicAt);
        const needsBody=['reply','ask','resolve','reopen'].includes(r.action); if(needsBody)check(plain(r.fields.body,1500,true),'validation','Enter nonblank plain text up to 1,500 characters.');
        const open=['New','In progress','Awaiting customer'].includes(q.status); let resolutionId:string|null=null;
        if(r.action==='start'){check(q.status==='New','conflict','Start work is available only for a New request.');q.status='In progress';}
        if(r.action==='reply'){check(open,'conflict','Resolved requests require explicit owner Close or Reopen.');if(a.role==='support'&&q.status==='New'||a.role==='customer'&&q.status==='Awaiting customer')q.status='In progress';}
        if(r.action==='ask'){check(['New','In progress'].includes(q.status),'conflict','Ask customer requires a New or In progress request.');q.status='Awaiting customer';}
        if(r.action==='resolve'){check(open,'conflict','This request cannot be resolved in its current state.');q.status='Resolved';resolutionId='SUP-RES-'+r.operationId;q.currentResolutionId=resolutionId;out.resolutionId=resolutionId;}
        if(['close','reopen'].includes(r.action)){check(q.status==='Resolved'&&q.currentResolutionId===r.expected.resolutionId,'stale','The current resolution changed. Review it before Close or Reopen.');resolutionId=q.currentResolutionId;q.status=r.action==='close'?'Closed':'In progress';}
        const messageId=needsBody?'SUP-MSG-'+r.operationId:null, order=++d.order;
        if(messageId){d.messages.push({id:messageId,requestId:q.id,actor:a,at,order,kind:r.action==='ask'?'question':r.action==='resolve'?'resolution':r.action==='reopen'?'reopen':'reply',body:(r.fields.body as string).trim()});out.messageId=messageId;}
        if(r.action==='resolve')d.resolutions.push({id:resolutionId!,requestId:q.id,messageId:messageId!,actor:a,at,reviewedRevision:q.publicRevision});
        if(r.action==='close'){out.closureId='SUP-CLOSE-'+r.operationId;q.closureId=out.closureId;d.closures.push({id:out.closureId,requestId:q.id,resolutionId:resolutionId!,actor:a,at,reviewedRevision:q.publicRevision});}
        if(r.action==='reopen'){d.reopenings.push({id:'SUP-REOPEN-'+r.operationId,requestId:q.id,resolutionId:resolutionId!,messageId:messageId!,actor:a,at,reviewedRevision:q.publicRevision});q.currentResolutionId=null;}
        q.publicRevision++;q.lastPublicAt=at;d.events.push({id:'SUP-EVT-'+r.operationId,requestId:q.id,actor:a,at,order,kind:r.action as SupportEvent['kind'],messageId,status:q.status,resolutionId});
      }
    } else {
      let f = d.families.find(f=>f.id===r.target.familyId);
      if(r.action==='update-create'){
        check(exact(r.expected,[]),'validation','New update has no existing version revision.'); const content=updateFields(r.fields); check(!content.correctionReason,'validation','A first publication is not a correction.');
        f={id:'UPD-'+r.operationId,ventureId:r.target.ventureId!,revision:0,createdAt:at,actor:a,draftId:null,publishedId:null};d.families.push(f);
        const v:ProjectUpdateVersion={...content,id:'UPDV-'+r.operationId,familyId:f.id,number:1,revision:0,state:'Draft',createdAt:at,changedAt:at,actor:a,replacesId:null,publication:null};d.versions.push(v);f.draftId=v.id;Object.assign(out,{familyId:f.id,versionId:v.id});
      } else {
        const original=updateAccess(s,r.target.familyId!);validateUpdate(s,original);check(f,'unavailable','The update is unavailable.');Object.assign(out,{familyId:f.id});
        if(r.action==='update-correct'&&f.draftId){out.versionId=f.draftId;unchanged=true;}
        else {
          check(exact(r.expected,r.action==='update-correct'?['familyRevision']:['familyRevision','versionRevision']),'validation','Unsupported update revision fields.');
          if(r.action!=='update-save')check(f.revision===r.expected.familyRevision,'stale','Update publication changed. Reload latest and review the current version.');
          if(r.action==='update-correct'){
            const pub=d.versions.find(v=>v.id===f!.publishedId);check(pub?.publication,'validation','Publish this update before preparing a correction.');chronology(pub.publication.at);
            const v:ProjectUpdateVersion={...structuredClone(pub),id:'UPDV-'+r.operationId,number:Math.max(...d.versions.filter(v=>v.familyId===f!.id).map(v=>v.number))+1,revision:0,state:'Draft',createdAt:at,changedAt:at,actor:a,replacesId:pub.id,correctionReason:'',publication:null};d.versions.push(v);f.draftId=v.id;f.revision++;out.versionId=v.id;
          }else{
            const v=d.versions.find(v=>v.id===r.target.versionId&&v.familyId===f!.id);check(v?.state==='Draft'&&f.draftId===v.id&&v.revision===r.expected.versionRevision,'stale','The editable Draft changed. Reload latest while retaining unsaved text.');chronology(v.changedAt);out.versionId=v.id;
            if(r.action==='update-save'){const content=updateFields(r.fields);check(v.replacesId||!content.correctionReason,'validation','Only a correction has a correction reason.');unchanged=Object.entries(content).every(([k,val])=>v[k as keyof ProjectUpdateFields]===val);if(!unchanged)Object.assign(v,content,{revision:v.revision+1,changedAt:at,actor:a});}
            else if(r.action==='update-discard'){check(r.fields.confirmed===true,'validation','Confirm discarding this unpublished Draft.');v.state='Discarded';v.changedAt=at;v.revision++;f.draftId=null;f.revision++;}
            else{
              check(!v.replacesId||plain(v.correctionReason,240,true),'validation','Enter and save a public correction reason before publishing.');check(v.replacesId===f.publishedId,'stale','The publication being corrected changed. Reload latest.');
              const pub=d.versions.find(x=>x.id===f!.publishedId);if(pub){chronology(pub.publication?.at);pub.state='Superseded';}
              v.state='Published';v.revision++;v.publication={at,actor:a,order:++d.order};f.draftId=null;f.publishedId=v.id;f.revision++;d.publications.push({id:'PUB-'+r.operationId,familyId:f.id,versionId:v.id,at,order:d.order});
            }
          }
        }
      }
    }
    if(unchanged)return {state:s,result:{ok:true,value:{...out,unchanged:true}}};
    const failed=before.nextAction==='failure'; const result:SupportResult<SupportOutcome>=failed?{ok:false,code:'simulated',message:'Demo support/update save failed. No business records changed. Review and explicitly retry with a new operation.'}:{ok:true,value:out};
    const committed=failed?structuredClone(before):d;committed.nextAction='success';committed.operations.push({intent:supportIntent(r),fingerprint:supportKey(supportIntent(r)),at,status:failed?'Failed':'Succeeded',result:structuredClone(result)});
    if(!failed)committed.audit.push({id:'SUP-AUDIT-'+r.operationId,actor:a,at,action:r.action,target:structuredClone(r.target),before:r.action.startsWith('category-')?structuredClone(before.categories.find(c=>c.id===r.target.categoryId)??null):null,after:structuredClone(out)});
    return {state:{...s,revision:s.revision+1,support:committed},result};
  }catch(e){return {state:s,result:supportError(e)};}
}
export function rememberSupport(s:DemoState,r:SupportInvocation):DemoState{
  check(r.contextEpoch===s.workspace.context.epoch,'cancelled','The profile changed.');authoriseSupport(s,r);if(supportTerminal(s,r))return s;
  const d=supportState(s),found=d.recovery.find(h=>h.operationId===r.operationId);
  if(found){check(supportKey(found)===supportKey(supportIntent(r)),'conflict','Recovery contents changed.');return s;}
  check(!d.recovery.some(h=>h.actorId===r.actorId&&recoveryScope(h)===recoveryScope(r)&&!d.operations.some(o=>o.intent.operationId===h.operationId)),'uncertain','Resolve the earlier action before another save.');
  return {...s,revision:s.revision+1,support:{...d,recovery:[...d.recovery,supportIntent(r)]}};
}
export function clearSupportRecovery(s:DemoState,r:SupportInvocation,cancel=false):DemoState{
  check(r.contextEpoch===s.workspace.context.epoch,'cancelled','The profile changed.');authoriseSupport(s,r);const d=supportState(s),h=d.recovery.find(h=>h.operationId===r.operationId);if(!h)return s;
  check(supportKey(h)===supportKey(supportIntent(r)),'conflict','Recovery contents changed.');check(supportTerminal(s,r)||cancel,'uncertain','Check or resume the original action before another save.');
  return {...s,revision:s.revision+1,support:{...d,recovery:d.recovery.filter(h=>h.operationId!==r.operationId)}};
}
