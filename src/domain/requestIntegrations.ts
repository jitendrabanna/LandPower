import type {HeaderLocale} from './headerLocale.ts';
import type {RequestSummary,RequestDocument,DocumentType} from './requestWorkspace.ts';
export const BANK_PURPOSE='Loan assistance';
export const BANK_AUTHORISATION_VERSION='bank-sharing-v1';
export const BANK_AUTHORISATION_TEXT='I authorise Land Power to share my contact details, venture and plot details, and the selected original document versions with {bank} for loan assistance. Originals may contain information omitted from website previews. This does not guarantee a loan or confirm a plot booking.';
export const SMS_TEMPLATE_VERSION='request-reference-v1';
export const SMS_TEXT='Land Power: Your request for {venture}, Plot {plotNumber}, has been received. Reference: {reference}. Our Sales team will contact you about the next steps.';
export const SMS_GENERAL_TEXT='Land Power: Your request for {venture} has been received. Reference: {reference}. Our Sales team will contact you about the next steps.';
export const OUTBOUND_STATUS={held:'On hold',queued:'Queued',checking:'Queued',dispatching:'Sending',accepted:'Accepted by provider',delivered:'Delivered',acknowledged:'Acknowledged by bank',failed:'Failed',unconfirmed:'Confirmation pending',cancelled:'Stopped before sending'} as const;
export type OutboundStatus=keyof typeof OUTBOUND_STATUS;
export const OUTBOUND_REASONS={configuration:'Service not configured',language:'An approved language template is unavailable',contact:'A verified saved mobile number is required',changed:'Saved details changed. Review before sending.',authority:'Current authorisation is required',permission:'Current staff permission is required',closed:'The request is no longer open',uncertain:'The provider outcome is unconfirmed. Do not submit again.',retry:'A temporary failure will be retried',exhausted:'Automatic retries have stopped',rejected:'The provider rejected this operation',stale:'This queued operation needs operator review',evidence:'Required private information or documents are unavailable',revoked:'Customer authorisation was revoked'} as const;
export type OutboundReason=keyof typeof OUTBOUND_REASONS;
export const MANUAL_BANK_OUTCOMES={prepared:'Prepared for manual handling',contacted:'Bank contacted — recorded by Sales',submitted:'Submitted manually — recorded by Sales',acknowledged:'Bank acknowledgement — recorded by Sales',information:'Further information requested — recorded by Sales',declined:'Bank declined — recorded by Sales',approved:'Bank approval — recorded by Sales',withdrawal:'Withdrawal requested — recorded by Sales'} as const;
export type ManualBankOutcome=keyof typeof MANUAL_BANK_OUTCOMES;
export type IntegrationAction='authorise'|'revoke'|'send-bank'|'release-sms'|'resend-sms'|'manual-bank';
export interface OutboundSummary {id:string;status:OutboundStatus;reason:OutboundReason|null;createdAt:string;updatedAt:string;recipient:string|null;bankReference:string|null;canRelease:boolean;canResend:boolean;testOnly:boolean}
export interface IntegrationDetail {
 reference:string;revision:string;role:'customer'|'sales';canChange:boolean;summary:RequestSummary;customerName:string;
 sms:OutboundSummary[];bank:null|{name:string;scope:string|null;preparationId:string|null;documents:RequestDocument[];selectedVersions:string[];preparationCurrent:boolean;
 authorisation:{id:string;at:string;bankName:string;state:'Current'|'Needs renewal'|'Revoked';language:HeaderLocale;versions:{id:string;number:number;type:DocumentType}[]}|null;
 canAuthorise:boolean;canRevoke:boolean;canSend:boolean;blocker:string|null;submissions:OutboundSummary[];
 evidence:{id:string;outcome:ManualBankOutcome;at:string;channel:string}[];manual:{id:string;outcome:ManualBankOutcome;at:string;recordedAt:string;actor:string;bankReference:string|null}[]};
}
export interface IntegrationActivity {items:{id:number;at:string;occurredAt:string;kind:'sms'|'bank';label:string;source:string;actor:string|null}[];next:number|null}
