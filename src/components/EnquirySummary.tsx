import {HEADER_LANGUAGES} from '../domain/headerLocale.ts';
const languageName=(code:string|undefined)=>HEADER_LANGUAGES.find(l=>l.code===code)?.name??'Not recorded';
import type { Enquiry } from '../domain/salesTypes.ts';
import { businessDate, visitTime } from '../domain/salesTime.ts';
import { Badge } from './shared.tsx';
import { pickupMapUrl, positionMapUrl, validSharedPosition } from '../domain/customerRequest.ts';
import {FAQS} from '../domain/chatbot.ts';
import {chatText} from '../domain/chatLocale.ts';

export function ChatRequestDetails({enquiry:e}:{enquiry:Enquiry}){
  const c=e.publicEnquiry?.chatbot??e.siteVisitRequest?.chatbot;if(!c)return null;
  const faq=FAQS.find(f=>f.id===c.topicId);
  return <div className="chat-sales-context"><strong>Website chatbot</strong><p>{c.intent==='callback'?'Callback requested':c.intent==='question'?'Customer question':c.intent==='pickup'?'Pickup information follow-up':c.intent==='site-visit'?'Site-visit information follow-up':'Topic follow-up'}</p>{faq&&<p>{faq.id} · {chatText('en',`faq.${faq.key}`)}</p>}<small>Selected language: {languageName(e.publicEnquiry?.language??e.siteVisitRequest?.language)}</small></div>;
}

/** Shared rows/details for the existing simulation/admin list and authenticated Sales inbox. */
export function EnquiryListRow({enquiry:e,onOpen,planned,quotation}:{enquiry:Enquiry;onOpen:()=>void;planned?:string;quotation?:string}){
  return <button className="sales-row" onClick={onOpen}><span><strong>{e.reference}</strong><small>{e.contact.name}</small>{e.siteVisitRequest&&<small>Website Site Visit</small>}{e.publicEnquiry?.chatbot&&<small>Website chatbot · {e.publicEnquiry.chatbot.intent==='callback'?'Callback':'Enquiry'}</small>}</span><span><span className="sales-mobile-label">Venture / Plot</span>{e.context.venture}<small>{e.context.plot?'Plot '+e.context.plot:e.ventureId?'Venture enquiry · no plot selected':'General enquiry'}</small></span><span><span className="sales-mobile-label">Progress</span><Badge status={e.progress}/></span><span><span className="sales-mobile-label">Follow-up</span>{e.followUpDate?(e.followUpDate<businessDate()?'Overdue · ':'')+e.followUpDate:'No active follow-up'}{e.followUpDate&&<small>{e.nextAction}</small>}</span><span><span className="sales-mobile-label">Site visit</span>{planned?visitTime(planned):e.siteVisitRequest?'Requested · not confirmed':'No planned visit'}</span><span><span className="sales-mobile-label">Quotation</span>{quotation??'No shared quotation'}</span></button>;
}
export function EnquiryContact({enquiry:e}:{enquiry:Enquiry}){
  return <aside className="enquiry-summary"><span className="eyebrow">ENQUIRY SUMMARY</span><h3>{e.context.venture}</h3><p>{e.context.plot?'Plot '+e.context.plot:e.ventureId?'Venture enquiry · no plot selected':'General enquiry · help me choose'}</p><details className="enquiry-summary-details" open={!!e.siteVisitRequest}><summary>Contact &amp; source details</summary><dl><dt>Contact</dt><dd>{e.contact.email||'Email not supplied'}<br/>{e.contact.mobile}</dd>{e.publicEnquiry&&<><dt>Selected language</dt><dd>{languageName(e.publicEnquiry.language)}</dd></>}<dt>Source</dt><dd>{e.source.channel}</dd><dt>Recorded</dt><dd>{visitTime(e.createdAt)}</dd><dt>Acquisition campaign</dt><dd>{e.source.campaign?.title??'Not recorded'}</dd></dl></details><ChatRequestDetails enquiry={e}/><small>{e.customerId?'Linked customer profile':'Guest · no customer account created'}</small></aside>;
}
export function SiteVisitRequestDetails({enquiry:e}:{enquiry:Enquiry}){
  const c=e.siteVisitRequest;if(!c)return null;
  const pickup=c.visitMode==='pickup'?c.pickup:null,link=pickup?.mapsUrl?pickupMapUrl(pickup.mapsUrl):null,position=pickup?.position&&validSharedPosition(pickup.position)?pickup.position:null;
  return <section className="site-visit-request-details"><h3>Site-visit request</h3><dl><dt>Sales queue</dt><dd>{c.queue}</dd><dt>Preferred date</dt><dd>{c.preferredDate??'No preference'} · IST calendar date</dd><dt>Preferred time</dt><dd>{c.preferredTime} · IST</dd><dt>Travel</dt><dd>{c.requestVersion===2?c.visitMode==='pickup'?'Pickup requested':'Self-arrival':'Not recorded'}</dd></dl><p>Preferences only. No appointment, booking or plot hold was created.</p>
    {pickup&&<div className="request-pickup-details"><h4>Pickup requested</h4>{pickup.address&&<p><strong>Address / landmark supplied:</strong> {pickup.address}</p>}{link&&<p><a href={link} target="_blank" rel="noreferrer">Open supplied Google Maps link</a></p>}{position&&<><p><a href={positionMapUrl(position)} target="_blank" rel="noreferrer">Open explicitly shared position</a></p><p>{position.latitude}, {position.longitude}{position.accuracy!==null&&' · Approximate accuracy '+Math.round(position.accuracy)+' m'} · Shared {visitTime(position.capturedAt)}</p></>}<p>Confirm the pickup point and transport availability with the customer. Supplied address, link and shared position may differ.</p></div>}
    <h4>Requirements</h4><p style={{whiteSpace:'pre-wrap'}}>{e.messages[0]?.text}</p><details><summary>Request context</summary><dl>{c.requestVersion===2?<><dt>Selected language</dt><dd>{languageName(c.language)}</dd><dt>Calling code</dt><dd>{c.callingCode}</dd></>:<><dt>Country / State</dt><dd>{[c.country,c.region].filter(Boolean).join(' / ')||'Unavailable'} · {c.locationSource}</dd><dt>Device / Browser / OS</dt><dd>{c.device} / {c.browser??'Unknown'} / {c.os??'Unknown'}</dd><dt>Session reference</dt><dd>{c.sessionReference??'Not supplied'}</dd></>}<dt>Originating page</dt><dd>{c.sourceRoute}</dd></dl><p className="fineprint">Visitor-supplied context; not verified location or identity.</p></details></section>;
}
