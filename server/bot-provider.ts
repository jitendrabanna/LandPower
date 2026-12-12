import {canonical,hash} from './security.ts';

export type FormConfig={siteKey:string;secret:string;hosts:string[];digest:string;ready:boolean};
export function formConfig(env:NodeJS.ProcessEnv=process.env):FormConfig {
 const siteKey=env.TURNSTILE_SITE_KEY??'',secret=env.TURNSTILE_SECRET_KEY??'';
 const hosts=(env.TURNSTILE_HOSTNAMES??'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean).sort();
 const ready=!!siteKey&&!!secret&&siteKey.length<=100&&secret.length<=200&&hosts.length>0
  &&hosts.every(h=>/^[a-z0-9][a-z0-9.-]*$/.test(h)&&!h.includes('..'))
  &&env.TURNSTILE_WIDGET_MODE==='managed'&&!/^[123]x0{10}/.test(siteKey)&&!/^[123]x0{10}/.test(secret);
 return {siteKey,secret,hosts,ready,digest:ready?hash(canonical({siteKey,secret,hosts,mode:'managed'})):''};
}
export type VerifyResult={success?:boolean;hostname?:string;action?:string;'error-codes'?:string[]};
export interface BotProvider {verify(config:FormConfig,token:string,action:string,id:string):Promise<VerifyResult>}
export class TurnstileProvider implements BotProvider {
 async verify(config:FormConfig,token:string,_action:string,id:string):Promise<VerifyResult>{
  const response=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
   method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(6500),
   body:JSON.stringify({secret:config.secret,response:token,idempotency_key:id})});
  if(!response.ok)throw Error('Verification provider unavailable');
  return await response.json() as VerifyResult;
 }
}
export type EdgeRule={id:string;ref:string;action:string;expression:string;enabled?:boolean;[key:string]:unknown};
export type EdgeBinding={zoneId:string;rulesetId:string;ruleId:string;ref:string;hostname:string;
 definition:Record<string,unknown>;recoveryVerifiedAt:string;ingressVerifiedAt:string;reviewedBy:string};
export function ruleDefinition(rule:EdgeRule){const result={...rule};for(const k of ['id','version','last_updated','enabled'])delete result[k];return result;}
export interface EdgeProvider {read(binding:EdgeBinding):Promise<EdgeRule>;set(binding:EdgeBinding,rule:EdgeRule,enabled:boolean):Promise<void>}
export class CloudflareRules implements EdgeProvider {
 token:string;
 constructor(token=process.env.CLOUDFLARE_BOT_API_TOKEN??''){this.token=token;}
 private url(b:EdgeBinding){if(![b.zoneId,b.rulesetId,b.ruleId].every(v=>/^[a-f0-9]{32}$/.test(v)))throw Error('Invalid owned rule binding');return 'https://api.cloudflare.com/client/v4/zones/'+b.zoneId+'/rulesets/'+b.rulesetId;}
 private async call(url:string,method='GET',body?:unknown){
  if(!this.token)throw Error('Cloudflare management connection is missing');
  const r=await fetch(url,{method,signal:AbortSignal.timeout(6500),headers:{Authorization:'Bearer '+this.token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  if(!r.ok)throw Error('Cloudflare request failed');const data=await r.json() as {success:boolean;result:{rules:EdgeRule[]}};
  if(!data.success||!Array.isArray(data.result?.rules))throw Error('Cloudflare response unavailable');return data.result.rules;
 }
 async read(b:EdgeBinding){const rules=await this.call(this.url(b)),rule=rules.find(r=>r.id===b.ruleId);
  if(!rule||rule.ref!==b.ref||rule.action!=='managed_challenge')throw Error('Owned challenge rule could not be identified');return rule;}
 async set(b:EdgeBinding,rule:EdgeRule,enabled:boolean){
  // PATCH the selected rule, retaining every definition field. No position or full-ruleset replacement.
  await this.call(this.url(b)+'/rules/'+b.ruleId,'PATCH',{...ruleDefinition(rule),enabled});
 }
}
