import type { Enquiry, SiteVisit, Quotation } from './salesTypes.ts';
import { strictDate } from './managementMath.ts';

export type SalesQueue='all'|'follow-ups'|'visits'|'quotations';
/** Current Sales work, never a conversion funnel or Management financial metric. */
export function salesOverview(rows:Enquiry[],visits:SiteVisit[],quotes:Quotation[],istDate:string){
  const unique=rows.filter((e,i)=>rows.findIndex(x=>x.id===e.id)===i);
  const open=(e:Enquiry)=>e.progress==='New'||e.progress==='In progress';
  const due=new Set(unique.filter(e=>open(e)&&strictDate(e.followUpDate)&&e.followUpDate<=istDate).map(e=>e.id));
  const linkedVisit=visits.filter(v=>unique.some(e=>e.id===v.enquiryId&&e.customerId===v.customerId&&e.ventureId===v.ventureId&&e.plotId===v.plotId)&&v.status==='Planned');
  const scheduled=new Set(linkedVisit.map(v=>v.enquiryId));
  const quoted=new Set(quotes.filter(q=>unique.some(e=>e.id===q.enquiryId&&e.customerId===q.customerId&&e.ventureId===q.ventureId)&&['Draft','Shared'].includes(q.status)).map(q=>q.enquiryId));
  return {total:unique.length,new:unique.filter(e=>e.progress==='New').length,due:due.size,scheduled:new Set(linkedVisit.map(v=>v.id)).size,quoted:quoted.size,
    matches:(e:Enquiry,queue:SalesQueue)=>queue==='all'||(queue==='follow-ups'?due:queue==='visits'?scheduled:quoted).has(e.id)};
}
