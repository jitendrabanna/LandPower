import { usePublicText } from './usePublicText.ts';
import { useEffect } from 'react';
import { AccountHeader } from '../portal/AccountHeader.tsx';
import { SharedPlotBrowser, useBrowseSnapshot } from './SharedPlotBrowser.tsx';
import { browseContext } from '../domain/plotBrowse.ts';
import { BRAND } from '../config/brand.ts';

export function ExplorePage({hash}:{hash:string}){
  const t=usePublicText();
  const c=browseContext(hash),read=useBrowseSnapshot(c.ventureId);
  useEffect(()=>{document.title=t('Explore Plots')+' | Land Power';},[t]);
  return <div className="lp-site pb-explore"><AccountHeader publicView/>
    <main id="lp-main" className="lp-container" tabIndex={-1}><section className="pb-intro"><div><p className="lp-eyebrow">{t("LAND POWER · PLOTS & POSSIBILITIES")}</p><h1>{t("Explore Plots")}</h1><p>{t("Choose a venture. Find a place to call your own.")}</p></div>{c.ventureId==='grove'&&<img src="/assets/land-power/plots-800.webp" alt={t("River Oaks plotted-development photograph")} width={800} height={600}/>}</section><SharedPlotBrowser key={c.ventureId} hash={hash} {...read}/></main><footer className="pb-footer"><span>{t("Availability requires confirmation.")}</span><span>{BRAND.credit}</span></footer>
  </div>;
}
