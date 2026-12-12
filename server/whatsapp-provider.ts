import {createHmac,timingSafeEqual} from 'node:crypto';
import {canonical,hash,fail} from './security.ts';
import {WA_API_VERSION,WA_BODIES} from '../src/domain/whatsapp.ts';
import type {WaConnection,WaTemplate,WaTemplateKind} from '../src/domain/whatsapp.ts';
export type WaConfig={configured:boolean;webhookConfigured:boolean;missing:string[];environment:string;version:string;appId:string;accountId:string;senderId:string;token:string;secret:string;verifyToken:string;callback:string;origin:string;digest:string;scopeDigest:string;webhookDigest:string;templates:Partial<Record<WaTemplateKind,WaTemplate>>};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[0-9]{5,30}$/.test(v);
export function whatsappConfig(origin:string,env:NodeJS.ProcessEnv=process.env):WaConfig{
 const value=(k:string)=>env['WHATSAPP_'+k]??'',missing:string[]=[];
 const c={environment:value('ENVIRONMENT'),version:value('API_VERSION'),appId:value('APP_ID'),accountId:value('WABA_ID'),senderId:value('PHONE_NUMBER_ID'),token:value('ACCESS_TOKEN'),secret:value('APP_SECRET'),verifyToken:value('VERIFY_TOKEN'),callback:value('CALLBACK_URL'),origin};
 for(const [name,valid] of Object.entries({PROVIDER:value('PROVIDER')==='meta',API_VERSION:c.version===WA_API_VERSION,ENVIRONMENT:/^[a-z][a-z0-9_-]{1,31}$/.test(c.environment),APP_ID:id(c.appId),WABA_ID:id(c.accountId),PHONE_NUMBER_ID:id(c.senderId),ACCESS_TOKEN:c.token.length>=20&&c.token.length<=4096,APP_SECRET:c.secret.length>=16,VERIFY_TOKEN:c.verifyToken.length>=20}))if(!valid)missing.push('WHATSAPP_'+name);
 let callbackValid=false;try{const url=new URL(c.callback),base=new URL(origin);callbackValid=url.protocol==='https:'&&url.origin===base.origin&&url.pathname==='/api/outbound/callback/whatsapp'&&!url.search&&!url.hash&&!url.username&&!url.password&&!['localhost','127.0.0.1','[::1]'].includes(url.hostname);}catch{/* Not configured. */}
 if(!callbackValid)missing.push('WHATSAPP_CALLBACK_URL');
 const templates:WaConfig['templates']={};
 try{const map=JSON.parse(value('TEMPLATE_MAP')||'{}');for(const kind of Object.keys(WA_BODIES) as WaTemplateKind[]){const m=map[kind];if(m&&/^[a-z0-9_]{1,128}$/.test(m.name)&&m.language==='en_US'&&/^[A-Za-z0-9._-]{1,40}$/.test(m.version))templates[kind]={name:m.name,language:m.language,version:m.version};}}catch{/* No template can be used. */}
 return {...c,configured:missing.length===0,webhookConfigured:missing.every(k=>k==='WHATSAPP_ACCESS_TOKEN'),missing,templates,scopeDigest:hash(canonical({environment:c.environment,version:c.version,app:c.appId,account:c.accountId,sender:c.senderId,origin,callback:c.callback})),digest:hash(canonical({...c,templates})),webhookDigest:hash(canonical({app:c.appId,account:c.accountId,sender:c.senderId,callback:c.callback,secret:c.secret,verify:c.verifyToken,environment:c.environment}))};
}
export type WaSendResult={type:'accepted';providerId:string}|{type:'failed'|'retryable'|'unknown';reason:string;code?:number;retryAfter?:number};
export type WaStatusEvent={key:string;providerId:string;status:'sent'|'delivered'|'read'|'failed';occurredAt:string;correlation:string|null;recipient:string|null;code:number|null};
export type WaSendInput={attemptId:string;destination:string;template:WaTemplate;variables:string[]};
export interface WaProvider{
 readonly testOnly?:boolean;
 check(config:WaConfig):Promise<WaConnection>;
 send(config:WaConfig,input:WaSendInput):Promise<WaSendResult>;
}
export function classifyWaCode(code:unknown){return [4,80007,130429,131056].includes(Number(code))?'rate_limit':[0,190].includes(Number(code))?'authentication':[3,10,200,131031].includes(Number(code))?'permission':[132000,132001,132012,132015,132016,131047].includes(Number(code))?'template':'rejected';}
function retryAfter(value:string|null){if(!value)return undefined;const sec=/^\d+$/.test(value)?Number(value):(Date.parse(value)-Date.now())/1000;return Number.isFinite(sec)?Math.max(30,Math.min(3600,Math.ceil(sec))):undefined;}
export class MetaWhatsApp implements WaProvider{
 private async call(c:WaConfig,route:string,params:Record<string,string>={},token=c.token,body?:unknown){
  const url=new URL('https://graph.facebook.com/'+c.version+'/'+route);for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
  const response=await fetch(url,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},signal:AbortSignal.timeout(8000),...(body?{body:JSON.stringify(body)}:{})});
  const raw=await response.text();if(raw.length>1024*1024)throw Error('Provider response exceeds limit');
  let data:Record<string,unknown>;try{data=JSON.parse(raw);}catch{throw Error('Provider response unavailable');}
  return {response,data};
 }
 async check(c:WaConfig):Promise<WaConnection>{
  const result:WaConnection={credentials:'Not checked',sender:'Not checked',subscription:'Not checked',templates:{}};
  if(!c.configured)return result;
  const get=async(route:string,params:Record<string,string>={},token=c.token)=>{const {response,data}=await this.call(c,route,params,token);if(!response.ok){const code=(data.error as {code?:unknown})?.code;throw Error(classifyWaCode(code));}return data;};
  try{
   const phones=await get(c.accountId+'/phone_numbers',{fields:'id,display_phone_number',limit:'100'});
   const sender=(Array.isArray(phones.data)?phones.data:[]).find((p:{id?:string})=>p.id===c.senderId);
   result.credentials='Metadata access verified';result.sender=sender?'Verified':'Sender not in configured account';
   if(sender){const digits=String(sender.display_phone_number??'').replace(/[^0-9]/g,'');if(/^[1-9]\d{6,14}$/.test(digits))result.senderNumber='+'+digits;}
  }catch(e){result.credentials=e instanceof Error&&['authentication','permission'].includes(e.message)?e.message:'Check unavailable';result.sender='Not verified';}
  try{
   const waba=await get(c.accountId+'/subscribed_apps'),apps=Array.isArray(waba.data)?waba.data:[];
   const connected=apps.some((a:{whatsapp_business_api_data?:{id?:string};id?:string})=>(a.whatsapp_business_api_data?.id??a.id)===c.appId);
   const subscriptions=await get(c.appId+'/subscriptions',{},c.appId+'|'+c.secret);
   const active=(Array.isArray(subscriptions.data)?subscriptions.data:[]).some((s:{object?:string;callback_url?:string;active?:boolean;fields?:unknown[]})=>s.object==='whatsapp_business_account'&&s.callback_url===c.callback&&s.active===true&&s.fields?.some(f=>f==='messages'||!!f&&typeof f==='object'&&(f as {name?:string}).name==='messages'));
   result.subscription=connected&&active?'Verified':'Subscription not verified';
  }catch{result.subscription='Subscription check unavailable';}
  for(const [kind,mapping] of Object.entries(c.templates) as [WaTemplateKind,WaTemplate][]){
   try{
    const data=await get(c.accountId+'/message_templates',{name:mapping.name,fields:'id,name,status,language,category,components',limit:'100'});
    const template=(Array.isArray(data.data)?data.data:[]).find((t:{name?:string;language?:string})=>t.name===mapping.name&&t.language===mapping.language);
    if(!template){result.templates[kind]={state:'Not found'};continue;}
    if(template.status!=='APPROVED'){result.templates[kind]={state:['PAUSED','REJECTED','DISABLED','PENDING'].includes(template.status)?template.status:'Not usable'};continue;}
    const components=template.components;
    if(!id(template.id)||!Array.isArray(components)||components.length!==1||components[0].type!=='BODY'||components[0].text!==WA_BODIES[kind]){result.templates[kind]={state:'Content does not match the approved application format'};continue;}
    result.templates[kind]={state:'Approved',template:{...mapping,id:template.id,digest:hash(canonical({id:template.id,category:template.category,body:components[0].text,...mapping}))}};
   }catch{result.templates[kind]={state:'Template check unavailable'};}
  }
  return result;
 }
 async send(c:WaConfig,input:WaSendInput):Promise<WaSendResult>{
  if(!c.configured||!/^\+[1-9]\d{6,14}$/.test(input.destination))return {type:'failed',reason:'configuration'};
  try{
   const {response,data}=await this.call(c,c.senderId+'/messages',{},c.token,{messaging_product:'whatsapp',recipient_type:'individual',to:input.destination.slice(1),type:'template',template:{name:input.template.name,language:{code:input.template.language},...(input.variables.length?{components:[{type:'body',parameters:input.variables.map(text=>({type:'text',text}))}]}:{})},biz_opaque_callback_data:input.attemptId});
   const message=(Array.isArray(data.messages)?data.messages:[])[0],providerId=message?.id;
   if(response.ok&&typeof providerId==='string'&&/^[A-Za-z0-9._:=-]{1,300}$/.test(providerId))return {type:'accepted',providerId};
   // Ambiguous transport/server outcomes must never be automatically reposted.
   if(response.status>=500||response.ok||providerId)return {type:'unknown',reason:'uncertain'};
   const code=(data.error as {code?:unknown})?.code;if(!Number.isSafeInteger(code))return {type:'unknown',reason:'uncertain'};
   const reason=classifyWaCode(code);return {type:reason==='rate_limit'?'retryable':'failed',reason,code:Number(code),retryAfter:retryAfter(response.headers.get('retry-after'))};
  }catch{return {type:'unknown',reason:'uncertain'};}
 }
}
export function validateWaChallenge(c:WaConfig,query:URLSearchParams){
 const token=query.get('hub.verify_token')??'',a=Buffer.from(token),b=Buffer.from(c.verifyToken);
 if(!c.webhookConfigured||query.get('hub.mode')!=='subscribe'||a.length!==b.length||!timingSafeEqual(a,b))fail(403,'Webhook verification failed.');
 const challenge=query.get('hub.challenge');if(!challenge||challenge.length>256||[...challenge].some(ch=>ch.charCodeAt(0)<32))fail(400,'Webhook challenge is invalid.');return challenge!;
}
export function parseWaWebhook(c:WaConfig,body:Buffer,signature:unknown):WaStatusEvent[]{
 if(!c.webhookConfigured)fail(404,'WhatsApp callback is not configured.');
 if(body.length>1024*1024)fail(413,'Provider event is too large.');
 if(typeof signature!=='string'||!/^sha256=[a-f0-9]{64}$/i.test(signature))fail(403,'Provider authentication failed.');
 const expected=createHmac('sha256',c.secret).update(body).digest(),given=Buffer.from((signature as string).slice(7),'hex');
 if(!timingSafeEqual(expected,given))fail(403,'Provider authentication failed.');
 let input:unknown;try{input=JSON.parse(body.toString('utf8'));}catch{fail(400,'Provider event is invalid.');}
 const b=input as {object?:string;entry?:{id?:string;changes?:{field?:string;value?:{messaging_product?:string;metadata?:{phone_number_id?:string};statuses?:Record<string,unknown>[]}}[]}[]};
 if(b?.object!=='whatsapp_business_account'||!Array.isArray(b.entry)||b.entry.length>1000)fail(400,'Provider event is invalid.');
 const result:WaStatusEvent[]=[];
 for(const entry of b.entry!){
  if(!entry||typeof entry!=='object')fail(400,'Provider entry is invalid.');
  if(entry.id!==c.accountId)fail(403,'Provider account does not match.');
  if(!Array.isArray(entry.changes))fail(400,'Provider event is invalid.');
  for(const change of entry.changes!){
   if(!change||typeof change!=='object')fail(400,'Provider change is invalid.');
   if(change.field!=='messages')continue;const value=change.value;
   if(value?.messaging_product!=='whatsapp'||value.metadata?.phone_number_id!==c.senderId)fail(403,'Provider sender does not match.');
   if(value!.statuses===undefined)continue;
   if(!Array.isArray(value!.statuses))fail(400,'Provider event is invalid.');
   for(const s of value!.statuses!){
    if(!s||typeof s!=='object')fail(400,'Provider status is invalid.');
    if(!['sent','delivered','read','failed'].includes(String(s.status)))continue;
    if(typeof s.id!=='string'||!/^[A-Za-z0-9._:=-]{1,300}$/.test(s.id)||!/^\d{1,12}$/.test(String(s.timestamp)))fail(400,'Provider status is invalid.');
    const time=Number(s.timestamp)*1000;if(time<0||time>Date.now()+300000)fail(400,'Provider time is invalid.');
    const correlation=s.biz_opaque_callback_data===undefined?null:String(s.biz_opaque_callback_data);
    if(correlation&&!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(correlation))fail(400,'Provider correlation is invalid.');
    const recipient=s.recipient_id===undefined?null:String(s.recipient_id);if(recipient&&!/^[1-9]\d{6,14}$/.test(recipient)||s.recipient_type==='group')fail(400,'Provider recipient is invalid.');
    const error=Array.isArray(s.errors)?s.errors[0] as {code?:unknown}:null,code=Number.isSafeInteger(error?.code)?Number(error!.code):null;
    const event={providerId:s.id as string,status:s.status as WaStatusEvent['status'],occurredAt:new Date(time).toISOString(),correlation,recipient,code};
    result.push({...event,key:hash(canonical(event))});if(result.length>1000)fail(413,'Provider batch is too large.');
   }
  }
 }
 return result;
}
