import {BookingApprovals} from './BookingApprovals.tsx';
import {AppearanceSettings} from './AppearanceSettings.tsx';
import {ManagementPortal} from './ManagementPortal.tsx';
import {WhatsAppSettings} from './WhatsAppSettings.tsx';
import {SecuritySettings} from './SecuritySettings.tsx';
import {AccountContact} from './AccountContact.tsx';
import {lazy,Suspense,useEffect,useState} from 'react';
import {AdminUsers} from './AdminUsers.tsx';
import {WorkspacePicker} from './DemoLauncher.tsx';
import {ROLE_LABELS,workspaceRoute,workspaceModule,workspaceDefault,workspaceOrder} from '../domain/accountAccess.ts';
import {WORKSPACE_MODULES} from '../domain/workspaceModules.ts';
import {GalleryManager} from './GalleryManager.tsx';
import {SignedIn} from './Portal.tsx';
import {SalesInbox} from './SalesInbox.tsx';
import {WebsiteWorkspace} from './WebsiteWorkspace.tsx';
import {useMarketingText} from './useMarketingText.ts';
import type {Session} from './api.ts';
import './marketing-pages.css';
const InventoryWorkspace=lazy(()=>import('./InventoryWorkspace.tsx'));
const InventoryApprovals=lazy(()=>import('./InventoryApprovals.tsx'));
function destination(){return workspaceRoute(location.hash);}
export function AdminWorkspace({session,onRevoked}:{session:Session;onRevoked:()=>void}){
 const t=useMarketingText(),[route,setRoute]=useState(destination),module=workspaceModule(route),home=workspaceDefault(session),allowed=workspaceOrder(session).map(id=>WORKSPACE_MODULES.find(m=>m.id===id)!),admin=session.role==='admin';
 useEffect(()=>{
  const change=(event:HashChangeEvent)=>{
   const previous=new URL(event.oldURL||location.href);
   if(previous.hash.split('/')[0]==='#administration'&&destination()!=='administration'&&
       !window.dispatchEvent(new Event('land-power-admin-leave',{cancelable:true}))){
    history.replaceState(history.state,'',previous);
    return;
   }
   setRoute(destination());
  };
  window.addEventListener('hashchange',change);
  return()=>window.removeEventListener('hashchange',change);
 },[]);
 const gallery=['admin','marketing'].includes(session.role)&&session.modules.includes('campaigns');
 const marketing=['campaigns','website-content','gallery'].includes(route)&&['marketing','admin'].includes(session.role);
 const administration=admin&&session.modules.includes('administration');
 const records=['admin','sales'].includes(session.role)&&session.modules.includes('sales')&&session.permissions?.includes('sales:change');
 const unsupported=!module&&!['overview','appearance','booking-approvals','inventory-approvals','security','whatsapp','gallery','server-records'].includes(route);
 const denied=unsupported||module&&!session.modules.includes(module)
   || (route==='administration'||route==='appearance'||route==='booking-approvals')&&!administration
   || route==='inventory-approvals'&&(!administration||!session.modules.includes('workspace'))
   || route==='security'&&!session.canManageBotProtection
   || route==='whatsapp'&&!session.canManageWhatsApp
   || route==='gallery'&&!gallery
   || route==='server-records'&&!records;
 if(!admin&&!allowed.length)return <section className="portal-card">
  <h1>{t('No workspace assigned')}</h1><p role="status">{t('Need help? Contact your administrator.')}</p>
 </section>;
 return <div data-marketing={marketing||undefined} data-marketing-only={marketing&&!admin&&allowed.every(m=>['campaigns','website-content'].includes(m.id))&&!session.canManageBotProtection&&!session.canManageWhatsApp||undefined} data-inventory={route==='inventory-approvals'?'only':module==='workspace'?(admin||allowed.length===1&&!session.canManageBotProtection&&!session.canManageWhatsApp?'only':'multiple'):undefined} data-sales={module==='sales'} data-admin={admin} className="admin-workspace">{!admin&&<aside className="admin-sidebar"><a href={'#'+(home)} className="admin-home">{t(ROLE_LABELS[session.role])}</a><nav aria-label={t('Assigned workspaces')}>{session.canManageBotProtection&&<a href="#security" aria-current={route==='security'?'page':undefined}>{t('Security settings')}</a>}{session.canManageWhatsApp&&<a href="#whatsapp" aria-current={route==='whatsapp'?'page':undefined}>{t('WhatsApp settings')}</a>}{allowed.map(m=><a key={m.id} href={'#'+m.id} aria-current={module===m.id?'page':undefined}>{t(m.label)}</a>)}{gallery&&<a href="#gallery">{t('Venture photographs')}</a>}{records&&<a href="#server-records">{t('Customers & reservations')}</a>}</nav></aside>}<div className="admin-content">
 {module!=='sales'&&<div className="admin-identity"><strong>{session.name}</strong><a href="/" target="_blank" rel="noreferrer">{t('Public website')}</a></div>}
 {!denied&&(module||route==='server-records'||route==='gallery')&&!['management','administration','sales','workspace'].includes(module??'')&&<AccountContact session={session}/>}
 {!denied&&marketing&&<nav className="portal-tabs" aria-label={t('Marketing sections')}>{session.modules.includes('campaigns')&&<a href="#campaigns" aria-current={route==='campaigns'?'page':undefined}>{t('Campaigns')}</a>}{session.modules.includes('website-content')&&<a href="#website-content" aria-current={route==='website-content'?'page':undefined}>{t('Website content')}</a>}{gallery&&<a href="#gallery" aria-current={route==='gallery'?'page':undefined}>{t('Venture photographs')}</a>}</nav>}
 {denied?<p role="alert">{t('Your current access cannot open this workspace. Choose an assigned module.')} <a href={'#'+home}>{t('My workspace')}</a></p>
  :route==='inventory-approvals'?<Suspense fallback={<p role="status">{t('Loading…')}</p>}><InventoryApprovals key={session.id+':'+session.accessRevision} session={session} onRevoked={onRevoked}/></Suspense>
  :route==='booking-approvals'?<BookingApprovals key={session.id+':'+session.accessRevision} session={session} onRevoked={onRevoked}/>
  :route==='appearance'?<AppearanceSettings key={session.id+':'+session.accessRevision} session={session}/>
  :route==='whatsapp'?<WhatsAppSettings session={session}/>
  :route==='security'?<SecuritySettings session={session}/>
  :module==='administration'?<AdminUsers session={session}/>
  :module==='sales'?<SalesInbox session={session} onRevoked={onRevoked}/>
  :module==='workspace'?<Suspense fallback={<p role="status">{t('Loading…')}</p>}><InventoryWorkspace key={session.id+':'+session.accessRevision} session={session} onRevoked={onRevoked}/></Suspense>
  :module==='management'?<ManagementPortal key={session.id+':'+session.accessRevision} session={session} onRevoked={onRevoked}/>
  :module?<WebsiteWorkspace key={module} session={session} module={module} onRevoked={onRevoked}/>
  :route==='gallery'?<GalleryManager session={session} onRevoked={onRevoked}/>
  :route==='server-records'?<SignedIn session={session} onRevoked={onRevoked}/>
  :<WorkspacePicker session={session}/>}
 </div></div>;
}
