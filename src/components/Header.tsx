import { currentStaff, STAFF_ROLES } from '../domain/staffAccess.ts';
import { BrandLockup } from './BrandLockup.tsx';
import { BRAND } from '../config/brand.ts';
import type { DemoState, ProfileId } from '../domain/types.ts';
import { Icon } from './Icon.tsx';
import { ProfileSelect } from './shared.tsx';

export function Header({ view, state, onProfile, onControls }: {
  view: string; state: DemoState; onProfile: (id: ProfileId) => void; onControls: () => void;
}) {
  const count = state.purchases.filter(p => p.profileId === state.profileId).length;
  const current=currentStaff(state),landing=current?STAFF_ROLES.find(r=>r.id===current.role)!.landing:'explore';
  const staff=state.workspace.context.mode!=='customer';
  return <header className="site-header"><div className="header-inner">
    <a className="wordmark" href={staff?'#'+landing:'#explore?mode=local'} aria-label={`${BRAND.name} home`}><BrandLockup/></a>
    <nav aria-label="Main navigation">
      {staff?<a href={'#'+landing} className="active" aria-current="page"><Icon name="grid"/>Workspace</a>:<><a href="#explore?mode=local" className={view === 'explore' ? 'active' : ''} aria-current={view === 'explore' ? 'page' : undefined}><Icon name="map" />Explore Plots</a>
      <a href="#account" className={['account','receipt','enquiries','quotation','document-summary','instalment-receipt','handover-summary'].includes(view) ? 'active' : ''} aria-current={['account','receipt','enquiries','quotation','document-summary','instalment-receipt','handover-summary'].includes(view) ? 'page' : undefined}><Icon name="user" />My Account{count > 0 && <span className="nav-count">{count}</span>}</a></>}
    </nav>
    <div className="header-actions">
      <a className="button secondary" href="/">Public website</a>
      <a className="button secondary" href="/portal">Customer / staff sign-in</a>
      <button className="button secondary controls-button" onClick={onControls} aria-label="Demo Controls"><Icon name="sliders" /><span>Demo Controls</span></button>
      {staff?<span className="staff-profile-label"><Icon name="user"/>{current?.name??'Access unavailable'}</span>:<label className="profile-control"><Icon name="user" /><ProfileSelect profiles={state.profiles} value={state.profileId} onChange={onProfile} label="Demo customer profile" /></label>}
      <span className="demo-badge">Demo / Simulated</span>
    </div>
  </div></header>;
}
export function Footer() {
  return <footer className="site-footer"><span>{BRAND.disclaimer}</span><span>{BRAND.credit}</span></footer>;
}
