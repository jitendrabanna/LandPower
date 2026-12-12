import {useEffect,useRef,useState} from 'react';
import type {CSSProperties} from 'react';
import {demandModule} from '../services/demand.ts';
import {useDemand} from './useDeferredContent.ts';
import {Icon} from './Icon.tsx';
import {useHeaderLocale} from './useHeaderLocale.ts';
import {chatText} from '../domain/chatLocale.ts';
import {useAuth} from '../portal/Auth.tsx';
import '../chatbot.css';
const panelModule=demandModule(()=>import('./GuidedAssistant.tsx'),'GuidedAssistant');
export function ChatLauncher({hash}:{hash:string}){
  const [language]=useHeaderLocale(),{session}=useAuth(),[started,setStarted]=useState(false),[open,setOpen]=useState(false),[blocked,setBlocked]=useState(false),[viewport,setViewport]=useState({height:0,bottom:0});
  const launcher=useRef<HTMLButtonElement>(null);
  const panel=useDemand(panelModule,started);
  useEffect(()=>{const check=()=>setBlocked(!!document.querySelector('dialog[open]'));const observer=new MutationObserver(check);observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});check();return()=>observer.disconnect();},[]);
  useEffect(()=>{const v=window.visualViewport,resize=()=>setViewport({height:v?.height??innerHeight,bottom:Math.max(0,innerHeight-(v?.height??innerHeight)-(v?.offsetTop??0))});resize();v?.addEventListener('resize',resize);v?.addEventListener('scroll',resize);window.addEventListener('resize',resize);return()=>{v?.removeEventListener('resize',resize);v?.removeEventListener('scroll',resize);window.removeEventListener('resize',resize);};},[]);
  const close=()=>{setOpen(false);launcher.current?.focus();};
  return <div className="chat-widget" style={{'--chat-height':(viewport.height||800)+'px','--chat-keyboard':viewport.bottom+'px'} as CSSProperties}>
    <button ref={launcher} type="button" className="chat-launcher" hidden={blocked} aria-label={chatText(language,open?'close':'open')} aria-expanded={open} aria-controls={started?'land-power-assistant':undefined} onClick={()=>{setStarted(true);setOpen(v=>!v);}}><Icon name="chat"/></button>
    {started&&(panel.value?<panel.value.GuidedAssistant key={(session?.id??'guest')+':'+(session?.accessRevision??0)+':'+(session?.role??'guest')} hash={hash} open={open} blocked={blocked} onClose={close} launcher={launcher}/>:open&&!blocked?<aside className="chat-load-error" role="status">{chatText(language,panel.failed?'panelFailure':'loadingPanel')}{panel.failed&&<button onClick={panel.retry}>{chatText(language,'retry')}</button>}</aside>:null)}
  </div>;
}
