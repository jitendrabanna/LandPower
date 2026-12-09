import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cityProvider, verificationProvider } from '../server/customer-providers.ts';
import { ApiError, customerInput, internationalPhone } from '../server/security.ts';

const env={TWILIO_VERIFY_SERVICE_SID:'VA'+'a'.repeat(32),TWILIO_API_KEY:'SK'+'b'.repeat(32),TWILIO_API_SECRET:'test-only-secret'};
test('verification without configuration fails closed and makes no external call',async()=>{
  let calls=0;const provider=verificationProvider({},async()=>{calls++;throw Error();});
  assert.equal(provider.configured,false);await assert.rejects(provider.send('email','fiction@example.test'),e=>e instanceof ApiError&&e.status===503);assert.equal(calls,0);
});
test('verification uses fixed provider endpoints, server credentials and exact destination/SID correlation',async()=>{
  const sid='VE'+'c'.repeat(32),destination='+97412345678';let requested='';
  const provider=verificationProvider(env,async(url,options)=>{requested=String(url);const body=String(options?.body);assert.ok((options?.headers as Record<string,string>).Authorization.startsWith('Basic '));assert.equal(options?.redirect,'error');return Response.json({sid,service_sid:env.TWILIO_VERIFY_SERVICE_SID,to:destination,status:body.includes('Code=')?'approved':'pending'});});
  assert.equal(await provider.send('sms',destination),sid);assert.equal(await provider.check(sid,'123456',destination),true);assert.match(requested,/^https:\/\/verify\.twilio\.com\/v2\/Services\/VA[a-f0-9]{32}\/VerificationCheck$/);
  assert.equal(await provider.check(sid,'123456','+919876543210'),false);
});
test('provider errors do not reveal secrets or falsely approve; expired checks reject',async()=>{
  const provider=verificationProvider(env,async()=>new Response('private provider error',{status:500}));await assert.rejects(provider.send('email','fiction@example.test'),e=>e instanceof ApiError&&!e.message.includes('private'));
  assert.equal(await verificationProvider(env,async()=>new Response('',{status:404})).check('VE'+'c'.repeat(32),'123456','fiction@example.test'),false);
});
test('configured channels are independent, deduplicated and runtime test adapter flags reject',async()=>{
  const provider=verificationProvider({...env,TWILIO_VERIFY_CHANNELS:'email,email'},async()=>{throw Error('must not send SMS');});
  assert.deepEqual(provider.channels,['email']);await assert.rejects(provider.send('sms','+97412345678'),e=>e instanceof ApiError&&e.status===503);
  assert.throws(()=>verificationProvider({VERIFICATION_PROVIDER:'test'}));
});
test('challenge replacement cancels the exact provider SID and fails closed on contradictory cancellation',async()=>{
  const sid='VE'+'d'.repeat(32);let path='';const provider=verificationProvider(env,async(url,options)=>{path=String(url);assert.equal(String(options?.body),'Status=canceled');return Response.json({sid,service_sid:env.TWILIO_VERIFY_SERVICE_SID,status:'canceled'});});
  await provider.cancel!(sid);assert.ok(path.endsWith('/Verifications/'+sid));
  await assert.rejects(verificationProvider(env,async()=>Response.json({sid,status:'pending'})).cancel!(sid));
  await verificationProvider(env,async()=>new Response('',{status:404})).cancel!(sid);
});
test('city provider returns city/state/country only and never returns coordinates or raw addresses',async()=>{
  let requested='';const cities=cityProvider({GEOAPIFY_API_KEY:'fixture-only'},async url=>{requested=String(url);return Response.json({results:[{city:'Doha',state:'Doha',country:'Qatar',lat:25.3,lon:51.5,formatted:'Private street address'},{city:'Visakhapatnam',state:'Andhra Pradesh',country:'India'},{city:'<bad>',country:'Test'}]});});
  assert.deepEqual(await cities.search('Doha'),['Doha, Qatar','Visakhapatnam, Andhra Pradesh, India']);assert.ok(requested.includes('type=city'));assert.ok(!requested.includes('Private'));
  await assert.rejects(cityProvider({}).reverse(25.3,51.5),e=>e instanceof ApiError&&e.status===503);
});
test('international phone and location validate without guessing a country or accepting extra identity flags',()=>{
  assert.equal(internationalPhone('+91 (98765) 43210'),'+919876543210');assert.equal(internationalPhone('+974 1234 5678'),'+97412345678');assert.throws(()=>internationalPhone('9876543210'));
  const c={name:'Fictional',email:'fiction@example.test',mobile:'+919876543210',aadhaar:'200000000019',pan:'',location:'  Doha, Qatar  '};
  assert.equal(customerInput(c).location,'Doha, Qatar');assert.throws(()=>customerInput({...c,location:'a'.repeat(241)}));assert.throws(()=>customerInput({...c,emailVerifiedAt:'now'}));
});
