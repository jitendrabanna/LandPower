import { useEffect, useState } from 'react';
import { App } from './App.tsx';
import { DemoStore } from './persistence/demoStorage.ts';
import { BRAND } from './config/brand.ts';

/** Mount the existing simulation only when an existing demo route is requested. */
export function DemoExperience() {
  const [store] = useState(() => new DemoStore({
    getItem: key => window.localStorage.getItem(key),
    setItem: (key, value) => window.localStorage.setItem(key, value),
  }));
  useEffect(() => {
    const synchronize = (event: StorageEvent) => {
      if (event.key === BRAND.storageKey || event.key === null) store.synchronize(event.newValue);
    };
    window.addEventListener('storage', synchronize);
    return () => window.removeEventListener('storage', synchronize);
  }, [store]);
  return <div className="lp-work"><div className="browser-demo-notice">Saved browser simulation · These prepared-profile records are separate from the server account portal. <a href="#explore">Open current public inventory</a></div><App store={store} /></div>;
}
