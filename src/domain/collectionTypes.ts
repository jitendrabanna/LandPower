import type { ProfileId, VentureId } from './types.ts';
import type { PurchaseScheduleView } from './financeTypes.ts';

/** Invocation epoch is deliberately separate from the durable business identity. */
export interface InstalmentIntent {requestId:string;operation:'pay-instalment';generation:string;customerId:ProfileId;bookingId:string;scheduleId:string;rowId:string;amount:number;currency:'INR';acceptedKey:string;collectionRevision:number}
export interface InstalmentRequest {intent:InstalmentIntent;contextEpoch:number}
export interface CollectionPayment {id:string;requestId:string;type:'instalment';customerId:ProfileId;bookingId:string;scheduleId:string;rowId:string;amount:number;currency:'INR';at:string}
export interface CollectionAllocation {id:string;paymentId:string;bookingId:string;scheduleId:string;rowId:string;amount:number}
export interface InstalmentReceipt {id:string;paymentId:string;requestId:string;bookingId:string;scheduleId:string;rowId:string;format:1;type:'instalment';brand:string;descriptor:string;credit:string;title:string;simulation:string;paymentSource:string;exclusions:string;customerName:string;ventureName:string;location:string;plotNumber:string;rowName:string;dueDate:string;amount:number;currency:'INR';at:string;balanceAfter:number}
export interface InstalmentAttempt {intent:InstalmentIntent;status:'Succeeded'|'Failed';at:string;reason?:string;paymentId?:string;allocationId?:string;receiptId?:string}
export interface CollectionEvent {id:string;bookingId:string;paymentId:string;at:string;kind:'instalment-received'}
export interface CollectionsState {version:1;nextPayment:'success'|'failure';revisions:Record<string,number>;attempts:InstalmentAttempt[];payments:CollectionPayment[];allocations:CollectionAllocation[];receipts:InstalmentReceipt[];events:CollectionEvent[];recovery:InstalmentIntent[]}
export interface CollectionOutcome {requestId:string;status:'Succeeded'|'Failed';at:string;amount:number;rowId:string;reason?:string;paymentId?:string;receiptId?:string}
export interface CollectionView {bookingId:string;customerName:string;ventureId:VentureId;ventureName:string;location:string;plotNumber:string;confirmedAt:string;bookingPaymentId:string;bookingReceiptId:string;financial:PurchaseScheduleView|null;overdue:number|null;dueToday:number|null;issue:string;settled:boolean;payments:{id:string;amount:number;at:string;rowName:string;receiptId:string|null;source:'instalment'|'legacy'}[];attempts:CollectionOutcome[]}
export interface PaymentPreview {intent:Omit<InstalmentIntent,'requestId'>;customerName:string;ventureName:string;plotNumber:string;rowName:string;dueDate:string;timing:string}
export type CollectionResult<T>={ok:true;value:T;replayed?:boolean}|{ok:false;code:'permission'|'validation'|'stale'|'data'|'cancelled'|'uncertain';message:string};
