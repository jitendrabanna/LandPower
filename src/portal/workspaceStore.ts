import { DemoStore } from '../persistence/demoStorage.ts';
import type { DemoState } from '../domain/types.ts';
import type { WorkspaceModule } from '../domain/workspaceModules.ts';
import { api, HttpError } from './api.ts';
import type { Session } from './api.ts';

/** Memory-only projection; the database and server capability checks are authoritative. */
export async function workspaceStore(session:Session,module:WorkspaceModule,onRevoked:()=>void){
  let raw=JSON.stringify(await api<DemoState>('/workspace?module='+module));
  const store=new DemoStore({getItem:()=>raw,setItem:(_key,value)=>{raw=value;}});
  const adopt=(state:DemoState)=>{const next=JSON.stringify(state);if(next!==raw){raw=next;store.synchronize(raw);}};
  let reading:Promise<void>|null=null;const confirmed=new Set<string>();
  const requestKey=(request:unknown)=>{const r=request as {requestId?:string;operationId?:string;intent?:{requestId?:string;operationId?:string}};return r.operationId??r.requestId??r.intent?.operationId??r.intent?.requestId??'';};
  const failure=(e:unknown)=>{if(e instanceof HttpError&&[401,403].includes(e.status))onRevoked();};
  store.remote={
    confirmed:request=>confirmed.has(requestKey(request)),
    refresh(){
      if(!reading)reading=api<DemoState>('/workspace?module='+module).then(adopt).catch(e=>{failure(e);throw e;}).finally(()=>{reading=null;});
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
        confirmed.add(requestKey(request));adopt(response.state);return response.result;
      }catch(e){failure(e);return {ok:false,code:'uncertain',message:(e as Error).message+' Retry this unchanged action to recover its saved result.'} as T;}
    },
  };
  return store;
}
