import { useEffect,useRef,useState } from 'react';
import { ServerDemoControls } from './ServerDemoControls.tsx';
import { AdminUsers } from './AdminUsers.tsx';
import { DemoLauncher,ADMIN_GROUPS } from './DemoLauncher.tsx';
import { ROLE_LABELS } from '../domain/accountAccess.ts';
import { App } from '../App.tsx';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { WORKSPACE_MODULES } from '../domain/workspaceModules.ts';
import type { WorkspaceModule } from '../domain/workspaceModules.ts';
import { workspaceStore } from './workspaceStore.ts';
import { GalleryManager } from './GalleryManager.tsx';
import { SignedIn } from './Portal.tsx';
import type { Session } from './api.ts';

function destination(){return location.hash.slice(1).split('/')[0]||'overview';}
function moduleFor(route:string):WorkspaceModule|undefined{
  const related:Record<string,WorkspaceModule>={quotation:'sales','document-summary':'documents','handover-summary':'registration','instalment-receipt':'collections',receipt:'collections'};
  return WORKSPACE_MODULES.find(m=>m.id===route)?.id??related[route];
}
export function AdminWorkspace({session,onRevoked}:{session:Session;onRevoked:()=>void}){
  const [launcher,setLauncher]=useState(false),[route,setRoute]=useState(()=>destination()==='overview'&&session.role!=='admin'?(session.modules[0]??'overview'):destination()),[store,setStore]=useState<DemoStore|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  const cache=useRef(new Map<WorkspaceModule,DemoStore>()),acceptedHash=useRef(location.hash),module=moduleFor(route),allowed=WORKSPACE_MODULES.filter(m=>session.modules.includes(m.id)),admin=session.role==='admin';
  useEffect(()=>{if(!location.hash&&session.role!=='admin'&&session.modules[0])location.hash=session.modules[0];},[session.role,session.modules]);
  useEffect(()=>{const change=()=>{const target=location.hash;if(target===acceptedHash.current)return;const proceed=()=>{location.hash=target;};if(!window.dispatchEvent(new CustomEvent('radiant-workspace-navigate',{cancelable:true,detail:proceed}))){history.replaceState(null,'',location.pathname+location.search+acceptedHash.current);return;}acceptedHash.current=target;setRoute(destination());};window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change);},[]);
  const latestSession=useRef(session);latestSession.current=session;
  useEffect(()=>{const session=latestSession.current;let active=true;setError('');setStore(null);if(module&&module!=='administration'&&session.modules.includes(module)){void (async()=>{try{let next=cache.current.get(module);if(next)await next.remote!.refresh();else{next=await workspaceStore(session,module,onRevoked);cache.current.set(module,next);}if(active)setStore(next);}catch(e){if(active)setError((e as Error).message);}})();}return()=>{active=false;};},[module,session.id,session.accessRevision,session.role,session.csrf,onRevoked,retry]);
  return <div data-admin={admin} className={'admin-workspace'+(admin&&(module==='administration'||route==='overview')?' admin-user-route':'')}><aside className="admin-sidebar"><a href={admin?'#overview':'#'+(session.modules[0]??'overview')} className="admin-home">{admin?'Demo Controls':ROLE_LABELS[session.role]+' workspace'}</a><nav aria-label="Assigned workspaces">{allowed.map(m=><a key={m.id} href={'#'+m.id} aria-current={module===m.id?'page':undefined}>{m.label}</a>)}{['admin','marketing'].includes(session.role)&&<a href="#gallery">Venture photographs</a>}{['admin','sales'].includes(session.role)&&<a href="#server-records">Customers & reservations</a>}</nav></aside><div className="admin-content"><div className="admin-identity"><div><strong>{session.name}</strong><span>{ROLE_LABELS[session.role]} · authenticated account</span></div><a href="/" target="_blank" rel="noreferrer">View customer site ↗</a></div>
    {module==='administration'&&admin?<AdminUsers session={session}/>:module&&!session.modules.includes(module)?<p role="alert">Your current access cannot open this workspace. Choose an assigned module.</p>:module?(error?<section className="portal-card" role="alert"><h1>Workspace unavailable</h1><p>{error}</p><button className="button secondary" onClick={()=>setRetry(n=>n+1)}>Retry</button></section>:store&&cache.current.get(module)===store?<div className="authenticated-module">{session.role!=='admin'&&!session.permissions?.includes(module+':change')&&module!=='management'&&<p className="au-feedback">Read-only access. Changes are disabled by the server.</p>}<App key={module} store={store}/></div>:<p role="status">Loading authorised workspace…</p>):route==='gallery'&&['admin','marketing'].includes(session.role)?<GalleryManager key={session.id+':'+session.accessRevision} session={session} onRevoked={onRevoked}/>:route==='server-records'&&['admin','sales'].includes(session.role)?<SignedIn session={session} onRevoked={onRevoked}/>:!admin?<p role="alert">No permitted workspace is selected. Explore Plots remains available.</p>:<section className="au-overview"><span className="eyebrow">ADMIN WORKSPACE</span><h1>Welcome, {session.name}</h1><p>Open a workspace or manage your team.</p><button className="button primary" onClick={()=>setLauncher(true)}>Open Demo Controls</button><div className="au-launcher-grid">{ADMIN_GROUPS.map(g=><article key={g.route}><h2>{g.name}</h2><p>{g.description}</p><a href={'#'+g.route}>Open workspace</a></article>)}</div><ServerDemoControls session={session}/></section>}
  </div>{launcher&&admin&&<DemoLauncher onClose={()=>setLauncher(false)}/>}</div>;
}
