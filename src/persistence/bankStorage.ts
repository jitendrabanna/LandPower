import type { BankState } from '../domain/bankTypes.ts';
import { BANK_ROUTES, bankFields, bankFingerprint, bankMoney, bankTime, newBankState } from '../domain/bankShared.ts';

/** Missing D08 means an empty extension, never invented transmissions or authorisations. */
export function readBankState(value:unknown):BankState {
  if(value===undefined)return newBankState();const d=value as BankState;
  const invalid=()=>{throw Error('Saved bank referral data is unreadable or inconsistent. Original data is retained; recover the saved dataset before continuing.');};
  if(!d||d.version!==1||!Number.isSafeInteger(d.sequence)||d.sequence<0||!['success','failure'].includes(d.nextRequest)||!d.nextUpdate||!['No change','Under review','More information required','Sanctioned','Declined','Disbursement reported','Unavailable'].includes(d.nextUpdate.kind))invalid();
  for(const rows of [d.routes,d.referrals,d.versions,d.grants,d.queries,d.bankEvents,d.publicEvents,d.notes,d.operations,d.recovery])if(!Array.isArray(rows))invalid();
  for(const rows of [d.referrals,d.versions,d.grants,d.queries,d.notes])if(new Set(rows.map(v=>v.id)).size!==rows.length)invalid();
  if(new Set(d.operations.map(v=>v.intent.requestId)).size!==d.operations.length||new Set(d.bankEvents.map(v=>v.eventId)).size!==d.bankEvents.length)invalid();
  for(const v of d.versions)if(v.content?.format!==1||!bankTime(v.savedAt)||v.fingerprint!==bankFingerprint(v.content)||v.sourceFingerprint!==bankFingerprint(v.content.source)||!d.referrals.some(r=>r.id===v.referralId))invalid();
  for(const r of d.referrals)if(!Number.isSafeInteger(r.revision)||r.revision<1||!Number.isSafeInteger(r.sequence)||r.sequence<0||!bankTime(r.createdAt)||!bankTime(r.updatedAt)||!['Draft','Submitted','Under review','More information required','Sanctioned','Declined'].includes(r.stage)||!d.versions.some(v=>v.id===r.currentVersionId&&v.referralId===r.id&&v.kind==='initial')||(r.submittedVersionId&&!d.versions.some(v=>v.id===r.submittedVersionId&&v.referralId===r.id)))invalid();
  for(const g of d.grants)if(!d.versions.some(v=>v.id===g.versionId&&v.referralId===g.referralId&&v.fingerprint===g.fingerprint&&v.content.bank.id===g.bankId&&v.content.source.customerId===g.customerId)||!bankTime(g.at))invalid();
  for(const o of d.operations)if(o.fingerprint!==bankFingerprint(o.intent)||!d.referrals.some(r=>r.id===o.outcome.referralId)||!bankTime(o.at))invalid();
  if(BANK_ROUTES.some(route=>d.routes.filter(r=>r.id===route.id&&r.name===route.name&&r.marker==='Demo routing').length!==1))invalid();
  for(const v of d.versions){bankFields(v.content,['format','reference','bank','source','requestedAmount','note','samples','responseTo','answer']);bankFields(v.content.source,['origin','customerId','customer','ventureId','ventureName','location','plotId','plotNumber','area','dimensions','bookingId','confirmedAt','assistanceId','quotationId','commercial']);bankFields(v.content.source.customer,['name','email','mobile']);bankFields(v.content.source.commercial,['kind','saleAmount','bookingAmount','balanceAtBooking','label']);bankFields(v.content.bank,['id','name','marker']);if(!Array.isArray(v.content.samples)||v.content.samples.length>5||typeof v.content.note!=='string'||v.content.note.length>500||(v.content.requestedAmount!==null&&!bankMoney(v.content.requestedAmount)))invalid();for(const a of v.content.samples)bankFields(a,['kind','assetId','assetVersion','category','name','caseId','itemId','submissionId','submissionSequence']);if(v.kind==='response'&&!d.queries.some(q=>q.id===v.queryId&&q.referralId===v.referralId))invalid();}
  for(const r of d.referrals){
    if(r.stage==='Draft'?(r.sequence!==0||r.submittedVersionId!==null||r.bankReference!==null):(!r.submittedVersionId||!r.submittedGrantId||!r.bankReference||r.sequence<1))invalid();
    if(r.submittedGrantId&&!d.grants.some(g=>g.id===r.submittedGrantId&&g.versionId===r.submittedVersionId&&g.referralId===r.id&&!g.withdrawnAt))invalid();
    const events=d.bankEvents.filter(e=>e.referralId===r.id).sort((a,b)=>a.sourceSequence-b.sourceSequence);
    if(events.length!==r.sequence||events.some((e,i)=>e.sourceSequence!==i+1||e.bankId!==r.bankId||e.simulatedBankReference!==r.bankReference||e.submittedPacketVersionId!==r.submittedVersionId||!bankTime(e.occurredAt)||e.source!=='Mock bank adapter'))invalid();
    if(d.queries.filter(q=>q.referralId===r.id&&q.status==='Open').length>1)invalid();
    if(r.sanctioned&&(!bankMoney(r.sanctioned.amount)||r.sanctioned.amount>(d.versions.find(v=>v.id===r.submittedVersionId)?.content.requestedAmount??0)))invalid();
    if(r.disbursement&&(!r.sanctioned||!bankMoney(r.disbursement.amount)||r.disbursement.amount>r.sanctioned.amount))invalid();
  }
  for(const q of d.queries){if(!d.referrals.some(r=>r.id===q.referralId)||!Number.isSafeInteger(q.revision)||q.revision<1||!['Open','Responded'].includes(q.status)||typeof q.question!=='string'||!q.question.trim()||!bankTime(q.at))invalid();for(const id of [q.currentResponseId,q.submittedResponseId])if(id&&!d.versions.some(v=>v.id===id&&v.referralId===q.referralId&&v.queryId===q.id&&v.kind==='response'))invalid();if(q.status==='Responded'&&(!q.submittedResponseId||!q.responseGrantId||!d.grants.some(g=>g.id===q.responseGrantId&&g.versionId===q.submittedResponseId&&g.queryId===q.id&&!g.withdrawnAt)))invalid();}
  for(const g of d.grants)if(bankFingerprint(g.samples)!==bankFingerprint(d.versions.find(v=>v.id===g.versionId)?.content.samples)||g.queryId!==d.versions.find(v=>v.id===g.versionId)?.queryId||g.wordingVersion!==1||(g.withdrawnAt&&!bankTime(g.withdrawnAt))||(g.supersededAt&&!bankTime(g.supersededAt)))invalid();
  if(d.publicEvents.some(e=>!d.referrals.some(r=>r.id===e.referralId)||!bankTime(e.at))||d.notes.some(n=>!d.referrals.some(r=>r.id===n.referralId)||n.actorId!=='finance-team'||typeof n.text!=='string'||n.text.length>500))invalid();
  return structuredClone(d);
}
