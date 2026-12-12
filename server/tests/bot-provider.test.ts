import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CloudflareRules,TurnstileProvider,ruleDefinition} from '../bot-provider.ts';
import type {EdgeBinding,EdgeRule} from '../bot-provider.ts';
test('real adapters use fixed official endpoints, bounded calls, Siteverify idempotency and preserve every owned rule field',async()=>{
 const original=globalThis.fetch,calls:{url:string;method:string;body:Record<string,unknown>}[]=[];
 const rule:EdgeRule={id:'c'.repeat(32),ref:'land-power-bot-test',action:'managed_challenge',expression:'isolated-reviewed-expression',enabled:false,description:'Retain',logging:{enabled:true},action_parameters:{example:'retained'},version:'4',last_updated:'date'};
 const binding:EdgeBinding={zoneId:'a'.repeat(32),rulesetId:'b'.repeat(32),ruleId:rule.id,ref:rule.ref,hostname:'test.example',definition:ruleDefinition(rule),recoveryVerifiedAt:'2026-12-12',ingressVerifiedAt:'2026-12-12',reviewedBy:'Isolated'};
 globalThis.fetch=async(url,init)=>{assert.ok(init?.signal);calls.push({url:String(url),method:init?.method??'GET',body:JSON.parse(String(init?.body??'{}'))});return new Response(JSON.stringify(String(url).includes('siteverify')?{success:true,hostname:'test.example',action:'enquiry'}:{success:true,result:{rules:[rule,{id:'unrelated',action:'block'}]}}),{status:200});};
 try{
  const result=await new TurnstileProvider().verify({ready:true,siteKey:'public',secret:'isolated-secret',hosts:['test.example'],digest:'isolated'},'isolated-proof','enquiry','operation-id');
  assert.equal(result.action,'enquiry');assert.equal(calls[0].url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');assert.equal(calls[0].body.idempotency_key,'operation-id');assert.equal(calls[0].body.response,'isolated-proof');
  const provider=new CloudflareRules('isolated-management-token'),read=await provider.read(binding);await provider.set(binding,read,true);
  const patch=calls.at(-1)!;assert.equal(patch.method,'PATCH');assert.equal(patch.url,'https://api.cloudflare.com/client/v4/zones/'+binding.zoneId+'/rulesets/'+binding.rulesetId+'/rules/'+binding.ruleId);
  assert.deepEqual(patch.body,{...ruleDefinition(rule),enabled:true});assert.equal(Object.hasOwn(patch.body,'position'),false);assert.equal(Object.hasOwn(patch.body,'version'),false);
  await assert.rejects(provider.read({...binding,zoneId:'https://untrusted.example'}));
 }finally{globalThis.fetch=original;}
});
