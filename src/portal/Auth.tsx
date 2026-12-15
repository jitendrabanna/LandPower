import {useCustomerAccess} from '../components/CustomerAccessConfig.tsx';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { api, advanceAuthEpoch, HttpError } from './api.ts';
import type { Session } from './api.ts';
interface Auth {session:Session|null;loading:boolean;notice:string;refresh:()=>Promise<Session|null>;changed:()=>Promise<Session|null>;signOut:()=>Promise<void>;revoke:()=>void}
const Context=createContext<Auth|null>(null);
export function useAuth(){const value=useContext(Context);if(!value)throw Error('Authentication context is required.');return value;}
export function AuthProvider({children}:{children:ReactNode}){
  const access=useCustomerAccess();
  const [session,setSession]=useState<Session|null>(null),[loading,setLoading]=useState(true),[notice,setNotice]=useState('');
  const current=useRef<Session|null>(null),sequence=useRef(0),channel=useRef<BroadcastChannel|null>(null);
  const accept=useCallback((value:Session|null)=>{if(current.current?.id!==value?.id||current.current?.accessRevision!==value?.accessRevision)advanceAuthEpoch();if(JSON.stringify(current.current)===JSON.stringify(value))return;current.current=value;setSession(value);},[]);
  const refresh=useCallback(async()=>{const n=++sequence.current;try{const value=await api<Session>('/session');if(n!==sequence.current)return null;accept(value);setNotice('');return value;}catch(e){if(n===sequence.current){accept(null);setNotice(e instanceof HttpError&&(e.status===401||e.code==='customer_access_off')?'':(e as Error).message);}return null;}finally{if(n===sequence.current)setLoading(false);}},[accept]);
  const revoke=useCallback(()=>{sequence.current++;accept(null);setLoading(false);setNotice('Your session or access changed. Sign in again to continue.');},[accept]);
  useEffect(()=>{
    const guard=sequence;void refresh();const c=new BroadcastChannel('radiant-server-session');channel.current=c;
    const check=()=>{void refresh();};
    c.onmessage=e=>{if(e.data?.type==='access-changed'){if(e.data.id===current.current?.id)check();return;}sequence.current++;accept(null);check();};
    const accountChanged=(e:Event)=>{if((e as CustomEvent).detail?.id===current.current?.id)check();};
    window.addEventListener('land-power-account-changed',accountChanged);
    const visible=()=>{if(document.visibilityState==='visible')check();};
    document.addEventListener('visibilitychange',visible);window.addEventListener('focus',check);window.addEventListener('land-power-customer-access-changed',check);window.addEventListener('land-power-appearance-changed',check);window.addEventListener('pageshow',check);window.addEventListener('land-power-access-revoked',revoke);
    return()=>{guard.current++;c.close();window.removeEventListener('land-power-account-changed',accountChanged);document.removeEventListener('visibilitychange',visible);window.removeEventListener('focus',check);window.removeEventListener('land-power-customer-access-changed',check);window.removeEventListener('land-power-appearance-changed',check);window.removeEventListener('pageshow',check);window.removeEventListener('land-power-access-revoked',revoke);};
  },[accept,refresh,revoke]);
  const changed=async()=>{channel.current?.postMessage('session-changed');return refresh();};
  const signOut=async()=>{await api('/signout',{},current.current?.csrf??'');sequence.current++;accept(null);setLoading(false);setNotice('Signed out.');channel.current?.postMessage('session-changed');};
  return <Context.Provider value={{session:session?.role==='customer'&&access.value?.customerLoginEnabled!==true?null:session,loading,notice,refresh,changed,signOut,revoke}}>{children}</Context.Provider>;
}
