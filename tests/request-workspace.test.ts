import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequestAction} from '../src/services/requestAction.ts';
import {HttpError} from '../src/portal/api.ts';
import {publicText,publicMessages} from '../src/domain/publicLocale.ts';
import {DOCUMENT_TYPES,DOCUMENT_INSTRUCTIONS,REQUEST_MESSAGE_TEMPLATES} from '../src/domain/requestWorkspace.ts';
import {requestWorkspaceMessages} from '../src/locales/requestWorkspace.ts';
import type {RequestAction,RequestActionResult} from '../src/domain/requestWorkspace.ts';
const input:RequestAction={operationId:'6ad8c971-0b09-4b53-a850-8df61c1ba689',reference:'ENQ-0001',action:'upload',data:{documentId:'private-doc',filename:'private-INR-500.pdf',base64:'private-bytes',expectedRevision:2,mime:'application/pdf'},language:'te'};
const receipt={reference:input.reference,id:'version-1'};
test('one pending upload binds its original request, bytes, version and writer locale; only opaque recovery ID is persisted',async()=>{
 let resolve!:(value:RequestActionResult)=>void;const calls:RequestAction[]=[],stored:(string|null)[]=[];
 const attempt=createRequestAction(async b=>{calls.push(b);return new Promise(r=>{resolve=r;});},id=>stored.push(id));
 const first=attempt.submit(input);await attempt.submit({...input,reference:'ENQ-0002',language:'hi'});assert.equal(calls.length,1);assert.equal(attempt.get().phase,'pending');
 assert.deepEqual(stored,[input.operationId]);assert.doesNotMatch(JSON.stringify(stored),/private|ENQ/);resolve(receipt);await first;assert.equal(attempt.get().phase,'saved');assert.equal(attempt.snapshot(),null);
});
test('lost acknowledgement and retry preserve exact source payload despite changed file, request or locale',async()=>{
 const calls:RequestAction[]=[],stored:(string|null)[]=[];let count=0;
 const attempt=createRequestAction(async b=>{calls.push(b);if(++count===1)throw new HttpError(0,'lost');if(count===2)throw new HttpError(429,'retry');return receipt;},id=>stored.push(id));
 await attempt.submit(input);assert.equal(attempt.get().phase,'uncertain');await attempt.submit({...input,operationId:crypto.randomUUID(),reference:'ENQ-0002',language:'hi',data:{base64:'other'}});assert.equal(attempt.get().phase,'uncertain');await attempt.submit();assert.deepEqual(calls,[input,input,input]);assert.equal(attempt.get().phase,'saved');assert.equal(stored.at(-1),null);
});
test('request switch/logout discards late completion and private payload; recovery can restore a committed receipt',async()=>{
 let resolve!:(v:RequestActionResult)=>void;const stored:(string|null)[]=[];
 const attempt=createRequestAction(()=>new Promise(r=>{resolve=r;}),id=>stored.push(id));const pending=attempt.submit(input);attempt.invalidate();assert.equal(attempt.snapshot(),null);resolve(receipt);await pending;assert.equal(attempt.get().phase,'idle');assert.equal(stored.at(-1),input.operationId);
 attempt.recovered(receipt);assert.equal(attempt.get().phase,'saved');assert.equal(stored.at(-1),null);
});
test('definite validation rejection permits a corrected new intent while uncertain authentication retains recovery',async()=>{
 let count=0;const attempt=createRequestAction(async()=>{if(++count===1)throw new HttpError(422,'bad','document_invalid');if(count===2)throw new HttpError(0,'lost');throw new HttpError(401,'expired');},()=>{});
 await attempt.submit(input);assert.equal(attempt.get().phase,'rejected');assert.equal(attempt.snapshot(),null);await attempt.submit({...input,operationId:crypto.randomUUID()});await attempt.submit();assert.equal(attempt.get().phase,'uncertain');assert.ok(attempt.snapshot());
});
test('new request states, acknowledgement and controlled messages have real translations with matching placeholders',()=>{
 const sources=[...requestWorkspaceMessages.map(r=>r[0]),...Object.values(DOCUMENT_TYPES),...Object.values(DOCUMENT_INSTRUCTIONS),...Object.values(REQUEST_MESSAGE_TEMPLATES).map(m=>m.text)];
 const keys=publicMessages.map(r=>r[0]);assert.equal(new Set(keys).size,keys.length);
 for(const source of sources)for(const locale of ['te','hi','or'] as const){const text=publicText(locale,source,{number:3,page:2,pages:4});assert.notEqual(text,source);assert.ok(text.length>0);}
 for(const row of requestWorkspaceMessages){const params=(s:string)=>[...s.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort();for(const value of row.slice(1))assert.deepEqual(params(value),params(row[0]));}
});
