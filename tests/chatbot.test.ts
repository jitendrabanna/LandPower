import test from 'node:test';
import assert from 'node:assert/strict';
import {FAQS,chatRouteContext,changeChatVenture,chatHref,chatPublicFacts,chatData,chatOffer,createChatReadGuard,validChatOrigin} from '../src/domain/chatbot.ts';
import {chatText} from '../src/domain/chatLocale.ts';
import {validateCustomerRequest} from '../src/domain/customerRequest.ts';
import type {CustomerRequestInput} from '../src/domain/customerRequest.ts';
import {createChatAttempt} from '../src/services/chatAttempt.ts';
import {HttpError} from '../src/portal/api.ts';
import {newState} from '../src/domain/booking.ts';
import {projectBrowse} from '../server/public-plots.ts';
const body=():CustomerRequestInput=>({requestVersion:2,operationId:crypto.randomUUID(),identity:'guest',name:'Fictional Chat Review',mobile:'+97455550101',callingCode:'+974',email:'',ventureId:null,remarks:'Which documents may I review?',sourceRoute:'/#home',language:'en',chatbot:{intent:'question',topicId:null}});

test('I2-06 ten stable questions remain readable in all supported locales, separately from Others',()=>{
 assert.equal(FAQS.length,10);assert.equal(new Set(FAQS.map(f=>f.id)).size,10);
 for(const locale of ['en','te','hi','or'] as const){for(const f of FAQS){assert.ok(chatText(locale,`faq.${f.key}`).length>10);assert.doesNotMatch(chatText(locale,`faq.${f.key}`),/^faq\.|\{.+\}/);}assert.ok(chatText(locale,'others'));assert.ok(chatText(locale,'answer.pickup'));}
 assert.equal(chatText('en',`faq.${FAQS[9].key}`),'Can Sales call me?');assert.equal(chatText('en','others'),'Others');
});
test('I2-06 stable public context and explicit venture change never retain another venture plot/campaign',()=>{
 assert.deepEqual(chatRouteContext('#home'),{ventureId:null,plotId:null,campaignId:null});
 const c=chatRouteContext('#projects/river-oaks-phase-ii?plot=RO-053&campaign=summer');assert.equal(c.ventureId,'grove');assert.equal(c.plotId,'RO-053');
 const d=structuredClone(c);chatRouteContext('#explore?venture=meadows');assert.deepEqual(c,d);
 assert.deepEqual(changeChatVenture('meadows'),{ventureId:'meadows',plotId:null,campaignId:null});assert.match(chatHref(c,'documents'),/plot=RO-053/);
 const data=projectBrowse(newState(),'grove');assert.equal(chatData(data,changeChatVenture('meadows')),null);assert.equal(chatData(data,{...c,plotId:'unknown'})?.plot,undefined);
});
test('I2-06 phase facts preserve withholding, unknown ventures and published-only identifiers',()=>{
 const f=chatPublicFacts('grove')!;assert.equal(f.location,'Ragolu, Srikakulam, Andhra Pradesh');assert.equal(f.rera?.number,'P01190103045');assert.equal(f.layoutApproval,null);assert.deepEqual(f.nearby,[]);assert.equal(chatPublicFacts('meadows'),null);assert.doesNotMatch(JSON.stringify(f),/44\/2019|evidence|WITHHELD/);
});
test('I2-06 offers distinguish genuine, simulated, no offer, missing and selected-plot ineligibility',()=>{
 const state=newState(),data=projectBrowse(state,'grove'),c=changeChatVenture('grove');
 assert.equal(chatOffer(data,c).state,'unavailable');
 const genuine=structuredClone(data);genuine.simulation=false;genuine.campaigns.forEach(p=>p.simulated=false);assert.equal(chatOffer(genuine,c).state,'active');
 assert.match(chatOffer(genuine,c).detail!,/base price/);assert.equal(chatOffer(genuine,{...c,plotId:'missing'}).state,'unavailable');
 const restricted=data.plots.find(p=>p.sourceMissing)!;assert.equal(chatOffer(genuine,{...c,plotId:restricted.id}).state,'ineligible');
 state.catalog.marketing!.campaigns=[];assert.equal(chatOffer(projectBrowse(state,'grove'),c).state,'none');assert.equal(chatOffer(genuine,changeChatVenture('unknown')).state,'unavailable');
});
test('I2-06 obsolete question/venture/language and close responses cannot replace a current read',()=>{
 const guard=createChatReadGuard(),a=guard.begin(),b=guard.begin(),c=guard.begin();assert.equal(a(),false);assert.equal(b(),false);assert.equal(c(),true);guard.invalidate();assert.equal(c(),false);assert.equal(guard.begin()(),true);
});
test('I2-06 Others question is mandatory even when requireQuestion is false; callback and ordinary messages remain optional',()=>{
 assert.throws(()=>validateCustomerRequest({...body(),remarks:'  ',requireQuestion:false},'enquiry','2026-12-11'));
 assert.doesNotThrow(()=>validateCustomerRequest({...body(),remarks:'',chatbot:{intent:'callback',topicId:'FAQ-10'}},'enquiry','2026-12-11'));
 const regular={...body(),remarks:''};delete regular.chatbot;assert.doesNotThrow(()=>validateCustomerRequest(regular,'enquiry','2026-12-11'));
 for(const origin of [null,{},[],{intent:'question',topicId:'FAQ-01'},{intent:'callback',topicId:'FAQ-01'},{intent:'topic',topicId:'FAQ-99'},{intent:'topic',topicId:'FAQ-10'},{intent:'question',topicId:null,role:'sales'}])assert.equal(validChatOrigin(origin,'enquiry'),false);
 assert.equal(validChatOrigin({intent:'pickup',topicId:'FAQ-08'},'visit'),true);assert.equal(validChatOrigin({intent:'pickup',topicId:'FAQ-08'},'enquiry'),false);
});
test('I2-06 in-flight close/reopen and double send share one immutable attempt, then a genuine new enquiry uses a new identity',async()=>{
 let finish!:(r:{reference:string})=>void;const sent:CustomerRequestInput[]=[],a=createChatAttempt(async b=>{sent.push(b);return new Promise(r=>{finish=r;});}),b=body();
 const pending=a.submit(b);b.name='Changed outside snapshot';await a.submit(body());assert.equal(sent.length,1);assert.equal(sent[0].name,'Fictional Chat Review');assert.equal(a.reset(),false);assert.equal(a.get().status,'pending');
 // Closing is only visibility; no attempt.reset/invalidate is called.
 assert.equal(a.get().status,'pending');finish({reference:'ENQ-0123'});await pending;assert.equal(a.get().reference,'ENQ-0123');await a.submit(body());assert.equal(sent.length,1);
 assert.equal(a.reset(),true);const next=body(),p=a.submit(next);assert.notEqual(sent[1].operationId,sent[0].operationId);finish({reference:'ENQ-0124'});await p;
});
test('I2-06 lost-response recovery replays original material, even if a caller supplies changed values',async()=>{
 const sent:CustomerRequestInput[]=[],a=createChatAttempt(async b=>{sent.push(b);if(sent.length===1)throw new TypeError('Lost response');return {reference:'ENQ-0123'};});
 const first=body();await a.submit(first);assert.equal(a.get().status,'uncertain');assert.equal(a.reset(),false);await a.submit({...body(),remarks:'Different'});assert.deepEqual(sent[1],sent[0]);assert.equal(a.get().status,'saved');
});
test('I2-06 definitive validation rejection allows a fresh corrected identity; server failure retains the original',async()=>{
 const sent:CustomerRequestInput[]=[],a=createChatAttempt(async b=>{sent.push(b);if(sent.length===1)throw new HttpError(400,'Invalid');if(sent.length===2)throw new HttpError(503,'Unavailable');return {reference:'ENQ-0123'};});
 await a.submit(body());assert.equal(a.get().status,'rejected');assert.equal(a.locked(),false);await a.submit(body());assert.notEqual(sent[1].operationId,sent[0].operationId);assert.equal(a.get().status,'uncertain');await a.submit();assert.deepEqual(sent[2],sent[1]);
});
test('I2-06 a result after customer/logout invalidation cannot publish protected draft state or affect a replacement instance',async()=>{
 let finish!:(r:{reference:string})=>void;const a=createChatAttempt(()=>new Promise(r=>{finish=r;}));let notifications=0;a.subscribe(()=>notifications++);const p=a.submit(body());a.invalidate();
 const replacement=createChatAttempt(async()=>({reference:'ENQ-9999'}));await replacement.submit(body());finish({reference:'ENQ-0123'});await p;assert.equal(notifications,1);assert.equal(a.get().reference,'');assert.equal(replacement.get().reference,'ENQ-9999');
});
