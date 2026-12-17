import type {DocumentType} from './requestWorkspace.ts';

export const SALES_DOCUMENT_TYPES=['aadhaar','pan','supporting'] as const;
export type SalesUploadType=typeof SALES_DOCUMENT_TYPES[number];
export const SALES_DOCUMENT_NAMES={
 aadhaar:'Aadhaar Document',pan:'PAN Document',supporting:'Other Supporting Document',receipt:'Booking payment receipt',
} as const;
export const SALES_DOCUMENT_REMARKS_LIMIT=500;
export const SALES_FILE_TYPES={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png'} as const;
export type SalesExtension=keyof typeof SALES_FILE_TYPES;
export function salesExtension(name:string){
 return /^.+\.(pdf|jpg|jpeg|png)$/i.exec(name)?.[1].toLowerCase() as SalesExtension|undefined;
}
export interface SalesDocumentName {type:DocumentType;sequence:number;extension:SalesExtension}
export function salesFilename({type,sequence,extension}:SalesDocumentName){
 return SALES_DOCUMENT_NAMES[type]+(type==='supporting'?' '+sequence:'')+'.'+extension;
}
export interface SalesDocumentVersion extends SalesDocumentName {
 id:string;documentId:string;number:number;current:boolean;canDelete:boolean;removed:boolean;
 uploadedBy:string;createdAt:string;size:number;pages:number;remarks:string;privateUpload:boolean;
}
export interface SalesDocumentEvent extends SalesDocumentName {number:number;documentId:string;reference:string}
export const salesDocumentRef=(id:string)=>'DOC-'+id.slice(0,8).toUpperCase();
