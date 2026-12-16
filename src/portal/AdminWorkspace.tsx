import {BookingApprovals} from './BookingApprovals.tsx';
import {AppearanceSettings} from './AppearanceSettings.tsx';
import {ManagementPortal} from './ManagementPortal.tsx';
import {WhatsAppSettings} from './WhatsAppSettings.tsx';
import {SecuritySettings} from './SecuritySettings.tsx';
import {AccountContact} from './AccountContact.tsx';
import {lazy,Suspense,useEffect,useState} from 'react';
import {AdminUsers} from './AdminUsers.tsx';
import {WorkspacePicker} from './DemoLauncher.tsx';
import {ROLE_LABELS} from '../domain/accountAccess.ts';
import {WORKSPACE_MODULES} from '../domain/workspaceModules.ts';
import type {WorkspaceModule} from '../domain/workspaceModules.ts';
import {GalleryManager} from './GalleryManager.tsx';
import {SignedIn} from './Portal.tsx';
import {SalesInbox} from './SalesInbox.tsx';
import {WebsiteWorkspace} from './WebsiteWorkspace.tsx';
import {useMarketingText} from './useMarketingText.ts';
import type {Session} from './api.ts';
import './marketing-pages.css';
const InventoryWorkspace=lazy(()=>import('./InventoryWorkspace.tsx'));
const InventoryApprovals=lazy(()=>import('./InventoryApprovals.tsx'));
function destination(){return location.hash.slice(1).split('/')[0]||'overview';}
function moduleFor(route:string):WorkspaceModule|undefined{const related:Record<string,WorkspaceModule>={quotation:'sales','document-summary':'documents','handover-summary':'registration','instalment-receipt':'collections',receipt:'collections'};return WORKSPACE_MODULES.find(m=>m.id===route)?.id??related[route];}
export function AdminWorkspace({session,onRevoked}:{session:Session;onRevoked:()=>void}){
 const t=useMarketingText(),[route,setRoute]=useState(destination),module=moduleFor(route),allowed=WORKSPACE_MODULES.filter(m=>session.modules.includes(m.id)),admin=session.role==='admin';
 useEffect(()=>{
  if(!location.hash&&!admin&&session.modules[0])location.hash=session.modules[0];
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
 },[admin,session.modules]);
 const gallery=['admin','marketing'].includes(session.role)&&session.modules.includes('campaigns');
 const marketing=['campaigns','website-content','gallery'].includes(route)&&['marketing','admin'].includes(session.role);
 const administration=admin&&session.modules.includes('administration');
 const records=['admin','sales'].includes(session.role)&&session.modules.includes('sales');
 const denied=module&&!session.modules.includes(module)
   || (route==='administration'||route==='appearance'||route==='booking-approvals')&&!administration
   || route==='inventory-approvals'&&(!administration||!session.modules.includes('workspace'))
   || route==='security'&&!session.canManageBotProtection
   || route==='whatsapp'&&!session.canManageWhatsApp
   || route==='gallery'&&!gallery
   || route==='server-records'&&!records;
 return <div data-marketing={marketing||undefined} data-marketing-only={marketing&&!admin&&allowed.every(m=>['campaigns','website-content'].includes(m.id))&&!session.canManageBotProtection&&!session.canManageWhatsApp||undefined} data-inventory={route==='inventory-approvals'?'only':module==='workspace'?(admin||allowed.length===1&&!session.canManageBotProtection&&!session.canManageWhatsApp?'only':'multiple'):undefined} data-sales={module==='sales'} data-admin={admin} className="admin-workspace">{!admin&&<aside className="admin-sidebar"><a href={'#'+(session.modules[0]??'overview')} className="admin-home">{t(ROLE_LABELS[session.role])}</a><nav aria-label={t('Assigned workspaces')}>{session.canManageBotProtection&&<a href="#security" aria-current={route==='security'?'page':undefined}>{t('Security settings')}</a>}{session.canManageWhatsApp&&<a href="#whatsapp" aria-current={route==='whatsapp'?'page':undefined}>{t('WhatsApp settings')}</a>}{allowed.map(m=><a key={m.id} href={'#'+m.id} aria-current={module===m.id?'page':undefined}>{t(m.label)}</a>)}{gallery&&<a href="#gallery">{t('Venture photographs')}</a>}{records&&<a href="#server-records">{t('Customers & reservations')}</a>}</nav></aside>}<div className="admin-content"><div className="admin-identity"><strong>{session.name}</strong><a href="/" target="_blank" rel="noreferrer">{t('Public website')}</a></div>
 {!denied&&(module||route==='server-records'||route==='gallery')&&!['management','administration','sales','workspace'].includes(module??'')&&<AccountContact session={session}/>}
 {!denied&&marketing&&<nav className="portal-tabs" aria-label={t('Marketing sections')}>{session.modules.includes('campaigns')&&<a href="#campaigns" aria-current={route==='campaigns'?'page':undefined}>{t('Campaigns')}</a>}{session.modules.includes('website-content')&&<a href="#website-content" aria-current={route==='website-content'?'page':undefined}>{t('Website content')}</a>}{gallery&&<a href="#gallery" aria-current={route==='gallery'?'page':undefined}>{t('Venture photographs')}</a>}</nav>}
 {denied?<p role="alert">{t('Your current access cannot open this workspace. Choose an assigned module.')}</p>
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
