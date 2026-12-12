import { DemandRequest } from './DemandRequest.tsx';
export function GeneralEnquiryDialog(props:{ventureId?:string;plotId?:string;campaignId?:string;context:string;onClose:()=>void;requireQuestion?:boolean}) {
  return <DemandRequest {...props} kind="enquiry"/>;
}
