import { BrandLockup } from '../components/BrandLockup.tsx';
import { Icon } from '../components/Icon.tsx';
import { ROLE_LABELS,workspaceHome } from '../domain/accountAccess.ts';
import { WORKSPACE_MODULES } from '../domain/workspaceModules.ts';
import { useAuth } from './Auth.tsx';
import './account-nav.css';
import { useState } from 'react';
import { DemoLauncher } from './DemoLauncher.tsx';
export function ProfileMenu(){const a=useAuth();if(a.loading)return <span role="status">Checking account…</span>;if(!a.session)return null;const s=a.session;return <details className="account-menu"><summary><span className="account-avatar" aria-hidden="true">{s.name.split(/\s+/).map(n=>n[0]).slice(0,2).join('')}</span><span><strong>{s.name}</strong><small>{ROLE_LABELS[s.role]}</small></span><span aria-hidden="true">⌄</span></summary><div><a href={s.role==='customer'?'/portal?entry=customer':workspaceHome(s.role,s.modules)}>{s.role==='customer'?'My Account':'My workspace'}</a><a href="/#home">Public website</a><button type="button" onClick={()=>void a.signOut().then(()=>location.assign('/#home')).catch(()=>a.revoke())}>Sign Out</button></div></details>;}
export function PublicAccountLinks(){const a=useAuth();return a.loading?<span role="status">Checking account…</span>:a.session?<ProfileMenu/>:<><a href="/portal?entry=customer"><Icon name="user"/>Customer Login</a><a href="/portal?entry=employee"><Icon name="bank"/>Employee Login</a></>;}
export function AccountHeader({active='explore'}:{active?:string}){
  const {session:s,loading}=useAuth();
  const [launcher,setLauncher]=useState(false);
  return <><header className="account-header"><a className="account-logo" href="/#home" aria-label="Land Power home"><BrandLockup/></a><nav aria-label="Account navigation"><a href="/#explore" aria-current={active==='explore'?'page':undefined}><Icon name="map"/>Explore Plots</a>{!loading&&s?.role==='customer'&&<a href="/portal?entry=customer" aria-current={active==='account'?'page':undefined}><Icon name="user"/>My Account{(s.purchaseCount??0)>0&&<span className="nav-count">{s.purchaseCount}</span>}</a>}{!loading&&s&&s.role!=='customer'&&(s.role==='admin'?<button type="button" className="account-launcher-button" onClick={()=>setLauncher(true)}><Icon name="sliders"/>Demo Controls</button>:<a href={workspaceHome(s.role,s.modules)} aria-current={active==='workspace'?'page':undefined}>{WORKSPACE_MODULES.find(m=>m.id===s.modules[0])?.label??ROLE_LABELS[s.role]}</a>)}</nav><div className="account-header-actions">{loading?<span role="status">Checking account…</span>:s?<ProfileMenu/>:<PublicAccountLinks/>}</div></header>{launcher&&s?.role==="admin"&&<DemoLauncher key={s.id+":"+s.accessRevision} onClose={()=>setLauncher(false)}/>}</>;
}
