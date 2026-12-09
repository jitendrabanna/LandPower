import { lazy, Suspense, useEffect, useState } from 'react';
import { PublicHomepage } from './components/PublicHomepage.tsx';
import { isDemoHash } from './domain/publicMarketing.ts';

const ExplorePage=lazy(()=>import('./components/ExplorePage.tsx').then(m=>({default:m.ExplorePage})));
const VenturePage = lazy(() => import('./components/VenturePage.tsx').then(module => ({ default: module.VenturePage })));


export function Website() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const change = () => setHash(window.location.hash);
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  if(/^#explore(?:\?|$|\/available$)/.test(hash))return <Suspense fallback={<p role="status">Loading plot browsing…</p>}><ExplorePage hash={hash}/></Suspense>;
  if(hash.startsWith('#projects/'))return <Suspense fallback={<p role="status">Loading River Oaks…</p>}><VenturePage hash={hash}/></Suspense>;
  return isDemoHash(hash)
    ? <LegacyEntry hash={hash}/>
    : <PublicHomepage hash={hash} />;
}

function LegacyEntry({hash}:{hash:string}){useEffect(()=>{const customer=/^#(?:account|receipt|enquiries|quotation)/.test(hash);location.replace("/portal?entry="+(customer?"customer":"employee")+hash);},[hash]);return <p role="status">Opening the authenticated workspace…</p>;}
