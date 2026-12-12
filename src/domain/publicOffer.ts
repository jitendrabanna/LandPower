import type { PublicPromotion } from './campaignPromotion.ts';
import type {WebsiteBrowse as BrowseSnapshot} from './websiteViews.ts';

/** Presentation only. These checks never grant eligibility or calculate a price. */
export const PUBLIC_OFFER_COPY = {
  unavailable: 'Current offer terms are unavailable. Ask our team for confirmed pricing and eligibility.',
  pricing: 'Online prices and reservations are currently unavailable. Send an enquiry for current availability and terms.',
  request: 'A site-visit request does not reserve a plot or confirm the offer.',
  exclusions: 'Premiums and other charges are excluded. Eligibility and the final amount are confirmed during booking.',
};
export function offerTerms(p: PublicPromotion) {
  const supported = p.discount?.kind === 'percentage' && p.discount.basis === 'plot base price'
    && Number.isSafeInteger(p.discount.basisPoints) && p.discount.basisPoints > 0 && p.discount.basisPoints <= 10000;
  // Missing provenance must not turn sample calculations into a public commercial promise.
  const available = p.simulated === false && supported;
  const percentage = supported && p.discount ? String(p.discount.basisPoints / 100) : null;
  return { available, percentage, essential: available ? PUBLIC_OFFER_COPY.exclusions : PUBLIC_OFFER_COPY.unavailable,
    detail: available ? `Save ${percentage}% on the base price of selected eligible plots. ${PUBLIC_OFFER_COPY.exclusions}` : PUBLIC_OFFER_COPY.pricing,
    request: PUBLIC_OFFER_COPY.request };
}

export { publicVentureLocation } from '../config/venturePublicFacts.ts';

export function currentOffer(data: BrowseSnapshot, campaignId = '', plotId = '') {
  const selected = data.plots.find(p => p.id === plotId);
  const actual = selected ? data.campaigns.find(p => p.id === data.offers[selected.id]?.campaignId) : undefined;
  const promotion = actual ?? data.campaigns.find(p => p.id === campaignId) ?? data.campaigns[0];
  const linked = campaignId && !data.campaigns.some(p => p.id === campaignId)
    ? data.campaignAvailability?.find(p => p.id === campaignId)?.reason ?? 'unavailable' : null;
  const empty = !promotion && data.campaignAvailability?.some(p => p.reason === 'no-eligible-plots');
  const unavailable = !promotion && data.campaignAvailability?.some(p => p.reason === 'unavailable');
  const count = promotion ? data.plots.filter(p => data.facts[p.id]?.bookable && data.offers[p.id]?.campaignId === promotion.id).length : 0;
  return { promotion, linked, empty, unavailable, count,
    ineligible: !!promotion && promotion.kind!=='membership' && !!selected && (!data.facts[selected.id]?.bookable || data.offers[selected.id]?.campaignId !== promotion.id),
    publicPricing: data.simulation === false };
}
