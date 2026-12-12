import {useEffect,useRef,useState} from 'react';
import {api} from '../portal/api.ts';
import {registerVerification} from '../services/botClient.ts';
import type {BotPolicy} from '../domain/botProtection.ts';
import {usePublicText} from './usePublicText.ts';
import {useHeaderLocale} from './useHeaderLocale.ts';
import '../bot-protection.css';

type Turnstile={render:(container:HTMLElement,options:Record<string,unknown>)=>string;remove:(id:string)=>void;reset:(id:string)=>void};
declare global {interface Window {turnstile?:Turnstile}}
let loader:Promise<Turnstile>|null=null;
function loadWidget(){
 if(window.turnstile)return Promise.resolve(window.turnstile);
 if(loader)return loader;
 loader=new Promise<Turnstile>((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;script.defer=true;
  const timer=setTimeout(()=>failed(),12000);
  function failed(){clearTimeout(timer);script.remove();loader=null;reject(Error('Verification could not load. Please retry.'));}
  script.onerror=failed;script.onload=()=>{clearTimeout(timer);if(window.turnstile)resolve(window.turnstile);else failed();};
  document.head.appendChild(script);
 });return loader;
}
export function HumanVerification({route,routes}:{route:string;routes?:readonly string[]}){
 const t=usePublicText(),[locale]=useHeaderLocale(),[current,setCurrent]=useState(route),[version,setVersion]=useState(0),[policy,setPolicy]=useState<BotPolicy|null>(null),[error,setError]=useState(''),[complete,setComplete]=useState(false);
 const box=useRef<HTMLDivElement>(null),widget=useRef<string|null>(null),entry=useRef({route,token:'',operation:'',body:'',refresh:(_route:string)=>{void _route;},reset:()=>{}});
 const keys=(routes??[route]).join('|');
 useEffect(()=>{
  const item=entry.current;item.refresh=(next)=>{setCurrent(next);setVersion(n=>n+1);};
  item.reset=()=>{item.token='';setComplete(false);if(widget.current&&window.turnstile)window.turnstile.reset(widget.current);};
  return registerVerification(keys.split('|'),item);
 },[keys]);
 useEffect(()=>{setCurrent(route);},[route]);
 useEffect(()=>{
  let live=true;const refresh=()=>{void api<BotPolicy>('/bot-policy?route='+encodeURIComponent(current)).then(p=>{if(live){setPolicy(old=>JSON.stringify(old)===JSON.stringify(p)?old:p);setError(old=>old==='Verification status could not load. Please retry.'?'':old);}}).catch(()=>{if(live)setError('Verification status could not load. Please retry.');});};
  refresh();const timer=setInterval(refresh,15000);window.addEventListener('focus',refresh);return()=>{live=false;clearInterval(timer);window.removeEventListener('focus',refresh);};
 },[current,version]);
 useEffect(()=>{
  const item=entry.current;item.route=current;item.token='';setComplete(false);let live=true;let id:string|undefined;
  if(policy?.required&&policy.available&&policy.siteKey&&box.current){
   const target=box.current;const expired=()=>{if(live){item.token='';setComplete(false);setError('Verification expired. Please retry verification.');}};
   void loadWidget().then(provider=>{if(!live)return;
    id=provider.render(target,{sitekey:policy.siteKey,action:policy.action,theme:'light',size:'flexible',language:locale==='hi'?'hi':locale==='en'?'en':'auto','response-field':false,
     callback:(token:string)=>{if(live){item.token=token;setComplete(true);setError('');}},
     'expired-callback':expired,'timeout-callback':expired,'error-callback':()=>{if(live){item.token='';setComplete(false);setError('Verification could not load. Please retry.');}return true;}});
    widget.current=id;
   }).catch(()=>{if(live)setError('Verification could not load. Please retry.');});
  }
  return()=>{live=false;item.token='';if(id&&window.turnstile)window.turnstile.remove(id);widget.current=null;};
 },[policy,current,version,locale]);
 if(policy&&!policy.required)return null;
 return <section className="human-verification" aria-label={t('Human verification')}>
  <div ref={box} className={policy?.required&&policy.available?'human-verification-widget':''}/>
  <p role="status">{t(error||(!policy?'Checking verification availability…':!policy.available?'Verification is temporarily unavailable. Your details are retained. Please retry later.':complete?'Verification complete. You can submit your request.':'Complete verification before submitting.'))}</p>
  {(error||policy?.required&&!policy.available)&&<button type="button" className="text-button" onClick={()=>{entry.current.token='';setError('');setVersion(n=>n+1);}}>{t('Retry verification')}</button>}
 </section>;
}
