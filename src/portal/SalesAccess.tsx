import {Icon} from '../components/Icon.tsx';
import {usePublicText} from '../components/usePublicText.ts';
import {salesStaff,workspaceHome} from '../domain/accountAccess.ts';
import type {Session} from './api.ts';

export const salesEditor=(s:Session)=>salesStaff(s.role)&&s.permissions?.includes('sales:change')===true;

export function ViewOnly(){
 const t=usePublicText();
 return <span className="sw-view-only"><Icon name="eye"/>{t('View Only')}</span>;
}

export function SalesDenied({session}:{session:Session}){
 const t=usePublicText();
 return <p className="portal-notice" role="alert">{t('You do not have access to these enquiry details.')} <a href={workspaceHome(session.role,session.modules)}>{t('My workspace')}</a></p>;
}
