import {CustomerLoginSettings} from './CustomerLoginSettings.tsx';
import {useEffect,useRef,useState} from 'react';
import {api,HttpError} from './api.ts';
import type {Session} from './api.ts';
import {validAppearance} from '../domain/websiteAppearance.ts';
import type {WebsiteAppearance} from '../domain/websiteAppearance.ts';
import {HeroMotionImage} from '../components/HeroMotion.tsx';
import {usePublicText} from '../components/usePublicText.ts';
import {notifyAppearanceChanged} from '../services/galleryUpdates.ts';
import '../public-performance.css';
import '../bot-protection.css';
import './appearance-settings.css';

type Save = {homeHeroAnimationEnabled:boolean;expectedRevision:number;operationId:string};
export function AppearanceSettings({session}:{session:Session}) {
  const t=usePublicText(),[value,setValue]=useState<WebsiteAppearance|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false);
  const generation=useRef(0),flight=useRef(false),pending=useRef<Save|null>(null);
  const allowed=session.role==='admin'&&session.modules.includes('administration');
  useEffect(()=>{const view=++generation.current; if(allowed)void api<WebsiteAppearance>('/admin/appearance').then(result=>{
    if(view!==generation.current)return;if(!validAppearance(result))throw Error();setValue(result);
  }).catch(()=>{if(view===generation.current)setError('Website appearance could not be loaded. Please retry.');});
    return()=>{generation.current=view+1;};
  },[allowed,session.id,session.accessRevision]);
  async function read() {
    const view=generation.current;setBusy(true);setError('');setSaved(false);
    try { const result=await api<WebsiteAppearance>('/admin/appearance');if(!validAppearance(result))throw Error();if(view===generation.current)setValue(result); }
    catch {if(view===generation.current)setError('Website appearance could not be loaded. Please retry.');}
    finally {if(view===generation.current)setBusy(false);}
  }
  async function change(enabled:boolean) {
    if(!value||flight.current)return;
    flight.current=true;const view=generation.current;setBusy(true);setSaved(false);setError('');
    pending.current??={homeHeroAnimationEnabled:enabled,expectedRevision:value.revision,operationId:crypto.randomUUID()};
    try {
      const result=await api<WebsiteAppearance>('/admin/appearance',pending.current,session.csrf);
      if(!validAppearance(result))throw Error('The server response could not be confirmed.');
      pending.current=null;notifyAppearanceChanged(result.revision);
      // A recovered outcome can describe an older edit. Always show the current canonical setting.
      const current=await api<WebsiteAppearance>('/admin/appearance');
      if(!validAppearance(current))throw Error('Website appearance could not be loaded. Please retry.');
      if(view===generation.current){setValue(current);setSaved(true);}
    } catch(e) {
      if(view===generation.current){
        setError(e instanceof HttpError&&e.status===409?'Website appearance changed. Reload the setting before trying again.':pending.current?'The change could not be confirmed. Retry the same change.':'Website appearance could not be loaded. Please retry.');
        if(e instanceof HttpError&&e.status>=400&&e.status<500){pending.current=null;if([401,403,499].includes(e.status))setValue(null);}
      }
    } finally {flight.current=false;if(view===generation.current)setBusy(false);}
  }
  if(!allowed)return <p role="alert">{t('Your current access cannot open this workspace. Choose an assigned module.')}</p>;
  return <section className="security-page appearance-page" aria-label={t('Website settings')}>
    <nav className="security-breadcrumb" aria-label={t('Administration')}><a href="#administration">{t('Administration')}</a><span> / {t('Website settings')}</span></nav>
    <header><h1>{t('Website settings')}</h1><p className="appearance-section">{t('Appearance')}</p></header>
    {error&&<div className="security-error" role="alert"><p>{t(error)}</p><button className="button secondary" disabled={busy} onClick={()=>pending.current?void change(pending.current.homeHeroAnimationEnabled):void read()}>{t('Retry')}</button></div>}
    {!value?(!error&&<p role="status">{t('Loading website settings…')}</p>):<section className="security-control">
      <div className="security-control-heading"><div><h2>{t('Home page animation')}</h2><p>{t('Control the home page background animation for all visitors.')}</p></div>
        <label className="security-toggle"><input type="checkbox" role="switch" aria-label={t('Home page animation')} checked={value.homeHeroAnimationEnabled} disabled={busy||!!error} onChange={e=>void change(e.target.checked)}/><span aria-hidden="true"/><strong>{t(value.homeHeroAnimationEnabled?'On':'Off')}</strong></label>
      </div>
      <dl className="appearance-timing">{[['Zoom in','10 seconds'],['Zoom out','10 seconds'],['Full cycle','20 seconds']].map(([label,duration])=><div key={label}><dt>{t(label)}</dt><dd>{t(duration)}</dd></div>)}</dl>
      <h3>{t('Home page preview')}</h3><div className="appearance-preview"><HeroMotionImage enabled={value.homeHeroAnimationEnabled}/></div>
      <footer><p>{t('Switch off to show a static background.')}</p><p role="status" aria-live="polite">{t(busy?'Saving…':saved?'Changes saved':'')}</p></footer>
    </section>}
    <CustomerLoginSettings session={session}/>
  </section>;
}
