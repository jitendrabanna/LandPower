import {createContext,useCallback,useContext,useEffect,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {api} from '../portal/api.ts';
import {validCustomerAccess} from '../domain/customerAccess.ts';
import type {CustomerAccessSetting} from '../domain/customerAccess.ts';
import {appearanceUpdateEvent,notifyAppearanceChanged} from '../services/galleryUpdates.ts';
type Access={value:CustomerAccessSetting|null;error:string;refresh:()=>Promise<CustomerAccessSetting|null>};
const Context=createContext<Access|null>(null);
export const customerAccessChanged='land-power-customer-access-changed';
export function notifyCustomerAccessChanged(revision:number){notifyAppearanceChanged(revision);window.dispatchEvent(new Event(customerAccessChanged));}
export function useCustomerAccess(){const access=useContext(Context);if(!access)throw Error('Customer access configuration is required.');return access;}
export function CustomerAccessProvider({children}:{children:ReactNode}){
 const [value,setValue]=useState<CustomerAccessSetting|null>(null),[error,setError]=useState(''),sequence=useRef(0);
 const refresh=useCallback(async()=>{const n=++sequence.current;
  try{const result=await api<CustomerAccessSetting>('/public/customer-access');if(!validCustomerAccess(result))throw Error();if(n===sequence.current){setValue(result);setError('');}return result;}
  catch{if(n===sequence.current){setValue(null);setError('Customer access settings could not load. Please retry.');}return null;}
 },[]);
 useEffect(()=>{const guard=sequence;const check=()=>{if(document.visibilityState==='visible')void refresh();};const changed=()=>{setValue(null);void refresh();};void refresh();
  window.addEventListener('focus',check);window.addEventListener('pageshow',check);window.addEventListener('hashchange',check);window.addEventListener('online',check);document.addEventListener('visibilitychange',check);window.addEventListener(appearanceUpdateEvent,changed);window.addEventListener(customerAccessChanged,changed);
  const timer=window.setInterval(check,30000);
  return()=>{guard.current++;clearInterval(timer);window.removeEventListener('focus',check);window.removeEventListener('pageshow',check);window.removeEventListener('hashchange',check);window.removeEventListener('online',check);document.removeEventListener('visibilitychange',check);window.removeEventListener(appearanceUpdateEvent,changed);window.removeEventListener(customerAccessChanged,changed);};
 },[refresh]);
 return <Context.Provider value={{value,error,refresh}}>{children}</Context.Provider>;
}
