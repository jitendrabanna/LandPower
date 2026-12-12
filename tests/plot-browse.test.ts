import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newState } from '../src/domain/booking.ts';
import { projectBrowse } from '../server/public-plots.ts';
import { browseContext, browseCounts, browseHref, matchingPlots, safeBrowseReturn, bookingHref, bookingContext } from '../src/domain/plotBrowse.ts';
import { areaText } from '../src/domain/measurements.ts';
import { priceFor } from '../src/domain/pricing.ts';

test('one canonical public snapshot preserves 143 parcels, 141 source records, exact coordinates and no writes',()=>{
  const s=newState(),before=structuredClone(s),v=projectBrowse(s,'grove','2026-12-08T06:30:00Z'),n=browseCounts(v);
  assert.deepEqual(v.ventures.map(venture=>venture.id),['grove']);
  assert.throws(()=>projectBrowse(s,'meadows'),/unavailable/);
  assert.equal(n.mapped,143);assert.equal(n.matched,141);assert.equal(n.unmatched,2);
  assert.deepEqual(v.plots.map(p=>p.sitePlan?.points),s.catalog.plots.filter(p=>p.ventureId==='grove').map(p=>p.sitePlan?.points));
  assert.deepEqual(s,before);assert.equal(n.plots,Object.values(n.statuses).reduce((a,b)=>a+b,0));
  for(const p of v.plots.filter(p=>p.sourceMissing)){assert.equal(v.facts[p.id].bookable,false);assert.equal(v.facts[p.id].price,null);assert.equal(v.facts[p.id].status,'Restricted');}
});
test('public projection excludes private source fields, actors and historical accepted financial terms',()=>{
  const s=newState(),p=s.catalog.plots.find(p=>p.ventureId==='grove'&&p.sourceRecord)!;
  p.sourceRecord!.customer='PRIVATE TEST CUSTOMER';p.sourceRecord!.documentNo='PRIVATE-DOCUMENT';
  const text=JSON.stringify(projectBrowse(s,'grove'));
  assert.doesNotMatch(text,/PRIVATE TEST|PRIVATE-DOCUMENT|customer|documentNo|registrationDate|staff|profileId|password|aadhaar|receiptId/);
});
test('source allocation outranks stored availability and unavailable prices are never numeric zero',()=>{
  const s=newState(),p=s.catalog.plots.find(p=>p.sourceRecord?.status==='Registered')!;p.initialStatus='Available';
  let v=projectBrowse(s,'grove');assert.equal(v.facts[p.id].status,'Registered');assert.equal(v.facts[p.id].bookable,false);assert.equal(v.facts[p.id].price,null);
  const a=s.catalog.plots.find(p=>p.ventureId==='grove'&&v.facts[p.id].bookable)!;a.rate=NaN;
  v=projectBrowse(s,'grove');assert.equal(v.facts[a.id].price,null);assert.equal(v.facts[a.id].bookable,false);assert.match(v.facts[a.id].issue!,/unavailable/);
});
test('public and customer route contexts return identical layout/list IDs, details and price-filter semantics',()=>{
  const v=projectBrowse(newState(),'grove'),a=browseContext('#explore?venture=grove&status=Available&facing=East&price=under&view=layout');
  const b=browseContext(browseHref({...a,view:'list'},'venture'),true);
  assert.deepEqual(matchingPlots(v,a).map(p=>[p.id,v.facts[p.id]]),matchingPlots(v,b).map(p=>[p.id,v.facts[p.id]]));
  const all=matchingPlots(v,browseContext(''));assert.equal(new Set(all.map(p=>p.id)).size,all.length);
});
test('area labels round only for display; exact fractional area and integer-paise prices drive filters',()=>{
  const v=projectBrowse(newState(),'grove'),p=v.plots.find(p=>v.facts[p.id].bookable&&p.area%1!==0)!;
  const c=browseContext('#explore?area='+p.area);assert.ok(matchingPlots(v,c).some(x=>x.id===p.id));
  assert.equal(areaText(p.area),new Intl.NumberFormat('en-IN',{maximumFractionDigits:0}).format(p.area));
  assert.deepEqual(v.facts[p.id].price,priceFor(p,v.offers[p.id]));
  assert.ok(!matchingPlots(v,browseContext('#explore?area='+Math.round(p.area))).some(x=>x.id===p.id));
});
test('selection is stable across filters/view changes; unmatched selection is never replaced by first result',()=>{
  const v=projectBrowse(newState(),'grove'),p=v.plots[0],c=browseContext('#explore?plot='+p.id+'&q=not-found');
  assert.equal(matchingPlots(v,c).length,0);assert.equal(c.plotId,p.id);
  assert.equal(browseContext(browseHref({...c,view:'list'})).plotId,p.id);
});
test('context roundtrips venture, stable plot, filters, view, sort and validated campaign reference',()=>{
  const c=browseContext('#explore?venture=grove&plot=RO-012&view=list&status=Available&area=261.275975&facing=South&price=under&q=12&sort=price-asc&campaign=converted-campaign-community-preview-grove');
  assert.deepEqual(browseContext(browseHref(c)),c);assert.equal(safeBrowseReturn(browseHref(c)),browseHref(c));
  assert.match(bookingHref(c,'explore'),/book=RO-012/);assert.match(bookingHref(c,'explore'),/returnTo=/);
});
test('invalid/foreign references never silently become another venture; return URLs cannot redirect outside',()=>{
  assert.ok(browseContext('#explore?venture=missing').ventureId==='missing');
  assert.ok(browseContext('#projects/river-oaks-phase-ii?venture=meadows',true).error);
  for(const v of ['https://example.test','//example.test','javascript:alert(1)','#account?purchase=secret','#explore?venture=missing','#explore?price=free','#explore?plot=../secret'])assert.equal(safeBrowseReturn(v),null,v);
  const v=projectBrowse(newState(),'grove');assert.ok(!v.plots.some(p=>p.id==='B-12'));
});
test('campaigns and per-plot prices change coherently on new snapshot; prior snapshot remains unchanged',()=>{
  const s=newState(),before=projectBrowse(s,'grove'),campaign=s.catalog.marketing!.campaigns.find(c=>c.ventureId==='grove')!;
  const p=before.plots.find(p=>before.facts[p.id].bookable&&before.offers[p.id].campaignId===campaign.id)!;
  campaign.status='Paused';const after=projectBrowse(s,'grove');
  assert.ok(before.campaigns.some(c=>c.id===campaign.id));assert.ok(!after.campaigns.some(c=>c.id===campaign.id));
  assert.equal(after.offers[p.id].discountBasisPoints,0);assert.ok(after.facts[p.id].price!.total>before.facts[p.id].price!.total);
});
test('duplicate core identity fails closed; geometry does not create additional business rows',()=>{
  const s=newState(),v=projectBrowse(s,'grove');assert.equal(browseCounts({...v,plots:[...v.plots,v.plots[0]]}).plots,143);
  s.catalog.plots.push(structuredClone(s.catalog.plots[0]));assert.throws(()=>projectBrowse(s,'grove'),/Conflicting/);
});
test('booking login retains exact plot, filters and campaign context without granting price or redirect authority',()=>{
  const c=browseContext('#explore?venture=grove&plot=RO-012&view=list&status=Available&campaign=example-campaign');
  const url=new URL(bookingHref(c,'explore'),'https://local.example.test');
  assert.equal(url.searchParams.get('entry'),'customer');assert.deepEqual(bookingContext(url.search),{plotId:'RO-012',ventureId:'grove',error:''});
  const back=browseContext(safeBrowseReturn(url.searchParams.get('returnTo'))!);assert.equal(back.campaignId,c.campaignId);assert.equal(back.view,'list');assert.equal(back.filters.status,'Available');
  assert.deepEqual([...url.searchParams.keys()].sort(),['book','entry','returnTo','venture']);
});
test('booking return rejects foreign plots, mismatched parents, unsafe destinations and invalid parcel IDs',()=>{
  for(const search of ['?book=','?book=RO-000','?book=RO-144','?book=B-01&venture=meadows','?book=RO-012&venture=meadows','?book=RO-012&returnTo=https%3A%2F%2Fexample.test','?book=RO-012&returnTo=%23explore%3Fventure%3Dgrove%26plot%3DRO-013','?book=RO-012&returnTo=%23explore%3Fventure%3Dmeadows%26plot%3DRO-012'])assert.ok(bookingContext(search).error,search);
  assert.equal(bookingContext('?book=RO-012&venture=grove').error,'');assert.equal(bookingContext('').plotId,null);
});
