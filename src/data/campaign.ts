/** One prepared campaign and one sample offer; no editable campaign workflow. */
export const SAMPLE_OFFER = Object.freeze({
  id: 'offer-base-02',
  discountBasisPoints: 200,
  appliesTo: 'base' as const,
});

export const DEMO_CAMPAIGN = Object.freeze({
  id: 'campaign-community-preview',
  name: 'Community Preview',
  headline: 'A place to begin.',
  offerId: SAMPLE_OFFER.id,
  ventureIds: ['grove', 'meadows'] as const,
});

