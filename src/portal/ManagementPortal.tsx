import {useEffect,useState,useSyncExternalStore} from 'react';
import {ManagementWorkspace} from '../components/Management.tsx';
import type {DemoStore} from '../persistence/demoStorage.ts';
import type {Session} from './api.ts';
import {workspaceStore} from './workspaceStore.ts';

/** Reconnect the protected reporting surface without changing the signed-in shell. */
export function ManagementPortal({session,onRevoked}:{session:Session;onRevoked:()=>void}){
  const [store,setStore]=useState<DemoStore|null>(null),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
  useEffect(()=>{let active=true;setFailed(false);setStore(null);void workspaceStore(session,'management',onRevoked).then(s=>{if(active)setStore(s);}).catch(()=>{if(active)setFailed(true);});return()=>{active=false;};},[session.id,session.accessRevision,session.csrf,onRevoked,retry,session]);
  if(!store)return <section className="management-workspace"><h1>Management dashboard</h1><p role={failed?'alert':'status'}>{failed?'The protected workspace could not load.':'Loading the saved snapshot…'}</p>{failed&&<button className="button secondary" onClick={()=>setRetry(n=>n+1)}>Retry</button>}</section>;
  return <ConnectedManagement store={store} canExport={session.permissions?.includes('management:export')===true}/>;
}
function ConnectedManagement({store,canExport}:{store:DemoStore;canExport:boolean}){
  const state=useSyncExternalStore(store.subscribe,store.getSnapshot);
  return <ManagementWorkspace state={state.data} store={store} canExport={canExport} onCustomer={()=>{}} onControls={()=>{}}/>;
}
