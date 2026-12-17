export type SalesLevel='L1'|'L2'|null;
export interface ReportingLink {level:SalesLevel;leadId:string|null}
export interface SalesMember {id:string;name:string;username:string;status:string;eligible:boolean}
export interface SalesReporting extends ReportingLink {
 lead:SalesMember|null;
 count:number;
 eligible:boolean;
}
export const unconfigured:ReportingLink={level:null,leadId:null};
