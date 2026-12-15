import {useCustomerAccess} from './CustomerAccessConfig.tsx';
import {customerLoginHref} from '../domain/plotBrowse.ts';
import { usePublicText } from './usePublicText.ts';
import { CONTENT_LINKS } from '../domain/publicContent.ts';
import { BRAND } from '../config/brand.ts';
import { PUBLIC_CONTACT, PROPERTY_CATEGORIES } from '../domain/publicMarketing.ts';
import { BrandLockup } from './BrandLockup.tsx';
import { Icon } from './Icon.tsx';
import { MarketingPhoto, marketingImage } from './MarketingPhoto.tsx';
import { PublicLeadership } from './PublicLeadership.tsx';
import { PublicAmbassador } from './PublicAmbassador.tsx';
import { PublicReviews } from './PublicReviews.tsx';

export function PublicCompanySections() {
  const t=usePublicText();
  return <>
    <section id="about" tabIndex={-1} className="lp-about lp-container" aria-labelledby="lp-about-title">
      <div className="lp-about-image"><MarketingPhoto name="villa" alt={t("Villa architecture from Land Power’s public website")} /></div>
      <div><p className="lp-eyebrow">{t("Rooted in Visakhapatnam")}</p><h2 id="lp-about-title">{t('A real estate partner with a human soul.')}</h2><p>{t("Land Power was founded on a belief that families deserve a property developer they can trust. From open-plot layouts to villas and gated communities, the company’s approach brings together careful planning, transparent documentation and a commitment to the community.")}</p><p>{t("We understand the importance of choosing a place to build your future. Our team can help you explore the offering and review the information that matters to you.")}</p><a className="lp-text-link" href={CONTENT_LINKS.company}>{t("Read our full story")}</a></div>
    </section>
    <section className="lp-principles lp-container" aria-labelledby="lp-principles-title"><div className="lp-section-heading"><div><p className="lp-eyebrow">{t("Our approach")}</p><h2 id="lp-principles-title">{t("Built around your peace of mind")}</h2></div></div><div className="lp-three-columns"><div><Icon name="pin" /><h3>{t("Local understanding")}</h3><p>{t("A company based in Visakhapatnam, with a focus on the region and its communities.")}</p></div><div><Icon name="receipt" /><h3>{t("Clear conversations")}</h3><p>{t("Discuss project documents, layout plans and your questions directly with the team.")}</p></div><div><Icon name="leaf" /><h3>{t("Community at heart")}</h3><p>{t("Education, healthcare and practical welfare form part of Land Power’s social commitment.")}</p></div></div></section>
    <PublicLeadership />
    <PublicAmbassador />
    <PublicReviews />
    <section id="gallery" tabIndex={-1} className="lp-gallery lp-container" aria-labelledby="lp-gallery-title"><div className="lp-section-heading"><div><p className="lp-eyebrow">{t("A closer look")}</p><h2 id="lp-gallery-title">{t("Places & possibilities")}</h2></div><p>{t("Explore imagery from our public website.")}</p></div><div className="lp-gallery-grid">{[{ name: 'plots', caption: 'Open-plot layouts' }, { name: 'villa', caption: 'Villa living' }, { name: 'upcoming', caption: 'Future developments' }].map(item => <figure key={item.name}><a href={marketingImage(item.name, 1400)} target="_blank" rel="noreferrer" aria-label={t('Open full image: {caption}',{caption:t(item.caption)})}><MarketingPhoto name={item.name} alt={t('{caption} — published company imagery',{caption:t(item.caption)})} /></a><figcaption>{t(item.caption)}</figcaption></figure>)}</div><p className="lp-small">{t("For current photographs of an individual project, please ask our team.")}</p></section>
    <section className="lp-community" aria-labelledby="lp-community-title"><div className="lp-container"><div><p className="lp-eyebrow">{t("Our commitment to society")}</p><h2 id="lp-community-title">{t("Growing with our community")}</h2><p>{t("Land Power’s published CSR programme supports students, community health camps and practical relief for people in need.")}</p></div><ul><li><Icon name="checkCircle" />{t("Education & school supplies")}</li><li><Icon name="checkCircle" />{t("Healthcare & medical relief")}</li><li><Icon name="checkCircle" />{t("Community welfare")}</li></ul></div></section>
  </>;
}

export function PublicContact({ onVisit }: { onVisit: () => void }) {
  const t=usePublicText();
  return <section id="contact" tabIndex={-1} className="lp-contact lp-container" aria-labelledby="lp-contact-title"><div><p className="lp-eyebrow">{t("We’re here to help")}</p><h2 id="lp-contact-title">{t('Let’s talk about your next step.')}</h2><p>{t("Request project information, ask for documents or arrange a visit with the Land Power team.")}</p><button className="lp-button" onClick={onVisit}>{t("Book a Site Visit")}</button></div><div className="lp-contact-details"><dl><div><dt>{t("Call our team")}</dt><dd><a href={PUBLIC_CONTACT.telephone}>{PUBLIC_CONTACT.phone}</a>{PUBLIC_CONTACT.landline&&<span>{PUBLIC_CONTACT.landline}</span>}</dd></div>{(PUBLIC_CONTACT.email||PUBLIC_CONTACT.salesEmail)&&<div><dt>{t("Write to us")}</dt><dd>{PUBLIC_CONTACT.email&&<span>{PUBLIC_CONTACT.email}</span>}{PUBLIC_CONTACT.salesEmail&&<span>{PUBLIC_CONTACT.salesEmail}</span>}</dd></div>}<div className="lp-address"><dt>{t("Visit our office · LAND POWER LLP")}</dt><dd><address>{PUBLIC_CONTACT.address}</address><a className="lp-text-link" href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('LAND POWER LLP ' + PUBLIC_CONTACT.address)} target="_blank" rel="noreferrer">{t("Get directions")}</a></dd></div></dl></div></section>;
}

export function PublicFooter() {
  const t=usePublicText();
  const access=useCustomerAccess();
  return <footer className="lp-footer"><div className="lp-container lp-footer-main"><div className="lp-footer-brand"><a href="#home" aria-label={t("Land Power home")}><BrandLockup /></a><p>{t('Real estate & constructions')}<br />Visakhapatnam, Andhra Pradesh</p></div><div><h2>{t("Explore")}</h2><a href="#projects">{t("Projects & Ventures")}</a><a href={CONTENT_LINKS.company}>{t("About Land Power")}</a><a href={CONTENT_LINKS.leadership}>{t("Our leadership")}</a><a href={CONTENT_LINKS.testimonials}>{t("Customer perspectives")}</a><a href="#gallery">{t("Gallery")}</a><a href="#contact">{t("Contact")}</a></div><div><h2>{t("Our offerings")}</h2>{PROPERTY_CATEGORIES.map(category => <a key={category.id} href={category.href}>{t(category.name)}</a>)}</div><div><h2>{t("Your account")}</h2>{access.value?.customerLoginEnabled&&<a href={customerLoginHref(location.hash)}>{t("Customer Login")}</a>}<a href="/portal?entry=employee">{t("Employee Login")}</a></div></div><div className="lp-footer-bottom lp-container"><span>© {new Date().getFullYear()} {t("LAND POWER LLP")}</span><div><a href={CONTENT_LINKS.privacy}>{t("Privacy Policy")}</a><a href={CONTENT_LINKS.terms}>{t("Terms & Conditions")}</a></div><span>{BRAND.credit}</span></div></footer>;
}
