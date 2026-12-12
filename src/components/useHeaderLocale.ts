import { useSyncExternalStore } from 'react';
import { createHeaderLocalePreference, HEADER_LOCALE_KEY } from '../domain/headerLocale.ts';

const preference = createHeaderLocalePreference(() => typeof window === 'undefined' ? undefined : window.localStorage);
const subscribe = (listener: () => void) => {
  const unsubscribe = preference.subscribe(listener);
  const changed = (event: StorageEvent) => {
    if (event.key === HEADER_LOCALE_KEY || event.key === null) preference.fromStorage(event.newValue);
  };
  window.addEventListener('storage', changed);
  return () => { unsubscribe(); window.removeEventListener('storage', changed); };
};
export function useHeaderLocale() {
  const locale = useSyncExternalStore(subscribe, preference.get, () => 'en' as const);
  return [locale, preference.set] as const;
}
