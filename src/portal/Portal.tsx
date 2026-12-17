import {usePublicText} from '../components/usePublicText.ts';
import {useCustomerAccess} from '../components/CustomerAccessConfig.tsx';
import {activeSalesWorkspace,workspaceDefault,isExploreRoute,workspaceModule,workspaceRoute} from '../domain/accountAccess.ts';
import {bookingContext} from '../domain/plotBrowse.ts';
import {ventureBrowseLink} from '../domain/ventureRoutes.ts';
import { safeBrowseReturn } from '../domain/plotBrowse.ts';
import { useAuth } from './Auth.tsx';
import { AccountHeader } from './AccountHeader.tsx';

const AdminWorkspace=lazy(()=>import('./AdminWorkspace.tsx').then(m=>({default:m.AdminWorkspace})));
import { CustomerJourney } from './CustomerJourney.tsx';
import { areaDescription } from '../domain/measurements.ts';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { BRAND } from '../config/brand.ts';

import { api, HttpError, when } from './api.ts';
import type { Catalogue, Project, Reservation, ServerCustomer, ServerPlot, Session } from './api.ts';
import { CustomerAccess } from './CustomerAccess.tsx';
import { CustomerFields, blankCustomer } from './CustomerFields.tsx';
import { CustomerDirectory } from './CustomerDirectory.tsx';
import './portal.css';
import './employee.css';

function watchRoute(update:()=>void){
  window.addEventListener('hashchange',update);
  return ()=>window.removeEventListener('hashchange',update);
}

function permitLeave(){return window.dispatchEvent(new Event('radiant-portal-leave',{cancelable:true}));}
function useUnsaved(dirty:boolean){
  useEffect(()=>{
    if(!dirty)return;
    const leave=(e:Event)=>{if(!e.defaultPrevented&&!window.confirm('Discard the unsaved details on this screen?'))e.preventDefault();};
    const unload=(e:BeforeUnloadEvent)=>e.preventDefault();
    window.addEventListener('radiant-portal-leave',leave);window.addEventListener('beforeunload',unload);
    return()=>{window.removeEventListener('radiant-portal-leave',leave);window.removeEventListener('beforeunload',unload);};
  },[dirty]);
}
export function Portal(){
  const t=usePublicText(),auth=useAuth(),{session,loading,notice}=auth,access=useCustomerAccess();
  const q=new URLSearchParams(location.search),entry=q.get('entry')==='employee'?'employee':'customer';
  const book=q.has('book'),hasReceipt=q.has('requestReference'),back=safeBrowseReturn(q.get('returnTo'));
  useEffect(()=>{document.title=(session?session.role==='customer'?'My Account':'Workspace':entry==='customer'?'Customer Login':'Employee Login')+' | '+BRAND.name;},[session,entry]);
  const booking=bookingContext(location.search);
  useEffect(()=>{if(book&&booking.plotId&&!booking.error&&access.value?.customerLoginEnabled===false){const target=back??ventureBrowseLink(booking.ventureId,booking.plotId);location.replace('/'+target+(target.includes('?')?'&':'?')+(hasReceipt?'':'request=booking'));}},[book,booking.plotId,booking.ventureId,booking.error,back,access.value,hasReceipt]);
  const hash=useSyncExternalStore(watchRoute,()=>location.hash);
  const home=session&&workspaceDefault(session);
  const landing=!loading&&!book&&home&&(!hash||isExploreRoute(hash))?home:null;
  useEffect(()=>{
    if(landing&&location.hash===hash)location.replace('#'+landing);
  },[landing,hash]);
  const employee=!session&&entry==='employee';
  const inventoryRoute=['#workspace','#inventory-approvals'].includes(hash.split('/')[0]);
  const sales=!loading&&!book&&activeSalesWorkspace(session,hash);
  const staffView=employee?'login':sales?'sales':inventoryRoute&&!book&&session?.modules.includes('workspace')?'inventory':!book&&session&&session.role!=='customer'&&session.role!=='admin'?'workspace':undefined;
  const authenticated=async()=>{const current=await auth.changed();if(current?.role==='customer'&&!book&&!q.has('enquire')&&!q.has('records')&&!/^#requests\?reference=ENQ-\d{4,}$/.test(location.hash))location.assign('/'+(back??'#explore'));};
  if(auth.unavailable)return <main className="portal-main">
    <p role="alert">{t('We could not check your session. Please retry.')}</p>
    <button className="button secondary" disabled={auth.checking} onClick={()=>void auth.refresh()}>{t('Retry')}</button>
  </main>;
  if(loading&&entry==='employee')return <p role="status">{t('Checking your session…')}</p>;
  if(landing)return <p role="status">{t('Loading workspace…')}</p>;
  if((entry==='customer'&&!session||session?.role==='customer'||book)&&access.value?.customerLoginEnabled!==true)return <div className="portal-shell phase-portal lp-work"><AccountHeader/><main className="portal-main"><section className="portal-card"><h1>{access.error?'Customer access could not load':access.value?'Customer Login is currently unavailable':'Loading website settings…'}</h1><p>{access.error|| (book&&!booking.error?'Opening your guest booking request…':'You can browse plots, request a booking, book a site visit or send an enquiry.')}</p>{access.error&&<button className="button primary" onClick={()=>void access.refresh()}>Retry</button>}<a href={'/'+(back??'#explore')}>Explore Plots</a><a href="/portal?entry=employee">Employee Login</a></section></main></div>;
  return <div data-checking={session&&auth.checking||undefined} className={'portal-shell phase-portal lp-work'+(staffView?' staff-shell staff-'+staffView:'')}><AccountHeader staffView={staffView} active={session?.role==='customer'?'account':workspaceModule(workspaceRoute(hash))??workspaceRoute(hash)}/><main className="portal-main">{notice&&(!employee||loading)&&<p role="status" className="portal-notice">{t(notice)}</p>}{loading?<p role="status">Checking your session…</p>:session?book&&session.role!=='customer'?<section className="portal-card"><h1>Customer booking</h1><p>You are signed in as {session.name}. Booking this catalogue plot requires a customer account. Your employee identity has not changed.</p><a href={'/'+(back??'#explore')}>Return to the selected plot</a><button className="button primary" onClick={()=>void auth.signOut().then(()=>location.reload())}>Sign out &amp; use Customer Login</button></section>:session.role==='customer'?<CustomerJourney key={session.id+':'+session.accessRevision} session={session} onRevoked={auth.revoke}/>:<Suspense fallback={<p role="status">Loading workspace…</p>}><AdminWorkspace key={session.id+':'+session.accessRevision} session={session} onRevoked={auth.revoke}/></Suspense>:<CustomerAccess notice={notice} entry={entry} onSuccess={authenticated}/>}</main><footer className="portal-footer"><span>{BRAND.descriptor}</span><span>{BRAND.credit}</span></footer></div>;
}
export function SignedIn({session,onRevoked}:{session:Session;onRevoked:()=>void}){
  const [catalogue,setCatalogue]=useState<Catalogue|null>(null),[reservations,setReservations]=useState<Reservation[]>([]),[error,setError]=useState(''),[view,setView]=useState<'customers'|'plots'|'reservations'|'projects'>(session.role==='customer'?'plots':'customers'),[projectId,setProjectId]=useState(''),[plot,setPlot]=useState<ServerPlot|null>(null),[recovery,setRecovery]=useState<string|null>(()=>sessionStorage.getItem('rt-recovery:'+session.id)),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const alive=useRef(true),inFlight=useRef(false),pending=useRef(recovery),loadSequence=useRef(0);
  const invalidateReads=useCallback(()=>{alive.current=false;loadSequence.current++;},[]);
  useEffect(()=>{alive.current=true;return invalidateReads;},[invalidateReads]);
  const onFailure=useCallback((e:unknown)=>{if(!alive.current)return;if(e instanceof HttpError&&[401,403].includes(e.status))onRevoked();else setError((e as Error).message);},[onRevoked]);
  const load=useCallback(async()=>{const n=++loadSequence.current;try{const [c,r]=await Promise.all([api<Catalogue>('/catalogue'),api<Reservation[]>('/reservations')]);if(alive.current&&n===loadSequence.current){setCatalogue(c);setReservations(r);setError('');}}catch(e){if(n===loadSequence.current)onFailure(e);}},[onFailure]);
  // The entry key isolates protected data. Refresh is explicit; no localStorage customer copies.
  useEffect(()=>{void load();},[load]);
  const save=async(action:string,data:unknown):Promise<Record<string,unknown>|null>=>{
    if(pending.current||inFlight.current)return null;
    const id=crypto.randomUUID();inFlight.current=true;pending.current=id;sessionStorage.setItem('rt-recovery:'+session.id,id);setRecovery(id);setBusy(true);setError('');
    try{const result=await api<Record<string,unknown>>('/actions/'+action,{operationId:id,data},session.csrf);sessionStorage.removeItem('rt-recovery:'+session.id);pending.current=null;if(!alive.current)return null;setRecovery(null);setMessage('Saved to the server database.');await load();return alive.current?result:null;}
    catch(e){if(e instanceof HttpError&&e.status>=400&&e.status<500){sessionStorage.removeItem('rt-recovery:'+session.id);pending.current=null;if(alive.current)setRecovery(null);}onFailure(e);return null;}
    finally{inFlight.current=false;if(alive.current)setBusy(false);}
  };
  const recover=async()=>{if(!recovery||inFlight.current)return;inFlight.current=true;setBusy(true);try{const r=await api<{action:string;result:Record<string,unknown>}>('/recover',{operationId:recovery},session.csrf);sessionStorage.removeItem('rt-recovery:'+session.id);pending.current=null;if(!alive.current)return;setRecovery(null);setPlot(null);setMessage(r.action==='cancelled'?'No save committed. The original request has been stopped; review and submit again.':'The original save committed successfully. Current records have been reloaded.');await load();}catch(e){onFailure(e);}finally{inFlight.current=false;if(alive.current)setBusy(false);}};
  const visible=catalogue?.plots.filter(p=>!projectId||p.projectId===projectId)||[];
  return <><div className="portal-title"><div><h1>{session.role==='customer'?'My customer account':'Customer & booking workspace'}</h1><p>{session.name} · {session.role==='admin'?'Project administration':session.role==='sales'?'Booking staff':'Customer'}</p></div><button className="button secondary" onClick={()=>void load()} disabled={busy}>Refresh</button></div>{message&&<p role="status">{message}</p>}{error&&<p className="portal-error" role="alert">{error}</p>}{recovery&&<div className="portal-card" role="status"><strong>Resolve the previous save before continuing.</strong><p>Recovery returns a committed result or stops an uncommitted request, preventing a delayed duplicate.</p><button className="button primary" disabled={busy} onClick={()=>void recover()}>{busy?'Checking…':'Recover original request'}</button></div>}<nav className="portal-tabs" aria-label="Account sections">{session.role!=='customer'&&<button disabled={busy||!!recovery} aria-pressed={view==='customers'} onClick={()=>{if(!permitLeave())return;setView('customers');setPlot(null);}}>All customers</button>}<button disabled={busy||!!recovery} aria-pressed={view==='plots'} onClick={()=>{if(!permitLeave())return;setView('plots');setPlot(null);}}>Browse & reserve</button><button disabled={busy||!!recovery} aria-pressed={view==='reservations'} onClick={()=>{if(!permitLeave())return;setView('reservations');setPlot(null);}}>Reservations</button>{session.role==='admin'&&<button disabled={busy||!!recovery} aria-pressed={view==='projects'} onClick={()=>{if(!permitLeave())return;setView('projects');setPlot(null);}}>Projects & plots</button>}</nav>{view==='customers'&&session.role!=='customer'&&<CustomerDirectory onRevoked={onRevoked}/>} {view==='plots'&&<><label className="portal-filter">Project<select disabled={busy||!!recovery} value={projectId} onChange={e=>{if(!permitLeave())return;setProjectId(e.target.value);setPlot(null);}}><option value="">All projects</option>{catalogue?.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>{!catalogue?<p>Catalogue unavailable. Use Refresh to retry.</p>:!catalogue.projects.length?<p className="portal-card">No server projects have been configured yet. A project administrator can add a project and its plots.</p>:plot?<Booking key={plot.id} plot={plot} project={catalogue.projects.find(p=>p.id===plot.projectId)!} session={session} save={save} busy={busy||!!recovery} onBack={()=>setPlot(null)} onError={onFailure}/>:<div className="portal-grid">{visible.map(p=><article className="portal-card" key={p.id}><span className={'portal-status '+(p.status==='Available'?'available':'')}>{p.status}</span><p>{catalogue.projects.find(v=>v.id===p.projectId)?.name}</p><h2>Plot {p.number}</h2><p>{areaDescription(p.area)}</p><button className="button primary" disabled={p.status!=='Available'||busy||!!recovery} onClick={()=>setPlot(p)}>Review & reserve</button></article>)}{!visible.length&&<p>No plots in this project.</p>}</div>}</>}{view==='reservations'&&<section><h2>{session.role==='customer'?'My reservations':'Saved reservations'}</h2>{!reservations.length?<p>No reservations have been recorded.</p>:reservations.map(r=><article className="portal-card" key={r.id}><h3>{r.projectName} · Plot {r.plotNumber}</h3><p>{r.customerName}</p><strong>{r.status}</strong><p className="portal-reference">{r.reference}</p><small>{when(r.createdAt)}</small></article>)}</section>}{view==='projects'&&catalogue&&<ProjectAdmin catalogue={catalogue} save={save} busy={busy||!!recovery}/>}</>;
}
type Save=(action:string,data:unknown)=>Promise<Record<string,unknown>|null>;
function Booking({plot,project,session,save,busy,onBack,onError}:{plot:ServerPlot;project:Project;session:Session;save:Save;busy:boolean;onBack:()=>void;onError:(e:unknown)=>void}){
  const [mode,setMode]=useState<'existing'|'new'>('existing'),[query,setQuery]=useState(''),[results,setResults]=useState<ServerCustomer[]>([]),[selected,setSelected]=useState<ServerCustomer|null>(session.customer),[customer,setCustomer]=useState(blankCustomer),[ack,setAck]=useState(false),[searching,setSearching]=useState(false),[code,setCode]=useState(''),[saved,setSaved]=useState('');
  useUnsaved(Object.values(customer).some(Boolean));
  const seq=useRef(0);useEffect(()=>()=>{seq.current++;},[]);
  const search=async()=>{const n=++seq.current;setSearching(true);try{const rows=await api<ServerCustomer[]>('/customers?q='+encodeURIComponent(query));if(n===seq.current)setResults(rows);}catch(e){if(n===seq.current)onError(e);}finally{if(n===seq.current)setSearching(false);}};
  const saveCustomer=async(e:React.SubmitEvent)=>{e.preventDefault();const r=await save('customer',customer);if(r){setSelected({id:String(r.id),name:customer.name.trim(),email:customer.email.trim(),mobile:customer.mobile.trim(),location:customer.location.trim(),aadhaarLast4:customer.aadhaar.replace(/[ -]/g,'').slice(-4),panLast4:customer.pan?customer.pan.slice(-4):null});setCustomer(blankCustomer);setMode('existing');setResults([]);setAck(false);}};
  const invite=async()=>{if(!selected)return;const r=await save('invite',{customerId:selected.id});if(r)setCode(r.delivery==='Requested'?'Email code requested. The customer verifies their email and phone in Activate customer Account.':'Delivery is not confirmed. Wait 60 seconds and retry.');};
  return <section className="portal-card portal-booking"><button className="text-button" disabled={busy} onClick={()=>{if(!permitLeave())return;onBack();}}>← Back to plots</button><h2>Reserve Plot {plot.number}</h2><p>{project.name} · {project.location}</p><p>{areaDescription(plot.area)}</p>{session.role!=='customer'&&!saved&&<><div className="portal-tabs"><button disabled={busy} aria-pressed={mode==='existing'} onClick={()=>{if(!permitLeave())return;setCustomer(blankCustomer);setMode('existing');setAck(false);}}>Select existing customer</button><button disabled={busy} aria-pressed={mode==='new'} onClick={()=>{setMode('new');setSelected(null);setCode('');setAck(false);}}>New customer</button></div>{mode==='new'?<form onSubmit={e=>void saveCustomer(e)}><CustomerFields value={customer} onChange={setCustomer} disabled={busy}/><button className="button primary" disabled={busy}>Save customer & continue</button></form>:<><div className="portal-search"><label>Find a customer by name, email or mobile<input value={query} onChange={e=>{seq.current++;setQuery(e.target.value);setResults([]);setSearching(false);}} disabled={busy}/></label><button className="button secondary" disabled={busy||searching||query.trim().length<2} onClick={()=>void search()}>Search</button></div><small>Up to 50 matches. Refine your search if needed.</small><ul className="portal-results">{results.map(c=><li key={c.id}><button disabled={busy} onClick={()=>{setSelected(c);setAck(false);setCode('');setResults([]);}}>{c.name} · {c.email} · {c.aadhaarLast4?'Aadhaar ending '+c.aadhaarLast4:'Identity not supplied'}</button></li>)}</ul></>}</>}{selected&&<div className="portal-selected"><strong>{selected.name}</strong><p>{selected.email} · {selected.mobile}</p><p>Location: {selected.location||'Not recorded'}</p><p>Aadhaar: {selected.aadhaarLast4?'•••• •••• '+selected.aadhaarLast4:'Not supplied — required before reservation'} · PAN: {selected.panLast4?'••••••'+selected.panLast4:'Not supplied'}</p>{session.role!=='customer'&&<><button className="button secondary" disabled={busy} onClick={()=>void invite()}>Send customer activation email</button>{code&&<p role="status">{code}</p>}</>}</div>}{selected&&!saved&&<form onSubmit={e=>{e.preventDefault();void save('reserve',{customerId:selected.id,plotId:plot.id,expectedRevision:plot.revision,acknowledge:ack}).then(r=>{if(r)setSaved(String(r.reference));});}}><label className="portal-check"><input type="checkbox" required checked={ack} disabled={busy} onChange={e=>setAck(e.target.checked)}/>I confirm the displayed customer and plot. This reserves the plot; payment must be verified separately. No payment receipt is created here.</label><button className="button primary" disabled={busy||!ack||!selected.aadhaarLast4}>{busy?'Saving…':'Confirm reservation'}</button></form>}{saved&&<div className="portal-success" role="status"><h3>Reservation saved</h3><p className="portal-reference">{saved}</p><p>Awaiting payment verification. View it under Reservations.</p></div>}</section>;
}
function ProjectAdmin({save,busy}:{catalogue:Catalogue;save:Save;busy:boolean}){
  const [project,setProject]=useState({name:'',location:'',description:''}),[plot]=useState({number:'',area:''});
  useUnsaved(Object.values(project).some(Boolean)||!!(plot.number||plot.area));
  return <div className="portal-admin"><form className="portal-card" onSubmit={e=>{e.preventDefault();void save('project',project).then(r=>{if(r)setProject({name:'',location:'',description:''});});}}><h2>Add a project</h2><p>New server projects have their own stable identity. Existing catalogue records remain unchanged.</p>{(['name','location','description'] as const).map(k=><label key={k}>{k==='name'?'Project name':k==='location'?'Location':'Short description'}<input required={k!=='description'} maxLength={k==='name'?120:k==='location'?160:600} value={project[k]} disabled={busy} onChange={e=>setProject({...project,[k]:e.target.value})}/></label>)}<button className="button primary" disabled={busy}>Save project</button></form></div>;
}
