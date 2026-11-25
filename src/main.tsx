import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { DemoStore } from './persistence/demoStorage.ts';
import { BRAND } from './config/brand.ts';
import './styles.css';
import './inventory.css';
import './experience.css';
import './site-plan.css';
import './workspace.css';
import './land-power.css';
import './sales.css';
import './finance.css';

const root = document.getElementById('root');
if (!root) throw new Error('The application root was not found.');
if (window.location.pathname.startsWith('/portal')) {
  const Portal=lazy(()=>import('./portal/Portal.tsx').then(m=>({default:m.Portal})));
  createRoot(root).render(<StrictMode><Suspense fallback={<p>Loading customer sign-in…</p>}><Portal/></Suspense></StrictMode>);
} else {
const store = new DemoStore({
  getItem: key => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
});
window.addEventListener('storage', event => {
  if (event.key === BRAND.storageKey || event.key === null) store.synchronize(event.newValue);
});
createRoot(root).render(<StrictMode><App store={store} /></StrictMode>);
}
