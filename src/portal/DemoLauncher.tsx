import { useEffect,useState } from 'react';
import { Modal } from '../components/shared.tsx';
import { Icon } from '../components/Icon.tsx';
import type { IconName } from '../components/Icon.tsx';
import { useAuth } from './Auth.tsx';
import { api } from './api.ts';
import type { Session } from './api.ts';
import './admin-users.css';
export const ADMIN_GROUPS:{name:string;route:string;icon:IconName;description:string}[]=[
  {name:'Administration',route:'administration',icon:'user',description:'Users, access, shared settings and administration history.'},
  {name:'Inventory',route:'workspace',icon:'layers',description:'Ventures, plot details, pricing and availability.'},
  {name:'Marketing',route:'campaigns',icon:'leaf',description:'Campaigns, offers and website content.'},
  {name:'Sales',route:'sales',icon:'calendar',description:'Enquiries, follow-ups, site visits and quotations.'},
  {name:'Finance',route:'finance',icon:'card',description:'Payment plans, collections and bank coordination.'},
  {name:'Documentation',route:'documents',icon:'receipt',description:'Document reviews, registration and handover.'},
  {name:'Customer Support',route:'support',icon:'info',description:'Customer requests and project updates.'},
  {name:'Management',route:'management',icon:'grid',description:'Read-only operational reports and exports.'},
];
export function DemoLauncher({onClose}:{onClose:()=>void}){
  const {session,revoke}=useAuth(),[ready,setReady]=useState(false),[error,setError]=useState('');
  useEffect(()=>{let active=true;void api<Session>('/session').then(a=>{if(!active)return;if(a.role!=='admin'||a.id!==session?.id||a.accessRevision!==session?.accessRevision){revoke();return;}setReady(true);}).catch(()=>{if(active){setError('Administrator access could not be verified. Close and sign in again.');}});return()=>{active=false;};},[session?.id,session?.accessRevision,revoke]);
  if(session?.role!=='admin')return null;
  return <Modal type="admin-launcher" labelId="launcher-title" onClose={onClose} trapFocus><div className="au-launcher"><header><div><span className="eyebrow">ADMIN WORKSPACE</span><h2 id="launcher-title">Demo Controls</h2><p>Open a workspace or manage your team.</p></div><button className="au-close" aria-label="Close Demo Controls" onClick={onClose}><Icon name="close"/></button></header>{error?<p role="alert">{error}</p>:!ready?<p role="status">Checking administrator access…</p>:<><div className="au-launcher-bar"><span className="au-status">Administrator access</span><span>8 workspaces</span><a className="button primary" href="/portal?entry=employee#administration" onClick={onClose}><Icon name="user"/>Manage Users</a></div><div className="au-launcher-grid">{ADMIN_GROUPS.map(g=><article key={g.route}><span className="au-card-icon"><Icon name={g.icon}/></span><h3>{g.name}</h3><p>{g.description}</p><a className="button secondary" href={'/portal?entry=employee#'+g.route} onClick={onClose}>Open workspace <span aria-hidden="true">→</span><span className="sr-only">: {g.name}</span></a></article>)}</div></>}<footer><span>Demo / Simulated</span><span>Signed in as {session.name}</span></footer></div></Modal>;
}
