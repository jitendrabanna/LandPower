import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {harness,authorState,request} from './websiteFixture.ts';
import {readState} from '../src/persistence/demoStorage.ts';
import {websiteBrowse} from '../server/website-views.ts';
import {resolveWebsitePublic} from '../src/domain/websiteReads.ts';
import {browseContext,browseHref,safeBrowseReturn,bookingContext} from '../src/domain/plotBrowse.ts';
import {safeSourceRoute} from '../src/domain/siteVisitRequest.ts';
import {publicText} from '../src/domain/publicLocale.ts';
import type {WebsiteInput,WebsiteScope} from '../src/domain/websiteTypes.ts';
import type {DemoState} from '../src/domain/types.ts';
import {publicVentureListings} from '../server/venture-content.ts';
import {readVenture} from '../src/persistence/catalogStorage.ts';
const scope:WebsiteScope={familyId:'venture:palm-springs',kind:'venture',ventureId:'palm-springs'};
const input=JSON.parse(readFileSync(new URL('../server/content/palm-springs/content.json',import.meta.url),'utf8')) as WebsiteInput;
function palm(){const s=authorState();s.catalog.ventures.push({id:'palm-springs',name:'Palm Springs',location:'Bhogapuram',region:'Andhra Pradesh',kind:'real',inventoryMode:'reference-only',layoutImage:'/assets/palm-springs-layout.png',prefix:'PS',rate:0,held:[],booked:[],sold:[],restricted:[]});return s;}
const business=(s:DemoState)=>({plots:s.catalog.plots,campaigns:s.catalog.campaigns,marketing:s.catalog.marketing,offers:s.catalog.offers,finance:s.finance,documents:s.documents,purchases:s.purchases});
test('portfolio metadata survives persistence and projection without replacing provenance or assuming Ongoing',()=>{
 const h=harness(palm()),v=h.s.catalog.ventures.find(v=>v.id==='palm-springs')!;
 v.lifecycleStatus='ongoing';v.portfolioLocation='Bhogapuram, Visakhapatnam';
 const before=business(h.s);
 assert.equal(publicVentureListings(h.s).some(v=>v.id==='palm-springs'),false);
 h.save(input,scope);h.publish(scope);
 const restored=readState(JSON.stringify(h.s)),cards=publicVentureListings(restored);
 assert.deepEqual(cards.map(v=>v.id),['grove','palm-springs']);
 assert.equal(cards[0].location,'Ragolu, Srikakulam');assert.equal(cards[1].location,'Bhogapuram, Visakhapatnam');
 assert.ok(cards.every(v=>v.status==='ongoing'));
 assert.equal(restored.catalog.ventures[0].location,'Client-supplied plan');
 assert.deepEqual(business(restored),before);
 const savedPalm=restored.catalog.ventures.find(v=>v.id==='palm-springs')!;
 savedPalm.name='A revised published name';savedPalm.lifecycleStatus='upcoming';
 assert.equal(publicVentureListings(readState(JSON.stringify(restored)))[1].status,'upcoming');
 delete savedPalm.lifecycleStatus;
 assert.equal(publicVentureListings(readState(JSON.stringify(restored)))[1].status,undefined);
 assert.throws(()=>readVenture({...savedPalm,lifecycleStatus:'Available'}));
});
test('reference venture round-trips without inventing plots, payment plans or checklists',()=>{
 const s=palm(),before=business(s);assert.deepEqual(business(readState(JSON.stringify(s))),before);
 const duplicate=structuredClone(s);duplicate.catalog.ventures.push(duplicate.catalog.ventures[2]);assert.throws(()=>readState(JSON.stringify(duplicate)));
 const missing=structuredClone(s);missing.finance.defaults=missing.finance.defaults.filter(d=>d.ventureId!=='grove');assert.throws(()=>readState(JSON.stringify(missing)));
 const missingDocs=structuredClone(s);missingDocs.documents.families=missingDocs.documents.families.filter(f=>f.ventureId!=='grove');assert.throws(()=>readState(JSON.stringify(missingDocs)));
});
test('shared routes preserve exact venture context and reject mismatched parcel routing',()=>{
 const c=browseContext('#projects/palm-springs?section=plots',true);assert.equal(c.ventureId,'palm-springs');assert.equal(c.error,'');
 assert.match(browseHref(c,'venture'),/^#projects\/palm-springs\?/);assert.equal(safeBrowseReturn(browseHref(c,'venture')),browseHref(c,'venture'));
 assert.ok(browseContext('#projects/palm-springs?venture=grove',true).error);
 assert.equal(safeSourceRoute('/#projects/palm-springs?section=plots'),'/#projects/palm-springs');
 assert.ok(bookingContext('?book=RO-095&venture=palm-springs').error);
 assert.equal(bookingContext('?book=RO-095&venture=grove').error,'');
});
test('versioned publication survives round-trip, excludes financial fields and retains campaigns',()=>{
 const h=harness(palm()),before=business(h.s);assert.throws(()=>websiteBrowse(h.s,'palm-springs'));
 const save=h.save(input,scope);assert.equal(resolveWebsitePublic(h.s,scope).status,'DEFAULT');
 h.publish(scope);const read=readState(JSON.stringify(h.s)),view=websiteBrowse(read,'palm-springs');
 assert.equal(view.presentation?.heading,'Palm Springs');assert.equal(view.plots.length,0);assert.deepEqual(view.campaigns,[]);assert.deepEqual(business(read),before);
 assert.doesNotMatch(JSON.stringify(view),/"(?:rate|price|premium|paymentPlan|bookingAmount|balance)"/);
 assert.deepEqual(h.run(save.r),{ok:true,value:save.out});
 assert.equal(read.websiteContent!.families.filter(f=>f.ventureId==='palm-springs').length,1);
 const river=websiteBrowse(read,'grove');assert.equal(river.plots.length,143);assert.ok(river.facts['RO-095'].bookable);
});
test('managed page rejects monetary content, arbitrary frames and removal of required sections',()=>{
 for(const change of [(v:WebsiteInput)=>{v.page!.tagline='Price: 100000';},(v:WebsiteInput)=>{v.page!.location.embedUrl='https://example.test/collect';},(v:WebsiteInput)=>{delete v.page;}]){
  const h=harness(palm()),v=structuredClone(input);change(v);assert.equal(h.run(request(h.s,'save',scope,v)).ok,false);
 }
});
test('source layout stays byte-identical and public assets exclude the complete brochure',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../server/content/palm-springs/manifest.json',import.meta.url),'utf8'));
 const image=readFileSync(new URL('../public/assets/palm-springs-layout.png',import.meta.url));assert.equal(createHash('sha256').update(image).digest('hex'),manifest.layout.sha256);
 assert.equal(manifest.assets.length,9);assert.equal(new Set(manifest.assets.map((a:{sha256:string})=>a.sha256)).size,9);
 assert.equal(input.page!.location.embedUrl,'https://www.google.com/maps/embed?pb=!1m14!1m12!1m3!1d1387.838593137215!2d83.53452504475999!3d18.03592878384852!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!5e1!3m2!1sen!2sae!4v1797251431862!5m2!1sen!2sae');
});
test('approved venture content has all four language variants',()=>{
 const page=input.page!,strings=[input.heading,input.introduction,...input.highlights,page.tagline,page.supportingLine,page.attribution,page.overviewHeading,page.amenitiesIntroduction,page.layout.caption,page.location.title,page.location.text,...page.groups.flatMap(g=>[g.title,...g.items])];
 for(const locale of ['te','hi','or'] as const)for(const text of strings)assert.notEqual(publicText(locale,text),text,locale+': '+text);
});
