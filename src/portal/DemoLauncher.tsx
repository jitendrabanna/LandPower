import { useEffect,useState, type MouseEvent } from 'react';
import { Modal } from '../components/shared.tsx';
import { Icon } from '../components/Icon.tsx';
import type { IconName } from '../components/Icon.tsx';
import { useAuth } from './Auth.tsx';
import { api } from './api.ts';
import type { Session } from './api.ts';
import {workspaceOrder} from '../domain/accountAccess.ts';
import {WORKSPACE_MODULES} from '../domain/workspaceModules.ts';
import type { WorkspaceModule } from '../domain/workspaceModules.ts';
import {usePublicText} from '../components/usePublicText.ts';
import {AccountContact} from './AccountContact.tsx';
import './admin-users.css';
import './admin-design.css';
export const ADMIN_GROUPS:{name:string;route:WorkspaceModule;icon:IconName;description:string}[]=[
  {name:'Administration',route:'administration',icon:'sliders',description:'User access, website, security and WhatsApp settings.'},
  {name:'Inventory',route:'workspace',icon:'layers',description:'Ventures, plot details and availability.'},
  {name:'Marketing',route:'campaigns',icon:'leaf',description:'Campaigns, offers and website content.'},
  {name:'Sales',route:'sales',icon:'calendar',description:'Enquiries, follow-ups, site visits and quotations.'},
  {name:'Finance',route:'finance',icon:'card',description:'Payment plans, collections and bank coordination.'},
  {name:'Documentation',route:'documents',icon:'receipt',description:'Document reviews, registration and handover.'},
  {name:'Customer Support',route:'support',icon:'chat',description:'Customer requests and project updates.'},
  {name:'Management',route:'management',icon:'trendingUp',description:'Read-only operational reports and exports.'},
];
export function WorkspacePicker({session,onClose}:{session:Session;onClose?:()=>void}){
  const t=usePublicText();
  const groups=session.role==='admin'?ADMIN_GROUPS.filter(g=>session.modules.includes(g.route)):
    workspaceOrder(session).map(route=>{
      const m=WORKSPACE_MODULES.find(m=>m.id===route)!;
      return {route,name:m.label,description:m.description,icon:ADMIN_GROUPS.find(g=>g.route===route)?.icon??'grid' as const};
    });
  const prefix=onClose?'/portal?entry=employee#':'#';
  const admin=session.role==='admin'&&session.modules.includes('administration');
  function open(e:MouseEvent<HTMLAnchorElement>){
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    // A link to the current hash does not trigger hashchange. Return from History or Settings to Team Access.
    if(e.currentTarget.hash==='#administration'&&location.hash==='#administration'){
      if(!window.dispatchEvent(new Event('land-power-admin-leave',{cancelable:true}))){e.preventDefault();return;}
      window.dispatchEvent(new Event('land-power-team-access'));
    }
    onClose?.();
  }
  const manage=admin&&<a className="button primary" href={prefix+'administration'} onClick={open}><Icon name="user"/>{t('Manage Users')}</a>;
  return <div className="lp-picker">
    {!onClose&&<div className="lp-welcome">
      <span className="eyebrow">{t(admin?'LAND POWER · ADMINISTRATION':'LAND POWER')}</span>
      <h1>{t('Your workspace')}</h1>
      {manage}
    </div>}
    <div className="lp-picker-bar">
      <span><Icon name="grid"/>{groups.length} {t(groups.length===1?'workspace':'workspaces')}</span>
      {onClose?manage:<AccountContact session={session}/>}
    </div>
    <nav className="lp-departments" aria-label={t('Workspaces')}>
      {groups.map(g=><a key={g.route} href={prefix+g.route} onClick={open}>
        <span className="lp-dept-icon"><Icon name={g.icon}/></span><Icon name="arrowRight" className="lp-go"/>
        <strong>{t(g.name)}</strong><span>{t(g.description)}</span>
      </a>)}
    </nav>
  </div>;
}
export function DemoLauncher({onClose}:{onClose:()=>void}){
  const {session,revoke}=useAuth(),[verified,setVerified]=useState<Session|null>(null),[error,setError]=useState('');
  useEffect(()=>{let active=true;void api<Session>('/session').then(a=>{if(!active)return;if(a.role!=='admin'||a.id!==session?.id||a.accessRevision!==session?.accessRevision){revoke();return;}setVerified(a);}).catch(()=>{if(active){setError('Administrator access could not be verified. Close and sign in again.');}});return()=>{active=false;};},[session?.id,session?.accessRevision,revoke]);
  if(session?.role!=='admin')return null;
  return <Modal type="admin-launcher" labelId="launcher-title" onClose={onClose} trapFocus><div className="au-launcher lp-launch"><header><div><span className="eyebrow">LAND POWER · WORKSPACES</span><h2 id="launcher-title">Administration</h2></div><button className="au-close" aria-label="Close Administration" onClick={onClose}><Icon name="close"/></button></header>{error?<p role="alert">{error}</p>:!verified?<p role="status">Checking administrator access…</p>:<WorkspacePicker session={verified} onClose={onClose}/>}<footer><span>Signed in as {session.name}</span></footer></div></Modal>;
}
