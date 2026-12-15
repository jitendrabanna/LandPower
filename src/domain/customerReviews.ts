export type CustomerReview = {
  id: string;
  name: string;
  designation: string;
  title: string;
  quote: string;
  rating: 5;
  badge: 'VERIFIED CLIENT';
  portrait: `/assets/land-power/${string}`;
  portraitPosition?: string;
};

export const CUSTOMER_REVIEWS: readonly CustomerReview[] = [
  { id: 'mantri-rajasekhar', name: 'Sri Mantri Rajasekhar Garu',
    designation: 'National INTUC Secretary & State INTUC General Secretary',
    title: 'Nature Meets Investment',
    quote: 'I loved the concept of investing in a property surrounded by nature. LAND POWER offers something genuinely different.',
    rating: 5, badge: 'VERIFIED CLIENT', portrait: '/assets/land-power/customer-702.webp' },
  { id: 't-bairagi-reddy', name: 'T Bairagi Reddy',
    designation: 'Former Registrar, Andhra University', title: 'Professional from Start to Finish',
    quote: 'The entire experience with LAND POWER was smooth and transparent. Their team truly understands customer expectations.',
    rating: 5, badge: 'VERIFIED CLIENT', portrait: '/assets/land-power/customer-t-bairagi-reddy.webp' },
  { id: 'metta-babu-rao', name: 'Metta Babu Rao IRSE',
    designation: 'Senior Divisional Engineer/Rtd.', title: 'A Property with a Vision',
    quote: 'LAND POWER’s projects reflect thoughtful planning and a clear vision for the future. I’m happy with my decision.',
    rating: 5, badge: 'VERIFIED CLIENT', portrait: '/assets/land-power/customer-metta-babu-rao.webp' },
  { id: 'palisetty-madhu-babu', name: 'Palisetty Madhu Babu',
    designation: 'Advocate / Ex Sarpanch', title: 'More Than Just Land',
    quote: 'LAND POWER has created a beautiful blend of nature, lifestyle, and investment potential. A refreshing real estate experience.',
    rating: 5, badge: 'VERIFIED CLIENT', portrait: '/assets/land-power/customer-palisetty-madhu-babu.webp' },
  { id: 'n-babu-rao', name: 'N Babu Rao',
    designation: 'Rtd. Sr. Foreman, Steel Plant & INTC Former Vice President', title: 'Confidence in Every Step',
    quote: 'The clarity, communication, and professionalism shown by LAND POWER gave me complete confidence in my investment.',
    rating: 5, badge: 'VERIFIED CLIENT', portrait: '/assets/land-power/customer-n-babu-rao.webp' },
  { id: 'seela-sriraj', name: 'Mr & Mrs. Seela Sriraj', designation: 'Singapore', title: 'Highly Recommended',
    quote: 'LAND POWER stands out for its professional approach, attractive projects, and customer-focused service. Highly recommended.',
    rating: 5, badge: 'VERIFIED CLIENT', portrait: '/assets/land-power/customer-seela-sriraj.webp', portraitPosition: 'center 46%' },
];
