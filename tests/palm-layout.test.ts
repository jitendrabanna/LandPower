import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PALM_PARCELS,palmSpringsPlots} from '../src/data/palmSpringsPlan.ts';
import {readPlot} from '../src/persistence/catalogStorage.ts';
import {websiteBrowse} from '../server/website-views.ts';
import {newState} from '../src/domain/booking.ts';
import {publicPlot} from '../server/public-plots.ts';
import {displayPlot} from '../server/booking-requests.ts';

test('Palm mapping has one checked parcel for every label and excludes non-plot areas',()=>{
 assert.equal(PALM_PARCELS.length,339);
 assert.deepEqual(PALM_PARCELS.map(p=>p.number),Array.from({length:339},(_,i)=>i+1));
 for(const p of PALM_PARCELS){assert.equal(p.points.length,4);assert.ok(p.points.every(([x,y])=>x>=0&&x<=714&&y>=290&&y<=1105));assert.ok(p.label[0]>0&&p.label[1]>0);}
 const contains=(n:number,x:number,y:number)=>{const p=PALM_PARCELS.find(p=>p.number===n)!;assert.ok(x>=Math.min(...p.points.map(p=>p[0]))&&x<=Math.max(...p.points.map(p=>p[0]))&&y>=Math.min(...p.points.map(p=>p[1]))&&y<=Math.max(...p.points.map(p=>p[1])));};
 contains(1,583,818);contains(4,520,1095);contains(95,242,818);contains(202,399,320);contains(228,211,478);contains(339,70,528);
 // Known differently sized cells, rather than a generated whole-image grid.
 assert.equal(PALM_PARCELS.find(p=>p.number===202)!.points[2][1]-PALM_PARCELS.find(p=>p.number===202)!.points[0][1],50);
});
test('numbered Palm inventory round-trips without invented measurements or private fields',()=>{
 for(const p of palmSpringsPlots()){
  assert.deepEqual(readPlot(p),p);assert.equal(p.initialStatus,'Available');assert.equal(p.area,0);assert.equal(p.facing,'Not recorded');assert.equal(p.road,0);
  assert.equal(displayPlot(p).measurementsPending,true);assert.equal(publicPlot(p).measurementsPending,true);
  assert.throws(()=>readPlot({...p,measurementsPending:undefined}));
  assert.throws(()=>readPlot({...p,ventureId:'grove'}));
 }
});
test('website availability is independent of unknown measurements and honors later holds',()=>{
 const s=newState();s.catalog.ventures.push({id:'palm-springs',name:'Palm Springs',location:'Bhogapuram',region:'Andhra Pradesh',kind:'real',prefix:'PS',rate:0,held:[],booked:[],sold:[],restricted:[]});
 s.catalog.plots.push(...palmSpringsPlots());let browse=websiteBrowse(s,'palm-springs');
 assert.equal(browse.plots.length,339);assert.ok(Object.values(browse.facts).every(p=>p.status==='Available'&&p.bookable));
 assert.ok(browse.plots.every(p=>!('rate' in p)&&!('premium' in p)));
 s.catalog.plots.find(p=>p.id==='PS-095')!.initialStatus='Held';browse=websiteBrowse(s,'palm-springs');assert.equal(browse.facts['PS-095'].status,'Held');assert.equal(browse.facts['PS-095'].bookable,false);
});
