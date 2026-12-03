/** Reviewed public marketing content, 2 December 2026.
 * These are published development overviews, not inventory or booking records.
 * Keep this projection independent of the simulated catalogue and private CRM.
 */
export const PUBLIC_CONTACT = Object.freeze({
  location: 'Visakhapatnam',
  region: 'Visakhapatnam, Andhra Pradesh',
  phone: '+91 9866387871',
  telephone: 'tel:+919866387871',
  landline: '0891-2712345',
  officeTelephone: 'tel:+918912712345',
  email: 'info@landpower.in',
  salesEmail: 'sales@landpower.in',
  address: 'No. 49-47-9, Flat Nos. 201 & 202, Prathapas Pride, Santhipuram, Akkayapalem, Visakhapatnam – 530016, Andhra Pradesh, India',
  source: 'https://www.landpower.in/',
});

export const PROPERTY_CATEGORIES = [
  { id: 'open-plots', name: 'Open Plots', icon: 'map', source: 'https://www.landpower.in/services/open-plots', description: 'Explore planned open-plot layouts with roads, landscaping and supporting infrastructure. Ask our team for the layout, location and documentation of the project that interests you.' },
  { id: 'luxury-villas', name: 'Luxury Villas', icon: 'home', source: 'https://www.landpower.in/services/luxury-villas', description: 'Discover Land Power’s villa offering and speak with the team about the homes, designs and locations currently available.' },
  { id: 'residential', name: 'Residential', icon: 'home', source: 'https://www.landpower.in/services/residential-spaces', description: 'Learn about residential spaces and gated communities. Request information about current developments and the amenities of a specific property.' },
  { id: 'commercial', name: 'Commercial', icon: 'bank', source: 'https://www.landpower.in/services/commercial-spaces', description: 'Explore Land Power’s commercial property offering. Contact the team to discuss your space requirements and the locations available.' },
] as const;
export type PropertyType = typeof PROPERTY_CATEGORIES[number]['id'];
export const DEVELOPMENT_STATUSES = ['ongoing', 'upcoming', 'completed'] as const;
export type DevelopmentStatus = typeof DEVELOPMENT_STATUSES[number];
export type PublicFilters = { type: PropertyType | ''; status: DevelopmentStatus | '' };
export const EMPTY_PUBLIC_FILTERS: PublicFilters = { type: '', status: '' };

export const PUBLIC_DEVELOPMENTS: ReadonlyArray<{
  id: DevelopmentStatus; title: string; statusLabel: string; image: string;
  imageAlt: string; description: string; publishedTypes: readonly PropertyType[];
}> = [
  { id: 'ongoing', title: 'Ongoing Developments', statusLabel: 'Ongoing', image: 'plots', imageAlt: 'Planned open plots and approach roads in Land Power’s published imagery', publishedTypes: ['open-plots'], description: 'An overview of residential plot layouts under development in Visakhapatnam. Speak with our team for the names, locations and current details of individual projects.' },
  { id: 'upcoming', title: 'Upcoming Developments', statusLabel: 'Upcoming', image: 'upcoming', imageAlt: 'Residential architecture from Land Power’s upcoming development overview', publishedTypes: [], description: 'An introduction to future developments in the region’s growth areas. Request the latest project information, planned locations and release details from our team.' },
  { id: 'completed', title: 'Completed Developments', statusLabel: 'Completed', image: 'completed', imageAlt: 'Residential development imagery from Land Power’s completed development overview', publishedTypes: [], description: 'An overview of Land Power’s completed developments. Contact the team to learn about individual communities and their published project records.' },
];

export function publicFiltersFromHash(hash: string): PublicFilters {
  const query = new URLSearchParams(hash.split('?')[1] || '');
  const type = query.get('type'), status = query.get('status');
  return {
    type: PROPERTY_CATEGORIES.find(category => category.id === type)?.id || '',
    status: DEVELOPMENT_STATUSES.find(value => value === status) || '',
  };
}

export function projectsHash(filters: PublicFilters): string {
  const query = new URLSearchParams();
  if (filters.type) query.set('type', filters.type);
  if (filters.status) query.set('status', filters.status);
  return '#projects' + (query.size ? '?' + query.toString() : '');
}

export function filterPublicDevelopments(filters: PublicFilters) {
  return PUBLIC_DEVELOPMENTS.filter(item => (!filters.status || item.id === filters.status)
    && (!filters.type || item.publishedTypes.includes(filters.type)));
}

/** Existing deep links stay in the original demo router; no roles are assigned here. */
export function isDemoHash(hash: string): boolean {
  return /^#(?:explore|account|receipt|workspace|campaigns|sales|enquiries|finance|documents|collections|registration|support|management|website-content|administration|bank-loans|quotation|handover-summary|document-summary|instalment-receipt)(?:\/|$)/.test(hash);
}

export function siteVisitWhatsApp(context: string): string {
  return 'https://wa.me/919866387871?text=' + encodeURIComponent('Hello Land Power, I would like to request a site visit' + (context ? ' for ' + context : '') + '. Please share the available options.');
}
