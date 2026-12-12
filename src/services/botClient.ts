import {BOT_ROUTES} from '../domain/botProtection.ts';
type Entry={route:string;token:string;operation:string;body:string;refresh:(route:string)=>void;reset:()=>void};
const mounted=new Map<string,Entry>();
export function registerVerification(routes:readonly string[],entry:Entry){for(const route of routes)mounted.set(route,entry);return()=>{for(const route of routes)if(mounted.get(route)===entry)mounted.delete(route);entry.token='';entry.body='';};}
export function verificationHeaders(route:string,body:unknown):Record<string,string>{
 if(!BOT_ROUTES[route])return {};
 const entry=mounted.get(route),b=body as {operationId?:string},material=JSON.stringify(body);
 if(entry&&entry.body!==material){entry.operation=crypto.randomUUID();entry.body=material;}
 return {'X-Bot-Operation':b?.operationId??entry?.operation??crypto.randomUUID(),...(entry?.route===route&&entry.token?{'X-Turnstile-Token':entry.token}:{})};
}
export function verificationResponse(route:string,code?:string,success=false){
 const entry=mounted.get(route);if(!entry)return;
 if(code?.startsWith('bot_')){entry.token='';entry.refresh(route);}
 else if(success){entry.token='';entry.reset();}
}
if(typeof window!=='undefined')window.addEventListener('land-power-auth-epoch',()=>{for(const entry of mounted.values()){entry.token='';entry.body='';entry.reset();}});
