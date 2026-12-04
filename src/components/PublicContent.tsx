import { CONTENT_LINKS, publicContentRoute, SERVICE_CONTENT } from '../domain/publicContent.ts';
import { PROPERTY_CATEGORIES, projectsHash, PUBLIC_CONTACT } from '../domain/publicMarketing.ts';
import { RIVER_ROUTE } from '../domain/gallery.ts';
import { MarketingPhoto } from './MarketingPhoto.tsx';
import { Icon } from './Icon.tsx';

type ContentRoute = NonNullable<ReturnType<typeof publicContentRoute>>;

function Breadcrumb({ title }: { title: string }) {
  return <nav className="lp-content-breadcrumb lp-container" aria-label="Breadcrumb"><a href="#home">Home</a><span aria-hidden="true">/</span><span aria-current="page">{title}</span></nav>;
}

function NextStep({ onVisit, context = '' }: { onVisit: (context: string) => void; context?: string }) {
  return <aside className="lp-content-next"><div><p className="lp-eyebrow">Your next step</p><h2>Let’s make it a conversation.</h2><p>Tell us what matters to you. We’ll help you explore the possibilities.</p></div><div className="lp-actions"><button className="lp-button" onClick={() => onVisit(context)}>Book a Site Visit</button><a className="lp-button lp-button-outline" href="#projects">Explore ventures</a></div></aside>;
}

function CompanyPage({ onVisit }: { onVisit: (context: string) => void }) {
  return <article className="lp-content-page">
    <Breadcrumb title="About Land Power" />
    <section className="lp-editorial-hero lp-container"><div><p className="lp-eyebrow">Land Power · Our story</p><h1>Good places begin<br />with good principles.</h1><p className="lp-content-lead">Property is personal. Our approach starts with the people who will call it their own.</p><div className="lp-actions"><a className="lp-button" href={CONTENT_LINKS.leadership}>Meet our leadership</a><a className="lp-text-link" href="#projects">Explore our work</a></div></div><figure><MarketingPhoto name="villa" alt="Villa architecture in Land Power’s company imagery" hero /><figcaption>Rooted in Visakhapatnam. Looking to the future.</figcaption></figure></section>
    <div className="lp-content-ribbon"><div className="lp-container"><span>Based in Visakhapatnam</span><span>People at the centre</span><span>Community in mind</span></div></div>
    <section className="lp-content-intro lp-container"><div><p className="lp-eyebrow">Our philosophy</p><h2>Confidence grows<br />from understanding.</h2></div><div><p>Land Power develops property with a focus on clear communication, careful planning and lasting relationships. Its offering spans open plots, villas, residential communities and commercial spaces.</p><p>Our ambition is to help families make informed property decisions, with guidance on documents and a clear view of the place they are considering.</p></div></section>
    <section className="lp-values lp-container" aria-labelledby="company-values"><div><p className="lp-eyebrow">What guides us</p><h2 id="company-values">Principles put into practice.</h2></div><dl>{[
      ['Integrity', 'Open conversations and attention to property documentation.'],
      ['Considered growth', 'Planning that brings locations, buildings and their surroundings together.'],
      ['Shared responsibility', 'Teams working together throughout a development.'],
      ['Community care', 'Support for education, health and practical welfare.'],
    ].map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}</dl></section>
    <section id="company-leadership" tabIndex={-1} className="lp-content-leadership lp-container" aria-labelledby="company-leadership-title"><div className="lp-content-section-heading"><p className="lp-eyebrow">Our leadership</p><h2 id="company-leadership-title">The people behind our principles.</h2></div><div className="lp-director-profile"><figure><img src="/assets/land-power/director.webp" width="600" height="400" alt="Ramakrishna Rompivalasa" loading="lazy" /></figure><div><p className="lp-eyebrow">Managing Director &amp; Designated Partner</p><h3>Ramakrishna<br />Rompivalasa</h3><p>Ramakrishna Rompivalasa leads Land Power with experience in real estate development, project oversight and social welfare in Visakhapatnam.</p><p>His approach places trust, reputation and long-term relationships at the heart of the business.</p><a className="lp-text-link" href="#contact">Connect with Land Power</a></div></div><div className="lp-advisor-profile"><img src="/assets/land-power/strategy-advisor.jpg" width="300" height="360" alt="M. Jagannadha Rao" loading="lazy" /><div><p className="lp-eyebrow">Chief Strategy Advisor</p><h3>M. Jagannadha Rao</h3><p className="lp-advisor-role">Former Vice Chancellor, Adikavi Nannayya University</p><p>He contributes academic leadership and strategic guidance to responsible development and community-minded decisions.</p></div></div></section>
    <div className="lp-container"><NextStep onVisit={onVisit} /></div>
  </article>;
}

function TestimonialsPage({ onVisit }: { onVisit: (context: string) => void }) {
  return <article className="lp-content-page"><Breadcrumb title="Customer perspectives" /><header className="lp-content-title lp-container"><p className="lp-eyebrow">Customer perspectives</p><h1>A place means more<br />when it feels right.</h1><p className="lp-content-lead">A perspective shared by a Land Power customer.</p></header><section className="lp-customer-story lp-container" aria-labelledby="customer-story-name"><div className="lp-customer-portrait"><img src="/assets/land-power/customer.webp" width="600" height="600" alt="Sri Mantri Rajasekhar Garu" /><span>In his own words</span></div><figure><p className="lp-eyebrow">Nature &amp; possibility</p><blockquote>“I loved the concept of investing in a property surrounded by nature. LAND POWER offers something genuinely different.”</blockquote><figcaption><h2 id="customer-story-name">Sri Mantri Rajasekhar Garu</h2><p>National INTUC Secretary &amp;<br />State INTUC General Secretary</p></figcaption></figure></section><section className="lp-content-intro lp-container"><div><p className="lp-eyebrow">Find your own perspective</p><h2>See the place.<br />Ask your questions.</h2></div><div><p>A customer’s experience is personal. A site visit lets you consider the setting, access and layout for yourself, with time to discuss the details that matter to you.</p><p>Explore the current venture information and request the relevant project documents before deciding.</p><a className="lp-text-link" href={RIVER_ROUTE}>Explore River Oaks Phase-II</a></div></section><div className="lp-container"><NextStep onVisit={onVisit} /></div></article>;
}

function ServicePage({ service, onVisit }: { service: keyof typeof SERVICE_CONTENT; onVisit: (context: string) => void }) {
  const content = SERVICE_CONTENT[service];
  const category = PROPERTY_CATEGORIES.find(item => item.id === service)!;
  return <article className="lp-content-page"><Breadcrumb title={category.name} /><section className="lp-editorial-hero lp-service-hero lp-container"><div><p className="lp-eyebrow">What we offer · {content.eyebrow}</p><h1>{content.title}</h1><p className="lp-content-lead">{content.intro}</p><div className="lp-actions"><button className="lp-button" onClick={() => onVisit(category.name)}>Book a Site Visit</button><a className="lp-text-link" href={projectsHash({ type: service, status: '' })}>Explore matching ventures</a></div></div><figure>{service === 'commercial' ? <img src="/assets/land-power/commercial-original.png" width="1400" height="1050" alt="Commercial offices and retail architecture from Land Power’s published service imagery" fetchPriority="high" /> : <MarketingPhoto name={content.image} alt={'Land Power company imagery for ' + content.eyebrow.toLowerCase()} hero />}<figcaption>Company imagery · Confirm details for your selected property.</figcaption></figure></section>
    <nav className="lp-service-tabs lp-container" aria-label="Explore our offerings">{PROPERTY_CATEGORIES.map(item => <a key={item.id} href={item.href} aria-current={item.id === service ? 'page' : undefined}><Icon name={item.icon} />{item.name}</a>)}</nav>
    <section className="lp-content-intro lp-container"><div><p className="lp-eyebrow">The bigger picture</p><h2>{content.heading}</h2></div><p>{content.overview}</p></section>
    <section className="lp-service-features lp-container" aria-label="What to explore">{content.features.map((feature, index) => <div key={feature.title}><Icon name={(['pin', 'home', 'receipt', 'leaf'] as const)[index]} /><h3>{feature.title}</h3><p>{feature.text}</p></div>)}</section>
    <section className="lp-service-questions lp-container" aria-labelledby="service-questions"><div><p className="lp-eyebrow">Before you decide</p><h2 id="service-questions">A little clarity<br />goes a long way.</h2><p>Availability, specifications, prices and approvals are specific to each property.</p></div><div>{content.questions.map(item => <details key={item.question}><summary>{item.question}<span aria-hidden="true">+</span></summary><p>{item.answer}</p></details>)}<details><summary>How do I arrange a site visit?<span aria-hidden="true">+</span></summary><p>Use Book a Site Visit to contact our team by WhatsApp, phone or email. Your appointment is arranged directly with the team.</p></details></div></section>
    <div className="lp-container"><NextStep context={category.name} onVisit={onVisit} /></div>
  </article>;
}

const PRIVACY_SECTIONS = [
  ['Respecting your information', 'Land Power is committed to safeguarding personal information received through its website and communications.'],
  ['How information is used', 'Information is used to handle enquiries, deliver services and meet applicable legal requirements. Land Power does not sell personal information.'],
  ['Contact about privacy', 'For questions or concerns about privacy, contact Land Power using the email address below.'],
] as const;
const TERMS_SECTIONS = [
  ['Using this website', 'Use of the Land Power website constitutes acceptance of these terms. Land Power may revise them at any time.'],
  ['Property information', 'Project descriptions, pricing, imagery, specifications, availability and amenities can change without advance notice. Website material provides general guidance; it is neither a binding offer nor a guarantee. Check the relevant approvals and documents before a purchase or investment.'],
  ['Enquiries and contact', 'When you submit an enquiry, you consent to Land Power or its authorised representatives contacting you by telephone, email or WhatsApp about that enquiry and related projects.'],
  ['Content and third-party links', 'Applicable intellectual property law protects the website’s text, branding, images and videos. Permission is required to use them. Land Power does not take responsibility for content on third-party sites.'],
  ['Applicable law', 'The applicable laws of India govern these terms.'],
] as const;

function PolicyPage({ kind }: { kind: 'privacy' | 'terms' }) {
  const privacy = kind === 'privacy';
  const title = privacy ? 'Privacy Policy' : 'Terms & Conditions';
  const sections = privacy ? PRIVACY_SECTIONS : TERMS_SECTIONS;
  return <article className="lp-content-page lp-policy-page"><Breadcrumb title={title} /><header className="lp-content-title lp-container"><p className="lp-eyebrow">Land Power · Information &amp; policies</p><h1>{title}</h1><p className="lp-content-lead">{privacy ? 'Your information deserves care.' : 'Clarity before your next step.'}</p></header><div className="lp-policy-layout lp-container"><aside><nav aria-label="Policies"><a href={CONTENT_LINKS.privacy} aria-current={privacy ? 'page' : undefined}>Privacy Policy</a><a href={CONTENT_LINKS.terms} aria-current={!privacy ? 'page' : undefined}>Terms &amp; Conditions</a></nav><p>Based on Land Power’s published {privacy ? 'privacy policy' : 'terms'}, presented in clear language.</p><p className="lp-policy-reviewed">Source reviewed 4 December 2026</p></aside><div className="lp-policy-document">{sections.map(([heading, text]) => <section key={heading}><h2>{heading}</h2><p>{text}</p></section>)}<div className="lp-policy-contact"><Icon name="info" /><div><strong>Questions? We’re here to help.</strong><a href={'mailto:' + PUBLIC_CONTACT.email}>{PUBLIC_CONTACT.email}</a></div></div><a className="lp-text-link" href="#home">Return to Land Power home</a></div></div></article>;
}

export function PublicContent({ route, onVisit }: { route: ContentRoute; onVisit: (context: string) => void }) {
  if (route.kind === 'company') return <CompanyPage onVisit={onVisit} />;
  if (route.kind === 'testimonials') return <TestimonialsPage onVisit={onVisit} />;
  if (route.kind === 'service') return <ServicePage key={route.service} service={route.service} onVisit={onVisit} />;
  return <PolicyPage kind={route.kind} />;
}
