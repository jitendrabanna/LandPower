import type { BankAuthorisation, BankPayloadVersion, BankReferral, BankUpdateScenario, MockBankEvent, MockBankEventData } from '../domain/bankTypes.ts';
import { bankFingerprint, requireBank } from '../domain/bankShared.ts';

export interface MockBankSubmission {requestId:string;referralId:string;bankId:string;packetVersionId:string;authorisationId:string;fingerprint:string;packet:BankPayloadVersion['content'];queryId:string|null}
/** Only the authorised public snapshot enters this adapter; no internal state object. */
export function mockBankSubmission(requestId:string,v:BankPayloadVersion,g:BankAuthorisation):MockBankSubmission {
  requireBank(g.versionId===v.id&&g.referralId===v.referralId&&g.fingerprint===v.fingerprint&&v.fingerprint===bankFingerprint(v.content)&&g.bankId===v.content.bank.id&&!g.withdrawnAt&&!g.supersededAt,'Mock outbound package does not match its exact customer grant.','conflict');
  return {requestId,referralId:v.referralId,bankId:v.content.bank.id,packetVersionId:v.id,authorisationId:g.id,fingerprint:v.fingerprint,packet:structuredClone(v.content),queryId:v.queryId};
}

/** Internal fictional adapter envelopes. No network call or real bank API contract. */
export function mockBankEvent(r:BankReferral,id:string,at:string,data:MockBankEventData):MockBankEvent {
  return {eventId:'bank-event:'+id,referralId:r.id,bankId:r.bankId,simulatedBankReference:r.bankReference??`DEMO-${r.bankId==='hdfc-demo'?'HDFC':'IDBI'}-${r.reference}`,submittedPacketVersionId:r.submittedVersionId??r.currentVersionId,sourceSequence:r.sequence+1,occurredAt:at,source:'Mock bank adapter',data};
}
export function mockBankUpdate(r:BankReferral,id:string,at:string,c:BankUpdateScenario):MockBankEvent|null {
  requireBank(c.referralId===null||c.referralId===r.id,'The selected mock update belongs to another referral.','conflict');
  if(c.kind==='No change'||c.kind==='Unavailable')return null;
  const data:MockBankEventData=c.kind==='Under review'?{type:'review-started'}:c.kind==='More information required'?{type:'query-raised',queryId:'bank-query:'+id,question:c.question,category:c.category}:c.kind==='Sanctioned'?{type:'sanctioned',amount:c.amount!}:c.kind==='Declined'?{type:'declined',reason:c.reason}:{type:'disbursement-reported',amount:c.amount!};
  return mockBankEvent(r,id,at,data);
}
