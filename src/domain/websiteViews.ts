import type {DisplayPlot,BookingRequestReceipt} from './bookingRequest.ts';
import type {BrowseSnapshot,PlotFact} from './plotBrowse.ts';
import type {WorkspaceModule} from './workspaceModules.ts';

export type WebsiteBrowse=Omit<BrowseSnapshot,'plots'|'facts'> & {presentation?:import('./websiteTypes.ts').WebsiteContent;plots:DisplayPlot[];facts:Record<string,Omit<PlotFact,'price'>>};
export interface WebsiteRecord {ventureId?:string;id:string;title:string;status:string;createdAt?:string;reference?:string;facts:{label:string;value:string}[];historical?:boolean}
export interface WebsiteAccount {
  name:string;requests:(BookingRequestReceipt&{progress:string})[];
  enquiries:{reference:string;venture:string;plot:string|null;progress:string;createdAt:string}[];
  records:WebsiteRecord[];
}
export interface WebsiteWorkspace {module:WorkspaceModule;label:string;records:WebsiteRecord[];capturedAt:string;ventures?:{id:string;name:string;href:string|null}[];selectedVenture?:string;requestCounts?:{total:number;open:number;closed:number;bookings:number;visits:number}}

/** Authenticated plot record. Buyer identities are added only for permitted staff. */
export interface WebsitePlotRecord {
 ventureId:string;plotId:string;status:string;privateDetails:boolean;
 source:null|{status:string;registrationDate:string|null;capturedAt:string;customer?:string|null;documentNumber?:string|null};
 activity:{id:string;at:string;from:string;to:string;actor?:string}[];
}
