import type {DevelopmentStatus,PublicFilters} from './publicMarketing.ts';

export interface VentureListing {id:string;name:string;location:string;route:string;status?:DevelopmentStatus}

/** These listings are the existing residential-plot venture cards. Missing status is not Ongoing. */
export function filterVentureListings(items:readonly VentureListing[],filters:PublicFilters){
 return items.filter(v=>(!filters.status||v.status===filters.status)&&(!filters.type||filters.type==='open-plots'));
}
