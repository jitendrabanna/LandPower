import type { AccountRole } from './accountAccess.ts';

export const HEADER_LOCALE_KEY = 'land-power.header-locale';
export const HEADER_LANGUAGES = [
  { code: 'en', name: 'English' }, { code: 'te', name: 'తెలుగు' },
  { code: 'hi', name: 'हिन्दी' }, { code: 'or', name: 'ଓଡ଼ିଆ' },
] as const;
export type HeaderLocale = typeof HEADER_LANGUAGES[number]['code'];
export const PUBLIC_NAVIGATION = ['home', 'projects', 'about', 'gallery', 'contact'] as const;
export type PublicSection = typeof PUBLIC_NAVIGATION[number];
export interface HeaderLabels {
  nav: Record<PublicSection, string>;
  language: string; menu: string; close: string; navigation: string; brandHome: string;
  customerLogin: string; employeeLogin: string; bookVisit: string; checkingAccount: string;
  myAccount: string; myWorkspace: string; publicWebsite: string; signOut: string; accountMenu: string;
  roles: Record<AccountRole, string>;
}
export const HEADER_LABELS: Record<HeaderLocale, HeaderLabels> = {
  en: {
    nav: { home: 'Home', projects: 'Projects', about: 'About', gallery: 'Gallery', contact: 'Contact' },
    language: 'Language', menu: 'Menu', close: 'Close menu', navigation: 'Public navigation', brandHome: 'Land Power home',
    customerLogin: 'Customer Login', employeeLogin: 'Employee Login', bookVisit: 'Book a Site Visit', checkingAccount: 'Checking account…',
    myAccount: 'My Account', myWorkspace: 'My workspace', publicWebsite: 'Public website', signOut: 'Sign Out', accountMenu: 'Account menu',
    roles: { customer: 'Customer', admin: 'Administration', inventory: 'Inventory', marketing: 'Marketing', sales: 'Sales', finance: 'Finance', documentation: 'Documentation', support: 'Customer Support', management: 'Management' },
  },
  te: {
    nav: { home: 'హోమ్', projects: 'ప్రాజెక్టులు', about: 'మా గురించి', gallery: 'గ్యాలరీ', contact: 'సంప్రదించండి' },
    language: 'భాష', menu: 'మెనూ', close: 'మెనూ మూసివేయండి', navigation: 'వెబ్‌సైట్ నావిగేషన్', brandHome: 'Land Power హోమ్',
    customerLogin: 'కస్టమర్ లాగిన్', employeeLogin: 'ఉద్యోగి లాగిన్', bookVisit: 'సైట్ సందర్శన కోరండి', checkingAccount: 'ఖాతాను తనిఖీ చేస్తున్నాం…',
    myAccount: 'నా ఖాతా', myWorkspace: 'నా కార్యస్థలం', publicWebsite: 'వెబ్‌సైట్', signOut: 'లాగ్ అవుట్', accountMenu: 'ఖాతా మెనూ',
    roles: { customer: 'కస్టమర్', admin: 'పరిపాలన', inventory: 'ఇన్వెంటరీ', marketing: 'మార్కెటింగ్', sales: 'అమ్మకాలు', finance: 'ఆర్థిక విభాగం', documentation: 'పత్రాల విభాగం', support: 'కస్టమర్ సహాయం', management: 'యాజమాన్యం' },
  },
  hi: {
    nav: { home: 'होम', projects: 'परियोजनाएँ', about: 'हमारे बारे में', gallery: 'गैलरी', contact: 'संपर्क' },
    language: 'भाषा', menu: 'मेनू', close: 'मेनू बंद करें', navigation: 'वेबसाइट नेविगेशन', brandHome: 'Land Power होम',
    customerLogin: 'ग्राहक लॉगिन', employeeLogin: 'कर्मचारी लॉगिन', bookVisit: 'साइट विज़िट का अनुरोध', checkingAccount: 'खाता जाँचा जा रहा है…',
    myAccount: 'मेरा खाता', myWorkspace: 'मेरा कार्यक्षेत्र', publicWebsite: 'वेबसाइट', signOut: 'लॉग आउट', accountMenu: 'खाता मेनू',
    roles: { customer: 'ग्राहक', admin: 'प्रशासन', inventory: 'इन्वेंटरी', marketing: 'मार्केटिंग', sales: 'बिक्री', finance: 'वित्त', documentation: 'दस्तावेज़ विभाग', support: 'ग्राहक सहायता', management: 'प्रबंधन' },
  },
  or: {
    nav: { home: 'ହୋମ୍', projects: 'ପ୍ରକଳ୍ପ', about: 'ଆମ ବିଷୟରେ', gallery: 'ଗ୍ୟାଲେରୀ', contact: 'ଯୋଗାଯୋଗ' },
    language: 'ଭାଷା', menu: 'ମେନୁ', close: 'ମେନୁ ବନ୍ଦ କରନ୍ତୁ', navigation: 'ୱେବସାଇଟ୍ ନାଭିଗେସନ୍', brandHome: 'Land Power ହୋମ୍',
    customerLogin: 'ଗ୍ରାହକ ଲଗଇନ୍', employeeLogin: 'କର୍ମଚାରୀ ଲଗଇନ୍', bookVisit: 'ସାଇଟ୍ ପରିଦର୍ଶନ ଅନୁରୋଧ', checkingAccount: 'ଖାତା ଯାଞ୍ଚ ଚାଲିଛି…',
    myAccount: 'ମୋ ଖାତା', myWorkspace: 'ମୋ କାର୍ଯ୍ୟକ୍ଷେତ୍ର', publicWebsite: 'ୱେବସାଇଟ୍', signOut: 'ଲଗ୍ ଆଉଟ୍', accountMenu: 'ଖାତା ମେନୁ',
    roles: { customer: 'ଗ୍ରାହକ', admin: 'ପ୍ରଶାସନ', inventory: 'ଇନ୍ଭେଣ୍ଟୋରୀ', marketing: 'ମାର୍କେଟିଂ', sales: 'ବିକ୍ରୟ', finance: 'ଅର୍ଥ ବିଭାଗ', documentation: 'ଦଲିଲ ବିଭାଗ', support: 'ଗ୍ରାହକ ସହାୟତା', management: 'ପରିଚାଳନା' },
  },
};

export const isHeaderLocale = (value: unknown): value is HeaderLocale => HEADER_LANGUAGES.some(l => l.code === value);
export const readHeaderLocale = (value: unknown): HeaderLocale => isHeaderLocale(value) ? value : 'en';

/** A preference only: no auth, route, business store, or document-language side effects. */
export function createHeaderLocalePreference(storage: () => Pick<Storage, 'getItem' | 'setItem'> | undefined) {
  let current: HeaderLocale | undefined;
  const listeners = new Set<() => void>();
  const get = () => {
    if (!current) { try { current = readHeaderLocale(storage()?.getItem(HEADER_LOCALE_KEY)); } catch { current = 'en'; } }
    return current;
  };
  const accept = (value: HeaderLocale) => { if (get() === value) return; current = value; listeners.forEach(fn => fn()); };
  return {
    get,
    set(value: unknown) {
      if (!isHeaderLocale(value)) return;
      accept(value);
      try { storage()?.setItem(HEADER_LOCALE_KEY, value); } catch { /* In-memory preference still works. */ }
    },
    fromStorage(value: unknown) { accept(readHeaderLocale(value)); },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}

export function activePublicSection(hash: string): PublicSection | undefined {
  const path = hash.split('?')[0];
  if (!path || path === '#home' || path === '#reviews') return 'home';
  if (/^#(?:projects|developments|services)(?:\/|$)/.test(path)) return 'projects';
  if (/^#(?:about|company)(?:\/|$)/.test(path)) return 'about';
  return path === '#gallery' ? 'gallery' : path === '#contact' ? 'contact' : undefined;
}
