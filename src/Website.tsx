import { useEffect, useLayoutEffect, useState } from 'react';
import {demandModule} from './services/demand.ts';
import {useDemand} from './components/useDeferredContent.ts';
import {useHeaderLocale} from './components/useHeaderLocale.ts';
import {usePublicText} from './components/usePublicText.ts';
import './public-locale.css';
import { PublicHomepage } from './components/PublicHomepage.tsx';
import { CUSTOMER_REVIEWS } from './domain/customerReviews.ts';
import { publicPageHash, REVIEWS_HASH } from './domain/publicContent.ts';
import { useAuth } from './portal/Auth.tsx';
import { isExploreRoute, salesLanding } from './domain/accountAccess.ts';
import { isDemoHash } from './domain/publicMarketing.ts';
import {ChatLauncher} from './components/ChatLauncher.tsx';

const exploreModule=demandModule(()=>import('./components/ExplorePage.tsx'),'ExplorePage');
const ventureModule=demandModule(()=>import('./components/VenturePage.tsx'),'VenturePage');

const readHash = () => publicPageHash(window.location.hash, Boolean(CUSTOMER_REVIEWS?.length));

export function Website() {
  const [locale]=useHeaderLocale(),t=usePublicText();
  useLayoutEffect(()=>{document.documentElement.lang=locale;document.documentElement.dir='ltr';return()=>{document.documentElement.lang='en';};},[locale]);
  const [route, setRoute] = useState(() => ({ hash: window.location.hash }));
  const { hash } = route;
  useLayoutEffect(() => {
    let pending: HTMLDialogElement | null = null;
    const change = () => {
      pending?.removeEventListener('close', change);
      const next = readHash();
      if (next !== window.location.hash) window.history.replaceState(window.history.state, '', next);
      // Keep an open dialog mounted and in charge of focus until it closes.
      pending = next === REVIEWS_HASH ? document.querySelector<HTMLDialogElement>('dialog[open]') : null;
      if (pending) pending.addEventListener('close', change, { once: true });
      else setRoute({ hash: next });
    };
    if (readHash() !== window.location.hash) change();
    window.addEventListener('hashchange', change);
    return () => {
      pending?.removeEventListener('close', change);
      window.removeEventListener('hashchange', change);
    };
  }, []);
  const {loading:checkingSession,session}=useAuth();
  const browsing=isExploreRoute(hash);
  const redirect=browsing&&salesLanding(session,hash);
  const explore=useDemand(exploreModule,browsing&&!checkingSession&&!redirect),venture=useDemand(ventureModule,hash.startsWith('#projects/'));
  const loading=(message:string,failed:boolean|undefined,retry:()=>void)=><main className="lp-container" aria-busy={!failed}><p role={failed?'alert':'status'}>{t(failed?'This view could not load. Please try again.':message)}</p>{failed&&<button className="lp-button" onClick={retry}>{t('Retry')}</button>}</main>;
  // Do not mount the shared browser (or request inventory) until the identity is resolved.
  if(browsing&&checkingSession)return <p role="status">{t('Checking your session…')}</p>;
  if(redirect)return <LegacyEntry hash="#sales"/>;
  const publicPage=browsing?explore.value?<explore.value.ExplorePage hash={hash}/>:loading('Loading plot browsing…',explore.failed,explore.retry):hash.startsWith('#projects/')?venture.value?<venture.value.VenturePage hash={hash}/>:loading('Loading project…',venture.failed,venture.retry):isDemoHash(hash)
    ? <LegacyEntry hash={hash}/>
    : <PublicHomepage route={route} />;
  return <>{publicPage}{(!isDemoHash(hash)||browsing)&&<ChatLauncher hash={hash}/>}</>;
}

function LegacyEntry({hash}:{hash:string}){const t=usePublicText();useEffect(()=>{const customer=/^#(?:account|receipt|enquiries|quotation)/.test(hash);location.replace("/portal?entry="+(customer?"customer":"employee")+hash);},[hash]);return <p role="status">{t('Opening the authenticated workspace…')}</p>;}
