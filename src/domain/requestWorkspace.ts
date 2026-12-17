import type {HeaderLocale} from './headerLocale.ts';
import type {RequestCampaign,RequestFunding} from './bookingRequest.ts';
export const REQUEST_FILE_LIMIT=10*1024*1024;
export const REQUEST_IMAGE_PIXELS=20_000_000;
export const REQUEST_PDF_PAGES=20;
export const DOCUMENT_TYPES={aadhaar:'Aadhaar document',pan:'PAN document',receipt:'Booking payment receipt',supporting:'Other supporting document'} as const;
export type DocumentType=keyof typeof DOCUMENT_TYPES;
export const DOCUMENT_INSTRUCTIONS={clear:'Please upload a clear copy of the requested document.',complete:'Please include all relevant pages of the requested document.',receipt:'Please upload the payment proof requested by Sales. This does not confirm payment.',supporting:'Please upload the supporting document discussed with our team.'} as const;
export type DocumentInstruction=keyof typeof DOCUMENT_INSTRUCTIONS;
export const SALES_MESSAGES={
 'sales-booking-receipt':{role:'sales',text:'Booking amount received.'},
 'sales-next-steps':{role:'sales',text:'Our Sales team will contact you to discuss next steps.'},
} as const;
export const REQUEST_MESSAGE_TEMPLATES={
 ...SALES_MESSAGES,
 'customer-update':{role:'customer',text:'Please update me on my request.'},
 'customer-uploaded':{role:'customer',text:'I have uploaded the requested documents.'},
 'customer-help':{role:'customer',text:'I need help uploading a document.'},
 'public-plot-details':{role:'customer',text:'Please contact me to discuss plot options.'},
 'public-documents':{role:'customer',text:'Please contact me to discuss project documents.'},
 'customer-callback':{role:'customer',text:'Please arrange a callback.'},
 'sales-received':{role:'sales',text:'We have received your request and will contact you about the next steps.'},
 'sales-upload':{role:'sales',text:'Please upload the documents requested in your account.'},
 'sales-clearer':{role:'sales',text:'Please provide a clearer copy of the requested document.'},
 'sales-bank-authorisation':{role:'sales',text:'Please review the selected bank details and authorise sharing in My Requests if you want bank assistance.'},
 'sales-contact':{role:'sales',text:'Please contact our team to discuss the next steps.'},
} as const;
export type RequestTemplateId=keyof typeof REQUEST_MESSAGE_TEMPLATES;
export type DocumentState='Requested'|'Received'|'Under review'|'Replacement requested'|'Accepted for this request';
export interface RequestSummary {reference:string;venture:{id:string|null;name:string};plot:{id:string|null;number:string|null};submittedAt:string;progress:string;language:HeaderLocale;funding:RequestFunding|null;preferredBank:{id:string;name:string}|null;campaign:RequestCampaign|null;booking:boolean;bookingConfirmed?:true;closure?:{outcome:import('./salesWorkspace.ts').ClosureOutcome;at:string}}
export interface RequestList {items:RequestSummary[];next:number|null;historicalCount:number}
export interface RequestDocumentVersion {id:string;number:number;size:number;mime:string;pages:number;createdAt:string;review:DocumentState;preview:{id:string;mime:string;pages:number;approvedAt:string}|null}
export interface RequestDocument {id:string;type:DocumentType;instruction:DocumentInstruction;language:HeaderLocale;state:DocumentState;revision:number;requestedAt:string;current:RequestDocumentVersion|null;versionCount:number;canUpload:boolean}
export interface RequestDetail {manualMessaging?:{revision:number;available:boolean;receipt:boolean};summary:RequestSummary;customerName:string;plotFacts:{area:number;facing:string;road:number;availability:string}|null;role:'customer'|'sales';canManage:boolean;canWrite:boolean;documents:RequestDocument[];templates:RequestTemplateId[];nextDocumentId:string|null}
export interface DisplayMessage {id:string;at:string;author:'customer'|'sales'|'system'|'sales-recorded'|'history';language:HeaderLocale|null;body:string|null;state:'Published'|'Received for review';source:'Website'|'Telephone'|'In person'|'External correspondence'|'Earlier history';approvalRevision?:number}
export interface MessagePage {items:DisplayMessage[];next:number|null}
export interface ActivityPage {items:{id:string;at:string;kind:string;documentType?:DocumentType}[];next:number|null}
export interface RequestAction {operationId:string;reference:string;action:'request-documents'|'upload'|'review'|'message'|'sales-message';data:Record<string,unknown>;language:HeaderLocale}
export interface RequestActionResult {reference:string;id:string;filename?:string;removed?:boolean;unchanged?:boolean}
export interface RequestAcknowledgement {reference:string;submittedAt:string;customerName:string;venture:string;plot:string|null;funding:RequestFunding|null;preferredBank:string|null;campaign:RequestCampaign|null;language:HeaderLocale}
