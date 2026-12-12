import type {HeaderLocale} from '../src/domain/headerLocale.ts';
import type {OutboundStatus} from '../src/domain/requestIntegrations.ts';
export type OutboundKind='sms'|'bank';
export interface PrivateDispatch {operationId:string;reference:string;payload:Record<string,unknown>;documents:{id:string;mime:string;checksum:string;bytes:Buffer}[];signal:AbortSignal}
export type DispatchResult=
 |{type:'accepted';providerId:string;state:'accepted'|'acknowledged';displayReference?:string;privateEvidence?:unknown}
 |{type:'retryable';retryAfterSeconds?:number;privateEvidence?:unknown}
 |{type:'rejected';privateEvidence?:unknown}
 |{type:'uncertain';privateEvidence?:unknown};
export interface VerifiedProviderEvent {eventKey:string;providerId:string;occurredAt:string;status:OutboundStatus;privateEvidence?:unknown;correctionOf?:string;sequence?:number}
/** A concrete provider must implement this from its actual contract, including authentication,
 * account/environment binding, permitted fields, response mapping and correction semantics.
 * There is deliberately no guessed network destination or successful runtime fallback. */
export interface OutboundAdapter {
 readonly kind:OutboundKind;readonly id:string;readonly environment:string;readonly account:string;readonly configured:boolean;readonly testOnly?:boolean;
 readonly smsTemplates?:Partial<Record<HeaderLocale,{version:string;providerTemplateId:string}>>;
 /** Local validation only: no provider calls, uploads or other external side effects before the dispatch marker. */
 check(input:PrivateDispatch):Promise<boolean>;
 send(input:PrivateDispatch):Promise<DispatchResult>;
 reconcile?(input:PrivateDispatch,providerId:string|null):Promise<DispatchResult|VerifiedProviderEvent|null>;
 verifyCallback?(input:{body:Buffer;headers:Record<string,string|string[]|undefined>;url:string}):Promise<VerifiedProviderEvent|null>;
 /** Pure contract-specific transition mapping; never performs I/O inside the persistence transaction. */
 reduce(current:{status:OutboundStatus;lastEvent:VerifiedProviderEvent|null},event:VerifiedProviderEvent):OutboundStatus|null;
}
export type OutboundAdapters=Partial<Record<OutboundKind,OutboundAdapter>>;
export function runtimeOutboundAdapters():OutboundAdapters{return {};}
export function assertAdapterIsolation(url:string|undefined,adapters:OutboundAdapters){
 for(const [kind,a] of Object.entries(adapters)){
  if(!a||a.kind!==kind||!a.id||!a.environment||!a.account)throw Error('Invalid outbound adapter binding.');
  if(a.testOnly){const u=url?new URL(url):null;if(!u||!['localhost','127.0.0.1','[::1]'].includes(u.hostname)||!/^\/radiant_integration_(test|review)_[a-f0-9]{16}$/.test(u.pathname))throw Error('Local outbound test adapters require an isolated integration database.');}
 }
}
