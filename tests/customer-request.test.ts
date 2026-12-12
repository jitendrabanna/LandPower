import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLocationLookup,pickupMapUrl,positionMapUrl,validateCustomerRequest,validatePickup,validSharedPosition} from '../src/domain/customerRequest.ts';
import {newState} from '../src/domain/booking.ts';
import {readState} from '../src/persistence/demoStorage.ts';
import {buildManagementSnapshot} from '../src/domain/managementSnapshot.ts';
import type {Enquiry} from '../src/domain/salesTypes.ts';
const at='2026-12-11T06:00:00.000Z',today='2026-12-11';
const position={latitude:0,longitude:0,accuracy:25,capturedAt:at};
const input=(extra={})=>({requestVersion:2,identity:'guest',name:'Fictional Visitor',mobile:'+97455550101',callingCode:'+974',email:'',ventureId:'grove',remarks:'',language:'en',visitMode:'self',preferredDate:'',preferredTime:'Any time',...extra});
test('I2-05 independent pickup methods validate every supplied value, including legitimate zero coordinates',()=>{
  for(const p of [{address:'Fictional Library, west entrance'},{mapsUrl:'https://maps.app.goo.gl/ExamplePin123'},{position},{address:'Fictional Library, west entrance',position,mapsUrl:positionMapUrl(position)}])assert.ok(validatePickup(p));
  for(const p of [{},{address:'Qatar'},{address:'Andhra Pradesh, India'},{address:'United Arab Emirates'},{mapsUrl:'https://unrelated.test/a',position},{address:'Valid fictional landmark',position:{...position,latitude:91}},{address:'Valid fictional landmark',extra:'x'}])assert.throws(()=>validatePickup(p));
  assert.equal(validSharedPosition({...position,longitude:Infinity}),false);assert.equal(validSharedPosition({...position,latitude:'0'}),false);assert.equal(validSharedPosition({...position,accuracy:-1}),false);
});
test('I2-05 Maps links use exact secure hosts/paths; unrelated redirects, credentials and executable protocols fail',()=>{
  for(const url of [positionMapUrl(position),'https://www.google.co.in/maps/place/Library','https://maps.google.com/?q=Doha','https://goo.gl/maps/abc123','https://maps.app.goo.gl/abc123'])assert.ok(pickupMapUrl(url),url);
  for(const url of ['javascript:alert(1)','http://google.com/maps?q=Library','https://google.com.evil.test/maps?q=x','https://user@google.com/maps?q=x','https://google.com/url?q=x','https://maps.app.goo.gl/','https://google.com/maps','https://google.com/maps?q=x&redirect=https://bad.test','data:text/html,hello'])assert.equal(pickupMapUrl(url),null,url);
});
test('I2-05 self-arrival omits pickup; enquiry message requirement belongs only to its explicit caller',()=>{
  assert.equal(validateCustomerRequest(input(),'visit',today),null);
  assert.throws(()=>validateCustomerRequest(input({pickup:{position}}),'visit',today));
  assert.throws(()=>validateCustomerRequest(input({ventureId:null}),'visit',today));
  assert.equal(validateCustomerRequest(input({ventureId:null}),'enquiry',today),null);
  assert.throws(()=>validateCustomerRequest(input({requireQuestion:true}),'enquiry',today));
  assert.equal(validateCustomerRequest(input({requireQuestion:true,remarks:'What documents can I review?'}),'enquiry',today),null);
});
test('I2-05 international contact validation and date/daypart independence match server contracts',()=>{
  for(const extra of [{},{preferredDate:today},{preferredTime:'Afternoon'},{preferredDate:'2027-01-01',preferredTime:'Morning'},{mobile:'+442071234567',callingCode:'+44'}])assert.doesNotThrow(()=>validateCustomerRequest(input(extra),'visit',today));
  for(const extra of [{preferredDate:'2026-12-10'},{preferredDate:'2027-02-30'},{preferredTime:'Midnight'},{mobile:'5555'},{email:'bad'},{name:'A\u0000B'},{callingCode:'+91'},{remarks:5},{language:'unknown'}])assert.throws(()=>validateCustomerRequest(input(extra),'visit',today));
  const prior=process.env.TZ;try{for(const tz of ['America/Los_Angeles','Asia/Tokyo','Asia/Kolkata']){process.env.TZ=tz;assert.doesNotThrow(()=>validateCustomerRequest(input({preferredDate:today}),'visit',today));}}finally{if(prior===undefined)delete process.env.TZ;else process.env.TZ=prior;}
});
test('I2-05 one-shot location callbacks expire on clear/close/mode/manual submit and never revive',()=>{
  const callbacks:{ok:PositionCallback;bad:PositionErrorCallback|null;options?:PositionOptions}[]=[];
  const geo={getCurrentPosition(ok:PositionCallback,bad?:PositionErrorCallback|null,options?:PositionOptions){callbacks.push({ok,bad:bad??null,options});}};
  const lookup=createLocationLookup(),values:unknown[]=[],errors:string[]=[];
  const p={coords:{latitude:0,longitude:0,accuracy:10},timestamp:Date.parse(at)} as GeolocationPosition;
  for(const transition of ['clear','close','self','manual submit']){lookup.start(geo,p=>values.push(p),e=>errors.push(e));lookup.invalidate();callbacks.at(-1)!.ok(p);assert.equal(values.length,0,transition);}
  lookup.start(geo,p=>values.push(p),e=>errors.push(e));const earlier=callbacks.at(-1)!;lookup.start(geo,p=>values.push(p),e=>errors.push(e));earlier.ok(p);callbacks.at(-1)!.ok(p);assert.equal(values.length,1);assert.equal(errors.length,0);assert.deepEqual(callbacks.at(-1)!.options,{timeout:10000,maximumAge:0,enableHighAccuracy:true});
});
test('I2-05 denied, unavailable and timed-out geolocation offer manual fallback',()=>{
  const errors:string[]=[];for(const code of [1,2,3])createLocationLookup().start({getCurrentPosition(_ok,bad){bad?.({code} as GeolocationPositionError);}},()=>assert.fail(),e=>errors.push(e));
  assert.match(errors[0],/denied/);assert.match(errors[1],/unavailable/);assert.match(errors[2],/timed out/);assert.ok(errors.every(e=>/address or Maps link/.test(e)));
});
test('I2-05 a stalled permission prompt ends after ten seconds and rejects late callbacks',t=>{
  t.mock.timers.enable({apis:['setTimeout']});let success:PositionCallback|undefined;const values:unknown[]=[],errors:string[]=[];
  const lookup=createLocationLookup();lookup.start({getCurrentPosition(ok){success=ok;}},p=>values.push(p),e=>errors.push(e));
  t.mock.timers.tick(10000);assert.equal(errors.length,1);assert.match(errors[0],/timed out/);
  success?.({coords:{latitude:0,longitude:0,accuracy:10},timestamp:Date.parse(at)} as GeolocationPosition);assert.equal(values.length,0);
  lookup.start({getCurrentPosition(ok){ok({coords:{latitude:0,longitude:0,accuracy:10},timestamp:Number.MAX_VALUE} as GeolocationPosition);}},()=>assert.fail(),e=>errors.push(e));assert.match(errors[1],/unavailable/);
});
test('I2-05 typed pickup history survives source validation while reporting excludes precise location/contact',()=>{
  const s=newState(),e:Enquiry={id:'ENQ-0001',reference:'ENQ-0001',revision:0,customerId:null,ventureId:'grove',plotId:null,contact:{name:'Fictional Visitor',email:'',mobile:'+97455550101'},context:{venture:'River Oaks Phase-II',location:'Ragolu',plot:null},createdAt:at,source:{channel:'Website Site Visit',campaign:null},siteVisitRequest:{type:'Site Visit',queue:'Unassigned Sales',preferredDate:'2020-01-01',preferredTime:'Afternoon',country:null,region:null,locationSource:'unavailable',device:'unknown',browser:null,os:null,sessionReference:null,sourceRoute:'/#home',requestVersion:2,language:'en',callingCode:'+974',timeZone:'Asia/Kolkata',visitMode:'pickup',pickup:{address:'Fictional Library, west entrance',mapsUrl:'',position}},progress:'New',messages:[{id:'request-1',at,text:'Please discuss access.'}],events:[{id:'request-1',at,kind:'received'}],notes:[],nextAction:'',followUpDate:'',privateHistory:[],linkedPurchaseId:null,linkedAt:null,linkedQuotationId:null};
  s.sales.enquiries.push(e);s.sales.sequence=1;assert.deepEqual(readState(JSON.stringify(s)).sales.enquiries[0].siteVisitRequest,e.siteVisitRequest);
  const report=buildManagementSnapshot(s,at,'i205');assert.doesNotMatch(JSON.stringify(report),/Fictional Library|latitude|longitude|55550101/);
  e.siteVisitRequest!.pickup!.position!.latitude=91;assert.throws(()=>readState(JSON.stringify(s)));
});
