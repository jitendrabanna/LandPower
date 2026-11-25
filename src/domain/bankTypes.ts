import type { Customer, ProfileId, VentureId } from './types.ts';
import type { SampleCategory } from './documentTypes.ts';

export type BankRouteId = 'hdfc-demo' | 'idbi-demo';
export interface BankRoute {id:BankRouteId;name:string;marker:'Demo routing'}
export interface ReferralOrigin {kind:'enquiry'|'booking';id:string}
export type LoanStage = 'Draft'|'Submitted'|'Under review'|'More information required'|'Sanctioned'|'Declined';
export type BankUpdateKind = 'No change'|'Under review'|'More information required'|'Sanctioned'|'Declined'|'Disbursement reported'|'Unavailable';
export interface BankUpdateScenario {referralId:string|null;kind:BankUpdateKind;amount:number|null;question:string;reason:string;category:SampleCategory|null}
export interface BankSampleSelection {kind:'generic'|'submission';assetId?:string;submissionId?:string}
export interface BankSample {
  kind:'generic'|'submission';assetId:string;assetVersion:1;category:SampleCategory;name:string;
  caseId?:string;itemId?:string;submissionId?:string;submissionSequence?:number;
}
export interface ReferralSourceSnapshot {
  origin:ReferralOrigin;customerId:ProfileId;customer:Customer;ventureId:VentureId;ventureName:string;location:string;
  plotId:string|null;plotNumber:string|null;area:number|null;dimensions:string|null;
  bookingId:string|null;confirmedAt:string|null;assistanceId:string|null;quotationId:string|null;
  commercial:{kind:'accepted'|'indicative'|'unavailable';saleAmount:number|null;bookingAmount:number|null;balanceAtBooking:number|null;label:string};
}
/** Only this explicit public content crosses the mock bank boundary. */
export interface BankPacketContent {
  format:1;reference:string;bank:BankRoute;source:ReferralSourceSnapshot;requestedAmount:number|null;note:string;samples:BankSample[];
  responseTo?:{queryId:string;queryRevision:number;submittedPacketVersionId:string;simulatedBankReference:string};
  answer?:string;
}
export interface BankPayloadVersion {id:string;referralId:string;number:number;kind:'initial'|'response';queryId:string|null;content:BankPacketContent;fingerprint:string;savedAt:string;sourceFingerprint:string}
export interface BankAuthorisation {
  id:string;referralId:string;versionId:string;bankId:BankRouteId;customerId:ProfileId;queryId:string|null;fingerprint:string;
  samples:BankSample[];at:string;wordingVersion:1;requestId:string;withdrawnAt?:string;supersededAt?:string;
}
export interface BankQuery {
  id:string;referralId:string;revision:number;question:string;category:SampleCategory|null;source:'Mock bank adapter';at:string;
  status:'Open'|'Responded';currentResponseId:string|null;submittedResponseId:string|null;responseGrantId:string|null;respondedAt:string|null;
}
export interface BankReferral {
  id:string;reference:string;origin:ReferralOrigin;customerId:ProfileId;ventureId:VentureId;plotId:string|null;bankId:BankRouteId;
  revision:number;createdAt:string;updatedAt:string;createdBy:string;bookingLink:{bookingId:string;at:string;actorId:string}|null;
  currentVersionId:string;submittedVersionId:string|null;submittedGrantId:string|null;submittedAt:string|null;bankReference:string|null;
  stage:LoanStage;sequence:number;lastBankUpdate:{source:'Mock bank adapter';at:string}|null;
  lastRefresh:{at:string;result:'Updated'|'No new update'|'Unavailable'}|null;
  sanctioned:{amount:number;at:string;source:'Mock bank adapter'}|null;declined:{reason:string;at:string}|null;
  disbursement:{amount:number;at:string;source:'Mock bank adapter'}|null;
}
export type MockBankEventData =
  | {type:'submission-accepted';grantId:string}
  | {type:'review-started'}
  | {type:'query-raised';queryId:string;question:string;category:SampleCategory|null}
  | {type:'query-response-accepted';queryId:string;responseVersionId:string;grantId:string}
  | {type:'sanctioned';amount:number}
  | {type:'declined';reason:string}
  | {type:'disbursement-reported';amount:number};
export interface MockBankEvent {
  eventId:string;referralId:string;bankId:BankRouteId;simulatedBankReference:string;submittedPacketVersionId:string;
  sourceSequence:number;occurredAt:string;source:'Mock bank adapter';data:MockBankEventData;
}
export type BankAction = 'create'|'save'|'refresh-source'|'authorise'|'withdraw'|'authorise-submit'|'submit'|'response-save'|'response-authorise'|'response-withdraw'|'response-authorise-submit'|'response-submit'|'link'|'note'|'refresh';
export interface BankIntent {
  requestId:string;generation:string;actorId:string;action:BankAction;origin?:ReferralOrigin;referralId?:string;versionId?:string;
  queryId?:string;grantId?:string;expectedRevision?:number;fields:Record<string,unknown>;
}
export interface BankRequest {intent:BankIntent;contextEpoch:number}
export interface BankOutcome {referralId:string;status:'Succeeded'|'Failed'|'Updated'|'No new update'|'Unavailable';versionId?:string;grantId?:string;bankReference?:string;queryId?:string;message:string;duplicate?:boolean;unchanged?:boolean}
export interface BankOperation {intent:BankIntent;fingerprint:string;at:string;outcome:BankOutcome}
export interface BankPublicEvent {id:string;referralId:string;at:string;kind:'prepared'|'version-saved'|'authorised'|'authorisation-withdrawn'|'submitted'|'review-started'|'query-raised'|'response-submitted'|'sanctioned'|'declined'|'disbursement-reported'|'purchase-linked';versionId?:string;queryId?:string;amount?:number;message?:string}
export interface BankState {
  version:1;routes:BankRoute[];sequence:number;nextRequest:'success'|'failure';nextUpdate:BankUpdateScenario;
  referrals:BankReferral[];versions:BankPayloadVersion[];grants:BankAuthorisation[];queries:BankQuery[];bankEvents:MockBankEvent[];
  publicEvents:BankPublicEvent[];notes:{id:string;referralId:string;actorId:string;at:string;text:string}[];
  operations:BankOperation[];recovery:BankIntent[];
}
export type BankResult<T> = {ok:true;value:T;replayed?:boolean}|{ok:false;code:'permission'|'validation'|'stale'|'transition'|'conflict'|'data'|'cancelled'|'uncertain';message:string};
export interface BankSourceOption {origin:ReferralOrigin;customerName:string;ventureName:string;plotNumber:string|null;available:boolean;description:string}
export interface BankReferralSummary {
  id:string;reference:string;origin:ReferralOrigin;customerName:string;ventureId:VentureId;ventureName:string;plotNumber:string|null;
  bank:BankRoute;stage:LoanStage;authorisation:string;updatedAt:string;conflicts:{id:string;reference:string}[];
}
export interface BankVersionView {id:string;number:number;kind:'initial'|'response';savedAt:string;content:BankPacketContent;sampleSelectionPending:boolean;submitted:boolean}
export interface BankGrantView {id:string;versionId:string;queryId:string|null;bankId:BankRouteId;at:string;withdrawnAt?:string;supersededAt?:string;submitted:boolean}
export interface BankReferralView extends BankReferralSummary {
  revision:number;customerId:ProfileId;bankReference:string|null;submittedVersionId:string|null;currentVersion:BankVersionView;
  versions:BankVersionView[];grants:BankGrantView[];queries:Omit<BankQuery,'source'>[];currentResponse:BankVersionView|null;
  lastBankUpdate:BankReferral['lastBankUpdate'];lastRefresh:BankReferral['lastRefresh'];sanctioned:BankReferral['sanctioned'];declined:BankReferral['declined'];disbursement:BankReferral['disbursement'];
  linkedBookingId:string|null;sourceChanged:boolean;liveBalance:number|null;legacyAssistance:{id:string;bank:string;createdAt:string}|null;
  events:BankPublicEvent[];notes:{id:string;at:string;text:string;actor:string}[];eligibleBookings:{id:string;label:string}[];
  outcomes:{requestId:string;at:string;action:BankAction;status:BankOutcome['status'];message:string;bankReference?:string}[];
}
