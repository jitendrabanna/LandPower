import type {RequestSummary,DocumentType} from './requestWorkspace.ts';
export const FOLLOWUP_CHANNELS=['Phone call','Site visit','In person','Email'] as const;
export const FOLLOWUP_OUTCOMES=['Contacted','No answer','Callback requested','Documents requested'] as const;
export const CLOSURE_OUTCOMES={notProceeding:'Customer not proceeding',unreachable:'Unable to contact',unavailable:'Plot unavailable',duplicate:'Duplicate enquiry',outside:'Handled outside the website'} as const;
export type ClosureOutcome=keyof typeof CLOSURE_OUTCOMES;
export type SalesWorkspaceAction='follow-up'|'prepare-bank'|'close'|'reopen'|'confirm-booking'|'verify';
export interface SalesResolution {outcome:ClosureOutcome;at:string;actorId:string;canonicalReference:string|null}
export interface SalesFollowup {id:string;channel:typeof FOLLOWUP_CHANNELS[number];outcome:typeof FOLLOWUP_OUTCOMES[number];contactAt:string;recordedAt:string;actor:string;nextAt:string|null;noteId:string|null;supersedes:string|null;mode:'record'|'correct'|'reschedule'}
export interface SalesQueueRow {summary:RequestSummary;name:string;source:string;nextAt:string|null;nextDate:string|null;assignment:'Unassigned Sales'}
export interface SalesQueue {items:SalesQueueRow[];next:number|null;counts:{open:number;closed:number;due:number};ventures:{id:string;name:string}[]}
export interface SalesWorkflowDetail {
 reference:string;revision:string;canChange:boolean;canPrepareBank:boolean;summary:RequestSummary;
 contact:{name:string;email:string;mobile:string};assignment:'Unassigned Sales';plot:{area:number;facing:string;road:number;availability:string}|null;
 documentChoices:{id:string;number:number;type:DocumentType}[];nextAction:string;followup:SalesFollowup|null;scheduledNext:string|null;scheduledDate:string|null;approvedNotes:{id:string;at:string}[];
 visits:{id:string;status:string;scheduledAt:string}[];visitRequest:{date:string|null;time:string|null;pickup:string|null}|null;
 readiness:{canConfirm:false;reasons:string[];identity:'Supplied'|'Not supplied'|'Customer not linked';payment:'Verification process not configured';formalities:'Requirements not configured'};
 closure:SalesResolution|null;closureChoices:ClosureOutcome[];duplicates:{reference:string;plot:string|null}[];
 bank:null|{name:string;status:'Preference recorded'|'Preparation in progress';preparedAt:string|null;preparedBy:string|null;versions:{id:string;number:number;type:DocumentType;current:boolean}[];authorisation:'Not recorded';historicalReferrals:number};
}
export interface SalesActivity {items:{id:string;at:string;actor:string;kind:string;channel?:string;outcome?:string;contactAt?:string;nextAt?:string|null;nextDate?:string|null;supersedes?:string|null}[];next:number|null}
