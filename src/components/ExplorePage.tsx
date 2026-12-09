import { useEffect } from 'react';
import { AccountHeader } from '../portal/AccountHeader.tsx';
import { SharedPlotBrowser, useBrowseSnapshot } from './SharedPlotBrowser.tsx';
import { browseContext } from '../domain/plotBrowse.ts';
import { BRAND } from '../config/brand.ts';

export function ExplorePage({hash}:{hash:string}){
  const c=browseContext(hash),read=useBrowseSnapshot(c.ventureId);
  useEffect(()=>{document.title='Explore Plots | Land Power';},[]);
  return <div className="lp-site pb-explore"><AccountHeader/>
    <main id="lp-main" className="lp-container" tabIndex={-1}><section className="pb-intro"><div><p className="lp-eyebrow">LAND POWER · PLOTS &amp; POSSIBILITIES</p><h1>Explore Plots</h1><p>Choose a venture. Find a place to call your own.</p></div>{c.ventureId==='grove'&&<img src="/assets/land-power/plots-800.webp" alt="River Oaks plotted-development photograph" width={800} height={600}/>}</section><SharedPlotBrowser key={c.ventureId} hash={hash} {...read}/></main><footer className="pb-footer"><span>Local simulation · Availability requires confirmation.</span><span>{BRAND.credit}</span></footer>
  </div>;
}
