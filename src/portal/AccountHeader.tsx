import {AccountContact} from './AccountContact.tsx';
import {useCustomerAccess} from '../components/CustomerAccessConfig.tsx';
import {customerLoginHref} from '../domain/plotBrowse.ts';
import { BrandLockup } from '../components/BrandLockup.tsx';
import { Icon } from '../components/Icon.tsx';
import { ROLE_LABELS,workspaceHome } from '../domain/accountAccess.ts';
import { WORKSPACE_MODULES } from '../domain/workspaceModules.ts';
import { useAuth } from './Auth.tsx';
import './account-nav.css';
import { useEffect,useState } from 'react';
import { DemoLauncher } from './DemoLauncher.tsx';
import { HEADER_LABELS, HEADER_LANGUAGES } from '../domain/headerLocale.ts';
import type { HeaderLabels } from '../domain/headerLocale.ts';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {publicText} from '../domain/publicLocale.ts';
type PublicAccountProps = { contact?: boolean; labels?: HeaderLabels; onNavigate?: () => void };
export function ProfileMenu({contact,labels=HEADER_LABELS.en,onNavigate}:PublicAccountProps={}){
  const a=useAuth();if(a.loading)return <span role="status">{labels.checkingAccount}</span>;if(!a.session)return null;const s=a.session;
  return <details className="account-menu" onKeyDown={event=>{if(event.key==='Escape'&&event.currentTarget.open){event.preventDefault();event.stopPropagation();event.currentTarget.open=false;event.currentTarget.querySelector('summary')?.focus();}}}>
    <summary aria-label={labels.accountMenu+': '+s.name}><span className="account-avatar" aria-hidden="true">{s.name.split(/\s+/).map(n=>n[0]).slice(0,2).join('')}</span><span><strong>{s.name}</strong><small>{labels.roles[s.role]}</small></span><span aria-hidden="true">⌄</span></summary>
    <div>{contact&&<AccountContact session={s}/>}<a onClick={onNavigate} href={s.role==='customer'?'/portal?entry=customer':workspaceHome(s.role,s.modules)}>{s.role==='customer'?labels.myAccount:labels.myWorkspace}</a><a onClick={onNavigate} href="/#home">{labels.publicWebsite}</a><button type="button" onClick={()=>void a.signOut().then(()=>location.assign('/#home')).catch(()=>a.revoke())}>{labels.signOut}</button></div>
  </details>;
}
export function PublicAccountLinks({labels=HEADER_LABELS.en,onNavigate}:PublicAccountProps={}){const a=useAuth(),access=useCustomerAccess(),customerHref=customerLoginHref(location.hash);return a.loading?<span role="status">{labels.checkingAccount}</span>:a.session?<ProfileMenu labels={labels} onNavigate={onNavigate}/>:<>{access.value?.customerLoginEnabled&&<a onClick={onNavigate} href={customerHref}><Icon name="user"/>{labels.customerLogin}</a>}<a onClick={onNavigate} href="/portal?entry=employee"><Icon name="bank"/>{labels.employeeLogin}</a></>;}
export function AccountHeader({active='explore',publicView=false,staffView}:{staffView?:'login'|'sales'|'inventory';active?:string;publicView?:boolean}){
  const [locale,setLocale]=useHeaderLocale(),labels=HEADER_LABELS[locale];
  const t=(source:string)=>publicText(locale,source);
  useEffect(()=>{document.documentElement.lang=locale;},[locale]);
  const {session:s,loading}=useAuth();
  const [launcher,setLauncher]=useState(false);
  return <><header className="account-header"><a className="account-logo" href="/#home" aria-label={labels.brandHome}><BrandLockup/></a><nav aria-label={t('Account navigation')}><a href="/#explore" aria-current={active==='explore'?'page':undefined}><Icon name="map"/>{t('Explore Plots')}</a>{!loading&&s?.role==='customer'&&<a href="/portal?entry=customer" aria-current={active==='account'?'page':undefined}><Icon name="user"/>{labels.myAccount}{(s.purchaseCount??0)>0&&<span className="nav-count">{s.purchaseCount}</span>}</a>}{!loading&&s&&s.role!=='customer'&&(s.role==='admin'?<button type="button" className="account-launcher-button" onClick={()=>setLauncher(true)}><Icon name="sliders"/>{t('Administration')}</button>:<a href={staffView==='inventory'?'#workspace':workspaceHome(s.role,s.modules)} aria-current={active==='workspace'?'page':undefined}>{staffView==='inventory'?<><Icon name="layers"/>{t('Inventory')}</>:publicView?labels.roles[s.role]:t(s.role==='sales'?'Sales enquiries':WORKSPACE_MODULES.find(m=>m.id===s.modules[0])?.label??ROLE_LABELS[s.role])}</a>)}{staffView==='inventory'&&s?.role==='admin'&&location.hash.startsWith('#workspace')&&<a href="#workspace" aria-current="page"><Icon name="layers"/>{t('Inventory')}</a>}</nav><div className="account-header-actions"><label className="lp-language"><span className="sr-only">{labels.language}</span>{staffView&&<Icon name="globe"/>}<select value={locale} onChange={e=>setLocale(e.target.value)}>{HEADER_LANGUAGES.map(l=><option key={l.code} value={l.code} lang={l.code}>{l.name}</option>)}</select>{staffView&&<Icon name="chevron" className="lp-language-chevron"/>}</label>{loading?<span role="status">{labels.checkingAccount}</span>:s?<ProfileMenu key={s.id} contact={staffView==='sales'||staffView==='inventory'} labels={labels}/>:staffView==='login'?null:<PublicAccountLinks labels={labels}/>}</div></header>{launcher&&s?.role==="admin"&&<DemoLauncher key={s.id+":"+s.accessRevision} onClose={()=>setLauncher(false)}/>}</>;
}
