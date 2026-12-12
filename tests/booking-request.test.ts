import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBookingAttempt} from '../src/services/bookingAttempt.ts';
import {HttpError} from '../src/portal/api.ts';
import {websiteText,monetaryText} from '../src/domain/websitePresentation.ts';
import {websiteBrowse,websiteOperation,websiteGallery} from '../server/website-views.ts';
import {newState} from '../src/domain/booking.ts';
import {websiteBrowseContext,websiteMatchingPlots,bookingHref,bookingContext} from '../src/domain/plotBrowse.ts';
import {publicText} from '../src/domain/publicLocale.ts';
import type {BookingRequestInput,BookingRequestReceipt} from '../src/domain/bookingRequest.ts';
const input:BookingRequestInput={operationId:'86eafbc5-eb0d-4ce9-9551-0d1cf1794039',ventureId:'grove',plotId:'RO-095',funding:'bank',bankId:'hdfc',contextToken:'opaque',language:'te',sourceRoute:'/#explore'};
const receipt:BookingRequestReceipt={reference:'ENQ-9001',status:'New',submittedAt:'2026-12-12T12:00:00Z',venture:{id:'grove',name:'River Oaks Phase-II'},plot:{id:'RO-095',number:'95'},funding:'bank',preferredBank:{id:'hdfc',name:'HDFC Bank'},campaign:null,language:'te'};
test('pending, duplicate activation and lost acknowledgement freeze the payload, locale and identity',async()=>{
 let finish!:(r:BookingRequestReceipt)=>void,calls=0;const sent:BookingRequestInput[]=[],remembered:(string|null)[]=[];
 const attempt=createBookingAttempt(async body=>{sent.push(body);calls++;if(calls===1)throw new HttpError(0,'Lost response');return new Promise(r=>{finish=r;});},id=>remembered.push(id));
 const draft=structuredClone(input);await attempt.submit(draft);assert.equal(attempt.get().status,'uncertain');draft.language='hi';draft.funding='own';delete draft.bankId;
 const retry=attempt.submit(draft);await attempt.submit({...draft,operationId:crypto.randomUUID()});assert.equal(calls,2);assert.deepEqual(sent[0],input);assert.deepEqual(sent[1],input);finish(receipt);await retry;
 assert.equal(attempt.get().receipt,receipt);assert.equal(remembered.at(-1),null);await attempt.submit(input);assert.equal(calls,2);
});
test('definitive rejection allows correction; logout invalidates late private callbacks',async()=>{
 let finish!:(r:BookingRequestReceipt)=>void,calls=0;const attempt=createBookingAttempt(async()=>{if(++calls===1)throw new HttpError(400,'Choose funding','booking_funding');return new Promise(r=>{finish=r;});},()=>{});
 await attempt.submit(input);assert.equal(attempt.get().status,'rejected');const pending=attempt.submit({...input,language:'or'});attempt.invalidate();finish(receipt);await pending;assert.deepEqual(attempt.get(),{status:'idle',receipt:null,errorCode:''});
});
test('recovery retains a real reference, while cancellation starts no replacement request',()=>{const attempt=createBookingAttempt(async()=>receipt,()=>{});attempt.recovered(receipt);assert.equal(attempt.get().receipt?.reference,receipt.reference);attempt.recovered(null);assert.equal(attempt.get().status,'idle');});
test('website projections omit financial objects without changing authoritative records',()=>{
 const state=newState('booking-projection-test'),before=structuredClone(state),data=websiteBrowse(state,'grove');
 assert.doesNotMatch(JSON.stringify(data),/"(?:price|rate|premium|discountAmount|bookingAmount|paymentPlan|pricePaise)"/);
 assert.equal(data.plots.length,143);assert.ok(data.plots.some(p=>p.area>0&&p.road>0));assert.deepEqual(state,before);
 assert.deepEqual(websiteOperation({action:'journey',result:{purchaseId:'P-1',amount:8900,price:{total:4},receipt:{amount:4}}}),{action:'journey',result:{purchaseId:'P-1'}});
});
test('retired financial filters preserve useful parcel, status, area and view context',()=>{const data=websiteBrowse(newState('filter-test'),'grove');const c=websiteBrowseContext('#explore?plot=RO-095&price=over&sort=price-asc&view=list');assert.equal(c.error,'');assert.equal(c.plotId,'RO-095');assert.equal(c.filters.price,'');assert.equal(c.sort,'number');assert.equal(websiteMatchingPlots(data,c).length,143);});
test('managed monetary copy is replaced in all scripts; areas, references, dates and percentages survive',()=>{
 for(const text of ['₹50,000','INR 1,00,000','500 రూపాయలు','५०० रुपये','୫୦୦ ଟଙ୍କା','2 lakh','Price: 50000'])assert.notEqual(websiteText(text),text,text);
 for(const text of ['200 sq yd','Plot 95','40 ft road','ENQ-0042','12 December 2026','Save 2%','Applicable campaign · 2%'])assert.equal(websiteText(text),text,text);
 for(const locale of ['en','te','hi','or'] as const){const sms=publicText(locale,'Land Power: Your request for {venture}, Plot {plotNumber}, has been received. Reference: {reference}. Our Sales team will contact you about the next steps.',{venture:'River Oaks Phase-II',plotNumber:'95',reference:'ENQ-0042'});assert.equal(monetaryText.test(sms),false);assert.ok(sms.includes('ENQ-0042'));if(locale!=='en')assert.notEqual(publicText(locale,'Confirm Request'),'Confirm Request');}
});

test('gallery projection withholds monetary translation sources without changing originals or safe editors',()=>{
 const media={id:'photo',ventureId:'grove',title:'Entrance',caption:'Entrance view',alt:'Entrance gate',category:'Entrance',position:0,state:'published' as const,cover:true,hero:true,width:100,height:100,revision:1,url:'/photo',thumbnail:'/thumb',original:'/original',translations:{te:{source:'{"caption":"Price: 50000"}',text:{title:'ప్రవేశం'}}}};
 const gallery={ventureId:'grove',revision:1,managedCount:1,limit:10,media:[media]},original=structuredClone(gallery);
 const projected=websiteGallery(gallery) as import('../src/domain/gallery.ts').Gallery;assert.deepEqual(gallery,original);assert.equal(projected.media[0].contentRestricted,true);assert.equal(projected.media[0].translations,undefined);assert.doesNotMatch(JSON.stringify(projected),/50000/);
 const safe=structuredClone(gallery);safe.media[0].translations.te.source='Entrance';assert.deepEqual(websiteGallery(safe),safe);
 const publicGallery={ventureId:'grove',revision:1,media:[{...media,translations:{te:{title:'500 రూపాయలు'}}}]};delete (publicGallery.media[0] as {state?:string}).state;
 assert.doesNotMatch(JSON.stringify(websiteGallery(publicGallery)),/500/);
});

test('a throttled retry cannot discard a possibly committed request identity',async()=>{
 let calls=0;const sent:BookingRequestInput[]=[],remembered:(string|null)[]=[];
 const attempt=createBookingAttempt(async body=>{sent.push(body);if(++calls===1)throw new HttpError(0,'Lost acknowledgement');if(calls===2)throw new HttpError(429,'Please retry later');return receipt;},id=>remembered.push(id));
 await attempt.submit(input);await attempt.submit({...input,operationId:crypto.randomUUID(),funding:'own'});assert.equal(attempt.get().status,'uncertain');assert.equal(remembered.at(-1),input.operationId);
 await attempt.submit();assert.equal(attempt.get().receipt?.reference,receipt.reference);assert.equal(sent.length,3);assert.ok(sent.every(body=>body.operationId===input.operationId&&body.funding==='bank'));
});

test('booking request availability survives absent pricing and campaigns, but rejects every ineligible status',()=>{
 const state=newState('booking-action-eligibility'),plot=state.catalog.plots.find(p=>p.id==='RO-095')!;
 for(const campaign of state.catalog.marketing?.campaigns??[])campaign.status='Paused';
 Reflect.deleteProperty(plot,'rate');Reflect.deleteProperty(plot,'premium');
 const original=structuredClone(state),data=websiteBrowse(state,'grove');
 assert.equal(data.facts[plot.id].bookable,true);assert.equal(data.campaigns.length,0);
 assert.equal(data.offers[plot.id].campaignId,undefined);
 assert.doesNotMatch(JSON.stringify(data),/"(?:price|rate|premium|total|bookingAmount|booking|balance)"/);
 assert.deepEqual(state,original);
 for(const status of ['Held','Booked','Sold','Registered','Restricted','Unknown']){
   const changed=structuredClone(state),p=changed.catalog.plots.find(p=>p.id===plot.id)!;
   Object.assign(p,{initialStatus:status});
   if(p.sourceRecord)Object.assign(p.sourceRecord,{status});
   assert.equal(websiteBrowse(changed,'grove').facts[plot.id].bookable,false,status);
 }
 const unverified=structuredClone(state);unverified.catalog.plots.find(p=>p.id===plot.id)!.sourceMissing=true;
 assert.equal(websiteBrowse(unverified,'grove').facts[plot.id].bookable,false);
});

test('both shared entry points keep the selected plot and return filters through customer sign-in',()=>{
 for(const where of ['explore','venture'] as const){
   const hash=(where==='venture'?'#projects/river-oaks-phase-ii':'#explore')+'?venture=grove&plot=RO-095&view=list&status=Available&facing=North&campaign=CAM-TEST&section=plots';
   const c=websiteBrowseContext(hash,where==='venture'),url=new URL(bookingHref(c,where),'http://localhost');
   assert.equal(url.pathname,'/portal');assert.equal(url.searchParams.get('entry'),'customer');
   assert.deepEqual(bookingContext(url.search),{ventureId:'grove',plotId:'RO-095',error:''});
   const back=websiteBrowseContext(url.searchParams.get('returnTo')!,where==='venture');
   assert.equal(back.plotId,c.plotId);assert.equal(back.ventureId,c.ventureId);assert.equal(back.view,'list');
   assert.equal(back.campaignId,'CAM-TEST');assert.deepEqual(back.filters,c.filters);
 }
});
