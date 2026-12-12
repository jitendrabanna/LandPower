/** Isolated contract fixture, not a bank/SMS protocol and never a runtime fallback. */
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import type {OutboundAdapter,OutboundKind,PrivateDispatch,DispatchResult,VerifiedProviderEvent} from '../outbound-adapters.ts';
import {SMS_TEMPLATE_VERSION} from '../../src/domain/requestIntegrations.ts';
export class LocalOutboundFixture implements OutboundAdapter {
 readonly kind:OutboundKind;id:string;environment='isolated-contract-test';account='fixture-account';configured=true;testOnly=true;
 smsTemplates=Object.fromEntries(['en','te','hi','or'].map(l=>[l,{version:SMS_TEMPLATE_VERSION,providerTemplateId:'fixture-'+l}]));
 secret=randomBytes(32);calls:PrivateDispatch[]=[];mode:'accept'|'retry'|'reject'|'timeout'='accept';beforeSend:(()=>Promise<void>)|null=null;beforeCheck:(()=>Promise<void>)|null=null;
 results=new Map<string,DispatchResult>();lookups=0;lookupEnabled=true;
 constructor(kind:OutboundKind){this.kind=kind;this.id='local-'+kind+'-fixture';}
 async check(input:PrivateDispatch){await this.beforeCheck?.();return this.kind==='sms'?!!input.payload.recipient:input.documents.every(d=>d.bytes.length>0);}
 async send(input:PrivateDispatch):Promise<DispatchResult>{this.calls.push(input);await this.beforeSend?.();if(this.mode==='retry')return {type:'retryable',retryAfterSeconds:1,privateEvidence:{amount:'INR 987654'}};if(this.mode==='reject')return {type:'rejected',privateEvidence:{offer:'INR 987654'}};const result:DispatchResult={type:'accepted',providerId:'fixture-'+input.operationId,state:this.kind==='sms'?'accepted':'acknowledged',displayReference:this.kind==='bank'?'LOCAL-'+input.operationId.slice(0,8):undefined,privateEvidence:{amount:'INR 987654'}};this.results.set(input.operationId,result);if(this.mode==='timeout')throw Error('Synthetic timeout after possible acceptance');return result;}
 async reconcile(input:PrivateDispatch){this.lookups++;return this.lookupEnabled?this.results.get(input.operationId)??null:null;}
 sign(body:Buffer,url:string){return createHmac('sha256',this.secret).update(url).update(body).digest('hex');}
 async verifyCallback(input:{body:Buffer;headers:Record<string,string|string[]|undefined>;url:string}):Promise<VerifiedProviderEvent|null>{try{const value=input.headers['x-local-fixture-signature'];if(typeof value!=='string'||!/^[a-f0-9]{64}$/.test(value)||!timingSafeEqual(Buffer.from(value,'hex'),Buffer.from(this.sign(input.body,input.url),'hex')))return null;const e=JSON.parse(input.body.toString('utf8'));if(e.account!==this.account||e.environment!==this.environment)return null;return {eventKey:e.eventKey,providerId:e.providerId,occurredAt:e.occurredAt,status:e.status,sequence:e.sequence,correctionOf:e.correctionOf,privateEvidence:e.privateEvidence};}catch{return null;}}
 reduce(current:Parameters<OutboundAdapter['reduce']>[0],event:VerifiedProviderEvent){if(current.lastEvent){if(event.correctionOf)return event.correctionOf===current.lastEvent.eventKey?event.status:null;if((event.sequence??0)<=(current.lastEvent.sequence??0))return null;if(['delivered','failed','acknowledged'].includes(current.status))return null;}return event.status;}
}
