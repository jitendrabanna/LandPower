import { lazy, Suspense, useEffect, useState } from 'react';
import { PublicHomepage } from './components/PublicHomepage.tsx';
import { isDemoHash } from './domain/publicMarketing.ts';

const VenturePage = lazy(() => import('./components/VenturePage.tsx').then(module => ({ default: module.VenturePage })));
const DemoExperience = lazy(() => import('./DemoExperience.tsx').then(module => ({ default: module.DemoExperience })));

export function Website() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const change = () => setHash(window.location.hash);
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  if(hash.startsWith('#projects/'))return <Suspense fallback={<p role="status">Loading River Oaks…</p>}><VenturePage hash={hash}/></Suspense>;
  return isDemoHash(hash)
    ? <Suspense fallback={<p role="status">Loading the simulation…</p>}><DemoExperience /></Suspense>
    : <PublicHomepage hash={hash} />;
}
