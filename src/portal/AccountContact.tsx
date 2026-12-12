import type {Session} from './api.ts';
import {usePublicText} from '../components/usePublicText.ts';
export function AccountContact({session}:{session:Session}){
 const t=usePublicText(),c=session.contact;if(!c)return null;
 return <details className="rw-history"><summary>{t('Your contact details')}</summary><dl><dt>{t('Contact email')}</dt><dd>{c.email||t('Not recorded')}</dd><dt>{t('Mobile number')}</dt><dd>{c.mobile||t('Not recorded')}</dd></dl></details>;
}
