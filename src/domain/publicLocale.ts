import {hierarchyMessages} from '../locales/salesHierarchy.ts';
import {reviewMessages} from '../locales/reviews.ts';
import {leadershipDetailMessages} from '../locales/leadershipDetail.ts';
import {plotRecordMessages} from '../locales/plotRecord.ts';
import {whatsappMessages} from '../locales/whatsapp.ts';
import {botProtectionMessages} from '../locales/botProtection.ts';
import {accountContactMessages} from '../locales/accountContacts.ts';
import {membershipMessages} from '../locales/membership.ts';
import {ventureContentMessages} from '../locales/ventureContent.ts';
import {accountEntryMessages} from '../locales/accountEntry.ts';
import {requestIntegrationMessages} from '../locales/requestIntegrations.ts';
import {salesWorkspaceMessages} from '../locales/salesWorkspace.ts';
import {requestWorkspaceMessages} from '../locales/requestWorkspace.ts';
import {bookingRequestMessages} from '../locales/bookingRequests.ts';
import {monetaryText,COMMERCIAL_CONTACT} from './websitePresentation.ts';
import {performanceMessages} from '../locales/performance.ts';
import {launchMessages} from '../locales/launch.ts';
import type { HeaderLocale } from './headerLocale.ts';
import { coreMessages } from '../locales/core.ts';
import { chatMessages } from '../locales/chat.ts';
import { requestMessages } from '../locales/requests.ts';
import { inventoryMessages } from '../locales/inventory.ts';
import {offerMessages} from '../locales/offers.ts';
import {galleryMessages,galleryAltMessages} from '../locales/gallery.ts';
import {placeMessages} from '../locales/places.ts';
import {homeMessages} from '../locales/home.ts';
import {editorialMessages} from '../locales/editorial.ts';
import {policyMessages} from '../locales/policies.ts';
import {serviceMessages} from '../locales/services.ts';
import {additionalMessages} from '../locales/additional.ts';
import type { MessageRow, MessageValues } from '../locales/types.ts';

export const FORMAT_LOCALES = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN', or: 'or-IN' } as const;
const columns = { en: 0, te: 1, hi: 2, or: 3 } as const;
export const publicMessages: readonly MessageRow[] = [...leadershipDetailMessages,...reviewMessages,...plotRecordMessages,...whatsappMessages,...botProtectionMessages,...accountContactMessages,...membershipMessages,...ventureContentMessages,...accountEntryMessages,...requestIntegrationMessages,...salesWorkspaceMessages,...hierarchyMessages,...requestWorkspaceMessages,...bookingRequestMessages,...launchMessages,...performanceMessages,...coreMessages, ...chatMessages, ...requestMessages, ...inventoryMessages,...offerMessages,...galleryMessages,...galleryAltMessages,...placeMessages,...homeMessages,...editorialMessages,...policyMessages,...serviceMessages,...additionalMessages];
const catalog = new Map(publicMessages.map(row => [row[0], row]));
const singular:Record<string,MessageRow>={
 '{count} photos':['{count} photo','{count} ఫోటో','{count} फ़ोटो','{count} ଫଟୋ'],
 '{count} plots':['{count} plot','{count} ప్లాట్','{count} प्लॉट','{count} ପ୍ଲଟ୍'],
 '{count} matching plots':['{count} matching plot','సరిపోలే ప్లాట్: {count}','मेल खाता प्लॉट: {count}','ମେଳ ଖାଉଥିବା ପ୍ଲଟ୍: {count}'],
 '{count} available in listed inventory':['{count} available in listed inventory','జాబితాలో {count} అందుబాటులో ఉంది','सूची में {count} उपलब्ध है','ତାଲିକାରେ {count} ଉପଲବ୍ଧ'],
 '{category} · {status} · {count} overviews':['{category} · {status} · {count} overview','{category} · {status} · {count} పరిచయం','{category} · {status} · {count} परिचय','{category} · {status} · {count} ପରିଚୟ'],
};
/** English source keys also bind editorial translations to that exact source, never an older claim. */
export function publicText(locale: HeaderLocale, source: string, values: MessageValues = {}): string {
  const template = (values.count===1?singular[source]:undefined)?.[columns[locale]]??catalog.get(source)?.[columns[locale]]??source;
  const result=template.replace(/\{(\w+)\}/g, (_match, key: string) => String(values[key] ?? ''));
  return monetaryText.test(result)?catalog.get(COMMERCIAL_CONTACT)?.[columns[locale]]??COMMERCIAL_CONTACT:result;
}
export function publicTextLanguage(locale: HeaderLocale, source: string): HeaderLocale {
  return locale === 'en' || catalog.has(source) ? locale : 'en';
}
export function publicNumber(locale: HeaderLocale, value: number, options: Intl.NumberFormatOptions = {}) {
  return new Intl.NumberFormat(FORMAT_LOCALES[locale], { numberingSystem: 'latn', ...options }).format(value);
}
export function publicMoney(locale: HeaderLocale, value: number) {
  return publicNumber(locale, value, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
}
export function publicTime(locale: HeaderLocale, value: string) {
  return new Intl.DateTimeFormat(FORMAT_LOCALES[locale], { numberingSystem: 'latn', timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
}
/** A calendar preference is not an instant. UTC is only the formatter's neutral calendar anchor. */
export function publicDate(locale: HeaderLocale, value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Intl.DateTimeFormat(FORMAT_LOCALES[locale], { numberingSystem: 'latn', timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value + 'T12:00:00Z'));
}
