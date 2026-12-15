import {CustomerAccessProvider} from './components/CustomerAccessConfig.tsx';
import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider } from './portal/Auth.tsx';
import { Website } from './Website.tsx';
import './styles.css';
import './inventory.css';
import './experience.css';
import './site-plan.css';
import './workspace.css';
import './land-power.css';
import './sales.css';
import './finance.css';
import './public-homepage.css';
import './public-content.css';
import './phase2.css';
import './phase3.css';
import './workspace-theme.css';
import './public-shell.css';
import './public-venture.css';
import './public-performance.css';

const root = document.getElementById('root');
if (!root) throw new Error('The application root was not found.');
if (window.location.pathname.startsWith('/portal')) {
  const Portal=lazy(()=>import('./portal/Portal.tsx').then(m=>({default:m.Portal})));
  createRoot(root).render(<StrictMode><Suspense fallback={<p>Loading Land Power…</p>}><CustomerAccessProvider><AuthProvider><Portal/></AuthProvider></CustomerAccessProvider></Suspense></StrictMode>);
} else {
createRoot(root).render(<StrictMode><CustomerAccessProvider><AuthProvider><Website /></AuthProvider></CustomerAccessProvider></StrictMode>);
}
