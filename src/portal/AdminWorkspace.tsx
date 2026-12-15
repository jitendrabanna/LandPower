import {AppearanceSettings} from './AppearanceSettings.tsx';
import {ManagementPortal} from './ManagementPortal.tsx';
import {WhatsAppSettings} from './WhatsAppSettings.tsx';
import {SecuritySettings} from './SecuritySettings.tsx';
import {AccountContact} from './AccountContact.tsx';
import {useEffect,useState} from 'react';
import {AdminUsers} from './AdminUsers.tsx';
import {ADMIN_GROUPS} from './DemoLauncher.tsx';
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
function destination(){return location.hash.slice(1).split('/')[0]||'overview';}
function moduleFor(route:string):WorkspaceModule|undefined{const related:Record<string,WorkspaceModule>={quotation:'sales','document-summary':'documents','handover-summary':'registration','instalment-receipt':'collections',receipt:'collections'};return WORKSPACE_MODULES.find(m=>m.id===route)?.id??related[route];}
export function AdminWorkspace({session,onRevoked}:{session:Session;onRevoked:()=>void}){
 const t=useMarketingText(),[route,setRoute]=useState(destination),module=moduleFor(route),allowed=WORKSPACE_MODULES.filter(m=>session.modules.includes(m.id)),admin=session.role==='admin';
 useEffect(()=>{if(!location.hash&&!admin&&session.modules[0])location.hash=session.modules[0];const change=()=>setRoute(destination());window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change);},[admin,session.modules]);
 const gallery=['admin','marketing'].includes(session.role)&&session.modules.includes('campaigns');
 const marketing=['campaigns','website-content','gallery'].includes(route)&&['marketing','admin'].includes(session.role);
 return <div data-marketing={marketing||undefined} data-marketing-only={marketing&&!admin&&allowed.every(m=>['campaigns','website-content'].includes(m.id))&&!session.canManageBotProtection&&!session.canManageWhatsApp||undefined} data-sales={module==='sales'} data-admin={admin} className="admin-workspace"><aside className="admin-sidebar"><a href={admin?'#overview':'#'+(session.modules[0]??'overview')} className="admin-home">{t(admin?'Administration':ROLE_LABELS[session.role])}</a><nav aria-label={t('Assigned workspaces')}>{admin&&<a href="#appearance" aria-current={route==='appearance'?'page':undefined}>{t('Website settings')}</a>}{session.canManageBotProtection&&<a href="#security" aria-current={route==='security'?'page':undefined}>{t('Security settings')}</a>}{session.canManageWhatsApp&&<a href="#whatsapp" aria-current={route==='whatsapp'?'page':undefined}>{t('WhatsApp settings')}</a>}{allowed.map(m=><a key={m.id} href={'#'+m.id} aria-current={module===m.id?'page':undefined}>{t(m.label)}</a>)}{gallery&&<a href="#gallery">{t('Venture photographs')}</a>}{['admin','sales'].includes(session.role)&&<a href="#server-records">{t('Customers & reservations')}</a>}</nav></aside><div className="admin-content"><div className="admin-identity"><strong>{session.name}</strong><a href="/" target="_blank" rel="noreferrer">{t('Public website')}</a></div>
 {!['security','whatsapp','appearance','management'].includes(route)&&<AccountContact session={session}/>}
 {marketing&&<nav className="portal-tabs" aria-label={t('Marketing sections')}>{session.modules.includes('campaigns')&&<a href="#campaigns" aria-current={route==='campaigns'?'page':undefined}>{t('Campaigns')}</a>}{session.modules.includes('website-content')&&<a href="#website-content" aria-current={route==='website-content'?'page':undefined}>{t('Website content')}</a>}{gallery&&<a href="#gallery" aria-current={route==='gallery'?'page':undefined}>{t('Venture photographs')}</a>}</nav>}
 {route==='appearance'?<AppearanceSettings key={session.id+':'+session.accessRevision} session={session}/>:route==='whatsapp'?<WhatsAppSettings session={session}/>:route==='security'?<SecuritySettings session={session}/>:module==='administration'&&admin?<AdminUsers session={session}/>:module&&!session.modules.includes(module)?<p role="alert">{t('Your current access cannot open this workspace. Choose an assigned module.')}</p>:module==='sales'?<SalesInbox session={session} onRevoked={onRevoked}/>:module==='management'?<ManagementPortal key={session.id+':'+session.accessRevision} session={session} onRevoked={onRevoked}/>:module?<WebsiteWorkspace key={module} session={session} module={module} onRevoked={onRevoked}/>:route==='gallery'&&gallery?<GalleryManager session={session} onRevoked={onRevoked}/>:route==='server-records'&&['admin','sales'].includes(session.role)?<SignedIn session={session} onRevoked={onRevoked}/>:<section className="au-overview"><h1>{t('Workspace')}</h1><div className="au-launcher-grid">{admin&&<article><h2>{t('Website settings')}</h2><a href="#appearance">{t('Open workspace')}</a></article>}{session.canManageBotProtection&&<article><h2>{t('Security settings')}</h2><a href="#security">{t('Open workspace')}</a></article>}{session.canManageWhatsApp&&<article><h2>{t('WhatsApp settings')}</h2><a href="#whatsapp">{t('Open workspace')}</a></article>}{ADMIN_GROUPS.filter(g=>allowed.some(m=>m.id===g.route)).map(g=><article key={g.route}><h2>{t(g.name)}</h2><a href={'#'+g.route}>{t('Open workspace')}</a></article>)}</div></section>}
 </div></div>;
}
