import { useEffect, useLayoutEffect, useState } from 'react';
import {demandModule} from './services/demand.ts';
import {useDemand} from './components/useDeferredContent.ts';
import {useHeaderLocale} from './components/useHeaderLocale.ts';
import {usePublicText} from './components/usePublicText.ts';
import './public-locale.css';
import { PublicHomepage } from './components/PublicHomepage.tsx';
import { isDemoHash } from './domain/publicMarketing.ts';
import {ChatLauncher} from './components/ChatLauncher.tsx';

const exploreModule=demandModule(()=>import('./components/ExplorePage.tsx'),'ExplorePage');
const ventureModule=demandModule(()=>import('./components/VenturePage.tsx'),'VenturePage');


export function Website() {
  const [locale]=useHeaderLocale(),t=usePublicText();
  useLayoutEffect(()=>{document.documentElement.lang=locale;document.documentElement.dir='ltr';return()=>{document.documentElement.lang='en';};},[locale]);
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const change = () => setHash(window.location.hash);
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  const explore=useDemand(exploreModule,/^#explore(?:\?|$|\/available$)/.test(hash)),venture=useDemand(ventureModule,hash.startsWith('#projects/'));
  const loading=(message:string,failed:boolean|undefined,retry:()=>void)=><main className="lp-container" aria-busy={!failed}><p role={failed?'alert':'status'}>{t(failed?'This view could not load. Please try again.':message)}</p>{failed&&<button className="lp-button" onClick={retry}>{t('Retry')}</button>}</main>;
  const publicPage=/^#explore(?:\?|$|\/available$)/.test(hash)?explore.value?<explore.value.ExplorePage hash={hash}/>:loading('Loading plot browsing…',explore.failed,explore.retry):hash.startsWith('#projects/')?venture.value?<venture.value.VenturePage hash={hash}/>:loading('Loading River Oaks…',venture.failed,venture.retry):isDemoHash(hash)
    ? <LegacyEntry hash={hash}/>
    : <PublicHomepage hash={hash} />;
  return <>{publicPage}{(!isDemoHash(hash)||/^#explore(?:\?|$|\/available$)/.test(hash))&&<ChatLauncher hash={hash}/>}</>;
}

function LegacyEntry({hash}:{hash:string}){const t=usePublicText();useEffect(()=>{const customer=/^#(?:account|receipt|enquiries|quotation)/.test(hash);location.replace("/portal?entry="+(customer?"customer":"employee")+hash);},[hash]);return <p role="status">{t('Opening the authenticated workspace…')}</p>;}
