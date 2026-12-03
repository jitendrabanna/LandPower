import { useEffect, useRef, useState } from 'react';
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
  const [route,setRoute]=useState(destination),[store,setStore]=useState<DemoStore|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  const cache=useRef(new Map<WorkspaceModule,DemoStore>()),acceptedHash=useRef(location.hash),module=moduleFor(route);
  useEffect(()=>{const change=()=>{const target=location.hash;if(target===acceptedHash.current)return;const proceed=()=>{location.hash=target;};if(!window.dispatchEvent(new CustomEvent('radiant-workspace-navigate',{cancelable:true,detail:proceed}))){history.replaceState(null,'',location.pathname+location.search+acceptedHash.current);return;}acceptedHash.current=target;setRoute(destination());};window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change);},[]);
  useEffect(()=>{let active=true;setError('');setStore(null);if(module){void (async()=>{try{let next=cache.current.get(module);if(next)await next.remote!.refresh();else{next=await workspaceStore(session,module,onRevoked);cache.current.set(module,next);}if(active)setStore(next);}catch(e){if(active)setError((e as Error).message);}})();}return()=>{active=false;};},[module,session,onRevoked,retry]);
  return <div className="admin-workspace"><aside className="admin-sidebar"><a href="#overview" className="admin-home">Admin Overview</a><nav aria-label="Administrator modules">{WORKSPACE_MODULES.map(m=><a key={m.id} href={'#'+m.id} aria-current={module===m.id?'page':undefined}>{m.label}</a>)}<a href="#gallery" aria-current={route==='gallery'?'page':undefined}>Marketing gallery</a><a href="#server-records" aria-current={route==='server-records'?'page':undefined}>Customers & reservations</a></nav></aside><div className="admin-content"><div className="admin-identity"><div><strong>{session.name}</strong><span>Administrator · authenticated account</span></div><a href="/" target="_blank" rel="noreferrer">View customer site ↗</a></div>
    {module?(error?<section className="portal-card" role="alert"><h1>Workspace unavailable</h1><p>{error}</p><button className="button secondary" onClick={()=>setRetry(n=>n+1)}>Retry</button></section>:store&&cache.current.get(module!)===store?<App key={module} store={store}/>:<p role="status">Loading authorised workspace…</p>):route==='gallery'?<GalleryManager session={session} onRevoked={onRevoked}/>:route==='server-records'?<SignedIn session={session} onRevoked={onRevoked}/>:<section className="admin-overview"><span className="eyebrow">LAND POWER · ADMINISTRATION</span><h1>Admin Overview</h1><p>One account. Every workspace. Choose where to continue.</p><div className="admin-module-grid">{[...WORKSPACE_MODULES,{id:'gallery',label:'Marketing gallery',description:'Persistent venture photography, captions and publication.'},{id:'server-records',label:'Customers & reservations',description:'Customer records, activation codes, projects and reservations.'}].map((m,i)=><a key={m.id} href={'#'+m.id}><span className="module-index">{String(i+1).padStart(2,'0')}</span><h2>{m.label}</h2><p>{m.description}</p><span>Open workspace →</span></a>)}</div><div className="admin-boundary"><h2>Customer access stays personal</h2><p>Customer actions require the customer’s own sign-in. Payment, bank consent and registration requirements remain in force. River Oaks transactions and provider events remain explicitly simulated.</p><a href="/portal?entry=customer" target="_blank" rel="noreferrer">Customer sign-in entry</a><p>Demo Controls are available in the separate <a href="/#explore" target="_blank" rel="noreferrer">browser simulation</a>. Its prepared team identities do not grant account access.</p></div></section>}
  </div></div>;
}
