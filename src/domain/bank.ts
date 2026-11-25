import { hasStaffMode } from './staffAccess.ts';
import type { DemoState } from './types.ts';
import type { BankIntent, BankOutcome, BankPayloadVersion, BankReferral, BankRequest, BankResult, BankSampleSelection } from './bankTypes.ts';
import { bankActor, bankCustomerActions, bankFailure, bankFields, bankFingerprint, bankMoney, bankRoute, bankSends, bankState, bankText, bankTime, emptyBankUpdate, requireBank } from './bankShared.ts';
import { initialSourceOpen, linkedPurchase, noReferralConflict, packetRelationships, referralAccess, relatedReferrals, sampleDescriptor, sourceAccess, sourceBalance, sourceSnapshot, validatePacketSamples } from './bankAccess.ts';
import { validRequestId } from './attempts.ts';
import { applyBankEvent } from './bankEvents.ts';
import { mockBankEvent, mockBankSubmission, mockBankUpdate } from '../services/mockBankAdapter.ts';

const actions=['create','save','refresh-source','authorise','withdraw','authorise-submit','submit','response-save','response-authorise','response-withdraw','response-authorise-submit','response-submit','link','note','refresh'];
export function bankInvocation(s:DemoState,q:BankRequest){const i=q.intent;
  bankFields(q,['intent','contextEpoch']);bankFields(i,['requestId','generation','actorId','action','origin','referralId','versionId','queryId','grantId','expectedRevision','fields']);
  requireBank(validRequestId(i.requestId)&&actions.includes(i.action),'Invalid bank operation identity.');
  requireBank(i.generation===s.generation&&q.contextEpoch===s.workspace.context.epoch,'The profile or demo changed. Reopen under the current context.','cancelled');
  requireBank(!!bankActor(s)&&i.actorId===bankActor(s),'The active actor cannot perform this request.','permission');
  const mode=s.workspace.context.mode;
  if(bankCustomerActions.includes(i.action))requireBank(mode==='customer','Only the owning customer can authorise or withdraw.','permission');
  if(['submit','response-submit','refresh'].includes(i.action))requireBank(mode==='customer'||mode==='finance','Only the owner or Finance may send or refresh.','permission');
  if(['link','note'].includes(i.action))requireBank(mode==='finance','Finance coordination permission is required.','permission');
  if(i.action==='response-save')requireBank(mode==='customer'||mode==='finance','Sales cannot prepare query disclosures.','permission');
  if(i.action==='create'){requireBank(i.origin&&!i.referralId&&!i.versionId&&!i.queryId&&!i.grantId,'Choose a single immutable origin.');sourceAccess(s,i.origin);}
  else {requireBank(typeof i.referralId==='string','Choose a referral.');const r=referralAccess(s,i.referralId);if(i.origin)requireBank(bankFingerprint(i.origin)===bankFingerprint(r.origin),'Origin cannot be changed.');
    if(i.versionId){const v=bankState(s).versions.find(v=>v.id===i.versionId&&v.referralId===r.id);requireBank(v,'Packet does not belong to this referral.','permission');packetRelationships(s,r,v);}
    if(i.queryId)requireBank(bankState(s).queries.some(v=>v.id===i.queryId&&v.referralId===r.id),'Query does not belong to this referral.','permission');
    if(i.grantId)requireBank(bankState(s).grants.some(g=>g.id===i.grantId&&g.referralId===r.id&&(!i.versionId||g.versionId===i.versionId)&&(!i.queryId||g.queryId===i.queryId)),'Authorisation does not belong to this package.','permission');
  }
}
export function bankOutcome(s:DemoState,i:BankIntent):BankOutcome|null {
  bankInvocation(s,{intent:i,contextEpoch:s.workspace.context.epoch});const old=bankState(s).operations.find(o=>o.intent.requestId===i.requestId);
  if(!old)return null;requireBank(old.fingerprint===bankFingerprint(i)&&old.intent.actorId===i.actorId,'Request ID was already used with different contents.','conflict');
  // A stored outcome cannot confer access to a foreign referral.
  const r=referralAccess(s,old.outcome.referralId);
  if(bankSends.includes(i.action)){
    const event=bankState(s).bankEvents.find(e=>e.eventId==='bank-event:'+i.requestId&&e.referralId===r.id);
    if(old.outcome.status==='Succeeded')requireBank(event&&event.simulatedBankReference===old.outcome.bankReference&&event.simulatedBankReference===r.bankReference&&(event.data.type==='submission-accepted'||event.data.type==='query-response-accepted'),'Saved send outcome is missing its correlated bank acknowledgement.','data');
    if(old.outcome.status==='Failed')requireBank(!event&&!old.outcome.bankReference,'Failed send has contradictory success evidence.','data');
    requireBank(bankState(s).grants.some(g=>g.id===old.outcome.grantId&&g.referralId===r.id&&g.versionId===old.outcome.versionId),'Saved send authorisation evidence is missing.','data');
  }
  return structuredClone(old.outcome);
}
function activeGrant(s:DemoState,v:BankPayloadVersion){return bankState(s).grants.find(g=>g.versionId===v.id&&g.referralId===v.referralId&&g.fingerprint===v.fingerprint&&g.bankId===v.content.bank.id&&!g.withdrawnAt&&!g.supersededAt);}
function savedVersion(s:DemoState,r:BankReferral,i:BankIntent){const d=bankState(s),response=i.action.startsWith('response-'),q=response?d.queries.find(q=>q.id===i.queryId&&q.referralId===r.id):undefined;
  if(response)requireBank(q&&q.status==='Open'&&r.stage==='More information required','The exact query is no longer open. Reload latest.','stale');
  else requireBank(r.stage==='Draft'&&!r.submittedVersionId,'The submitted initial packet is immutable.','transition');
  const id=response?q!.currentResponseId:r.currentVersionId;requireBank(i.versionId===id,'The displayed package changed. Reload latest.','stale');const v=d.versions.find(v=>v.id===id&&v.referralId===r.id&&v.queryId===(q?.id??null));requireBank(v,'Saved package is unavailable.','data');
  requireBank(v.fingerprint===bankFingerprint(v.content),'Saved packet content needs review.','data');return v;
}
function completeVersion(s:DemoState,r:BankReferral,v:BankPayloadVersion){
  requireBank(v.content.source.customerId===r.customerId&&v.content.bank.id===r.bankId&&bankFingerprint(v.content.source.origin)===bankFingerprint(r.origin),'Packet source or bank does not match.','data');
  sourceAccess(s,r.origin);if(v.content.source.bookingId)sourceSnapshot(s,r.origin,v.content.source.bookingId);
  requireBank(bankMoney(v.content.requestedAmount),'Enter a positive exact requested amount.');bankText(v.content.note,500);validatePacketSamples(s,v);
  if(v.kind==='initial'){initialSourceOpen(s,r.origin);noReferralConflict(s,r);}
  else {const q=bankState(s).queries.find(q=>q.id===v.queryId&&q.referralId===r.id);requireBank(q&&q.status==='Open'&&v.content.responseTo?.queryRevision===q.revision&&v.content.responseTo.submittedPacketVersionId===r.submittedVersionId&&v.content.responseTo.simulatedBankReference===r.bankReference,'Query response context changed.','stale');bankText(v.content.answer,500,true);if(q.category)requireBank(v.content.samples.some(a=>a.category===q.category),'This fictional query requests a '+q.category+' sample. Select an owned submission from Documents when a purchase is linked.');}
}
function newVersion(s:DemoState,r:BankReferral,content:BankPayloadVersion['content'],kind:'initial'|'response',queryId:string|null,i:BankIntent,at:string){const d=bankState(s),fingerprint=bankFingerprint(content),previous=d.versions.find(v=>v.id===(queryId?d.queries.find(q=>q.id===queryId)?.currentResponseId:r.currentVersionId));if(previous?.fingerprint===fingerprint)return previous;
  if(previous)for(const g of d.grants)if(g.versionId===previous.id&&!g.withdrawnAt&&!g.supersededAt)g.supersededAt=at;
  const v:BankPayloadVersion={id:'bank-packet:'+i.requestId,referralId:r.id,number:d.versions.filter(v=>v.referralId===r.id&&v.queryId===queryId).length+1,kind,queryId,content:structuredClone(content),fingerprint,savedAt:at,sourceFingerprint:bankFingerprint(content.source)};d.versions.push(v);if(queryId)d.queries.find(q=>q.id===queryId)!.currentResponseId=v.id;else r.currentVersionId=v.id;return v;
}
function grantVersion(s:DemoState,r:BankReferral,v:BankPayloadVersion,i:BankIntent,at:string){requireBank(i.fields.confirmed===true,'Review the exact disclosure and explicitly check the authorisation control.');const existing=activeGrant(s,v);if(existing)return existing;const g={id:'bank-grant:'+i.requestId,referralId:r.id,versionId:v.id,bankId:r.bankId,customerId:r.customerId,queryId:v.queryId,fingerprint:v.fingerprint,samples:structuredClone(v.content.samples),at,wordingVersion:1 as const,requestId:i.requestId};bankState(s).grants.push(g);bankState(s).publicEvents.push({id:'bank-authorised:'+i.requestId,referralId:r.id,at,kind:'authorised',versionId:v.id,...(v.queryId?{queryId:v.queryId}:{})});return g;}

/** A clone is proposed; persistence owns publication. No await occurs in this path. */
export function applyBank(s:DemoState,request:BankRequest,at=new Date().toISOString()):{state:DemoState;result:BankResult<BankOutcome>} {
  try {bankInvocation(s,request);requireBank(bankTime(at),'Invalid operation time.');const i=request.intent,old=bankOutcome(s,i);if(old)return {state:s,result:{ok:true,value:old,replayed:true}};
    const pending=bankState(s).recovery.find(h=>h.referralId===i.referralId&&(h.queryId??null)===(i.queryId??null)&&h.requestId!==i.requestId&&!bankState(s).operations.some(o=>o.intent.requestId===h.requestId));
    if(bankSends.includes(i.action))requireBank(!pending,'Result not confirmed for an earlier send. Resolve that attempt before starting another.','uncertain');
    const n=structuredClone(s);n.bankLoans=structuredClone(bankState(s));const d=n.bankLoans;let r:BankReferral;let outcome:BankOutcome;
    if(i.action==='create'){
      bankFields(i.fields,['bankId','requestedAmount','note']);initialSourceOpen(n,i.origin!);const bank=bankRoute(i.fields.bankId),existing=relatedReferrals(n,i.origin!,bank.id);
      requireBank(existing.length<2,'Related referral conflict: '+existing.map(r=>r.reference).join(', ')+'. Existing records are preserved.','conflict');
      if(existing[0])return {state:s,result:{ok:true,value:{referralId:existing[0].id,status:'Succeeded',message:'Existing referral found. Your entered text remains unsaved.',duplicate:true}}};
      const source=sourceSnapshot(n,i.origin!);const amount=i.fields.requestedAmount===undefined?null:i.fields.requestedAmount;requireBank(amount===null||bankMoney(amount),'Requested amount must be a positive safe paise value or blank in a Draft.');
      d.sequence++;r={id:'referral:'+i.requestId,reference:'LP-REF-'+String(d.sequence).padStart(4,'0'),origin:structuredClone(i.origin!),customerId:source.customerId,ventureId:source.ventureId,plotId:sourceAccess(n,i.origin!).plotId,bankId:bank.id,revision:0,createdAt:at,updatedAt:at,createdBy:i.actorId,bookingLink:null,currentVersionId:'',submittedVersionId:null,submittedGrantId:null,submittedAt:null,bankReference:null,stage:'Draft',sequence:0,lastBankUpdate:null,lastRefresh:null,sanctioned:null,declined:null,disbursement:null};d.referrals.push(r);
      const prefill=amount??sourceBalance(n,r);const v=newVersion(n,r,{format:1,reference:r.reference,bank,source,requestedAmount:prefill&&prefill>0?prefill:null,note:bankText(i.fields.note??'',500),samples:[]},'initial',null,i,at);d.publicEvents.push({id:'bank-created:'+i.requestId,referralId:r.id,at,kind:'prepared',versionId:v.id});outcome={referralId:r.id,versionId:v.id,status:'Succeeded',message:'Demo referral Draft prepared. No bank submission or authorisation occurred.'};
    } else {
      r=referralAccess(n,i.referralId!);requireBank(Number.isSafeInteger(i.expectedRevision)&&i.expectedRevision===r.revision,'This referral changed. Reload latest; retain your unsaved text for comparison.','stale');
      outcome={referralId:r.id,status:'Succeeded',message:'Saved demo referral change.'};
      if(i.action==='save'||i.action==='refresh-source'){
        bankFields(i.fields,i.action==='save'?['bankId','requestedAmount','note','samples']:['samples','quotationId']);const v=savedVersion(n,r,i);initialSourceOpen(n,r.origin);const content=structuredClone(v.content);
        if(i.action==='save'){if(i.fields.bankId!==undefined){content.bank=bankRoute(i.fields.bankId);noReferralConflict(n,r,content.bank.id);}if(i.fields.requestedAmount!==undefined){requireBank(i.fields.requestedAmount===null||bankMoney(i.fields.requestedAmount),'Enter a positive exact requested amount or leave the Draft blank.');content.requestedAmount=i.fields.requestedAmount as number|null;}if(i.fields.note!==undefined)content.note=bankText(i.fields.note,500);}
        else content.source=sourceSnapshot(n,r.origin,linkedPurchase(n,r)?.id,i.fields.quotationId as string|undefined);
        if(i.fields.samples!==undefined){requireBank(n.workspace.context.mode==='customer','Only the owner selects initial packet samples.','permission');requireBank(Array.isArray(i.fields.samples)&&i.fields.samples.length<=5,'Select at most five samples.');content.samples=(i.fields.samples as BankSampleSelection[]).map(x=>sampleDescriptor(n,content.source,x));}
        r.bankId=content.bank.id;const next=newVersion(n,r,content,'initial',null,i,at);validatePacketSamples(n,next);if(next.id===v.id)return {state:s,result:{ok:true,value:{...outcome,unchanged:true,message:'No changes to save.'}}};outcome.versionId=next.id;d.publicEvents.push({id:'bank-version:'+i.requestId,referralId:r.id,at,kind:'version-saved',versionId:next.id});
      } else if(i.action==='response-save'){
        bankFields(i.fields,['answer','samples']);const q=d.queries.find(q=>q.id===i.queryId&&q.referralId===r.id);requireBank(q?.status==='Open'&&r.stage==='More information required','The query is no longer open.','stale');requireBank((i.versionId??null)===q.currentResponseId,'The response Draft changed. Reload latest.','stale');const base=d.versions.find(v=>v.id===(q.currentResponseId??r.submittedVersionId))!;const content=structuredClone(base.content);content.responseTo={queryId:q.id,queryRevision:q.revision,submittedPacketVersionId:r.submittedVersionId!,simulatedBankReference:r.bankReference!};content.answer=bankText(i.fields.answer??content.answer??'',500);
        if(!q.currentResponseId){content.samples=[];content.source=sourceSnapshot(n,r.origin,linkedPurchase(n,r)?.id);}
        if(i.fields.samples!==undefined){requireBank(Array.isArray(i.fields.samples)&&i.fields.samples.length<=5,'Select at most five samples.');if(hasStaffMode(n,'finance')){const disclosed=d.versions.filter(v=>v.referralId===r.id&&(v.id===r.submittedVersionId||d.queries.some(q=>q.referralId===r.id&&q.submittedResponseId===v.id))).flatMap(v=>v.content.samples);const selected=(i.fields.samples as BankSampleSelection[]).map(x=>{bankFields(x,['kind','assetId','submissionId']);const a=disclosed.find(a=>a.kind===x.kind&&(a.kind==='generic'?a.assetId===x.assetId&&!x.submissionId:a.submissionId===x.submissionId&&!x.assetId));requireBank(a,'Finance may reuse only samples already disclosed to this referral. New samples require the customer.','permission');return a;});content.samples=[...content.samples,...selected].filter((a,index,list)=>list.findIndex(b=>bankFingerprint(a)===bankFingerprint(b))===index);}else content.samples=(i.fields.samples as BankSampleSelection[]).map(x=>sampleDescriptor(n,content.source,x));}
        const next=newVersion(n,r,content,'response',q.id,i,at);validatePacketSamples(n,next);if(next.id===q.currentResponseId&&s.bankLoans?.versions.some(v=>v.id===next.id))return {state:s,result:{ok:true,value:{...outcome,unchanged:true,message:'No changes to save.'}}};outcome.versionId=next.id;outcome.queryId=q.id;d.publicEvents.push({id:'bank-response-draft:'+i.requestId,referralId:r.id,at,kind:'version-saved',versionId:next.id,queryId:q.id});
      } else if(i.action==='withdraw'||i.action==='response-withdraw'){
        bankFields(i.fields,[]);const v=savedVersion(n,r,i),g=activeGrant(n,v);requireBank(g&&g.id===i.grantId,'This exact package has no current authorisation.','stale');g.withdrawnAt=at;outcome.grantId=g.id;d.publicEvents.push({id:'bank-withdrawn:'+i.requestId,referralId:r.id,at,kind:'authorisation-withdrawn',versionId:v.id});
      } else if(i.action==='authorise'||i.action==='response-authorise'||bankSends.includes(i.action)){
        const combined=i.action.includes('authorise');bankFields(i.fields,combined?['confirmed']:[]);const v=savedVersion(n,r,i);completeVersion(n,r,v);const before=activeGrant(n,v),g=combined?grantVersion(n,r,v,i,at):before;requireBank(g&&(!i.grantId||i.grantId===g.id),'Review and authorise this exact version before submitting.','stale');outcome.versionId=v.id;outcome.grantId=g.id;if(v.queryId)outcome.queryId=v.queryId;
        if(!bankSends.includes(i.action)){if(before)return {state:s,result:{ok:true,value:{...outcome,unchanged:true,message:'This version is already authorised.'}}};outcome.message='Exact demo package authorised for Finance; nothing was sent.';}
        else {mockBankSubmission(i.requestId,v,g);const failed=d.nextRequest==='failure';d.nextRequest='success';if(failed){outcome.status='Failed';outcome.message='Simulated submission failed. The exact authorisation remains valid; no bank acknowledgement was created.';}
          else {const event=mockBankEvent(r,i.requestId,at,v.kind==='initial'?{type:'submission-accepted',grantId:g.id}:{type:'query-response-accepted',queryId:v.queryId!,responseVersionId:v.id,grantId:g.id});applyBankEvent(n,r,event,true);outcome.bankReference=r.bankReference!;outcome.message=v.kind==='initial'?'Submitted (Demo). No real bank transmission occurred.':'Query response accepted (Demo).';}}
      } else if(i.action==='refresh'){
        bankFields(i.fields,[]);requireBank(r.submittedVersionId,'Submit the referral before refreshing.','transition');const scenario=d.nextUpdate,event=mockBankUpdate(r,i.requestId,at,scenario);if(event)applyBankEvent(n,r,event);outcome.status=event?'Updated':scenario.kind==='Unavailable'?'Unavailable':'No new update';outcome.message=outcome.status==='Unavailable'?'Latest update unavailable. Last known bank information is preserved.':outcome.status==='No new update'?'No new bank update.':'Mock bank update applied.';r.lastRefresh={at,result:outcome.status};d.nextUpdate=emptyBankUpdate();
      } else if(i.action==='link'){
        bankFields(i.fields,['bookingId']);requireBank(r.origin.kind==='enquiry'&&typeof i.fields.bookingId==='string','Choose a confirmed purchase for this enquiry referral.');requireBank(!r.bookingLink||r.bookingLink.bookingId===i.fields.bookingId,'A different purchase is already linked.','conflict');sourceSnapshot(n,r.origin,i.fields.bookingId);const trial={...r,bookingLink:{bookingId:i.fields.bookingId,at,actorId:i.actorId}};linkedPurchase(n,trial);noReferralConflict(n,r,r.bankId,{origin:r.origin,bookingId:i.fields.bookingId});if(r.bookingLink)return {state:s,result:{ok:true,value:{...outcome,unchanged:true,message:'This purchase is already linked.'}}};r.bookingLink=trial.bookingLink;d.publicEvents.push({id:'bank-linked:'+i.requestId,referralId:r.id,at,kind:'purchase-linked'});outcome.message='Purchase linked locally. Saved packets and Sales conversion are unchanged.';
      } else if(i.action==='note'){bankFields(i.fields,['text']);d.notes.push({id:'bank-note:'+i.requestId,referralId:r.id,at,actorId:i.actorId,text:bankText(i.fields.text,500,true)});outcome.message='Internal Finance coordination note saved.';}
      else requireBank(false,'Unsupported operation.');
    }
    if(i.action!=='note'&&(i.action!=='refresh'||outcome.status==='Updated'))r.revision++;r.updatedAt=at;d.operations.push({intent:structuredClone(Object.fromEntries(Object.entries(i).filter(([,v])=>v!==undefined)) as unknown as BankIntent),fingerprint:bankFingerprint(i),at,outcome:structuredClone(outcome)});n.revision++;return {state:n,result:{ok:true,value:outcome}};
  } catch(e){return {state:s,result:bankFailure(e)};}
}
export function rememberBankRequest(s:DemoState,q:BankRequest,at?:string){bankInvocation(s,q);if(bankOutcome(s,q.intent))return s;if(!bankSends.includes(q.intent.action))return s;const check=applyBank(s,q,at);requireBank(check.result.ok,check.result.ok?'':check.result.message,check.result.ok?'data':check.result.code);const handles=bankState(s).recovery,old=handles.find(h=>h.requestId===q.intent.requestId);if(old){requireBank(bankFingerprint(old)===bankFingerprint(q.intent),'Recovery request contents changed.','conflict');return s;}const n=structuredClone(s);n.bankLoans=structuredClone(bankState(s));n.bankLoans.recovery.push(structuredClone(q.intent));return n;}
export function clearBankRecovery(s:DemoState,q:BankRequest){bankInvocation(s,q);const old=bankState(s).recovery.find(h=>h.requestId===q.intent.requestId);if(!old)return s;requireBank(bankFingerprint(old)===bankFingerprint(q.intent),'Recovery contents do not match.','conflict');const n=structuredClone(s);n.bankLoans=structuredClone(bankState(s));n.bankLoans.recovery=n.bankLoans.recovery.filter(h=>h.requestId!==q.intent.requestId);return n;}
