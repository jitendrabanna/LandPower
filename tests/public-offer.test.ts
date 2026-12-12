import test from 'node:test';
import assert from 'node:assert/strict';
import { newState } from '../src/domain/booking.ts';
import { projectBrowse } from '../server/public-plots.ts';
import { promotionCopy, selectPromotion } from '../src/domain/campaignPromotion.ts';
import { currentOffer, offerTerms, publicVentureLocation } from '../src/domain/publicOffer.ts';
import { priceFor } from '../src/domain/pricing.ts';

function fixture() { const state=newState(); return {state,campaign:state.catalog.marketing!.campaigns.find(c=>c.ventureId==='grove')!}; }

test('I2-02 sample-backed sources never become a genuine public discount or reservation claim',()=>{
  const {state}=fixture(),data=projectBrowse(state,'grove'),promotion=selectPromotion(state).promotion!;
  assert.equal(data.simulation,true); assert.equal(promotion.simulated,true);
  const terms=offerTerms(promotion);assert.equal(terms.available,false);assert.doesNotMatch(terms.detail,/%|\b2\b/);
  assert.match(terms.detail,/unavailable/);assert.equal(currentOffer(data).publicPricing,false);
  assert.equal(offerTerms({...promotion,simulated:undefined as unknown as boolean}).available,false);
});
test('I2-02 genuine-rule presentation uses exact basis points and shared exclusions, not a hardcoded offer',()=>{
  const {state,campaign}=fixture();campaign.discountBasisPoints=725;
  // Isolated presentation input only; no runtime switch or source record is introduced.
  const source=promotionCopy(state,campaign)!;assert.notEqual(source.kind,'membership');if(source.kind==='membership')throw Error('Expected property campaign');const promotion={...source,simulated:false},terms=offerTerms(promotion);
  assert.equal(terms.percentage,'7.25');assert.match(terms.detail,/Save 7.25% on the base price/);
  assert.match(terms.detail,/Premiums and other charges are excluded/);assert.match(terms.request,/does not reserve/);
  assert.doesNotMatch(terms.detail,/deadline|countdown|Active|configured|source/);
  assert.equal(offerTerms({...promotion,discount:{...promotion.discount,basisPoints:NaN}}).available,false);
});
test('I2-02 selected eligibility follows authoritative resolved price and cannot be granted by a URL campaign',()=>{
  const {state,campaign}=fixture(),data=projectBrowse(state,'grove');
  const eligible=data.plots.find(p=>data.facts[p.id].bookable&&data.offers[p.id].campaignId===campaign.id)!;
  assert.equal(currentOffer(data,'foreign-campaign',eligible.id).promotion?.id,campaign.id);
  assert.equal(currentOffer(data,'foreign-campaign',eligible.id).linked,'unavailable');
  assert.equal(currentOffer(data,campaign.id,eligible.id).ineligible,false);
  assert.deepEqual(data.facts[eligible.id].price,priceFor(eligible,data.offers[eligible.id]));
  const restricted=data.plots.find(p=>p.sourceMissing)!;
  assert.equal(currentOffer(data,campaign.id,restricted.id).ineligible,true);
  assert.equal(data.facts[restricted.id].price,null);assert.equal(data.facts[restricted.id].bookable,false);
});
test('I2-02 fully occupied targets have an explicit empty state instead of an immediately usable discount',()=>{
  const {state,campaign}=fixture();campaign.targetPlotIds=['RO-001'];
  const data=projectBrowse(state,'grove'),view=currentOffer(data,campaign.id);
  assert.equal(view.promotion,undefined);assert.equal(view.empty,true);assert.equal(view.linked,'no-eligible-plots');
});
test('I2-02 inactive, ended and unresolvable links remain distinct and no campaign means no panel',()=>{
  for(const status of ['Paused','Ended'] as const){const {state,campaign}=fixture();campaign.status=status;
    const view=currentOffer(projectBrowse(state,'grove'),campaign.id);assert.equal(view.promotion,undefined);
    assert.equal(view.linked,status==='Ended'?'ended':'paused');assert.equal(view.empty,false);
  }
  const {state}=fixture();state.catalog.marketing!.campaigns=[];const data=projectBrowse(state,'grove');
  assert.equal(currentOffer(data).promotion,undefined);assert.equal(currentOffer(data).unavailable,false);
  assert.equal(currentOffer(data,'unknown').linked,'unavailable');
});
test('I2-02 unsupported dates or price evidence fail closed without claiming an expiry date',()=>{
  const {state,campaign}=fixture();Object.assign(campaign,{endsAt:'2020-01-01T00:00:00Z'});
  const view=currentOffer(projectBrowse(state,'grove'),campaign.id);
  assert.equal(view.promotion,undefined);assert.equal(view.unavailable,true);assert.equal(view.linked,'unavailable');
});
test('I2-02 presentation reads preserve prices, allocations, source geometry and all business records',()=>{
  const {state}=fixture(),before=structuredClone(state);const data=projectBrowse(state,'grove');
  data.campaigns.forEach(p=>offerTerms(p));data.plots.forEach(p=>currentOffer(data,'',p.id));
  assert.deepEqual(state,before);assert.equal(data.plots.length,143);assert.equal(data.plots.filter(p=>p.sourceMissing).length,2);
  assert.equal(data.plots.filter(p=>p.sourceRecord).length,141);
});
test('I2-03 established phase location replaces the earlier withheld label; unknown IDs remain omitted',()=>{
  assert.equal(publicVentureLocation('grove'),'Ragolu, Srikakulam, Andhra Pradesh');assert.equal(publicVentureLocation('unknown'),null);
  const {state}=fixture();state.catalog.ventures[0].location='Client-supplied plan';
  assert.equal(selectPromotion(state).promotion?.venture.location,publicVentureLocation('grove'));
});
