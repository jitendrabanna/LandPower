import { DemandRequest } from './DemandRequest.tsx';
import type { CustomerRequestProps } from './CustomerRequestDialog.tsx';
export function SiteVisitDialog(props:Omit<CustomerRequestProps,'kind'>) {
  return <DemandRequest {...props} kind="visit"/>;
}
