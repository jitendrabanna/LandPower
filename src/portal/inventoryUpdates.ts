import {useEffect,useRef,useSyncExternalStore} from 'react';
import {notifySalesChange} from './SalesOwner.tsx';

const channelName='land-power-inventory';
export function announceChange(live:boolean){
 if(live)notifySalesChange('',true);
 if(typeof BroadcastChannel==='undefined')return;
 const channel=new BroadcastChannel(channelName);
 channel.postMessage('refresh');channel.close();
}
function watchRoute(f:()=>void){
 window.addEventListener('hashchange',f);
 return ()=>window.removeEventListener('hashchange',f);
}
export function useInventoryRoute(refresh:()=>void){
 const reference=useSyncExternalStore(watchRoute,()=>location.hash.split('/')[1]??'');
 const callback=useRef(refresh);
 callback.current=refresh;
 useEffect(()=>{
  const update=()=>callback.current();
  const channel=typeof BroadcastChannel==='undefined'?null:new BroadcastChannel(channelName);
  if(channel)channel.onmessage=update;
  window.addEventListener('focus',update);
  return()=>{channel?.close();window.removeEventListener('focus',update);};
 },[]);
 return reference;
}
