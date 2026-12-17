import type {BookingApproval,BookingActivity} from './bookingApprovals.ts';
import type {SalesDocumentEvent,SalesDocumentVersion} from './salesDocuments.ts';
import type {CallbackSchedule} from './salesTime.ts';
import type {RequestSummary,DocumentType} from './requestWorkspace.ts';
import type {Plot} from './types.ts';

const plotPlaceholders=new Set([
 'na','none','null','undefined','unknown','nil','tbd','pending','unassigned','unspecified','placeholder',
 'notavailable','notapplicable','notassigned','notspecified','notselected','notrecorded','notprovided','notset',
 'noplot','noplotselected','noplotnumber','nospecificplot','selectaplot','plotnotselected','general','generalenquiry',
]);
function specificPlot(value:string|null|undefined){
 const number=value?.trim();
 if(!number)return null;
 const token=number.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 return token&&!plotPlaceholders.has(token)?number:null;
}

// The booking marker comes from the stored request. A plot link by itself is not a number.
export function salesBookingPlotNumber(summary:Pick<RequestSummary,'booking'|'plot'>,linked?:Pick<Plot,'number'|'sitePlan'>){
 if(!summary.booking)return null;
 return specificPlot(summary.plot.number)??specificPlot(linked?.number)??(linked?.sitePlan?specificPlot(String(linked.sitePlan.number)):null);
}

export const FOLLOWUP_CHANNELS=['Phone call','Site visit','In person','Email'] as const;
export const FOLLOWUP_OUTCOMES=['Contacted','No answer','Callback requested','Documents requested'] as const;
export const SALES_RESPONSES = {
 'willing-to-book':{label:'Customer contacted and willing to book the plot',outcome:'Contacted'},
 'interested':{label:'Customer contacted and interested',outcome:'Contacted'},
 'site-visit':{label:'Customer requested a site visit',outcome:'Contacted'},
 'bank-assistance':{label:'Customer requested bank assistance',outcome:'Contacted'},
 'own-funds':{label:'Customer prefers own funds',outcome:'Contacted'},
 'more-information':{label:'Customer requested additional information',outcome:'Contacted'},
 'callback':{label:'Customer requested a callback',outcome:'Callback requested'},
 'more-time':{label:'Customer needs more time to decide',outcome:'Contacted'},
 'another-plot':{label:'Customer interested in another plot',outcome:'Contacted'},
 'submit-documents':{label:'Customer agreed to submit documents',outcome:'Contacted'},
 'ready-to-book':{label:'Customer ready to proceed with booking',outcome:'Contacted'},
 'not-interested':{label:'Customer not interested',outcome:'Contacted'},
 'unreachable':{label:'Customer unreachable',outcome:'No answer'},
 'no-answer':{label:'Customer did not answer',outcome:'No answer'},
 'wrong-number':{label:'Incorrect contact number',outcome:'No answer'},
 'other':{label:'Other',outcome:'Other'},
} as const;
export type SalesResponseCode=keyof typeof SALES_RESPONSES;
// The wider catalogue is retained for previously recorded interactions.
export const CURRENT_RESPONSES={
 'site-visit':'Requested a site visit',
 'ready-to-book':'Ready to proceed with booking',
 'no-answer':'Customer did not answer',
 other:'Other',
} as const satisfies Partial<Record<SalesResponseCode,string>>;
export function isCurrentResponse(value:unknown):value is keyof typeof CURRENT_RESPONSES {
 return typeof value==='string'&&Object.hasOwn(CURRENT_RESPONSES,value);
}
export const meaningfulRemarks=(value:string)=>/[\p{L}\p{N}]/u.test(value.trim());
export const validContactName=(value:string)=>value.trim().length>=2&&value.length<=80&&/\p{L}/u.test(value)
 &&!/[•*…<>\p{Cc}]/u.test(value)&&!/^(?:n\/?a|unknown|not (?:available|provided)|null|undefined|placeholder|x+)$/i.test(value.trim());
export const validContactEmail=(value:string)=>!value||value.length<=120&&/^[^\s@*•…<>]+@[^\s@*•…<>]+\.[^\s@*•…<>]+$/.test(value);
export const CONTACT_FIELDS=['name','mobile','email'] as const;
export type ContactField=typeof CONTACT_FIELDS[number];
export interface ContactCorrection {id:string;enquiryId:string;actor:SalesAgent;at:string;fields:ContactField[]}
export const RESPONSE_REMARKS_LIMIT=1000;
export function isSalesResponse(code:unknown):code is SalesResponseCode {
 return typeof code==='string'&&Object.hasOwn(SALES_RESPONSES,code);
}
export interface SalesResponseFields {responseCode?:SalesResponseCode;remarks?:string}
export const CLOSURE_OUTCOMES={notProceeding:'Customer not proceeding',unreachable:'Unable to contact',unavailable:'Plot unavailable',duplicate:'Duplicate enquiry',outside:'Handled outside the website'} as const;
export type ClosureOutcome=keyof typeof CLOSURE_OUTCOMES;
export type SalesWorkspaceAction='correct-contact'|'schedule'|'follow-up'|'prepare-bank'|'close'|'reopen'|'confirm-booking'|'verify';
export interface SalesResolution {outcome:ClosureOutcome;at:string;actorId:string;canonicalReference:string|null}
export interface SalesFollowup extends SalesResponseFields {interactionId?:string;id:string;channel:typeof FOLLOWUP_CHANNELS[number];outcome:typeof FOLLOWUP_OUTCOMES[number]|'Other';contactAt:string;recordedAt:string;actor:string;nextAt:string|null;noteId:string|null;supersedes:string|null;mode:'record'|'correct'|'reschedule'}
export interface SalesAgent {id:string;name:string;username?:string}
export interface SalesTeamMember extends SalesAgent {username:string}
export interface SalesTeam {version:string|null;current:SalesTeamMember|null;agents:SalesTeamMember[]}
export interface SalesAssignmentEvent {
 id:string;enquiryId:string;at:string;kind:'assign-self'|'reassign';
 actor:SalesAgent;previous:SalesAgent|null;owner:SalesAgent;
}
export interface SalesOwnership {
 ownerId:string|null;assignment:string;assignmentVersion:string|null;assignedAt:string|null;
 canAssignSelf:boolean;canDelegate:boolean;canReassign:boolean;
}
export const SALES_TYPES={'site-visit':'Site Visit','booking-request':'Plot Book',general:'General Enquiry'} as const;
export type SalesType=keyof typeof SALES_TYPES;
export const SALES_PROGRESS=['New','In progress','Closed','Converted'] as const;
export const SALES_QUICK=['open','due','closed'] as const;
export interface SalesQuery {
 q:string;venture:string;progress:typeof SALES_PROGRESS[number]|'';type:SalesType|'';
 mine:boolean;quick:typeof SALES_QUICK[number]|'';page:number;size:number;
}
export interface SalesQueueRow extends SalesOwnership,CallbackSchedule {
 summary:RequestSummary;name:string;source:string;type:SalesType|null;
}
export type SalesInteraction=Pick<SalesFollowup,'channel'|'outcome'|'actor'|'contactAt'|'responseCode'|'remarks'>;
export interface SalesQueue {total:number;page:number;size:number;items:SalesQueueRow[];next:number|null;counts:{open:number;closed:number;due:number};ventures:{id:string;name:string}[]}
export interface SalesWorkflowDetail extends SalesOwnership {
 type:SalesType|null;canCorrectContact:boolean;
 approval?:BookingApproval;
 reference:string;revision:string;canChange:boolean;canPrepareBank:boolean;summary:RequestSummary;
 contact:{name:string;email:string;mobile:string};plot:{area:number;facing:string;road:number;availability:string}|null;
 recorder:string;lastInteraction:SalesInteraction|null;lastContact:SalesInteraction|null;completed:boolean;
 canViewDocuments:boolean;canUploadDocuments:boolean;
 documents:SalesDocumentVersion[];documentChoices:{id:string;number:number;type:DocumentType}[];nextAction:string;followup:SalesFollowup|null;scheduledNext:string|null;scheduledDate:string|null;approvedNotes:{id:string;at:string}[];
 visits:{id:string;status:string;scheduledAt:string}[];visitRequest:{date:string|null;time:string|null;pickup:string|null}|null;
 readiness:{canConfirm:false;reasons:string[];identity:'Supplied'|'Not supplied'|'Customer not linked'|null;payment:'Verification process not configured'|null;formalities:'Requirements not configured'|null};
 closure:SalesResolution|null;closureChoices:ClosureOutcome[];duplicates:{reference:string;plot:string|null}[];
 bank:null|{name:string;status:'Preference recorded'|'Preparation in progress';preparedAt:string|null;preparedBy:string|null;versions:{id:string;number:number;type:DocumentType;current:boolean}[];authorisation:'Not recorded';historicalReferrals:number};
}
export interface SalesActivityItem extends SalesResponseFields {fields?:ContactField[];previousAt?:string|null;previousDate?:string|null;booking?:BookingActivity;document?:SalesDocumentEvent;ownership?:SalesAssignmentEvent;schedule?:string;id:string;at:string;actor:string;kind:string;channel?:string;outcome?:string;contactAt?:string;nextAt?:string|null;nextDate?:string|null;supersedes?:string|null}
export interface SalesActivity {items:SalesActivityItem[];next:number|null}
