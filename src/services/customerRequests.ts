import { api } from '../portal/api.ts';
import type { CustomerRequestInput, RequestKind } from '../domain/customerRequest.ts';
import type { SiteVisitReceipt } from '../domain/siteVisitRequest.ts';
/** Callers may require a question at their entry without changing other enquiry consumers. */
export const submitCustomerRequest=(kind:RequestKind,original:CustomerRequestInput)=>api<SiteVisitReceipt>(kind==='visit'?'/site-visits':'/enquiries',original);
