import {useCustomerAccess} from '../components/CustomerAccessConfig.tsx';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { api, advanceAuthEpoch, HttpError } from './api.ts';
import type { Session } from './api.ts';
interface Auth {
 session:Session|null;loading:boolean;checking:boolean;unavailable:boolean;notice:string;
 refresh:()=>Promise<Session|null>;changed:()=>Promise<Session|null>;signOut:()=>Promise<void>;revoke:()=>void;
}
const Context=createContext<Auth|null>(null);
export function useAuth(){const value=useContext(Context);if(!value)throw Error('Authentication context is required.');return value;}
const expired='Your session or access changed. Sign in again to continue.';

export function AuthProvider({children}:{children:ReactNode}){
  const access=useCustomerAccess();
  const [session,setSession]=useState<Session|null>(null),[loading,setLoading]=useState(true),[notice,setNotice]=useState('');
  const [checking,setChecking]=useState(false),[unavailable,setUnavailable]=useState(false);
  const current=useRef<Session|null>(null),sequence=useRef(0),channel=useRef<BroadcastChannel|null>(null);
  const pending=useRef<Promise<Session|null>|null>(null);
  const accept=useCallback((value:Session|null)=>{
    const previous=current.current;
    if(previous?.id!==value?.id||previous?.accessRevision!==value?.accessRevision||previous?.csrf!==value?.csrf){
      advanceAuthEpoch();
      // A new employee must not inherit another user's enquiry or workspace.
      if(previous&&previous.role!=='customer'&&previous.id!==value?.id&&location.pathname==='/portal'){
        history.replaceState(null,'',location.pathname+location.search);
      }
    }
    if(JSON.stringify(previous)===JSON.stringify(value))return;
    current.current=value;setSession(value);
  },[]);
  const invalidate=useCallback(()=>{
    sequence.current++;pending.current=null;accept(null);
    setChecking(false);setUnavailable(false);setLoading(false);
  },[accept]);
  const refresh=useCallback((afterLogin=false)=>{
    if(pending.current)return pending.current;
    const n=++sequence.current;
    setChecking(true);
    pending.current=api<Session>('/session').then(value=>{
      if(n!==sequence.current)return null;
      accept(value);setUnavailable(false);setNotice('');
      return value;
    }).catch(e=>{
      if(n!==sequence.current)return null;
      const wasSignedIn=!!current.current;
      accept(null);
      if(e instanceof HttpError&&(e.status===401||e.code==='customer_access_off')){
        setUnavailable(false);
        if(wasSignedIn||afterLogin)setNotice(expired);
      }else{
        setUnavailable(true);setNotice('');
      }
      return null;
    }).finally(()=>{
      if(n===sequence.current){pending.current=null;setChecking(false);setLoading(false);}
    });
    return pending.current;
  },[accept]);

  // Older workspace callbacks also signal ambiguous access failures. Verify
  // the session once, without treating a module denial as a sign-out.
  const revoke=useCallback(()=>{if(current.current)void refresh();},[refresh]);
  useEffect(()=>{
    const guard=sequence,flight=pending;
    const c=typeof BroadcastChannel==='undefined'?null:new BroadcastChannel('radiant-server-session');
    channel.current=c;
    const check=()=>{void refresh();};
    const lost=()=>{if(current.current){invalidate();setNotice(expired);}};
    const revalidateAccess=()=>{
      // A record-only edit need not change the session or discard the active route.
      guard.current++;flight.current=null;check();
    };
    if(c)c.onmessage=e=>{
      if(e.data?.type==='access-changed'){
        if(e.data.id===current.current?.id)revalidateAccess();
      }else if(e.data==='session-changed'){invalidate();setLoading(true);check();}
    };
    const accountChanged=(e:Event)=>{if((e as CustomEvent).detail?.id===current.current?.id)revalidateAccess();};
    const visible=()=>{if(document.visibilityState==='visible')check();};
    window.addEventListener('land-power-account-changed',accountChanged);
    document.addEventListener('visibilitychange',visible);
    window.addEventListener('focus',check);
    window.addEventListener('land-power-customer-access-changed',check);
    window.addEventListener('land-power-appearance-changed',check);
    window.addEventListener('pageshow',check);
    window.addEventListener('land-power-access-revoked',lost);
    check();
    return()=>{
      guard.current++;flight.current=null;c?.close();
      window.removeEventListener('land-power-account-changed',accountChanged);
      document.removeEventListener('visibilitychange',visible);
      window.removeEventListener('focus',check);
      window.removeEventListener('land-power-customer-access-changed',check);
      window.removeEventListener('land-power-appearance-changed',check);
      window.removeEventListener('pageshow',check);
      window.removeEventListener('land-power-access-revoked',lost);
    };
  },[refresh,invalidate]);
  const changed=async()=>{
    invalidate();setLoading(true);
    channel.current?.postMessage('session-changed');
    return refresh(true);
  };
  const signOut=async()=>{
    await api('/signout',{},current.current?.csrf??'');
    invalidate();setNotice('Signed out.');channel.current?.postMessage('session-changed');
  };
  const visible=session?.role==='customer'&&access.value?.customerLoginEnabled!==true?null:session;
  return <Context.Provider value={{session:visible,loading,checking,unavailable,notice,refresh,changed,signOut,revoke}}>{children}</Context.Provider>;
}
