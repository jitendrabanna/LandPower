import type { ProfileId, VentureId } from './types.ts';

export interface PlanRow {id:string;name:string;basisPoints:number|null;days:number|null}
export interface PlanFields {name:string;description:string;ventureIds:VentureId[];rows:PlanRow[]}
export interface PlanVersion extends PlanFields {id:string;familyId:string;number:number;revision:number;status:'Draft'|'Active'|'Retired';createdAt:string;updatedAt:string}
export interface PlanFamily {id:string;revision:number}
export interface PlanDefault {ventureId:VentureId;familyId:string|null;revision:number}
export interface FinanceState {version:1;staff:import('./staffAccess.ts').StaffIdentity;families:PlanFamily[];versions:PlanVersion[];defaults:PlanDefault[];nextAction:'success'|'failure';operations:{requestId:string;fingerprint:string;value:FinanceOutcome}[]}
export interface FinanceOutcome {familyId:string;versionId?:string;unchanged?:boolean}
export interface FinanceRequest {requestId:string;generation:string;actorId:string;contextEpoch:number;action:'save'|'revision'|'activate'|'retire'|'defaults';familyId:string;versionId?:string;expectedFamilyRevision:number|null;expectedVersionRevision?:number;expectedDefaults:Partial<Record<VentureId,number>>;changes?:Partial<PlanFields>;defaults?:Partial<Record<VentureId,string|null>>}
export type FinanceResult<T> = {ok:true;value:T;replayed?:boolean}|{ok:false;code:'validation'|'permission'|'stale'|'transition'|'defaults'|'simulated'|'storage'|'cancelled';message:string};
export interface AmountRow {id:string;name:string;basisPoints:number;days:number;amount:number}
export interface ScheduleContext {total:number;booking:number;balance:number}
export interface PublicPlan {familyId:string;versionId:string;number:number;name:string;description:string;rows:AmountRow[]}
export type PlanSelection = ScheduleContext & ({kind:'selected';plan:PublicPlan}|{kind:'none'|'zero'|'unselected'});
export interface BookingPlan {selection:PlanSelection;businessDate:string;timezone:'Asia/Kolkata';dueDates:string[]}
export interface AcceptedSchedule extends BookingPlan {bookingId:string;customerId:ProfileId;ventureId:VentureId;plotId:string;paymentId:string;confirmedAt:string;rounding:'largest-remainder-paise-v1'}
/** Optional read-only evidence. D05 never creates or allocates an instalment payment. */
export interface PaymentEvidence {payments:{id:string;bookingId:string;customerId:ProfileId;amount:number;status:'success';recordedAt:string}[];allocations:{id:string;paymentId:string;bookingId:string;rowId:string;amount:number}[]}
export interface ScheduleRowView extends AmountRow {dueDate:string;paid:number;outstanding:number;paymentStatus:'Unpaid'|'Partly paid'|'Paid'|'No amount due';timing:'Upcoming'|'Due today'|'Overdue'|null}
export interface PurchaseScheduleView {bookingId:string;accepted:AcceptedSchedule|null;rows:ScheduleRowView[];total:number;bookingPaid:number;amountPaid:number;outstanding:number;currentlyDue:number|null;nextDue:ScheduleRowView|null;label:string}
