import {usePublicText} from '../components/usePublicText.ts';
import { useEffect,useRef,useState } from 'react';
import { api,HttpError,when } from './api.ts';
import type { Session } from './api.ts';
import { useAuth } from './Auth.tsx';
import { Modal } from '../components/shared.tsx';
import { Icon } from '../components/Icon.tsx';
import { ACCOUNT_ROLES,ROLE_LABELS } from '../domain/accountAccess.ts';
import type { AccountRole } from '../domain/accountAccess.ts';
import { effectiveModules,permissionAllowed,PERMISSIONS } from '../domain/accountPermissions.ts';
import type { PermissionOverrides } from '../domain/accountPermissions.ts';
import { WORKSPACE_MODULES } from '../domain/workspaceModules.ts';
import type { ContactSettings } from '../domain/administrationTypes.ts';
import {AccountContact} from './AccountContact.tsx';
import './admin-users.css';
import './admin-design.css';
import {unconfigured} from '../domain/salesHierarchy.ts';
import type {ReportingLink,SalesMember,SalesReporting} from '../domain/salesHierarchy.ts';
import {HierarchyFields,identity,LevelOptions,ReportingCells,StaffInitials} from './SalesHierarchy.tsx';
import './sales-hierarchy.css';

interface User {reporting:SalesReporting|null;team?:SalesMember[];leads?:SalesMember[];id:string;name:string;username:string;role:AccountRole;active:boolean;revision:number;accessRevision:number;overrides:PermissionOverrides;modules:string[];lastSignInAt:string|null;status:string;email?:string;mobile?:string;location?:string}
interface Directory {leads:SalesMember[];rows:User[];total:number;page:number;pageSize:number;summary:{total:number;active:number;inactive:number;pending:number;admins:number}}
type SaveResult={ok:boolean;id?:string;revision?:number;unchanged?:boolean;selfAccessChanged?:boolean;message?:string};
async function protectedRead<T>(session:Session,path:string,body?:unknown){
  const result=await api<T>(path,body,session.csrf),current=await api<Session>('/session').catch(e=>{if(e instanceof HttpError&&e.status===401)window.dispatchEvent(new Event('land-power-access-revoked'));throw e;});
  if(current.id!==session.id||current.accessRevision!==session.accessRevision||current.role!=='admin'){window.dispatchEvent(new Event('land-power-access-revoked'));throw new Error('Administrator access changed. Sign in again.');}
  return result;
}
function broadcast(id:string){const c=new BroadcastChannel('radiant-server-session');c.postMessage({type:'access-changed',id});c.close();window.dispatchEvent(new CustomEvent('land-power-account-changed',{detail:{id}}));}
export function AdminUsers({session}:{session:Session}){
  const t=usePublicText();
  const [teamFocus,setTeamFocus]=useState(false),[leads,setLeads]=useState<SalesMember[]>([]);
  const [tab,setTab]=useState('team'),[query,setQuery]=useState({category:'staff',search:'',role:'',module:'',level:'',leadId:'',status:'',page:1}),[directory,setDirectory]=useState<Directory|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[reload,setReload]=useState(0),[editor,setEditor]=useState<string|null>(null),[notice,setNotice]=useState('');
  useEffect(()=>{let active=true;setLoading(true);setError('');setDirectory(null);if(tab!=='team'){setLoading(false);return;}void protectedRead<Directory>(session,'/admin/users/list',query).then(d=>{if(active){setDirectory(d);setLeads(d.leads);}}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[query,tab,reload,session]);
  useEffect(()=>{
    const channel=new BroadcastChannel('radiant-server-session');
    channel.onmessage=e=>{if(e.data?.type==='access-changed')setReload(n=>n+1);};
    const openTeam=()=>setTab('team');
    window.addEventListener('land-power-team-access',openTeam);
    return ()=>{channel.close();window.removeEventListener('land-power-team-access',openTeam);};
  },[]);
  // A successful edit reloads the directory, replacing the modal's original trigger.
  const restoreRow=useRef<string|null>(null);
  const savedNotice=useRef<HTMLParagraphElement>(null);
  useEffect(()=>{
    if(!restoreRow.current||(!directory&&!error))return;
    if(document.activeElement===document.body){
      const target=document.getElementById('edit-user-'+restoreRow.current);
      (target??savedNotice.current)?.focus();
    }
    restoreRow.current=null;
  },[directory,error]);
  const sales=query.category==='staff'&&(!query.role||query.role==='sales');
  function filter(key:string,value:string){
    setNotice('');
    setQuery(q=>({...q,[key]:value,page:1,...(key==='role'&&value&&value!=='sales'?{level:'',leadId:''}:{})}));
  }
  function open(id:string,team=false){setTeamFocus(team);setEditor(id);}
  return <section className="au-page lp-directory" aria-label="Administration">
    <div className="lp-context"><a href="#overview">‹ Workspaces</a><AccountContact session={session}/></div>
    <div className="au-heading">
      <div><span className="eyebrow">ADMINISTRATION</span><h1>{tab==='team'?'User Management':tab==='settings'?'Shared Settings':'Administration History'}</h1></div>
      {tab==='team'&&query.category==='staff'&&<button className="button primary" onClick={()=>open('new')}>＋ Add Staff User</button>}
    </div>
    <nav className="au-tabs" aria-label="Administration sections">
    {[['team','Team Access'],['settings','Shared Settings'],['history','Administration History']].map(([id,label])=><button key={id} className={'button '+(tab===id?'primary':'secondary')} aria-pressed={tab===id} onClick={()=>{if(window.dispatchEvent(new Event('land-power-admin-leave',{cancelable:true})))setTab(id);}}>{label}</button>)}
      {session.modules.includes('administration')&&session.modules.includes('workspace')&&<a href="#inventory-approvals">{t('Inventory Approvals')}</a>}
      {session.modules.includes('administration')&&<a href="#booking-approvals">{t('Booking Approvals')}</a>}
      {session.modules.includes('administration')&&<a href="#appearance">Website Settings</a>}
      {session.canManageBotProtection&&<a href="#security">Security Settings</a>}
      {session.canManageWhatsApp&&<a href="#whatsapp">WhatsApp Settings</a>}
    </nav>
    {tab==='team'?<><div className="au-summary" aria-label="Selected category totals before filters">{[[directory?.summary.total,query.category==='staff'?'Staff accounts':'Customer accounts'],[directory?.summary.active,'Active'],[directory?.summary.inactive,'Inactive'],[query.category==='staff'?directory?.summary.admins:directory?.summary.pending,query.category==='staff'?'Usable Admins':'Pending setup']].map(([n,l],i)=><div key={String(l)}><Icon name={(['user','checkCircle','close','shield'] as const)[i]}/><strong>{loading?'…':n??'—'}</strong><span>{l}</span></div>)}</div><div className="au-category" aria-label="Account category">{[['staff','Staff'],['customers','Customers']].map(([k,l])=><button key={k} aria-pressed={query.category===k} onClick={()=>setQuery({category:k,search:'',role:'',module:'',level:'',leadId:'',status:'',page:1})}>{l}</button>)}</div><div className={'au-filters'+(sales?' sh-filters':'')}><label>Search users<input type="search" placeholder="Name or username" maxLength={100} value={query.search} onChange={e=>filter('search',e.target.value)}/></label>{query.category==='staff'&&<><label>Module<select value={query.module} onChange={e=>filter('module',e.target.value)}><option value="">All modules</option>{WORKSPACE_MODULES.map(m=><option key={m.id} value={m.id}>{m.label}</option>)}</select></label><label>Role<select value={query.role} onChange={e=>filter('role',e.target.value)}><option value="">All roles</option>{ACCOUNT_ROLES.filter(r=>r!=='customer').map(r=><option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select></label></>}
      {sales&&<>
        <label>{t('Sales Level')}<select value={query.level} onChange={e=>filter('level',e.target.value)}><LevelOptions filter/></select></label>
        <label>{t('Reporting To')}<select value={query.leadId} onChange={e=>filter('leadId',e.target.value)}>
          <option value="">{t('All leads')}</option>
          {leads.map(a=><option key={a.id} value={a.id}>{identity(a)}{!a.eligible?' · '+t('Unavailable'):''}</option>)}
          {query.leadId&&!leads.some(a=>a.id===query.leadId)&&<option value={query.leadId}>{t('Unavailable')}</option>}
        </select></label>
      </>}
      <label>Status<select value={query.status} onChange={e=>filter('status',e.target.value)}><option value="">All statuses</option>{['Active','Inactive','Pending setup'].map(s=><option key={s}>{s}</option>)}</select></label>{(query.search||query.module||query.role||query.level||query.leadId||query.status)&&<button type="button" className="button secondary" onClick={()=>setQuery({...query,search:'',role:'',module:'',level:'',leadId:'',status:'',page:1})}>Clear filters</button>}</div>
      {notice&&<p ref={savedNotice} tabIndex={-1} role="status" className="au-feedback">{notice}</p>}{error&&<p role="alert" className="portal-error">{error} <button onClick={()=>setReload(n=>n+1)}>Retry</button></p>}{loading?<p role="status">Loading current accounts…</p>:directory&&<><div className="au-table-wrap"><table className={'au-table'+(sales?' sh-table':'')}><thead><tr><th>User</th><th>{query.category==='staff'?'Role / modules':'Contact / location'}</th>{sales&&<><th>{t('Sales Level')}</th><th>{t('Reporting To / Team')}</th></>}<th>Status</th><th>Last sign-in (IST)</th><th>Access</th></tr></thead><tbody>{directory.rows.map(u=><tr key={u.id}><td>{sales&&<StaffInitials name={u.name} lead={u.reporting?.level==='L1'}/>}<strong>{u.name}</strong> <small className="lp-handle">@{u.username}</small><details><summary>Account details</summary><small>ID · {u.id.slice(0,8)}</small>{query.category==='staff'&&<><small>Contact email: {u.email||'Not recorded'}</small><small>Mobile number: {u.mobile||'Not recorded'}</small></>}</details></td><td>{query.category==='staff'?<>{ROLE_LABELS[u.role]}<details><summary>{u.modules.length} {u.modules.length===1?'assigned module':'assigned modules'}</summary>{u.modules.map(m=><small key={m}>{WORKSPACE_MODULES.find(w=>w.id===m)?.label}</small>)}</details></>:<>{u.email||'Email not recorded'}<small>{u.mobile||'Mobile not recorded'}</small><small>{u.location||'Location not recorded'}</small></>}</td>
        {sales&&<ReportingCells value={u.reporting} employee={identity(u)} open={()=>open(u.id,true)}/>}
        <td><span className={'au-status '+(u.status==='Inactive'?'inactive':'')}>{u.status}</span></td><td>{u.lastSignInAt?when(u.lastSignInAt):'Not recorded'}</td><td><button id={'edit-user-'+u.id} className="button secondary" aria-label={'Edit access for '+identity(u)} onClick={()=>open(u.id)}>Edit</button></td></tr>)}</tbody></table>{!directory.total&&<p className="au-empty">No accounts match these filters.</p>}</div><div className="au-pagination"><span>{directory.total} matching accounts · Page {directory.page} of {Math.max(1,Math.ceil(directory.total/directory.pageSize))}</span><button disabled={directory.page<=1} onClick={()=>setQuery(q=>({...q,page:directory.page-1}))}>Previous</button><button disabled={directory.page*directory.pageSize>=directory.total} onClick={()=>setQuery(q=>({...q,page:directory.page+1}))}>Next</button></div></>}
      <details className="au-guide"><summary>Role baselines and department ownership</summary><p>Roles provide their department’s modules. An explicit Allow or Deny replaces that default; denying View also disables changes and export. Administration and Demo Controls always require the Admin role. Customers remain customers.</p>{ACCOUNT_ROLES.filter(r=>r!=='customer').map(r=><p key={r}><strong>{ROLE_LABELS[r]}</strong> — {effectiveModules(r).map(m=>WORKSPACE_MODULES.find(w=>w.id===m)?.label).join(', ')}</p>)}<p>Development/IT owns software changes, new integrations, schema and fixed permission definitions. Finance collection evidence remains governed by existing payment services.</p></details>
    </>:tab==='settings'?<AdminSettings session={session}/>:<AdminHistory session={session}/>}
    {editor&&<UserEditor key={editor} focusTeam={teamFocus} id={editor} session={session} onClose={()=>setEditor(null)} onSaved={(id,message)=>{
      if(editor!=='new')restoreRow.current=id;
      broadcast(id);setNotice(message);setDirectory(null);setEditor(null);setReload(n=>n+1);
    }}/>}
  </section>;
}
function UserEditor({id,session,onClose,onSaved,focusTeam}:{id:string;focusTeam:boolean;session:Session;onClose:()=>void;onSaved:(id:string,message:string)=>void}){
  const t=usePublicText();
  const [link,setLink]=useState<ReportingLink>(unconfigured),[leads,setLeads]=useState<SalesMember[]>([]);
  const auth=useAuth(),[basis,setBasis]=useState<User|null>(null),[name,setName]=useState(''),[username,setUsername]=useState(''),[role,setRole]=useState<AccountRole>('sales'),[active,setActive]=useState(true),[overrides,setOverrides]=useState<PermissionOverrides>({}),[secret,setSecret]=useState(''),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[fieldErrors,setFieldErrors]=useState<Record<string,string>>({}),[reload,setReload]=useState(0),[uncertain,setUncertain]=useState(false);
  const live=useRef(true),inFlight=useRef(false),original=useRef<Record<string,unknown>|null>(null);
  const stored=basis?.reporting??unconfigured;
  const reportingChanged=role==='sales'&&(link.level!==stored.level||link.leadId!==stored.leadId);
  const customer=basis?.role==='customer',changed=reportingChanged||(id==='new'?!!(name||username||secret||role!=='sales'||!active||Object.keys(overrides).length):!!basis&&(name!==basis.name||username!==basis.username||role!==basis.role||active!==basis.active||JSON.stringify(overrides)!==JSON.stringify(basis.overrides)));
  const removal=!!basis&&((basis.active&&!active)||(basis.role==='admin'&&role!=='admin'));
  useEffect(()=>{live.current=true;return()=>{live.current=false;original.current=null;};},[]);
  useEffect(()=>{
    let current=true;
    setLoading(true);setError('');setFieldErrors({});
    async function read(){
      if(id==='new'){
        const d=await protectedRead<Directory>(session,'/admin/users/list',{category:'staff',page:1});
        if(current)setLeads(d.leads.filter(a=>a.eligible));
        return;
      }
      const u=await protectedRead<User>(session,'/admin/users/'+id);
      if(!current)return;
      setBasis(u);setName(u.name);setUsername(u.username);setRole(u.role);setActive(u.active);
      setOverrides(u.overrides);setConfirmed(false);setLeads(u.leads??[]);
      setLink({level:u.reporting?.level??null,leadId:u.reporting?.leadId??null});
    }
    void read().catch(e=>{if(current)setError(e.message);}).finally(()=>{if(current)setLoading(false);});
    return()=>{current=false;};
  },[id,session,reload]);
  useEffect(()=>{const leave=(e:Event)=>{if((changed||uncertain)&&!window.confirm('Discard unsaved account edits?'))e.preventDefault();};const unload=(e:BeforeUnloadEvent)=>{if(changed||uncertain)e.preventDefault();};window.addEventListener('land-power-admin-leave',leave);window.addEventListener('radiant-workspace-navigate',leave);window.addEventListener('beforeunload',unload);return()=>{window.removeEventListener('land-power-admin-leave',leave);window.removeEventListener('radiant-workspace-navigate',leave);window.removeEventListener('beforeunload',unload);};},[changed,uncertain]);
  function close(){if(busy)return;if((changed||uncertain)&&!window.confirm('Discard unsaved account edits? A submitted request may already have committed.'))return;onClose();}
  async function save(recover=false){
    if(inFlight.current)return;
    const errors:Record<string,string>={};
    if(!customer){if(!name.trim()||name.trim().length>80||/[\p{Cc}\p{Cf}]/u.test(name))errors.name='Enter a single-line name (1–80 characters).';if(!/^[a-z0-9][a-z0-9._@+-]{2,253}$/i.test(username.trim()))errors.username='Use 3–254 letters, numbers, dots, hyphens, underscores, @ or +.';if(id==='new'&&(secret.length<15||secret.length>128))errors.password='Use 15–128 characters.';}
    if(removal&&!confirmed)errors.confirm='Confirm the account access change below.';
    if(role==='sales'){
      if(link.level!=='L1'&&basis?.team?.length)errors.hierarchy='Move all agents before changing this level.';
      else if(link.level==='L2'&&reportingChanged&&!leads.some(a=>a.id===link.leadId))errors.hierarchy='Select an active L1';
    }
    setFieldErrors(errors);
    if(!recover&&Object.keys(errors).length){
      requestAnimationFrame(()=>document.querySelector<HTMLElement>('.lp-staff [aria-invalid=true]')?.focus());
      return;
    }
    const request=recover?original.current:{operationId:crypto.randomUUID(),action:customer?'customer-status':id==='new'?'create':'edit',...(id==='new'?{}:{targetId:id,expectedRevision:basis!.revision}),...(reportingChanged?{hierarchy:link}:{}),values:customer?{active}:{name:name.trim(),username:username.trim(),role,active,overrides,...(id==='new'?{password:secret}:{})},confirmAccessChange:confirmed,...(basis&&role!==basis.role?{overrideTreatment:Object.keys(overrides).length?'replace':'clear'}:{})};
    if(!request)return;original.current=request;inFlight.current=true;setBusy(true);setError('');
    try{const result=await api<SaveResult>('/admin/users/change',request,session.csrf);if(!live.current)return;setSecret('');setUncertain(false);if(!result.ok){original.current=null;setError(result.message??'Save failed. No account changed.');return;}if(result.selfAccessChanged){const current=await auth.refresh();if(!current){broadcast(session.id);auth.revoke();return;}}await protectedRead<User>(session,'/admin/users/'+result.id);if(live.current){original.current=null;onSaved(result.id!,result.unchanged?'No changes.':reportingChanged?t('Sales hierarchy saved.'):'Account saved. Current access is effective.');}}
    catch(e){if(live.current){setError((e as Error).message);const unknown=!(e instanceof HttpError)||[0,503].includes(e.status);setUncertain(unknown);if(!unknown)original.current=null;}}
    finally{inFlight.current=false;if(live.current)setBusy(false);}
  }
  return <Modal type="user-editor" labelId="user-editor-title" onClose={close} trapFocus><div className="au-editor lp-staff"><header><div><span className="eyebrow">TEAM ACCESS</span><h2 id="user-editor-title">{id==='new'?'Add Staff User':'Edit access — '+(basis?.name??'Account')}</h2><p>{id==='new'?'Create a sign-in and choose the access this staff member needs.':customer?'Customer role and ownership remain unchanged.':'Update this account’s role and effective permissions.'}</p></div><button className="au-close" aria-label="Close account editor" disabled={busy} onClick={close}><Icon name="close"/></button></header>{loading?<p role="status">Loading current account…</p>:id!=="new"&&!basis?<div><p role="alert" className="portal-error">{error||"Account details are unavailable."}</p><button className="button secondary" onClick={()=>setReload(n=>n+1)}>Retry</button></div>:<form onSubmit={e=>{e.preventDefault();void save();}}><div className="lp-staff-body" data-customer={!!customer}><div><fieldset disabled={busy||uncertain}><legend>Account</legend>{basis&&<><p className="au-id">Immutable ID: {basis.id} · Revision {basis.revision}</p><p>Contact email: {basis.email||'Not recorded'}<br/>Mobile number: {basis.mobile||'Not recorded'}</p></>}{customer?<p><strong>{basis.name}</strong> · {basis.username}</p>:<><label>Display name<input autoFocus placeholder="Full name" maxLength={80} value={name} aria-invalid={!!fieldErrors.name} onChange={e=>setName(e.target.value)}/>{fieldErrors.name&&<small role="alert">{fieldErrors.name}</small>}</label><label>Username<input autoComplete="off" placeholder="Staff username" maxLength={254} value={username} aria-invalid={!!fieldErrors.username} onChange={e=>setUsername(e.target.value)}/>{fieldErrors.username&&<small role="alert">{fieldErrors.username}</small>}</label>{id==='new'&&<label>Initial password (15–128 characters)<input type="password" autoComplete="new-password" minLength={15} maxLength={128} value={secret} aria-invalid={!!fieldErrors.password} onChange={e=>setSecret(e.target.value)}/><small>{fieldErrors.password??'Set a unique password and hand it over securely. No email or SMS is sent.'}</small></label>}</>}</fieldset>
      <fieldset disabled={busy||uncertain}><legend>Status</legend><label>Account status<select value={active?'active':'inactive'} onChange={e=>{setActive(e.target.value==='active');setConfirmed(false);}}><option value="active">Active</option><option value="inactive">Inactive</option></select></label>{basis&&<p className="au-small">Saved: {ROLE_LABELS[basis.role]} / {basis.status}. Proposed: {ROLE_LABELS[role]} / {active?'Active':'Inactive'}. {JSON.stringify(overrides)!==JSON.stringify(basis.overrides)?'Permission exceptions changed; existing sessions will be revoked.':''}</p>}{removal&&<label className="au-confirm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I confirm {basis!.name} will {active?'lose Administration access':'be deactivated'}.{basis?.id===session.id?' My current session will end.':''}{fieldErrors.confirm&&<small role="alert">{fieldErrors.confirm}</small>}</label>}</fieldset>
      </div>
      {!customer&&<fieldset disabled={busy||uncertain}><legend>Access</legend><label>Primary role<select value={role} onChange={e=>{setRole(e.target.value as AccountRole);setOverrides({});setConfirmed(false);setFieldErrors({});}}>{ACCOUNT_ROLES.filter(r=>r!=='customer').map(r=><option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select></label>{basis&&basis.role!==role&&<p className="au-feedback">Role: {ROLE_LABELS[basis.role]} → {ROLE_LABELS[role]}. Old exceptions were cleared. Any choices below are new explicit assignments.</p>}
        {role==='sales'?<HierarchyFields value={link} original={basis?.reporting} team={basis?.team??[]} leads={leads}
          focusTeam={focusTeam} effective={active&&permissionAllowed(role,overrides,'sales','change')}
          onChange={value=>{setLink(value);setFieldErrors(old=>({...old,hierarchy:''}));}}
          error={fieldErrors.hierarchy}/>:basis?.reporting?.level&&<p className="sh-note">
            {t('Leaving Sales clears this level.')} {!!basis.team?.length&&t('Remapping required')}
          </p>}
        {role==='admin'?<p className="au-feedback">Administrator: all existing modules and user management. Business validation still applies.</p>:<><p className="au-small">Inherit uses the role default. Choose Allow or Deny to override it. Actions require View.</p><div className="au-permissions" aria-label="Module permissions" role="group">{WORKSPACE_MODULES.filter(m=>m.id!=='administration').map(m=><details key={m.id} open={permissionAllowed(role,overrides,m.id)}><summary><strong>{m.label}</strong><span>{permissionAllowed(role,overrides,m.id)?'Can view':'No access'}</span></summary>{PERMISSIONS.filter(p=>p.module===m.id).map(p=><label key={p.key}>{p.label}<small>Role default: {permissionAllowed(role,{},m.id,p.key.split(':')[1])?'Allowed':'Denied'} · Effective: {permissionAllowed(role,overrides,m.id,p.key.split(':')[1])?'Allowed':'Denied'}</small><select aria-label={m.label+' '+p.label+' exception'} value={overrides[p.key]??'inherit'} onChange={e=>setOverrides(old=>{const n={...old};if(e.target.value==='inherit')delete n[p.key];else n[p.key]=e.target.value as 'allow'|'deny';return n;})}><option value="inherit">Inherit</option><option value="allow">Allow</option><option value="deny">Deny</option></select></label>)}</details>)}</div><p>Demo Controls and Administration: Admin role only.</p></>}</fieldset>}
      </div>
      {error&&<p className="portal-error" role="alert">{error}</p>}{uncertain?<button type="button" className="button primary" disabled={busy} onClick={()=>void save(true)}>Recover original save</button>:<div className="au-editor-actions"><button type="button" className="button secondary" disabled={busy} onClick={close}>Cancel</button>{id==='new'&&error&&<button type="button" className="button secondary" disabled={busy} onClick={()=>setReload(n=>n+1)}>{t('Reload leads')}</button>}{id!=='new'&&<button type="button" className="button secondary" disabled={busy} onClick={()=>{if(!changed||window.confirm('Replace local edits with current saved details?'))setReload(n=>n+1);}}>Reload saved</button>}<button className="button primary" disabled={busy}>{busy?'Saving…':id==='new'?'Create staff account':'Save changes'}</button></div>}</form>}</div></Modal>;
}
function AdminSettings({session}:{session:Session}){
  const [basis,setBasis]=useState<{settings:ContactSettings;generation:string}|null>(null),[fields,setFields]=useState({supportEmail:'',supportPhone:'',officeHoursText:''}),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[reload,setReload]=useState(0),[pending,setPending]=useState<Record<string,unknown>|null>(null);const live=useRef(true),lock=useRef(false);
  const dirty=!!basis&&Object.entries(fields).some(([k,v])=>v!==(basis.settings[k as keyof typeof fields]??''));
  useEffect(()=>{live.current=true;let current=true;void protectedRead<{settings:ContactSettings;generation:string}>(session,'/admin/settings/read',{}).then(r=>{if(current){setBasis(r);setFields({supportEmail:r.settings.supportEmail??'',supportPhone:r.settings.supportPhone??'',officeHoursText:r.settings.officeHoursText??''});}}).catch(e=>{if(current)setError(e.message);});return()=>{current=false;live.current=false;};},[session,reload]);
  useEffect(()=>{const leave=(e:Event)=>{if(dirty&&!window.confirm('Discard unsaved contact settings?'))e.preventDefault();};const unload=(e:BeforeUnloadEvent)=>{if(dirty)e.preventDefault();};window.addEventListener('land-power-admin-leave',leave);window.addEventListener('radiant-workspace-navigate',leave);window.addEventListener('beforeunload',unload);return()=>{window.removeEventListener('land-power-admin-leave',leave);window.removeEventListener('radiant-workspace-navigate',leave);window.removeEventListener('beforeunload',unload);};},[dirty]);
  async function save(){if(!basis||lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');const operationId=crypto.randomUUID(),request=pending??{operationId,module:'administration',action:'administration',request:{operationId:'REQ-DEMO-'+operationId,generation:basis.generation,actorId:session.id,action:'settings',targetId:'contacts',expectedRevision:basis.settings.revision,values:fields}};setPending(request);try{const out=await protectedRead<{result:{ok:boolean;message?:string}}>(session,'/workspace/change',request);if(!live.current)return;setPending(null);if(!out.result.ok){setError(out.result.message??'Settings were not saved.');return;}setNotice('Shared settings saved. The public contact panel uses these current values.');setReload(n=>n+1);}catch(e){if(live.current){setError((e as Error).message);if(e instanceof HttpError&&![0,503].includes(e.status))setPending(null);}}finally{lock.current=false;if(live.current)setBusy(false);}}
  return <section className="au-settings"><p>Three public contact fields. Empty values are intentionally omitted; no website publication or message is created.</p>{!basis?<p role="status">Loading current settings…</p>:<form onSubmit={e=>{e.preventDefault();void save();}}><fieldset disabled={busy||!!pending}><label>Support email<input type="email" maxLength={254} value={fields.supportEmail} onChange={e=>setFields(v=>({...v,supportEmail:e.target.value}))}/></label><label>Support phone<input maxLength={32} value={fields.supportPhone} onChange={e=>setFields(v=>({...v,supportPhone:e.target.value}))}/><small>Display only · optional leading + and 8–15 digits.</small></label><label>Office hours<input maxLength={160} value={fields.officeHoursText} onChange={e=>setFields(v=>({...v,officeHoursText:e.target.value}))}/></label></fieldset><button className="button primary" disabled={busy}>{busy?'Saving…':pending?'Recover original save':'Save settings'}</button></form>}{error&&<p role="alert" className="portal-error">{error}</p>}{notice&&<p role="status" className="au-feedback">{notice}</p>}</section>;
}
interface HistoryRow {id:string;actor:{id:string;name:string|null;role:string|null};action:string;targetId:string;at:string;before:Record<string,unknown>;after:Record<string,unknown>}
function display(v:unknown){if(v==null)return 'Not recorded';if(typeof v==='boolean')return v?'Active':'Inactive';if(typeof v==='object')return Object.entries(v).map(([k,value])=>k.replace(':',' · ')+': '+value).join(', ')||'Inherit role baseline';return String(v);}
function AdminHistory({session}:{session:Session}){
  const t=usePublicText();
  function historyValue(key:string,value:unknown){
    if(key==='salesLevel')return value===null?t('Not configured'):display(value);
    if(key==='reportingTo')return value?identity(value as SalesMember):'—';
    return display(value);
  }
  const [query,setQuery]=useState({actor:'',target:'',action:'',start:'',end:'',page:1}),[data,setData]=useState<{rows:HistoryRow[];total:number;page:number;pageSize:number}|null>(null),[error,setError]=useState('');
  useEffect(()=>{let current=true;setData(null);setError('');void protectedRead<typeof data>(session,'/admin/history',query).then(r=>{if(current)setData(r);}).catch(e=>{if(current)setError(e.message);});return()=>{current=false;};},[session,query]);
  return <section className="au-history"><p>Committed account and shared-setting changes. All times are Asia/Kolkata (IST). Passwords, codes and session details are excluded.</p><div className="au-filters">{[['actor','Actor'],['target','Target user']].map(([k,l])=><label key={k}>{l}<input maxLength={100} value={query[k as 'actor'|'target']} onChange={e=>setQuery(v=>({...v,[k]:e.target.value,page:1}))}/></label>)}<label>Action<select value={query.action} onChange={e=>setQuery(v=>({...v,action:e.target.value,page:1}))}><option value="">All changes</option>{[['create','Staff creation'],['edit','Staff edit'],['hierarchy',t('Sales hierarchy')],['customer-status','Customer status'],['settings','Shared settings'],['staff','Earlier staff changes']].map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>{[['start','Start date (IST)'],['end','End date (IST)']].map(([k,l])=><label key={k}>{l}<input type="date" value={query[k as 'start'|'end']} onChange={e=>setQuery(v=>({...v,[k]:e.target.value,page:1}))}/></label>)}</div>{error?<p role="alert" className="portal-error">{error}</p>:!data?<p role="status">Loading committed history…</p>:<>{!data.total&&<p className="au-empty">No successful changes match these filters.</p>}{data.rows.map(e=><details key={e.id} className="au-history-event"><summary><strong>{'salesLevel' in e.after?t('Sales hierarchy')+' · '+String(e.after.name)+' · @'+String(e.after.login):e.action==='create'?'Staff account created':e.action==='settings'?'Shared settings updated':e.action==='customer-status'?'Customer status changed':'Staff access updated'}</strong><span>{when(e.at)}</span></summary><p>{e.actor.name??'Historical name not recorded'} · {e.actor.role??'Historical role not recorded'} · Actor {e.actor.id}</p><p>Target {e.targetId} · Event {e.id}</p><dl>{Object.entries(e.after).filter(([key])=>e.action!=='hierarchy'||['salesLevel','reportingTo'].includes(key)).map(([k,v])=><div key={k}><dt>{({salesLevel:t('Sales Level'),reportingTo:t('Reporting To'),name:'Display name',login:'Username',role:'Role',active:'Status',overrides:'Individual exceptions',supportEmail:'Support email',supportPhone:'Support phone',officeHoursText:'Office hours'} as Record<string,string>)[k]??k}</dt><dd>{historyValue(k,e.before[k])} <span aria-label="changed to">→</span> {historyValue(k,v)}</dd></div>)}</dl></details>)}<div className="au-pagination"><span>{data.total} events · Page {data.page}</span><button disabled={data.page<=1} onClick={()=>setQuery(v=>({...v,page:data.page-1}))}>Previous</button><button disabled={data.page*data.pageSize>=data.total} onClick={()=>setQuery(v=>({...v,page:data.page+1}))}>Next</button></div></>}</section>;
}
