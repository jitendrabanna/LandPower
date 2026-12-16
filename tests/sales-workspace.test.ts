import {followupStatus,followupDue,istTimestamp} from '../src/domain/salesTime.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {salesWorkspaceMessages} from '../src/locales/salesWorkspace.ts';
import {publicText,publicMessages} from '../src/domain/publicLocale.ts';
import {FOLLOWUP_CHANNELS,FOLLOWUP_OUTCOMES,CLOSURE_OUTCOMES} from '../src/domain/salesWorkspace.ts';
import {createRequestAction} from '../src/services/requestAction.ts';
import {HttpError} from '../src/portal/api.ts';
test('Sales actions and controlled outcomes have genuine translations and matching placeholders',()=>{const allKeys=publicMessages.map(r=>r[0]);assert.equal(new Set(allKeys).size,allKeys.length);for(const row of salesWorkspaceMessages)for(const locale of ['te','hi','or'] as const){assert.notEqual(publicText(locale,row[0]),row[0]);assert.deepEqual([...publicText(locale,row[0]).matchAll(/\{(\w+)\}/g)].map(m=>m[1]),[...publicText('en',row[0]).matchAll(/\{(\w+)\}/g)].map(m=>m[1]));}for(const value of [...FOLLOWUP_CHANNELS,...FOLLOWUP_OUTCOMES,...Object.values(CLOSURE_OUTCOMES)])for(const locale of ['te','hi','or'] as const)assert.notEqual(publicText(locale,value),value);});
test('Sales retry keeps request, revision, locale and contact time frozen until the original outcome resolves',async()=>{type Input={operationId:string;reference:string;language:string;action:string;data:{expectedRevision:string;contactAt:string}};const calls:Input[]=[];let attempt=0;const action=createRequestAction<Input>(async body=>{calls.push(body);if(!attempt++)throw new HttpError(503,'Unconfirmed');return {reference:body.reference,id:body.operationId};},()=>{});const input={operationId:'fixed-operation',reference:'ENQ-0001',language:'te',action:'follow-up',data:{expectedRevision:'old',contactAt:'2026-12-12T03:00:00.000Z'}};await action.submit(input);input.reference='ENQ-0002';input.data.expectedRevision='new';await action.submit(input);assert.deepEqual(calls[1],calls[0]);assert.equal(action.get().phase,'saved');});

test('Sales callback badges and due filter share IST minute and midnight boundaries',()=>{
 const now=Date.parse(istTimestamp('2026-12-16T18:57')!);
 const at=(nextAt:string|null,completed=false,nextDate:string|null=null,time=now)=>
  followupStatus({nextAt,nextDate,completed},time);
 const call=new Date(now).toISOString();
 assert.equal(at(null),'Not scheduled');
 assert.equal(at(null,true),'Completed');
 assert.equal(at(call,true),'Due today');
 assert.equal(at(call,false,null,now+59999),'Due today');
 assert.equal(at(call,false,null,now+60000),'Overdue');
 assert.equal(at(call,false,null,now-60000),'Due today');
 const midnight=Date.parse('2026-12-15T18:30:00Z');
 assert.equal(at(call,false,null,midnight-1),'Scheduled');
 assert.equal(at(call,false,null,midnight),'Due today');
 assert.equal(at(null,false,'2026-12-16'),'Due today');
 assert.equal(at(null,false,'2026-12-15'),'Overdue');
 assert.equal(at(null,false,'2026-12-17'),'Scheduled');
 assert.equal(followupDue('Overdue'),true);assert.equal(followupDue('Due today'),true);
 assert.equal(followupDue('Scheduled'),false);assert.equal(followupDue('Completed'),false);
 assert.equal(followupDue('Not scheduled'),false);
});
