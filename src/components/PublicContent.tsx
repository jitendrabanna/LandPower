import { usePublicText } from './usePublicText.ts';
import { CONTENT_LINKS, publicContentRoute, SERVICE_CONTENT } from '../domain/publicContent.ts';
import { PROPERTY_CATEGORIES, projectsHash, PUBLIC_CONTACT } from '../domain/publicMarketing.ts';
import { RIVER_ROUTE } from '../domain/gallery.ts';
import { MarketingPhoto } from './MarketingPhoto.tsx';
import { Icon } from './Icon.tsx';

type ContentRoute = NonNullable<ReturnType<typeof publicContentRoute>>;

function Breadcrumb({ title }: { title: string }) {
  const t=usePublicText();
  return <nav className="lp-content-breadcrumb lp-container" aria-label={t("Breadcrumb")}><a href="#home">{t("Home")}</a><span aria-hidden="true">/</span><span aria-current="page">{t(title)}</span></nav>;
}

function NextStep({ onVisit, context = '' }: { onVisit: (context: string) => void; context?: string }) {
  const t=usePublicText();
  return <aside className="lp-content-next"><div><p className="lp-eyebrow">{t("Your next step")}</p><h2>{t("Let’s make it a conversation.")}</h2><p>{t("Tell us what matters to you. We’ll help you explore the possibilities.")}</p></div><div className="lp-actions"><button className="lp-button" onClick={() => onVisit(context)}>{t("Book a Site Visit")}</button><a className="lp-button lp-button-outline" href="#projects">{t("Explore ventures")}</a></div></aside>;
}

function CompanyPage({ onVisit }: { onVisit: (context: string) => void }) {
  const t=usePublicText();
  return <article className="lp-content-page">
    <Breadcrumb title={t("About Land Power")} />
    <section className="lp-editorial-hero lp-container"><div><p className="lp-eyebrow">{t("Land Power · Our story")}</p><h1>{t('Good places begin with good principles.')}</h1><p className="lp-content-lead">{t("Property is personal. Our approach starts with the people who will call it their own.")}</p><div className="lp-actions"><a className="lp-button" href={CONTENT_LINKS.leadership}>{t("Meet our leadership")}</a><a className="lp-text-link" href="#projects">{t("Explore our work")}</a></div></div><figure><MarketingPhoto name="villa" alt={t("Villa architecture in Land Power’s company imagery")} hero /><figcaption>{t("Rooted in Visakhapatnam. Looking to the future.")}</figcaption></figure></section>
    <div className="lp-content-ribbon"><div className="lp-container"><span>{t("Based in Visakhapatnam")}</span><span>{t("People at the centre")}</span><span>{t("Community in mind")}</span></div></div>
    <section className="lp-content-intro lp-container"><div><p className="lp-eyebrow">{t("Our philosophy")}</p><h2>{t('Confidence grows from understanding.')}</h2></div><div><p>{t("Land Power develops property with a focus on clear communication, careful planning and lasting relationships. Its offering spans open plots, villas, residential communities and commercial spaces.")}</p><p>{t("Our ambition is to help families make informed property decisions, with guidance on documents and a clear view of the place they are considering.")}</p></div></section>
    <section className="lp-values lp-container" aria-labelledby="company-values"><div><p className="lp-eyebrow">{t("What guides us")}</p><h2 id="company-values">{t("Principles put into practice.")}</h2></div><dl>{[
      ['Integrity', 'Open conversations and attention to property documentation.'],
      ['Considered growth', 'Planning that brings locations, buildings and their surroundings together.'],
      ['Shared responsibility', 'Teams working together throughout a development.'],
      ['Community care', 'Support for education, health and practical welfare.'],
    ].map(([title, text]) => <div key={title}><dt>{t(title)}</dt><dd>{t(text)}</dd></div>)}</dl></section>
    <section id="company-leadership" tabIndex={-1} className="lp-content-leadership lp-container" aria-labelledby="company-leadership-title"><div className="lp-content-section-heading"><p className="lp-eyebrow">{t("Our leadership")}</p><h2 id="company-leadership-title">{t("The people behind our principles.")}</h2></div><div className="lp-director-profile"><figure><img src="/assets/land-power/director.webp" width="600" height="400" alt={t("Ramakrishna Rompivalasa")} loading="lazy" /></figure><div><p className="lp-eyebrow">{t("Managing Director & Designated Partner")}</p><h3>{t("Ramakrishna")}<br />{t("Rompivalasa")}</h3><p>{t("Ramakrishna Rompivalasa leads Land Power with experience in real estate development, project oversight and social welfare in Visakhapatnam.")}</p><p>{t("His approach places trust, reputation and long-term relationships at the heart of the business.")}</p><a className="lp-text-link" href="#contact">{t("Connect with Land Power")}</a></div></div><div className="lp-advisor-profile"><img src="/assets/land-power/strategy-advisor.jpg" width="300" height="360" alt={t("M. Jagannadha Rao")} loading="lazy" /><div><p className="lp-eyebrow">{t("Chief Strategy Advisor")}</p><h3>{t("M. Jagannadha Rao")}</h3><p className="lp-advisor-role">{t("Former Vice Chancellor, Adikavi Nannayya University")}</p><p>{t("He contributes academic leadership and strategic guidance to responsible development and community-minded decisions.")}</p></div></div></section>
    <div className="lp-container"><NextStep onVisit={onVisit} /></div>
  </article>;
}

function TestimonialsPage({ onVisit }: { onVisit: (context: string) => void }) {
  const t=usePublicText();
  return <article className="lp-content-page"><Breadcrumb title={t("Customer perspectives")} /><header className="lp-content-title lp-container"><p className="lp-eyebrow">{t("Customer perspectives")}</p><h1>{t('A place means more when it feels right.')}</h1><p className="lp-content-lead">{t("A perspective shared by a Land Power customer.")}</p></header><section className="lp-customer-story lp-container" aria-labelledby="customer-story-name"><div className="lp-customer-portrait"><img src="/assets/land-power/customer.webp" width="600" height="600" alt={t("Sri Mantri Rajasekhar Garu")} /><span>{t("In his own words")}</span></div><figure><p className="lp-eyebrow">{t("Nature & possibility")}</p><blockquote>{t("“I loved the concept of investing in a property surrounded by nature. LAND POWER offers something genuinely different.”")}</blockquote><figcaption><h2 id="customer-story-name">{t("Sri Mantri Rajasekhar Garu")}</h2><p>{t('National INTUC Secretary & State INTUC General Secretary')}</p></figcaption></figure></section><section className="lp-content-intro lp-container"><div><p className="lp-eyebrow">{t("Find your own perspective")}</p><h2>{t('See the place. Ask your questions.')}</h2></div><div><p>{t("A customer’s experience is personal. A site visit lets you consider the setting, access and layout for yourself, with time to discuss the details that matter to you.")}</p><p>{t("Explore the current venture information and request the relevant project documents before deciding.")}</p><a className="lp-text-link" href={RIVER_ROUTE}>{t("Explore River Oaks Phase-II")}</a></div></section><div className="lp-container"><NextStep onVisit={onVisit} /></div></article>;
}

function ServicePage({ service, onVisit }: { service: keyof typeof SERVICE_CONTENT; onVisit: (context: string) => void }) {
  const t=usePublicText();
  const content = SERVICE_CONTENT[service];
  const category = PROPERTY_CATEGORIES.find(item => item.id === service)!;
  return <article className="lp-content-page"><Breadcrumb title={t(category.name)} /><section className="lp-editorial-hero lp-service-hero lp-container"><div><p className="lp-eyebrow">{t('What we offer · {category}',{category:t(content.eyebrow)})}</p><h1>{t(content.title)}</h1><p className="lp-content-lead">{t(content.intro)}</p><div className="lp-actions"><button className="lp-button" onClick={() => onVisit(category.name)}>{t("Book a Site Visit")}</button><a className="lp-text-link" href={projectsHash({ type: service, status: '' })}>{t("Explore matching ventures")}</a></div></div><figure>{service === 'commercial' ? <img src="/assets/land-power/commercial-original.png" width="1400" height="1050" alt={t("Commercial offices and retail architecture from Land Power’s published service imagery")} fetchPriority="high" /> : <MarketingPhoto name={content.image} alt={t('Land Power company imagery for {category}',{category:t(content.eyebrow)})} hero />}<figcaption>{t("Company imagery · Confirm details for your selected property.")}</figcaption></figure></section>
    <nav className="lp-service-tabs lp-container" aria-label={t("Explore our offerings")}>{PROPERTY_CATEGORIES.map(item => <a key={item.id} href={item.href} aria-current={item.id === service ? 'page' : undefined}><Icon name={item.icon} />{t(item.name)}</a>)}</nav>
    <section className="lp-content-intro lp-container"><div><p className="lp-eyebrow">{t("The bigger picture")}</p><h2>{t(content.heading)}</h2></div><p>{t(content.overview)}</p></section>
    <section className="lp-service-features lp-container" aria-label={t("What to explore")}>{content.features.map((feature, index) => <div key={feature.title}><Icon name={(['pin', 'home', 'receipt', 'leaf'] as const)[index]} /><h3>{t(feature.title)}</h3><p>{t(feature.text)}</p></div>)}</section>
    <section className="lp-service-questions lp-container" aria-labelledby="service-questions"><div><p className="lp-eyebrow">{t("Before you decide")}</p><h2 id="service-questions">{t('A little clarity goes a long way.')}</h2><p>{t("Availability, specifications, prices and approvals are specific to each property.")}</p></div><div>{content.questions.map(item => <details key={item.question}><summary>{t(item.question)}<span aria-hidden="true">+</span></summary><p>{t(item.answer)}</p></details>)}<details><summary>{t("How do I arrange a site visit?")}<span aria-hidden="true">+</span></summary><p>{t("Use Book a Site Visit to submit your preferences. Our team will contact you to confirm the arrangements.")}</p></details></div></section>
    <div className="lp-container"><NextStep context={category.name} onVisit={onVisit} /></div>
  </article>;
}

const PRIVACY_SECTIONS = [
  ['Respecting your information', 'Land Power is committed to safeguarding personal information received through its website and communications.'],
  ['How information is used', 'Information is used to handle enquiries, deliver services and meet applicable legal requirements. Land Power does not sell personal information.'],
  ['Contact about privacy', 'For questions or concerns about privacy, contact Land Power through the website’s contact section.'],
] as const;
const TERMS_SECTIONS = [
  ['Using this website', 'Use of the Land Power website constitutes acceptance of these terms. Land Power may revise them at any time.'],
  ['Property information', 'Project descriptions, pricing, imagery, specifications, availability and amenities can change without advance notice. Website material provides general guidance; it is neither a binding offer nor a guarantee. Check the relevant approvals and documents before a purchase or investment.'],
  ['Enquiries and contact', 'When you submit an enquiry, you consent to Land Power or its authorised representatives contacting you by telephone, email or WhatsApp about that enquiry and related projects.'],
  ['Content and third-party links', 'Applicable intellectual property law protects the website’s text, branding, images and videos. Permission is required to use them. Land Power does not take responsibility for content on third-party sites.'],
  ['Applicable law', 'The applicable laws of India govern these terms.'],
] as const;

function PolicyPage({ kind }: { kind: 'privacy' | 'terms' }) {
  const t=usePublicText();
  const privacy = kind === 'privacy';
  const title = privacy ? 'Privacy Policy' : 'Terms & Conditions';
  const sections = privacy ? PRIVACY_SECTIONS : TERMS_SECTIONS;
  return <article className="lp-content-page lp-policy-page"><Breadcrumb title={title} /><header className="lp-content-title lp-container"><p className="lp-eyebrow">{t("Land Power · Information & policies")}</p><h1>{t(title)}</h1><p className="lp-content-lead">{t(privacy ? 'Your information deserves care.' : 'Clarity before your next step.')}</p></header><div className="lp-policy-layout lp-container"><aside><nav aria-label={t("Policies")}><a href={CONTENT_LINKS.privacy} aria-current={privacy ? 'page' : undefined}>{t("Privacy Policy")}</a><a href={CONTENT_LINKS.terms} aria-current={!privacy ? 'page' : undefined}>{t("Terms & Conditions")}</a></nav><p>{t(privacy?'Based on Land Power’s published privacy policy, presented in clear language.':'Based on Land Power’s published terms, presented in clear language.')}</p><p className="lp-policy-reviewed">{t("Source reviewed 4 December 2026")}</p></aside><div className="lp-policy-document">{sections.map(([heading, text]) => <section key={heading}><h2>{t(heading)}</h2><p>{t(text)}</p></section>)}<div className="lp-policy-contact"><Icon name="info" /><div><strong>{t("Questions? We’re here to help.")}</strong>{PUBLIC_CONTACT.email?<span>{PUBLIC_CONTACT.email}</span>:<a href={PUBLIC_CONTACT.telephone}>{PUBLIC_CONTACT.phone}</a>}</div></div><a className="lp-text-link" href="#home">{t("Return to Land Power home")}</a></div></div></article>;
}

export function PublicContent({ route, onVisit }: { route: ContentRoute; onVisit: (context: string) => void }) {
  if (route.kind === 'company') return <CompanyPage onVisit={onVisit} />;
  if (route.kind === 'testimonials') return <TestimonialsPage onVisit={onVisit} />;
  if (route.kind === 'service') return <ServicePage key={route.service} service={route.service} onVisit={onVisit} />;
  return <PolicyPage kind={route.kind} />;
}
