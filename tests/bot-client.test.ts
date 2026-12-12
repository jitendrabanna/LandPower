import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerVerification,verificationHeaders,verificationResponse} from '../src/services/botClient.ts';
import {createBookingAttempt} from '../src/services/bookingAttempt.ts';
import {HttpError} from '../src/portal/api.ts';
import type {BookingRequestInput,BookingRequestReceipt} from '../src/domain/bookingRequest.ts';
test('widget proof stays action-specific; same input retains its logical operation through required/expired retries',()=>{
 let refreshed='',resets=0;
 const entry={route:'/signin',token:'proof',operation:'',body:'',refresh:(route:string)=>{refreshed=route;},reset:()=>{resets++;}};
 const close=registerVerification(['/signin','/activation/email'],entry),body={login:'isolated',password:'not-a-real-password'};
 const first=verificationHeaders('/signin',body);assert.equal(first['X-Turnstile-Token'],'proof');
 verificationResponse('/signin','bot_required');assert.equal(refreshed,'/signin');assert.equal(entry.token,'');
 assert.equal(verificationHeaders('/signin',body)['X-Bot-Operation'],first['X-Bot-Operation']);
 entry.token='fresh';assert.equal(verificationHeaders('/activation/email',{operationId:'original'})['X-Turnstile-Token'],undefined);
 verificationResponse('/signin',undefined,true);assert.equal(resets,1);close();assert.equal(verificationHeaders('/signin',body)['X-Turnstile-Token'],undefined);
});
test('booking confirmation retains exact funding, locale and operation through verification rejection',async()=>{
 const original:BookingRequestInput={operationId:crypto.randomUUID(),ventureId:'grove',plotId:'plot',funding:'bank',bankId:'hdfc',language:'te',contextToken:'context',sourceRoute:'#projects'};
 let calls=0;const submitted:BookingRequestInput[]=[];
 const receipt={reference:'ENQ-TEST'} as BookingRequestReceipt;
 const attempt=createBookingAttempt(async body=>{submitted.push(body);if(++calls===1)throw new HttpError(428,'Verify','bot_required');return receipt;},()=>{});
 await attempt.submit(original);assert.equal(attempt.get().status,'uncertain');assert.deepEqual(attempt.snapshot(),original);
 await attempt.submit();assert.deepEqual(submitted,[original,original]);assert.equal(attempt.get().status,'saved');
});
