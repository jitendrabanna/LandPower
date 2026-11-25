import { hasStaffMode } from './staffAccess.ts';
import { BRAND } from '../config/brand.ts';
import { validRequestId } from './attempts.ts';
import { plotNumber } from './catalog.ts';
import { confirmedDocumentBooking, confirmedBookingEvidence } from './documents.ts';
import { integer, purchaseSchedule } from './paymentPlans.ts';
import { readAcceptedSchedule } from '../persistence/financeStorage.ts';
import type { DemoState, Purchase } from './types.ts';
import type { CollectionOutcome, CollectionResult, CollectionsState, CollectionView, InstalmentIntent, InstalmentReceipt, InstalmentRequest, PaymentPreview } from './collectionTypes.ts';

export const newCollections=():CollectionsState=>({version:1,nextPayment:'success',revisions:{},attempts:[],payments:[],allocations:[],receipts:[],events:[],recovery:[]});
export const collections=(s:DemoState)=>s.collections??newCollections();
const canonical=(v:unknown):unknown=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,canonical(x)])):v;
export const collectionKey=(v:unknown):string=>JSON.stringify(canonical(v));
export class CollectionError extends Error {code:Exclude<CollectionResult<never>,{ok:true}>['code'];constructor(code:CollectionError['code'],message:string){super(message);this.code=code;}}
function check(value:unknown,message:string,code:CollectionError['code']='data'):asserts value {if(!value)throw new CollectionError(code,message);}
const failure=(e:unknown):CollectionResult<never>=>({ok:false,code:e instanceof CollectionError?e.code:'data',message:e instanceof Error?e.message:'Payment records need review.'});
const time=(value:string)=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const exactKeys=(v:object,keys:string[])=>Object.keys(v).every(k=>keys.includes(k));
export const scheduleIdentity=(p:Purchase)=>p.schedule?`schedule:${p.id}:${p.schedule.paymentId}`:'';
const acceptedKey=(p:Purchase)=>collectionKey({bookingId:p.id,customerId:p.profileId,paymentId:p.paymentId,receiptId:p.receiptId,price:p.price,schedule:p.schedule??null});
export function collectionAccess(s:DemoState,id:string,write=false):Purchase {
  const p=s.purchases.find(p=>p.id===id);check(p,'This purchase is unavailable.','permission');
  check((s.workspace.context.mode==='customer'&&p.profileId===s.profileId)||(!write&&hasStaffMode(s,'finance')),'This purchase is not available to the active profile.','permission');return p;
}
function validIntent(i:InstalmentIntent){check(i&&exactKeys(i,['requestId','operation','generation','customerId','bookingId','scheduleId','rowId','amount','currency','acceptedKey','collectionRevision'])&&validRequestId(i.requestId)&&i.operation==='pay-instalment'&&i.currency==='INR'&&integer(i.amount)&&i.amount>0&&integer(i.collectionRevision)&&[i.generation,i.customerId,i.bookingId,i.scheduleId,i.rowId,i.acceptedKey].every(x=>typeof x==='string'&&x.length>0&&x.length<=100000),'Invalid reviewed payment request.','validation');}
function relationships(p:Purchase,i:InstalmentIntent){check(i.customerId===p.profileId&&i.scheduleId===scheduleIdentity(p)&&p.schedule?.selection.kind==='selected'&&p.schedule.selection.plan.rows.some(r=>r.id===i.rowId),'Payment target does not belong to this purchase and accepted schedule.','permission');}
export function publicOutcome(a:ReturnType<typeof collections>['attempts'][number]):CollectionOutcome {return {requestId:a.intent.requestId,status:a.status,at:a.at,amount:a.intent.amount,rowId:a.intent.rowId,...(a.reason?{reason:a.reason}:{}),...(a.paymentId?{paymentId:a.paymentId}:{}),...(a.receiptId?{receiptId:a.receiptId}:{})};}
/** Validate the original terminal evidence without consulting today's next row or revision. */
function terminalEvidence(s:DemoState,p:Purchase,a:CollectionsState['attempts'][number]){
  const d=collections(s),i=a.intent;check(time(a.at)&&['Succeeded','Failed'].includes(a.status),'Invalid terminal result.');
  const payments=d.payments.filter(x=>x.requestId===i.requestId);
  if(a.status==='Failed'){check(!!a.reason&&!payments.length&&!a.paymentId&&!a.receiptId&&!a.allocationId,'Failed outcome conflicts with monetary records.');return;}
  const payment=payments[0],al=d.allocations.filter(x=>x.paymentId===a.paymentId),rs=d.receipts.filter(x=>x.paymentId===a.paymentId),ev=d.events.filter(x=>x.paymentId===a.paymentId);
  check(payments.length===1&&payment.id===a.paymentId&&payment.customerId===i.customerId&&payment.bookingId===p.id&&payment.scheduleId===i.scheduleId&&payment.rowId===i.rowId&&payment.amount===i.amount&&payment.currency==='INR'&&payment.type==='instalment'&&payment.at===a.at,'The original successful transaction needs review.');
  check(al.length===1&&al[0].id===a.allocationId&&al[0].bookingId===p.id&&al[0].scheduleId===i.scheduleId&&al[0].rowId===i.rowId&&al[0].amount===i.amount,'The original allocation needs review.');
  check(rs.length===1&&rs[0].id===a.receiptId&&rs[0].bookingId===p.id&&rs[0].scheduleId===i.scheduleId&&rs[0].rowId===i.rowId&&rs[0].requestId===i.requestId&&rs[0].amount===i.amount&&rs[0].currency==='INR'&&rs[0].at===a.at&&rs[0].type==='instalment'&&rs[0].format===1,'The original receipt needs review.');
  check(ev.length===1&&ev[0].bookingId===p.id&&ev[0].at===a.at&&ev[0].kind==='instalment-received','The original payment event needs review.');
}

/** One projection for eligibility, customer balances and Finance. No accepted terms are rewritten. */
export function collectionProjection(s:DemoState,bookingId:string,at=new Date().toISOString(),activityDates:'required'|'coverage'='required'):CollectionView {
  const p=s.purchases.find(p=>p.id===bookingId);check(p,'Unknown confirmed purchase.');
  const base:CollectionView={bookingId:p.id,customerName:p.customer?.name||'Not captured in original booking',ventureId:p.ventureId,ventureName:p.venture?.name||p.ventureId,location:p.venture?.location||'Not captured in original booking',plotNumber:plotNumber(p.plot)||p.plot.id,confirmedAt:p.createdAt,bookingPaymentId:p.paymentId,bookingReceiptId:p.receiptId,financial:null,overdue:null,dueToday:null,issue:'',settled:false,payments:[],attempts:[]};
  try {
    if(activityDates==='coverage')confirmedBookingEvidence(s,p.id,false);else confirmedDocumentBooking(s,p.id);if(p.schedule)readAcceptedSchedule(p.schedule,p);
    const d=collections(s),sid=scheduleIdentity(p);
    for(const list of [d.payments,d.allocations,d.receipts,d.events]){
      check(new Set(list.map(x=>x.id)).size===list.length,'Duplicate collection identities need review.');
      check(list.every(x=>s.purchases.some(p=>p.id===x.bookingId)),'Orphan collection records need review.');
    }
    check(new Set(d.attempts.map(a=>a.intent.requestId)).size===d.attempts.length,'Duplicate terminal attempt identities need review.');
    check(d.attempts.every(a=>s.purchases.some(p=>p.id===a.intent.bookingId)),'Orphan attempt needs review.');
    const payments=d.payments.filter(x=>x.bookingId===p.id),allocations=d.allocations.filter(x=>x.bookingId===p.id),receipts=d.receipts.filter(x=>x.bookingId===p.id),attempts=d.attempts.filter(x=>x.intent.bookingId===p.id),events=d.events.filter(x=>x.bookingId===p.id);
    for(const a of attempts){validIntent(a.intent);relationships(p,a.intent);check(a.intent.generation===s.generation&&a.intent.acceptedKey===acceptedKey(p)&&(activityDates==='coverage'||time(a.at))&&['Succeeded','Failed'].includes(a.status),'Invalid terminal payment outcome.');
      if(a.status==='Failed')check(!!a.reason&&!a.paymentId&&!a.receiptId&&!a.allocationId&&!payments.some(x=>x.requestId===a.intent.requestId),'Failed attempt has contradictory collection records.');
      else check(payments.filter(x=>x.requestId===a.intent.requestId&&x.id===a.paymentId).length===1,'Succeeded attempt is missing its transaction.');
    }
    for(const payment of payments){
      const a=attempts.find(a=>a.intent.requestId===payment.requestId),al=allocations.filter(x=>x.paymentId===payment.id),rs=receipts.filter(x=>x.paymentId===payment.id),es=events.filter(x=>x.paymentId===payment.id),row=p.schedule?.selection.kind==='selected'?p.schedule.selection.plan.rows.find(r=>r.id===payment.rowId):undefined;
      check(a?.status==='Succeeded'&&row&&payment.type==='instalment'&&payment.id!==p.paymentId&&payment.customerId===p.profileId&&payment.scheduleId===sid&&integer(payment.amount)&&payment.amount>0&&payment.currency==='INR'&&payment.at===a.at&&(activityDates==='coverage'||time(payment.at))&&payment.amount===a.intent.amount&&payment.rowId===a.intent.rowId&&payment.id===a.paymentId,'Instalment transaction and outcome disagree.');
      check(al.length===1&&al[0].id===a.allocationId&&al[0].scheduleId===sid&&al[0].rowId===row.id&&al[0].amount===payment.amount,'Missing or mismatched instalment allocation.');
      check(rs.length===1&&rs[0].id===a.receiptId&&rs[0].type==='instalment'&&rs[0].format===1&&rs[0].requestId===payment.requestId&&rs[0].scheduleId===sid&&rs[0].rowId===row.id&&rs[0].amount===payment.amount&&rs[0].currency==='INR'&&rs[0].at===payment.at&&integer(rs[0].balanceAfter)&&rs[0].balanceAfter<=p.price.balance,'Missing or mismatched instalment receipt.');
      const receipt=rs[0],rowIndex=p.schedule!.selection.kind==='selected'?p.schedule!.selection.plan.rows.findIndex(r=>r.id===row.id):-1;
      check(receipt.customerName===base.customerName&&receipt.ventureName===base.ventureName&&receipt.plotNumber===base.plotNumber&&receipt.rowName===row.name&&receipt.dueDate===p.schedule!.dueDates[rowIndex]&&[receipt.brand,receipt.descriptor,receipt.credit,receipt.title,receipt.simulation,receipt.paymentSource,receipt.exclusions,receipt.location].every(x=>typeof x==='string'&&x.length>0),'Receipt content does not match its accepted source.');
      check(es.length===1&&es[0].kind==='instalment-received'&&es[0].at===payment.at,'Missing or contradictory successful-payment event.');
    }
    check(allocations.every(a=>payments.some(x=>x.id===a.paymentId))&&receipts.every(r=>payments.some(x=>x.id===r.paymentId))&&events.every(e=>payments.some(x=>x.id===e.paymentId)),'Orphan allocation, receipt or payment event.');
    const legacy=s.paymentEvidence??{payments:[],allocations:[]};
    check(legacy.payments.every(x=>s.purchases.some(p=>p.id===x.bookingId))&&legacy.allocations.every(x=>legacy.payments.some(y=>y.id===x.paymentId&&y.bookingId===x.bookingId)),'Legacy payment evidence has orphan relationships.');
    for(const x of legacy.payments.filter(x=>x.bookingId===p.id)){
      check(!d.payments.some(y=>y.id===x.id),'A payment was duplicated across evidence sources.');
      const als=legacy.allocations.filter(a=>a.paymentId===x.id);check(als.every(a=>a.bookingId===p.id),'Cross-booking legacy allocation.');
      check(als.reduce((sum,a)=>sum+BigInt(a.amount),0n)===BigInt(x.amount),'Legacy payment is not fully attributed to accepted rows.');
    }
    const evidence={payments:[...legacy.payments,...payments.map(x=>({id:x.id,bookingId:x.bookingId,customerId:x.customerId,amount:x.amount,status:'success' as const,recordedAt:x.at}))],allocations:[...legacy.allocations,...allocations.map(x=>({id:x.id,paymentId:x.paymentId,bookingId:x.bookingId,rowId:x.rowId,amount:x.amount}))]};
    const financial=purchaseSchedule(p,evidence,at,activityDates);
    if(p.schedule?.selection.kind==='selected')check(BigInt(financial.outstanding)===financial.rows.reduce((n,r)=>n+BigInt(r.outstanding),0n),'Purchase balance and allocated row balances disagree.');
    const expectedRevision=payments.length;check((d.revisions[p.id]??0)===expectedRevision,'Collection revision and transactions disagree.');
    const known=financial.currentlyDue!==null;
    return {...base,financial,overdue:known?financial.rows.filter(r=>r.timing==='Overdue').reduce((n,r)=>n+r.outstanding,0):null,dueToday:known?financial.rows.filter(r=>r.timing==='Due today').reduce((n,r)=>n+r.outstanding,0):null,settled:financial.outstanding===0,payments:[...payments.map(x=>({id:x.id,amount:x.amount,at:x.at,rowName:receipts.find(r=>r.paymentId===x.id)!.rowName,receiptId:receipts.find(r=>r.paymentId===x.id)!.id,source:'instalment' as const})),...legacy.payments.filter(x=>x.bookingId===p.id).map(x=>({id:x.id,amount:x.amount,at:x.recordedAt,rowName:'Earlier recorded collection',receiptId:null,source:'legacy' as const}))],attempts:attempts.map(publicOutcome)};
  }catch(e){return {...base,issue:'Amount unavailable — payment records need review. '+(e instanceof Error?e.message:'Invalid financial evidence.')};}
}
export function paymentPreview(s:DemoState,id:string,at=new Date().toISOString()):PaymentPreview {
  const p=collectionAccess(s,id,true),v=collectionProjection(s,id,at);check(!v.issue,v.issue);const row=v.financial?.nextDue;
  check(row&&v.financial&&row.outstanding>0&&row.outstanding<=v.financial.outstanding,'No eligible next instalment is available.','validation');
  return {intent:{operation:'pay-instalment',generation:s.generation,customerId:p.profileId,bookingId:p.id,scheduleId:scheduleIdentity(p),rowId:row.id,amount:row.outstanding,currency:'INR',acceptedKey:acceptedKey(p),collectionRevision:collections(s).revisions[p.id]??0},customerName:v.customerName,ventureName:v.ventureName,plotNumber:v.plotNumber,rowName:row.name,dueDate:row.dueDate,timing:row.timing==='Upcoming'?'Not yet due':row.timing??''};
}
function authorise(s:DemoState,r:InstalmentRequest){check(r&&exactKeys(r,['intent','contextEpoch']),'Invalid payment invocation.','validation');validIntent(r.intent);check(r.contextEpoch===s.workspace.context.epoch&&r.intent.generation===s.generation,'Profile or reset context changed. Reopen this purchase.','cancelled');const p=collectionAccess(s,r.intent.bookingId,true);check(r.intent.customerId===s.profileId,'Only the owning customer can pay.','permission');relationships(p,r.intent);return p;}
export function lookupOutcome(s:DemoState,i:InstalmentIntent):CollectionOutcome|null {
  validIntent(i);check(i.generation===s.generation,'This attempt belongs to a cleared demo.','cancelled');const p=collectionAccess(s,i.bookingId,true);check(i.customerId===s.profileId,'This attempt is not owned by the active customer.','permission');relationships(p,i);
  const matches=collections(s).attempts.filter(a=>a.intent.requestId===i.requestId);check(matches.length<=1,'Duplicate terminal results need review.');const found=matches[0];if(!found)return null;check(collectionKey(found.intent)===collectionKey(i),'Request identity was reused with different payment details.','stale');terminalEvidence(s,p,found);return publicOutcome(found);
}
function currentRequest(s:DemoState,i:InstalmentIntent,at:string){const preview=paymentPreview(s,i.bookingId,at);check(collectionKey({...preview.intent,requestId:i.requestId})===collectionKey(i),'The payable instalment or amount changed. Review current terms and confirm a new request.','stale');return preview;}
export function rememberPayment(s:DemoState,r:InstalmentRequest,at=new Date().toISOString()):DemoState {
  authorise(s,r);if(lookupOutcome(s,r.intent))return s;const d=collections(s),same=d.recovery.find(x=>x.requestId===r.intent.requestId);if(same){check(collectionKey(same)===collectionKey(r.intent),'Recovery identity conflicts.','stale');return s;}
  check(!d.recovery.some(x=>x.bookingId===r.intent.bookingId),'Check the existing attempt before starting another payment.','stale');currentRequest(s,r.intent,at);
  const next=structuredClone(s);next.collections=structuredClone(d);next.collections.recovery.push(structuredClone(r.intent));next.revision++;return next;
}
export function clearRecovery(s:DemoState,r:InstalmentRequest):DemoState {authorise(s,r);const d=collections(s),found=d.recovery.find(i=>i.requestId===r.intent.requestId);if(!found)return s;check(collectionKey(found)===collectionKey(r.intent),'Recovery details conflict.','stale');const next=structuredClone(s);next.collections={...structuredClone(d),recovery:d.recovery.filter(i=>i.requestId!==r.intent.requestId)};next.revision++;return next;}
export function applyInstalment(s:DemoState,r:InstalmentRequest,at=new Date().toISOString()):{state:DemoState;result:CollectionResult<CollectionOutcome>} {
  try {
    const p=authorise(s,r),i=r.intent,prior=lookupOutcome(s,i);if(prior)return {state:s,result:{ok:true,value:prior,replayed:true}};
    check(collections(s).recovery.some(x=>collectionKey(x)===collectionKey(i)),'The reviewed attempt is not available. Check recovery before paying.','stale');
    const preview=currentRequest(s,i,at);check(time(at),'Invalid payment timestamp.','validation');const before=collectionProjection(s,p.id,at).financial!;
    const next=structuredClone(s),d=next.collections=structuredClone(collections(s));next.revision++;const failed=d.nextPayment==='failure';d.nextPayment='success';
    if(failed){const a={intent:structuredClone(i),status:'Failed' as const,at,reason:'Simulated payment declined. No amount was collected.'};d.attempts.push(a);return {state:next,result:{ok:true,value:publicOutcome(a)}};}
    const number=String(d.payments.length+1).padStart(4,'0'),paymentId='PAY-INST-'+number,allocationId='ALLOC-INST-'+number,receiptId='RCT-INST-'+number;
    d.payments.push({id:paymentId,requestId:i.requestId,type:'instalment',customerId:i.customerId,bookingId:p.id,scheduleId:i.scheduleId,rowId:i.rowId,amount:i.amount,currency:'INR',at});
    d.allocations.push({id:allocationId,paymentId,bookingId:p.id,scheduleId:i.scheduleId,rowId:i.rowId,amount:i.amount});
    d.receipts.push({id:receiptId,paymentId,requestId:i.requestId,bookingId:p.id,scheduleId:i.scheduleId,rowId:i.rowId,format:1,type:'instalment',brand:BRAND.name,descriptor:BRAND.descriptor,credit:BRAND.credit,title:'Demo Instalment Receipt',simulation:'Simulated payment — no real payment occurred.',paymentSource:'Simulated customer payment',exclusions:BRAND.exclusions,customerName:preview.customerName,ventureName:preview.ventureName,location:p.venture.location||'Not captured in original booking',plotNumber:preview.plotNumber,rowName:preview.rowName,dueDate:preview.dueDate,amount:i.amount,currency:'INR',at,balanceAfter:before.outstanding-i.amount});
    const a={intent:structuredClone(i),status:'Succeeded' as const,at,paymentId,allocationId,receiptId};d.attempts.push(a);d.events.push({id:'EVENT-'+paymentId,bookingId:p.id,paymentId,at,kind:'instalment-received'});d.revisions[p.id]=(d.revisions[p.id]??0)+1;
    const verified=collectionProjection(next,p.id,at);check(!verified.issue,verified.issue);return {state:next,result:{ok:true,value:publicOutcome(a)}};
  }catch(e){return {state:s,result:failure(e)};}
}
export function receiptProjection(s:DemoState,bookingId:string,receiptId:string):InstalmentReceipt {
  collectionAccess(s,bookingId);const v=collectionProjection(s,bookingId);check(!v.issue,v.issue);const r=collections(s).receipts.find(x=>x.id===receiptId);check(r&&r.bookingId===bookingId,'Receipt does not belong to this purchase.','permission');
  const {id,paymentId,requestId,scheduleId,rowId,format,type,brand,descriptor,credit,title,simulation,paymentSource,exclusions,customerName,ventureName,location,plotNumber:pn,rowName,dueDate,amount,currency,at,balanceAfter}=r;
  return {id,paymentId,requestId,bookingId,scheduleId,rowId,format,type,brand,descriptor,credit,title,simulation,paymentSource,exclusions,customerName,ventureName,location,plotNumber:pn,rowName,dueDate,amount,currency,at,balanceAfter};
}
export const collectionError=failure;
