export const APPROVAL_STATUSES=['Pending Admin Approval','Approved','Returned for Correction','Rejected'] as const;
export type ApprovalStatus=typeof APPROVAL_STATUSES[number];
export type ApprovalAction='submit'|'approve'|'return'|'reject';
export interface BookingIdentity {name:string;mobile:string;email:string}
export interface BookingDraft {identity:BookingIdentity;received:boolean;remarks:string}
export interface BookingRevision extends BookingDraft {
 reference:string;revision:number;submittedAt:string;maker:string;venture:string;plot:string;
 funding:'bank'|'own';preferredBank:string|null;versions:string[];status:ApprovalStatus;
 decision:null|{at:string;checker:string;reason:string};
}
export interface BookingApproval {
 nearby?:{id:string;number:string;status:string;selected:boolean}[];
 availability:string;canSubmit:boolean;canDecide:boolean;plotRevision:number;history:BookingRevision[];
}
export interface BookingRow {
 reference:string;enquiry:string;venture:string;plot:string;customer:string;maker:string;
 submittedAt:string;revision:number;status:ApprovalStatus;
}
export interface ApprovalQueue {
 items:BookingRow[];page:number;pages:number;total:number;counts:Record<ApprovalStatus,number>;
 ventures:{id:string;name:string}[];
}
export interface BookingActivity {reference:string;revision:number;status:ApprovalStatus}
