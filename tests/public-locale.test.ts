import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicMessages,publicText,publicTextLanguage,publicNumber,publicMoney,publicDate} from '../src/domain/publicLocale.ts';
import {HEADER_LANGUAGES,createHeaderLocalePreference} from '../src/domain/headerLocale.ts';
import {CHAT_SOURCE,chatText} from '../src/domain/chatLocale.ts';
import {SERVICE_CONTENT} from '../src/domain/publicContent.ts';
import {currentTranslations,readTranslations,galleryTranslationSource} from '../src/domain/contentTranslations.ts';
import {campaignTranslationSource,promotionCopy} from '../src/domain/campaignPromotion.ts';
import {newState} from '../src/domain/booking.ts';
import {createChatAttempt} from '../src/services/chatAttempt.ts';
import {validateCustomerRequest,createLocationLookup} from '../src/domain/customerRequest.ts';
import type {CustomerRequestInput} from '../src/domain/customerRequest.ts';
import {HttpError} from '../src/portal/api.ts';
const params=(s:string)=>[...s.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort();
test('I2-07 complete catalog rows have identical parameters, no duplicate sources or copied English',()=>{
 assert.equal(new Set(publicMessages.map(r=>r[0])).size,publicMessages.length);
 for(const row of publicMessages)for(const [i,locale]of ['en','te','hi','or'].entries()){
   assert.ok(row[i].trim(),row[0]);assert.deepEqual(params(row[i]),params(row[0]),locale+': '+row[0]);
   if(i)assert.notEqual(row[i],row[0],locale+': '+row[0]);
   const values=Object.fromEntries(params(row[0]).map(k=>[k,'53']));assert.doesNotMatch(publicText(locale as 'en',row[0],values),/\{\w+\}|undefined/);
 }
});
test('I2-07 all ten FAQ branches and all service descriptions have current native translations',()=>{
 for(const locale of ['te','hi','or']as const){for(const key of Object.keys(CHAT_SOURCE)as (keyof typeof CHAT_SOURCE)[])assert.notEqual(chatText(locale,key),CHAT_SOURCE[key],locale+': '+key);
 for(const c of Object.values(SERVICE_CONTENT)){for(const value of [c.title,c.eyebrow,c.intro,c.heading,c.overview,...c.features.flatMap(f=>[f.title,f.text]),...c.questions.flatMap(f=>[f.question,f.answer])])assert.equal(publicTextLanguage(locale,value),locale,value);}}
});
test('I2-07 explicit locale survives unavailable storage; invalid values use English and never alter other data',()=>{
 const preference=createHeaderLocalePreference(()=>{throw Error('storage blocked');});assert.equal(preference.get(),'en');for(const {code} of HEADER_LANGUAGES){preference.set(code);assert.equal(preference.get(),code);}preference.set('od');assert.equal(preference.get(),'or');
 for(const raw of ['od','TE','null','{broken',''])assert.equal(createHeaderLocalePreference(()=>({getItem:()=>raw,setItem:()=>{}})).get(),'en');
});
test('I2-07 formatting uses INR, Latin digits and date-only calendar values without timezone drift',()=>{
 for(const locale of ['en','te','hi','or']as const){assert.equal(publicMoney(locale,1234567).replace(/\D/g,''),'1234567');assert.match(publicMoney(locale,1234567),/₹/);assert.match(publicNumber(locale,261.275975,{maximumFractionDigits:6}),/261.275975/);
 const before=process.env.TZ;try{process.env.TZ='Pacific/Honolulu';const a=publicDate(locale,'2027-01-01');process.env.TZ='Pacific/Kiritimati';assert.equal(publicDate(locale,'2027-01-01'),a);assert.match(a,/2027/);}finally{if(before===undefined)delete process.env.TZ;else process.env.TZ=before;}}
});
test('I2-07 count messages handle zero, one and multiple without changing numeric meaning',()=>{
 for(const locale of ['en','te','hi','or'] as const)for(const count of [0,1,2])for(const source of ['{count} photos','{count} plots','{count} matching plots','{category} · {status} · {count} overviews']){
  const value=publicText(locale,source,{count,category:'River Oaks',status:'test'});assert.match(value,new RegExp(String(count)));assert.doesNotMatch(value,/\{\w+\}|undefined/);
 }
 assert.equal(publicText('en','{count} photos',{count:1}),'1 photo');assert.equal(publicText('en','{count} photos',{count:0}),'0 photos');
});
test('I2-07 gallery translation source change falls back to CURRENT English, metadata marks the fallback',()=>{
 const english={title:'A newly edited title',caption:'New caption',alt:'New description',category:'Roads'},source=galleryTranslationSource(english);
 const translations=readTranslations({te:{source,text:{title:'కొత్త శీర్షిక'}}},{title:240,caption:1200,alt:600});assert.equal(currentTranslations(translations,source)?.te?.title,'కొత్త శీర్షిక');
 assert.equal(currentTranslations(translations,galleryTranslationSource({...english,caption:'Changed current caption'})),undefined);
 assert.equal(publicText('te',english.caption),english.caption);assert.equal(publicTextLanguage('te',english.caption),'en');
 assert.throws(()=>readTranslations({od:{source,text:{title:'wrong'}}},{title:240}));assert.throws(()=>readTranslations({hi:{source,text:{title:'<script>'}}},{title:240}));
});
test('I2-07 campaign translation invalidates on current terms/eligibility change without changing offer math',()=>{
 const s=newState(),c=s.catalog.marketing!.campaigns.find(c=>c.ventureId==='grove')!;const before={discount:c.discountBasisPoints,targets:[...c.targetPlotIds],purchases:structuredClone(s.purchases)};
 c.presentation={eyebrow:'',details:'',priority:0,headline:'New source offer',translations:{hi:{source:campaignTranslationSource({...c,presentation:{eyebrow:'',details:'',priority:0,headline:'New source offer'}}),text:{headline:'नया प्रस्ताव'}}}};
 assert.equal(promotionCopy(s,c)?.translations?.hi?.headline,'नया प्रस्ताव');c.discountBasisPoints!+=1;assert.equal(promotionCopy(s,c)?.translations,undefined);c.discountBasisPoints=before.discount;assert.deepEqual(c.targetPlotIds,before.targets);assert.deepEqual(s.purchases,before.purchases);
});
test('I2-07 native names/questions/addresses keep marks and joiners across request validation',()=>{
 for(const [language,name]of [['te','పరీక్ష కస్టమర్'],['hi','परीक्षण ग्राहक'],['or','ପରୀକ୍ଷା ଗ୍ରାହକ']]as const){const body={requestVersion:2,operationId:crypto.randomUUID(),identity:'guest',name:name+'\u200d',mobile:'+97455550101',callingCode:'+974',email:'',ventureId:'grove',remarks:name+' ప్రశ్న?',language,preferredDate:'2027-01-01',preferredTime:'Afternoon',visitMode:'pickup',pickup:{address:'12 '+name+' వీధి',mapsUrl:'',position:null}};const copy=structuredClone(body);assert.doesNotThrow(()=>validateCustomerRequest(body,'visit','2026-12-11'));assert.deepEqual(body,copy);}
});
test('I2-07 pending / uncertain recovery retains original language and payload after displayed locale changes',async()=>{
 const bodies:CustomerRequestInput[]=[],preference=createHeaderLocalePreference(()=>undefined);let reject!:(e:Error)=>void;
 const attempt=createChatAttempt(async b=>{bodies.push(structuredClone(b));if(bodies.length===1)await new Promise((_ok,no)=>{reject=no;});return {reference:'ENQ-LANG-1'};});
 preference.set('te');const original={operationId:crypto.randomUUID(),language:preference.get(),name:'పరీక్ష కస్టమర్',remarks:'నా అసలు ప్రశ్న',pickup:{address:'12 పరీక్ష వీధి',position:{latitude:0,longitude:0,accuracy:8,capturedAt:'2026-12-11T06:00:00Z'}},preferredDate:'2027-01-01'}as CustomerRequestInput;
 const pending=attempt.submit(original);preference.set('or');assert.equal(attempt.get().status,'pending');assert.equal(attempt.reset(),false);reject(new HttpError(503,'private error'));await pending;assert.equal(attempt.get().status,'uncertain');await attempt.submit({...original,language:'or',remarks:'must not replace'});assert.deepEqual(bodies[1],original);assert.equal(attempt.get().reference,'ENQ-LANG-1');assert.equal(preference.get(),'or');
});
test('I2-07 locale switch does not restart or invalidate explicit geolocation callback',()=>{
 let calls=0,ok!:PositionCallback;const geo={getCurrentPosition(cb:PositionCallback){calls++;ok=cb;}},values:unknown[]=[];const preference=createHeaderLocalePreference(()=>undefined),lookup=createLocationLookup();lookup.start(geo,v=>values.push(v),()=>assert.fail());preference.set('or');ok({coords:{latitude:0,longitude:0,accuracy:8},timestamp:Date.parse('2026-12-11T06:00:00Z')}as GeolocationPosition);assert.equal(calls,1);assert.equal(values.length,1);lookup.invalidate();ok({coords:{latitude:1,longitude:1,accuracy:8},timestamp:Date.now()}as GeolocationPosition);assert.equal(values.length,1);
});
test('I2-07 locale never keys customer form, gallery, chat or translated details; canonical selector values retained',()=>{
 for(const name of ['CustomerRequestDialog','GuidedAssistant','SharedPlotBrowser','VentureGallery','PublicContent'])assert.doesNotMatch(readFileSync(new URL('../src/components/'+name+'.tsx',import.meta.url),'utf8'),/key=\{(?:locale|language|t\()/);
 assert.match(readFileSync(new URL('../src/components/CustomerRequestDialog.tsx',import.meta.url),'utf8'),/option key=\{time\} value=\{time\}/);
});
