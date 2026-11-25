import type { AcceptedSchedule } from './financeTypes.ts';
import type { Customer, Price, ProfileId, VentureId } from './types.ts';

export type SampleCategory = 'customer' | 'address' | 'support';
export interface Requirement {id:string;label:string;required:boolean;instructions:string;category:SampleCategory;order:number}
export interface ChecklistFields {name:string;introduction:string;requirements:Requirement[]}
export interface ChecklistVersion extends ChecklistFields {id:string;familyId:string;ventureId:VentureId;number:number;revision:number;status:'Draft'|'Active'|'Retired';createdAt:string;publishedAt?:string;retiredAt?:string}
export interface ChecklistFamily {id:string;ventureId:VentureId;revision:number}
export interface AssignedChecklist extends ChecklistFields {sourceVersionId:string;number:number}
export interface DocumentCase {id:string;bookingId:string;customerId:ProfileId;ventureId:VentureId;plotId:string;createdAt:string;origin:'booking'|'system-init';revision:number;checklist:AssignedChecklist|null;assignedAt:string|null;currentSubmissions:Record<string,string>;currentSummaryId:string|null}
export interface Submission {id:string;caseId:string;itemId:string;sequence:number;sampleAssetId:string;actorId:ProfileId;submittedAt:string}
export interface ReviewDecision {id:string;submissionId:string;caseId:string;itemId:string;decision:'Accepted for demo'|'Needs correction';correction:string;internalNote:string;actorId:string;at:string}
export interface SummarySource {bookingId:string;confirmedAt:string;customer:Customer;ventureId:VentureId;ventureName:string;location:string;plotId:string;plotNumber:string;dimensions:string;area:number;rate:number;price:Price;paymentId:string;receiptId:string;schedule:AcceptedSchedule|null}
export interface SummaryContent {format:1;brand:string;descriptor:string;credit:string;title:string;warning:string;balanceLabel:string;scheduleLabel:string;source:SummarySource;note:string}
export interface AgreementSummary {id:string;caseId:string;bookingId:string;number:number;revision:number;status:'Draft'|'Shared'|'Superseded';generatedAt:string;sharedAt?:string;supersededAt?:string;publishedTo?:ProfileId;content:SummaryContent;sourceFingerprint:string}
export interface DocumentAcknowledgement {id:string;caseId:string;summaryId:string;customerId:ProfileId;at:string;requestId:string}
export interface DocumentEvent {id:string;caseId:string;at:string;kind:'assigned'|'submitted'|'reviewed'|'shared'|'acknowledged';itemId?:string;submissionId?:string;summaryId?:string;decision?:ReviewDecision['decision'];correction?:string}
export interface DocumentOutcome {caseId?:string;versionId?:string;submissionId?:string;reviewId?:string;summaryId?:string;acknowledgementId?:string;unchanged?:boolean}
export interface DocumentState {version:1;staff:import('./staffAccess.ts').StaffIdentity;families:ChecklistFamily[];checklists:ChecklistVersion[];cases:DocumentCase[];submissions:Submission[];reviews:ReviewDecision[];summaries:AgreementSummary[];acknowledgements:DocumentAcknowledgement[];events:DocumentEvent[];nextAction:'success'|'failure';operations:{requestId:string;fingerprint:string;actorId:string;value:DocumentOutcome}[]}
export type DocumentAction = 'checklist-save'|'checklist-revise'|'checklist-publish'|'checklist-retire'|'assign'|'submit'|'review'|'summary-generate'|'summary-replace'|'summary-save'|'summary-share'|'acknowledge';
export interface DocumentRequest {requestId:string;generation:string;actorId:string;contextEpoch:number;action:DocumentAction;caseId?:string;versionId?:string;expectedRevision?:number;expectedVersionRevision?:number;fields:Record<string,unknown>}
export type DocumentResult<T> = {ok:true;value:T;replayed?:boolean}|{ok:false;code:'validation'|'permission'|'stale'|'data'|'simulated'|'storage'|'cancelled';message:string};
export type PublicReview = Omit<ReviewDecision,'internalNote'|'actorId'>;
export type PublicSummary = Omit<AgreementSummary,'sourceFingerprint'|'publishedTo'> & {acknowledgement:DocumentAcknowledgement|null};
export interface DocumentCaseView {case:DocumentCase;purchase:{id:string;customerName:string;ventureName:string;plotNumber:string;confirmedAt:string};readiness:{label:'Checklist not assigned'|'In progress'|'Ready for demo';accepted:number|null;required:number|null};submissions:(Submission&{review:PublicReview|null})[];summaries:PublicSummary[];events:DocumentEvent[];assignmentAvailable:boolean;lastActivity:string}
