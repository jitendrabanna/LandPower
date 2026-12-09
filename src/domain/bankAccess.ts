import type { DemoState, Purchase } from './types.ts';
import type { BankPayloadVersion, BankReferral, BankSample, BankSampleSelection, ReferralOrigin, ReferralSourceSnapshot } from './bankTypes.ts';
import { bankActor, bankFields, bankFingerprint, bankMoney, bankState, requireBank } from './bankShared.ts';
import { confirmedDocumentBooking } from './documents.ts';
import { readAcceptedSchedule } from '../persistence/financeStorage.ts';
import { DOCUMENT_SAMPLES } from '../data/documentSamples.ts';
import { plotNumber } from './catalog.ts';
import { collectionProjection } from './collections.ts';

// Source relationship checks are independent of UI selection and lifecycle.
export function sourceOwner(s:DemoState,o:ReferralOrigin){
  bankFields(o,['kind','id']);requireBank(typeof o.id==='string'&&['enquiry','booking'].includes(o.kind),'Choose an existing enquiry or confirmed booking.');
  if(o.kind==='booking'){const p=confirmedDocumentBooking(s,o.id);return {customerId:p.profileId,ventureId:p.ventureId,plotId:p.plot.id,bookingId:p.id};}
  const e=s.sales.enquiries.find(e=>e.id===o.id);requireBank(e,'The source enquiry is unavailable.','permission');
  if(e.linkedPurchaseId){const p=confirmedDocumentBooking(s,e.linkedPurchaseId);requireBank(p.profileId===e.customerId&&p.ventureId===e.ventureId&&(!e.plotId||p.plot.id===e.plotId)&&p.enquiryId===e.id,'The enquiry/booking relationship needs review.','data');}
  requireBank(e.progress!=='Converted'||!!e.linkedPurchaseId,'Converted enquiry has no verified booking.','data');
  return {customerId:e.customerId,ventureId:e.ventureId,plotId:e.plotId,bookingId:e.linkedPurchaseId};
}
export function sourceAccess(s:DemoState,o:ReferralOrigin){const owner=sourceOwner(s,o),mode=s.workspace.context.mode;requireBank(!!bankActor(s)&&(mode!=='sales'||o.kind==='enquiry')&&(mode!=='customer'||owner.customerId===s.profileId),'This source is not available to the active profile.','permission');return owner;}
export function initialSourceOpen(s:DemoState,o:ReferralOrigin){if(o.kind==='enquiry')requireBank(s.sales.enquiries.find(e=>e.id===o.id)?.progress!=='Closed','Reopen this enquiry before preparing or sending an initial referral.','transition');}
export function linkedPurchase(s:DemoState,r:BankReferral):Purchase|null {
  const source=sourceOwner(s,r.origin),id=r.bookingLink?.bookingId??source.bookingId;if(!id)return null;
  const p=confirmedDocumentBooking(s,id);requireBank(p.profileId===r.customerId&&p.ventureId===r.ventureId&&(!r.plotId||p.plot.id===r.plotId),'Referral purchase relationship needs review.','data');
  if(r.origin.kind==='enquiry')requireBank((!source.bookingId||source.bookingId===p.id)&&(!p.enquiryId||p.enquiryId===r.origin.id),'The referral and D04 purchase links conflict.','conflict');return p;
}
export function referralAccess(s:DemoState,id:string):BankReferral {
  const matches=bankState(s).referrals.filter(r=>r.id===id);requireBank(matches.length===1,'This referral is unavailable.','permission');const r=matches[0],owner=sourceAccess(s,r.origin);
  requireBank(r.customerId===owner.customerId&&r.ventureId===owner.ventureId&&r.plotId===owner.plotId,'Referral origin ownership needs review.','data');linkedPurchase(s,r);return r;
}
export function sourceSnapshot(s:DemoState,o:ReferralOrigin,bookingId?:string|null,quotationId?:string|null):ReferralSourceSnapshot {
  const owner=sourceOwner(s,o),e=o.kind==='enquiry'?s.sales.enquiries.find(e=>e.id===o.id)!:null,id=bookingId??owner.bookingId;
  if(id){const p=confirmedDocumentBooking(s,id);requireBank(p.profileId===owner.customerId&&p.ventureId===owner.ventureId&&(!owner.plotId||p.plot.id===owner.plotId),'Source purchase does not match.','permission');
    requireBank(Object.values(p.price).every(x=>Number.isSafeInteger(x)&&x>=0)&&bankMoney(p.price.total)&&bankMoney(p.price.booking)&&p.price.booking<=p.price.total&&p.price.balance===p.price.total-p.price.booking,'Essential accepted amounts need review.','data');if(p.schedule)readAcceptedSchedule(p.schedule,p);
    return {origin:structuredClone(o),customerId:p.profileId,customer:{name:p.customer.name,email:p.customer.email,mobile:p.customer.mobile},ventureId:p.ventureId,ventureName:p.venture.name,location:p.venture.location,plotId:p.plot.id,plotNumber:plotNumber(p.plot),area:p.plot.area,dimensions:p.plot.dimensions,bookingId:p.id,confirmedAt:p.createdAt,assistanceId:p.loanRequest?.id??null,quotationId:null,commercial:{kind:'accepted',saleAmount:p.price.total,bookingAmount:p.price.booking,balanceAtBooking:p.price.balance,label:'Accepted sale amount · Balance at booking'}};
  }
  requireBank(e,'Source information is unavailable.','data');
  requireBank(e.customerId&&e.ventureId,'A linked customer and specific venture are required for bank coordination.','data');let q=quotationId?s.sales.quotations.find(q=>q.id===quotationId):undefined;
  if(quotationId)requireBank(q&&q.enquiryId===e.id&&q.customerId===e.customerId&&q.publishedTo===e.customerId&&!!q.publishedAt&&q.status!=='Draft','Only a previously shared quotation for this enquiry may be included.','permission');
  else q=s.sales.quotations.find(q=>q.enquiryId===e.id&&q.customerId===e.customerId&&q.publishedTo===e.customerId&&!!q.publishedAt&&q.status==='Shared');
  // A venture-level enquiry keeps its missing plot; a quotation cannot silently choose it.
  if(q&&e.plotId&&q.plotId!==e.plotId){requireBank(!quotationId,'The referenced quotation has a different plot.','permission');q=undefined;}
  const p=e.plotId?s.catalog.plots.find(p=>p.id===e.plotId&&p.ventureId===e.ventureId):undefined;
  return {origin:structuredClone(o),customerId:e.customerId,customer:{name:e.contact.name,email:e.contact.email,mobile:e.contact.mobile},ventureId:e.ventureId,ventureName:e.context.venture,location:e.context.location,plotId:e.plotId,plotNumber:e.context.plot,area:p?.area??null,dimensions:p?.dimensions??null,bookingId:null,confirmedAt:null,assistanceId:null,quotationId:q?.id??null,commercial:{kind:q?'indicative':'unavailable',saleAmount:q?.snapshot.price.total??null,bookingAmount:null,balanceAtBooking:null,label:q?'Indicative quotation amount · no price lock':'Not available · no accepted sale amount'}};
}
const originKey=(o:ReferralOrigin)=>o.kind+':'+o.id;
/** Known D04 and explicit D08 links form source aliases, never customer-name matches. */
export function sourceAliases(s:DemoState,o:ReferralOrigin,extra?:{origin:ReferralOrigin;bookingId:string}):Set<string>{
  const edges:[string,string][]=[];for(const e of s.sales.enquiries)if(e.linkedPurchaseId)edges.push(['enquiry:'+e.id,'booking:'+e.linkedPurchaseId]);
  for(const r of bankState(s).referrals)if(r.bookingLink)edges.push([originKey(r.origin),'booking:'+r.bookingLink.bookingId]);if(extra)edges.push([originKey(extra.origin),'booking:'+extra.bookingId]);
  const keys=new Set([originKey(o)]);let changed=true;while(changed){changed=false;for(const [a,b]of edges)if(keys.has(a)||keys.has(b)){if(!keys.has(a)||!keys.has(b))changed=true;keys.add(a);keys.add(b);}}return keys;
}
export function relatedReferrals(s:DemoState,o:ReferralOrigin,bankId:string,exclude?:string,extra?:{origin:ReferralOrigin;bookingId:string}){const keys=sourceAliases(s,o,extra);return bankState(s).referrals.filter(r=>r.id!==exclude&&r.bankId===bankId&&keys.has(originKey(r.origin)));}
export function noReferralConflict(s:DemoState,r:BankReferral,bankId=r.bankId,extra?:{origin:ReferralOrigin;bookingId:string}){const related=relatedReferrals(s,r.origin,bankId,r.id,extra);requireBank(!related.length,'Related referral conflict: '+[r.reference,...related.map(r=>r.reference)].join(', ')+'. Choose a non-conflicting demo bank for an unsubmitted Draft; existing submitted cases remain independent.','conflict');}
export function sampleDescriptor(s:DemoState,source:ReferralSourceSnapshot,selection:BankSampleSelection):BankSample {
  bankFields(selection,['kind','assetId','submissionId']);requireBank(['generic','submission'].includes(selection.kind),'Unsupported sample source.');
  if(selection.kind==='generic'){requireBank(!source.bookingId&&!selection.submissionId&&typeof selection.assetId==='string','A booking context requires an exact owned submission version.');const asset=DOCUMENT_SAMPLES.find(a=>a.id===selection.assetId);requireBank(asset,'Unknown fictional sample.');return {kind:'generic',assetId:asset.id,assetVersion:1,category:asset.category,name:asset.label};}
  requireBank(!!source.bookingId&&!selection.assetId&&typeof selection.submissionId==='string','Select an owned submission version.');const p=confirmedDocumentBooking(s,source.bookingId);requireBank(p.profileId===source.customerId,'Sample owner does not match.','permission');const sub=s.documents.submissions.find(v=>v.id===selection.submissionId),c=sub?s.documents.cases.find(c=>c.id===sub.caseId):undefined,item=c?.checklist?.requirements.find(i=>i.id===sub?.itemId),asset=DOCUMENT_SAMPLES.find(a=>a.id===sub?.sampleAssetId);
  requireBank(sub&&c&&item&&asset&&c.bookingId===p.id&&c.customerId===p.profileId&&sub.actorId===p.profileId&&item.category===asset.category,'Sample does not belong to this exact purchase/case/item.','permission');
  return {kind:'submission',assetId:asset.id,assetVersion:1,category:asset.category,name:asset.label,caseId:c.id,itemId:item.id,submissionId:sub.id,submissionSequence:sub.sequence};
}
export function validatePacketSamples(s:DemoState,v:BankPayloadVersion){const a=v.content.samples;requireBank(Array.isArray(a)&&a.length<=5,'Select at most five fictional samples.');const ids=new Set<string>();for(const sample of a){const key=sample.kind==='generic'?sample.assetId:sample.submissionId;requireBank(key&&!ids.has(key),'Duplicate or missing sample reference.');ids.add(key);const reused=sample.kind==='generic'&&v.kind==='response'&&bankState(s).versions.some(prior=>prior.referralId===v.referralId&&prior.id!==v.id&&(bankState(s).referrals.some(r=>r.submittedVersionId===prior.id)||bankState(s).queries.some(q=>q.submittedResponseId===prior.id))&&prior.content.samples.some(a=>bankFingerprint(a)===bankFingerprint(sample)));const expected=sampleDescriptor(s,reused?{...v.content.source,bookingId:null}:v.content.source,sample.kind==='generic'?{kind:'generic',assetId:sample.assetId}:{kind:'submission',submissionId:sample.submissionId});requireBank(bankFingerprint(expected)===bankFingerprint(sample),'Saved sample descriptor or version needs review.','data');}}
export function sourceBalance(s:DemoState,r:BankReferral):number|null {const p=linkedPurchase(s,r);if(!p)return null;const v=collectionProjection(s,p.id);return v.issue?null:v.financial?.outstanding??null;}
export function packetRelationships(s:DemoState,r:BankReferral,v:BankPayloadVersion){
  const source=v.content.source;requireBank(v.referralId===r.id&&source.customerId===r.customerId&&source.ventureId===r.ventureId&&(!r.plotId||source.plotId===r.plotId)&&bankFingerprint(source.origin)===bankFingerprint(r.origin)&&v.fingerprint===bankFingerprint(v.content),'Saved packet ownership or parent context needs review.','data');
  if(r.origin.kind==='booking')requireBank(source.bookingId===r.origin.id,'Saved packet is missing its original confirmed purchase context.','data');
  if(source.bookingId){const p=confirmedDocumentBooking(s,source.bookingId);requireBank(p.profileId===r.customerId&&p.ventureId===r.ventureId&&p.plot.id===source.plotId,'Saved packet purchase context does not match.','permission');const current=linkedPurchase(s,r);requireBank(current?.id===p.id,'Saved packet references an unlinked purchase.','permission');}
  if(v.queryId)requireBank(bankState(s).queries.some(q=>q.id===v.queryId&&q.referralId===r.id&&v.content.responseTo?.queryId===q.id),'Saved response belongs to a different query.','permission');
  validatePacketSamples(s,v);
}
