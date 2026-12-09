import { DemoStore } from '../persistence/demoStorage.ts';
import type { DemoState } from '../domain/types.ts';
import type { WorkspaceModule } from '../domain/workspaceModules.ts';
import { api, HttpError } from './api.ts';
import type { Session } from './api.ts';

/** Memory-only projection; the database and server capability checks are authoritative. */
export async function workspaceStore(session:Session,module:WorkspaceModule,onRevoked:()=>void){
  let raw=JSON.stringify(await api<DemoState>('/workspace?module='+module));
  const store=new DemoStore({getItem:()=>raw,setItem:(_key,value)=>{raw=value;}},true);
  const adopt=(state:DemoState)=>{const next=JSON.stringify(state);if(next!==raw){raw=next;store.synchronize(raw);}};
  let reading:Promise<void>|null=null;const confirmed=new Set<string>();
  const requestKey=(request:unknown)=>{const r=request as {requestId?:string;operationId?:string;intent?:{requestId?:string;operationId?:string}};return r.operationId??r.requestId??r.intent?.operationId??r.intent?.requestId??'';};
  const failure=(e:unknown)=>{if(e instanceof HttpError&&[401,403].includes(e.status))onRevoked();};
  store.remote={
    async authorize(){try{const current=await api<Session>('/session');if(current.id!==session.id||current.accessRevision!==session.accessRevision)throw new HttpError(401,'Your account access changed. Sign in again.');}catch(e){failure(e);throw e;}},
    async read<T>(action:string,args:unknown,signal?:AbortSignal):Promise<T>{
      if(signal?.aborted)throw new DOMException('View changed.','AbortError');
      try{const result=await api<T>('/workspace/read',{module,action,args},session.csrf);await store.remote!.authorize();if(signal?.aborted)throw new DOMException('View changed.','AbortError');return result;}catch(e){failure(e);throw e;}
    },
    confirmed:request=>confirmed.has(requestKey(request)),
    refresh(){
      if(!reading)reading=api<DemoState>('/workspace?module='+module).then(async s=>{await store.remote!.authorize();adopt(s);}).catch(e=>{failure(e);throw e;}).finally(()=>{reading=null;});
      return reading;
    },
    async call<T>(action:string,request:unknown,signal:AbortSignal):Promise<T>{
      if(signal.aborted)return {ok:false,code:'cancelled',message:'The view closed before saving.'} as T;
      const r=request as {requestId?:string;operationId?:string;intent?:{requestId?:string;operationId?:string}};
      const key=r.operationId??r.requestId??r.intent?.operationId??r.intent?.requestId;
      const operationId=key?.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)?.[0];
      if(!operationId)return {ok:false,code:'validation',message:'A stable operation identity is required.'} as T;
      try{
        const response=await api<{state:DemoState;result:T}>('/workspace/change',{operationId,module,action,request},session.csrf);
        await store.remote!.authorize();if(signal.aborted)throw new DOMException('The view changed after saving. Recover using the original operation.','AbortError');
        confirmed.add(requestKey(request));adopt(response.state);
        if(['marketing','inventory'].includes(action)&&(response.result as {ok?:boolean}).ok){try{const channel=new BroadcastChannel('land-power-public-campaign');channel.postMessage('refresh');channel.close();}catch{/* Public entry/resume/action revalidation still applies. */}}
        return response.result;
      }catch(e){failure(e);return {ok:false,code:'uncertain',message:(e as Error).message+' Retry this unchanged action to recover its saved result.'} as T;}
    },
  };
  return store;
}
