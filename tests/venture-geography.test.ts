import test from 'node:test';
import assert from 'node:assert/strict';
import { newState } from '../src/domain/booking.ts';
import { publicVentureFacts, publicVentureLocation } from '../src/config/venturePublicFacts.ts';
import { projectBrowse } from '../server/public-plots.ts';
import { validateGeography, satelliteStyle } from '../src/domain/ventureGeography.ts';
import type { GeographicLayout } from '../src/domain/ventureGeography.ts';
import type { GoogleMapsApi } from '../src/services/googleMaps.ts';

// Fictional geography for validation only. Never attached to the application or real phase.
const inventory = [{ id: 'test-a', ventureId: 'test-venture' }, { id: 'test-b', ventureId: 'test-venture' }, { id: 'foreign', ventureId: 'other' }];
function geometry(): GeographicLayout { return { ventureId: 'test-venture', phaseId: 'test-phase', revision: '1', crs: 'EPSG:4326',
  source: 'Isolated fictional test survey', checkedAt: '2026-12-11', independentCheck: 'Fictional independent controls',
  bounds: { west: 10, east: 10.01, south: 20, north: 20.01 },
  parcels: [{ plotId: 'test-a', ring: [[10,20],[10.002,20],[10.002,20.002],[10,20.002],[10,20]], label: [10.001,20.001] }] }; }
const validate = (g: unknown) => validateGeography(g, 'test-venture', 'test-phase', inventory);
test('published Phase-II facts preserve verified identity and withhold unconfirmed boundaries/nearby values', () => {
  const f = publicVentureFacts('grove')!;
  assert.equal(f.phaseId, 'river-oaks-phase-2'); assert.equal(f.rera?.number, 'P01190103045');
  assert.equal(f.rera?.project, 'RIVER OAKS PHASE 2'); assert.match(f.rera!.promoter, /^ORIENTAL SYNTHESIS/);
  assert.equal(f.location, 'Ragolu, Srikakulam, Andhra Pradesh'); assert.equal(f.layoutApproval, null);
  assert.deepEqual(f.destination?.point,[83.9119897,18.3553857]); assert.equal(f.geography, null); assert.deepEqual(f.nearby, []);
  assert.doesNotMatch(JSON.stringify(f), /44\/2019|14177012475731836651|evidence|verified|validUntil|validity|application/i);
  assert.equal(new URL(f.rera!.searchUrl).hostname, 'rera.ap.gov.in');
  assert.equal(publicVentureFacts('meadows'), null); assert.equal(publicVentureLocation('unknown'), null);
  f.rera!.number = 'tampered'; assert.equal(publicVentureFacts('grove')!.rera!.number, 'P01190103045');
});
test('I2-03 factual projection and geographic reads preserve all source business records and restrictions', () => {
  const state = newState(), before = structuredClone(state), data = projectBrowse(state, 'grove');
  assert.equal(data.venture.publicFacts?.location, publicVentureLocation('grove'));
  assert.deepEqual(data.venture.publicFacts, publicVentureFacts('grove'));
  assert.equal(data.plots.filter(p=>p.sourceRecord).length,141); assert.equal(data.plots.filter(p=>p.sourceMissing).length,2);
  for (const p of data.plots.filter(p=>p.sourceMissing)) { assert.equal(data.facts[p.id].bookable, false); assert.equal(data.facts[p.id].price, null); }
  assert.equal(validateGeography(data.venture.publicFacts?.geography, 'grove', 'river-oaks-phase-2', data.plots).status, 'UNAVAILABLE');
  assert.deepEqual(state, before);
});
test('I2-03 stable geographic IDs join only the exact venture/phase; missing shapes stay in inventory', () => {
  const result = validate(geometry()); assert.equal(result.status, 'READY'); assert.match(result.diagnostics[0], /test-b/);
  for (const patch of [{ ventureId:'other' },{ phaseId:'other' },{ crs:'pixels' },{ source:'' },{ independentCheck:'' },{ checkedAt:'unknown' }])
    assert.equal(validate({...geometry(),...patch}).status,'UNAVAILABLE');
  const duplicate=geometry(); duplicate.parcels.push(structuredClone(duplicate.parcels[0])); assert.equal(validate(duplicate).status,'UNAVAILABLE');
  for (const plotId of ['foreign','12','missing']) { const g=geometry(); g.parcels[0].plotId=plotId; assert.equal(validate(g).status,'UNAVAILABLE'); }
});
test('I2-03 invalid coordinates, swapped order, bounds, closure and outside labels fail closed', () => {
  for (const point of [[NaN,20],[Infinity,20],[181,20],[10,91],[20,10]]) {
    const g=geometry(); g.parcels[0].ring[1]=point as [number,number]; assert.equal(validate(g).status,'UNAVAILABLE');
  }
  const open=geometry(); open.parcels[0].ring.pop(); assert.equal(validate(open).status,'UNAVAILABLE');
  const flat=geometry(); flat.parcels[0].ring=[[10,20],[10.001,20],[10.002,20],[10,20]]; assert.equal(validate(flat).status,'UNAVAILABLE');
  const outside=geometry(); outside.parcels[0].label=[10.009,20.009]; assert.equal(validate(outside).status,'UNAVAILABLE');
  assert.equal(validate({...geometry(),bounds:{west:10,east:50,south:20,north:25}}).status,'UNAVAILABLE');
});
test('I2-03 overlay styling is presentation only and never supplies booking eligibility', () => {
  for(const status of ['Available','Booked','Registered','Restricted','Needs review']) {
    const s=satelliteStyle(status,true,true); assert.ok(s.fillOpacity<1); assert.equal(s.strokeWeight,4);
    assert.equal('bookable' in s,false); assert.equal(satelliteStyle(status,false,false).clickable,false);
  }
  assert.equal(satelliteStyle('Needs review',false,true).fillColor,satelliteStyle('Restricted',false,true).fillColor);
});

async function loaderFixture() {
  const scripts: {src:string;async:boolean;id:string;nonce?:string;onerror?:()=>void;remove():void}[]=[];
  const fakeWindow: {google?:{maps:GoogleMapsApi};__landPowerMapsReady?:()=>void;gm_authFailure?:()=>void} = {};
  const oldWindow=Object.getOwnPropertyDescriptor(globalThis,'window'), oldDocument=Object.getOwnPropertyDescriptor(globalThis,'document');
  let removed=0;
  Object.defineProperty(globalThis,'window',{configurable:true,value:fakeWindow});
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({remove(){removed++;}}),querySelector:()=>null,head:{append(s:typeof scripts[number]){scripts.push(s);}}}});
  const loader: typeof import('../src/services/googleMaps.ts') = await import('../src/services/googleMaps.ts?test='+crypto.randomUUID());
  const api={Map:class {},Polygon:class {},OverlayView:class {}} as unknown as GoogleMapsApi;
  return {loader,scripts,fakeWindow,api,get removed(){return removed;},close(){
    if(oldWindow)Object.defineProperty(globalThis,'window',oldWindow);else Reflect.deleteProperty(globalThis,'window');
    if(oldDocument)Object.defineProperty(globalThis,'document',oldDocument);else Reflect.deleteProperty(globalThis,'document');
  }};
}
test('I2-03 Maps loader is lazy, refuses absent key, deduplicates concurrent loads and reuses one API',async()=>{
  const f=await loaderFixture();try {
    assert.equal(f.scripts.length,0); await assert.rejects(f.loader.loadGoogleMaps('')); assert.equal(f.scripts.length,0);
    const a=f.loader.loadGoogleMaps('fictional-test-key'), b=f.loader.loadGoogleMaps('fictional-test-key');
    assert.equal(a,b); assert.equal(f.scripts.length,1); assert.equal(new URL(f.scripts[0].src).searchParams.get('loading'),'async');
    assert.doesNotMatch(f.scripts[0].src,/drawing|places|routes/);
    f.fakeWindow.google={maps:f.api}; f.fakeWindow.__landPowerMapsReady!(); assert.equal(await a,f.api);
    assert.equal(await f.loader.loadGoogleMaps('fictional-test-key'),f.api); assert.equal(f.scripts.length,1);
  }finally{f.close();}
});
test('I2-03 network failure permits explicit retry; authentication failure never appears as success',async()=>{
  const f=await loaderFixture();try {
    const first=f.loader.loadGoogleMaps('fictional-test-key'); f.scripts[0].onerror!(); await assert.rejects(first,/Map unavailable/); assert.equal(f.removed,1);
    const retry=f.loader.loadGoogleMaps('fictional-test-key'); assert.equal(f.scripts.length,2);
    let authFailures=0;const off=f.loader.onMapsFailure(()=>authFailures++);
    f.fakeWindow.gm_authFailure!(); await assert.rejects(retry); assert.ok(authFailures>=1); off();
    await assert.rejects(f.loader.loadGoogleMaps('fictional-test-key')); assert.equal(f.scripts.length,2);
  }finally{f.close();}
});
test('I2-03 stalled map requests have a bounded loading timeout',async(t)=>{
  const f=await loaderFixture();t.mock.timers.enable({apis:['setTimeout']});try {
    const result=f.loader.loadGoogleMaps('fictional-test-key');const rejection=assert.rejects(result,/Map unavailable/);
    t.mock.timers.tick(20001); await rejection; assert.equal(f.removed,1);
  }finally{t.mock.timers.reset();f.close();}
});

test('River Oaks place settings provide independent share/directions links without claiming parcel geometry', () => {
  const facts=publicVentureFacts('grove')!, place=facts.destination!;
  assert.deepEqual(place.point,[83.9119897,18.3553857]);
  assert.equal(place.label,'River Oaks Layout');
  assert.equal(place.address,'Ragolu, Srikakulam, Andhra Pradesh 532484, India');
  const embed=new URL(place.embedUrl!), directions=new URL(place.directionsUrl!), external=new URL(place.url);
  assert.equal(embed.origin,'https://www.google.com'); assert.equal(embed.pathname,'/maps/embed');
  assert.ok(embed.searchParams.get('pb')?.includes('River Oaks Layout'));
  assert.equal(embed.searchParams.has('key'),false); assert.equal(embed.searchParams.has('q'),false);
  assert.equal(directions.pathname,'/maps/dir/');
  assert.equal(directions.searchParams.get('api'),'1');
  assert.equal(directions.searchParams.get('destination'),'18.3553857,83.9119897');
  assert.equal(directions.searchParams.has('origin'),false);
  assert.equal(directions.searchParams.has('destination_place_id'),false);
  assert.equal(external.origin,embed.origin); assert.ok(external.pathname.startsWith('/maps/place/River+Oaks+Layout/'));
  assert.equal(facts.geography,null); assert.equal(validateGeography(place,'grove',facts.phaseId,[]).status,'UNAVAILABLE');
  assert.equal(publicVentureFacts('meadows'),null);
  place.point=[0,0]; place.embedUrl='https://invalid.test/';
  assert.deepEqual(publicVentureFacts('grove')!.destination!.point,[83.9119897,18.3553857]);
  assert.equal(new URL(publicVentureFacts('grove')!.destination!.embedUrl!).hostname,'www.google.com');
});
