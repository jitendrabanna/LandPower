import type { PropertyType } from './publicMarketing.ts';

/** Editorial summaries reviewed against the company's public pages on 4 December 2026.
 * Source URLs and the link audit are in verification/local-content/REPORT.txt.
 * These descriptions never determine inventory, prices, approvals or booking eligibility.
 */
export const CONTENT_LINKS = {
  company: '#company', leadership: '#company/leadership',
  privacy: '#privacy-policy', terms: '#terms-and-conditions',
} as const;

export const SERVICE_CONTENT: Record<PropertyType, {
  title: string; eyebrow: string; image: string; intro: string; heading: string; overview: string;
  features: ReadonlyArray<{ title: string; text: string }>;
  questions: ReadonlyArray<{ question: string; answer: string }>;
}> = {
  'open-plots': {
    title: 'Room to build your future.', eyebrow: 'Open plots', image: 'plots',
    intro: 'Explore planned layouts, understand the land and imagine what comes next.',
    heading: 'Start with the ground beneath you.',
    overview: 'Land Power’s open-plot offering brings together location planning, layout infrastructure and support with property documents. Explore the mapped River Oaks Phase-II venture or talk to the team about other current options.',
    features: [
      { title: 'Connected locations', text: 'Review approach roads, surrounding development and everyday access.' },
      { title: 'Planned infrastructure', text: 'Ask about roads, drainage, lighting, landscaping and utilities in your selected layout.' },
      { title: 'Property documentation', text: 'Request the title records, layout approvals and registration information for the exact plot.' },
      { title: 'Space for your plans', text: 'Compare plot dimensions and orientation before arranging a visit.' },
    ],
    questions: [
      { question: 'Where can I explore individual plots?', answer: 'Open River Oaks Phase-II from Projects & Ventures to use the existing interactive layout, plot details and booking flow.' },
      { question: 'How do I confirm approvals and financing?', answer: 'Ask the team for project-specific approvals and lender information. A service overview does not establish approval or loan eligibility for a particular plot.' },
    ],
  },
  'luxury-villas': {
    title: 'A home with room for you.', eyebrow: 'Luxury villas', image: 'villa',
    intro: 'Thoughtful architecture, personal space and a closer connection to the outdoors.',
    heading: 'Consider the way you want to live.',
    overview: 'Land Power’s villa offering emphasises contemporary design, privacy and indoor–outdoor living within gated settings. Discuss available homes, floor plans and the level of personalisation offered by each development.',
    features: [
      { title: 'Architectural character', text: 'Explore elevations, materials, generous living spaces and natural light.' },
      { title: 'Outdoor living', text: 'Ask about gardens, terraces, decks and private pool options for the selected home.' },
      { title: 'Community amenities', text: 'Review the proposed clubhouse, recreation facilities and security arrangements.' },
      { title: 'Everyday convenience', text: 'Discuss maintenance, energy features, parking and connectivity.' },
    ],
    questions: [
      { question: 'Can I request a specific floor plan?', answer: 'Share your space requirements with the team. They can explain current designs and any customisation available for a particular villa.' },
      { question: 'Are all advertised amenities included?', answer: 'Confirm the specification and inclusions for the home you select. Features shown in a general service description may vary by development.' },
    ],
  },
  residential: {
    title: 'Everyday life, well considered.', eyebrow: 'Residential spaces', image: 'upcoming',
    intro: 'Homes and shared spaces designed around the rhythms of family life.',
    heading: 'A home. A neighbourhood. A community.',
    overview: 'Land Power’s residential approach centres on practical layouts, daylight and spaces where neighbours can connect. Explore current developments with the team and review the features of the specific community that interests you.',
    features: [
      { title: 'Comfortable interiors', text: 'Discuss usable space, ventilation and the orientation of available floor plans.' },
      { title: 'Shared places', text: 'Ask about community rooms, recreation areas, walking routes and play spaces.' },
      { title: 'Useful connections', text: 'Consider travel to schools, healthcare, shops and your daily destinations.' },
      { title: 'Day-to-day services', text: 'Review parking, water, backup power, maintenance and environmental measures.' },
    ],
    questions: [
      { question: 'How can I see current homes and floor plans?', answer: 'Request the latest project brochure from the team. Availability and specifications are confirmed for individual developments.' },
      { question: 'What should I discuss during a visit?', answer: 'Bring questions about layout, construction, common areas, facilities and maintenance so the team can address your priorities.' },
    ],
  },
  commercial: {
    title: 'A place for your next chapter.', eyebrow: 'Commercial spaces', image: 'completed',
    intro: 'Consider location, visibility and the practical needs of your business.',
    heading: 'Space that fits the way you work.',
    overview: 'Land Power’s commercial offering includes office and retail spaces. Speak with the team about purchase or leasing requirements, available locations and the building services suited to your operation.',
    features: [
      { title: 'Business presence', text: 'Review frontage, visibility, access and the surrounding commercial environment.' },
      { title: 'Flexible space', text: 'Discuss usable floor area and layouts for your office or retail requirements.' },
      { title: 'Building operations', text: 'Ask about parking, lifts, power, air-conditioning provisions and fire safety.' },
      { title: 'Clear next steps', text: 'Request relevant permissions, occupancy documentation and proposed commercial terms.' },
    ],
    questions: [
      { question: 'Can I enquire about both leasing and purchasing?', answer: 'Yes. Describe your preferred location, space needs and intended use so the team can explain current options.' },
      { question: 'Are rental returns guaranteed?', answer: 'No return is established by this service overview. Evaluate the individual property, terms and market conditions before deciding.' },
    ],
  },
};

export const REVIEWS_HASH = '#reviews';

/** The retired page ignored its fragment query. Keep the document path and search intact. */
export function publicPageHash(hash: string, hasReviews: boolean) {
  const path = hash.split('?')[0];
  if (path === '#testimonials' || path === REVIEWS_HASH) return hasReviews ? REVIEWS_HASH : '#home';
  return hash;
}

export function publicContentRoute(hash: string) {
  const path = hash.split('?')[0];
  if (path === CONTENT_LINKS.company || path === CONTENT_LINKS.leadership) return { kind: 'company', title: 'About & leadership', section: path === CONTENT_LINKS.leadership ? 'company-leadership' : undefined } as const;
  if (path === CONTENT_LINKS.privacy) return { kind: 'privacy', title: 'Privacy Policy' } as const;
  if (path === CONTENT_LINKS.terms) return { kind: 'terms', title: 'Terms & Conditions' } as const;
  const service = path.slice('#services/'.length) as PropertyType;
  if (path.startsWith('#services/') && Object.hasOwn(SERVICE_CONTENT, service)) return { kind: 'service', title: SERVICE_CONTENT[service].eyebrow, service } as const;
  return null;
}
