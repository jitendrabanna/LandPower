import type { CustomerRequestProps } from './CustomerRequestDialog.tsx';
import { demandModule } from '../services/demand.ts';
import { useDemand } from './useDeferredContent.ts';
import { usePublicText } from './usePublicText.ts';
import { Modal } from './shared.tsx';

const requestModule = demandModule(() => import('./CustomerRequestDialog.tsx'), 'CustomerRequestDialog');
export function DemandRequest(props: CustomerRequestProps) {
  const { value, failed, retry } = useDemand(requestModule), t = usePublicText();
  if (value) return <value.CustomerRequestDialog {...props}/>;
  return <Modal type="request-loading" onClose={props.onClose} fallbackFocus={props.fallbackFocus} labelId="request-loading-title">
    <h2 id="request-loading-title">{t(props.kind === 'visit' ? 'Book a Site Visit' : 'Send an Enquiry')}</h2>
    <p role={failed ? 'alert' : 'status'}>{t(failed ? 'The form could not load. Please try again.' : 'Opening the form…')}</p>
    <div className="lp-actions">{failed && <button className="lp-button" onClick={retry}>{t('Retry')}</button>}<button className="lp-button lp-button-outline" onClick={props.onClose}>{t('Close')}</button></div>
  </Modal>;
}
