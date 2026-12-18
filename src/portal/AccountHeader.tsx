import {AccountContact} from './AccountContact.tsx';
import {useCustomerAccess} from '../components/CustomerAccessConfig.tsx';
import {customerLoginHref} from '../domain/plotBrowse.ts';
import { BrandLockup } from '../components/BrandLockup.tsx';
import { Icon } from '../components/Icon.tsx';
import { workspaceHome } from '../domain/accountAccess.ts';
import { headerNavigation, type StaffView } from './headerNavigation.ts';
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
function PublicWebsiteLink({labels,onNavigate,globe}:{labels:HeaderLabels;onNavigate?:()=>void;globe?:boolean}){
  return <a href="/#home" onClick={onNavigate}>{globe&&<Icon name="globe"/>}<span>{labels.publicWebsite}</span></a>;
}
export function ProfileMenu({contact,labels=HEADER_LABELS.en,onNavigate,sales}:PublicAccountProps & {sales?:boolean}={}){
  const a=useAuth();if(a.loading)return <span role="status">{labels.checkingAccount}</span>;if(!a.session)return null;const s=a.session;
  return <details className="account-menu" onKeyDown={event=>{if(event.key==='Escape'&&event.currentTarget.open){event.preventDefault();event.stopPropagation();event.currentTarget.open=false;event.currentTarget.querySelector('summary')?.focus();}}}>
    <summary aria-label={labels.accountMenu+': '+s.name}><span className="account-avatar" aria-hidden="true">{s.name.split(/\s+/).map(n=>n[0]).slice(0,2).join('')}</span><span><strong>{s.name}</strong><small>{labels.roles[s.role]}</small></span><span aria-hidden="true">⌄</span></summary>
    <div>
      {contact&&<AccountContact session={s}/>}
      <a onClick={e=>{const menu=e.currentTarget.closest('details');if(menu)menu.open=false;onNavigate?.();}} href={s.role==='customer'?'/portal?entry=customer':workspaceHome(s.role,s.modules)}>
        {sales&&<Icon name="grid"/>}{s.role==='customer'?labels.myAccount:labels.myWorkspace}
      </a>
      <PublicWebsiteLink labels={labels} onNavigate={onNavigate} globe={sales}/>
      <button type="button" onClick={()=>void a.signOut().then(()=>location.assign('/#home')).catch(()=>a.revoke())}>
        {sales&&<Icon name="arrowRight"/>}{labels.signOut}
      </button>
    </div>
  </details>;
}
export function PublicAccountLinks({labels=HEADER_LABELS.en,onNavigate}:PublicAccountProps={}){const a=useAuth(),access=useCustomerAccess(),customerHref=customerLoginHref(location.hash);return a.loading?<span role="status">{labels.checkingAccount}</span>:a.session?<ProfileMenu labels={labels} onNavigate={onNavigate}/>:<>{access.value?.customerLoginEnabled&&<a onClick={onNavigate} href={customerHref}><Icon name="user"/>{labels.customerLogin}</a>}<a onClick={onNavigate} href="/portal?entry=employee"><Icon name="bank"/>{labels.employeeLogin}</a></>;}
export function AccountHeader({active='explore',publicView=false,staffView}:{staffView?:StaffView;active?:string;publicView?:boolean}){
  const [locale,setLocale]=useHeaderLocale();
  const t=(source:string)=>publicText(locale,source);
  useEffect(()=>{document.documentElement.lang=locale;},[locale]);
  const {session:s,loading}=useAuth();
  const [launcher,setLauncher]=useState(false);
  const sales=staffView==='sales'&&!loading&&!!s;
  const {showWebsite,tabs}=headerNavigation(loading?null:s,staffView,publicView);
  const labels=showWebsite&&locale==='en'?{...HEADER_LABELS.en,publicWebsite:'Public Website'}:HEADER_LABELS[locale];
  const admin=!loading&&s?.role==='admin';
  const employee=!loading&&s&&s.role!=='customer'&&!admin?s:null;
  return <>
    <header className={showWebsite&&admin?'account-header admin-account-header':'account-header'}>
      <a className="account-logo" href="/#home" aria-label={labels.brandHome}><BrandLockup/></a>
      <nav aria-label={t('Account navigation')}>
        {showWebsite?<PublicWebsiteLink labels={labels} globe/>:
          <a href="/#explore" aria-current={active==='explore'?'page':undefined}><Icon name="map"/>{t('Explore Plots')}</a>}
        {admin&&sales&&<a href="#sales" aria-current="page">{locale==='en'?'Sales Enquiries':t('Sales enquiries')}</a>}
        {employee&&(publicView?<a href={workspaceHome(employee.role,employee.modules)}>{labels.roles[employee.role]}</a>:
          tabs.map(({id,disabled})=>{
            const label=id==='sales'&&locale==='en'?'Sales Enquiries':t(WORKSPACE_MODULES.find(m=>m.id===id)!.label);
            return disabled
              ?<button key={id} type="button" className="disabled-module" disabled>{label}</button>
              :<a key={id} href={'#'+id} aria-current={active===id?'page':undefined}>
                {id==='workspace'&&<Icon name="layers"/>}{label}
              </a>;
          }))}
        {!loading&&s?.role==='customer'&&<a href="/portal?entry=customer" aria-current={active==='account'?'page':undefined}>
          <Icon name="user"/>{labels.myAccount}{(s.purchaseCount??0)>0&&<span className="nav-count">{s.purchaseCount}</span>}
        </a>}
        {admin&&<button type="button" className="account-launcher-button" onClick={()=>setLauncher(true)}><Icon name="sliders"/>{t('Administration')}</button>}
        {staffView==='inventory'&&admin&&location.hash.startsWith('#workspace')&&<a href="#workspace" aria-current="page"><Icon name="layers"/>{t('Inventory')}</a>}
      </nav>
      <div className="account-header-actions">
        <label className="lp-language">
          <span className="sr-only">{labels.language}</span>{staffView&&<Icon name="globe"/>}
          <select value={locale} onChange={e=>setLocale(e.target.value)}>
            {HEADER_LANGUAGES.map(l=><option key={l.code} value={l.code} lang={l.code}>{l.name}</option>)}
          </select>
          {staffView&&<Icon name="chevron" className="lp-language-chevron"/>}
        </label>
        {loading?<span role="status">{labels.checkingAccount}</span>:s?
          <ProfileMenu key={s.id} sales={sales} contact={sales||staffView==='inventory'} labels={labels}/>:
          staffView==='login'?null:<PublicAccountLinks labels={labels}/>}
      </div>
    </header>
    {launcher&&admin&&<DemoLauncher key={s.id+":"+s.accessRevision} onClose={()=>setLauncher(false)}/>}
  </>;
}
