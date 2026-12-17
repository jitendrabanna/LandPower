import {Icon} from '../components/Icon.tsx';
import {MarketingPhoto} from '../components/MarketingPhoto.tsx';
import {HumanVerification} from '../components/HumanVerification.tsx';
import {usePublicText} from '../components/usePublicText.ts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { safeBrowseReturn } from '../domain/plotBrowse.ts';
import { api, HttpError } from './api.ts';
import { PasswordField, Registration } from './Registration.tsx';
import type { AccessOptions } from './Registration.tsx';
type Progress={emailVerified:boolean;phoneVerified:boolean;hasPassword:boolean;completed:boolean;mobileHint:string|null};
const empty:Progress={emailVerified:false,phoneVerified:false,hasPassword:false,completed:false,mobileHint:null};
function flowToken(){let t=sessionStorage.getItem('rt-activation-flow');if(!t){t=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');sessionStorage.setItem('rt-activation-flow',t);}return t;}
export function CustomerAccess({onSuccess,entry,notice}:{notice?:string;onSuccess:()=>Promise<void>;entry:'customer'|'employee'}){
  const t=usePublicText();
  const [mode,setMode]=useState<'signin'|'signup'|'activate'>('signin'),[options,setOptions]=useState<AccessOptions|null>(null);
  const back=safeBrowseReturn(new URLSearchParams(window.location.search).get('returnTo'));
  useEffect(()=>{if(entry==='employee')return;let current=true;void api<AccessOptions>('/registration-options').then(r=>{if(current)setOptions(r);}).catch(()=>undefined);return()=>{current=false;};},[entry]);
  if(entry==='employee')return <section className="employee-panel">
    <div className="employee-villa">
      <MarketingPhoto name="villa" alt="" hero/>
      <div><span>LAND POWER</span>{t('Employee Portal')}</div>
    </div>
    <div className="employee-body">
      <div className="eyebrow"><Icon name="badge"/>{t('Employee access')}</div>
      <h1>{t('Welcome back')}</h1>
      <p>{t('Sign in to your Land Power workspace.')}</p>
      {notice&&<p role="status" className="portal-notice">{t(notice)}</p>}
      <ExistingAccess mode="signin" entry={entry} options={null} onSuccess={onSuccess}/>
      <p className="employee-help">{t('Need help? Contact your administrator.')}</p>
    </div>
  </section>;
  return <section className="portal-auth access-layout"><div className="access-intro"><p className="eyebrow">{t('YOUR LAND POWER ACCOUNT')}</p><h1>{t('A place for your next chapter.')}</h1><p>{t('Explore plots, follow your enquiries and keep your purchases together.')}</p><p>{t('Your account shows only your records. Employee access follows assigned permissions.')}</p>{back&&<a href={'/'+back}>← {t('Return to your selected venture')}</a>}<div className="portal-notice">{t('Our Sales team will guide you through the booking process.')}</div></div>
    <div className="portal-card access-card"><div className="portal-tabs" aria-label={t('Account access')}>{(['signin','signup'] as const).map(m=><button type="button" aria-pressed={mode===m} key={m} onClick={()=>setMode(m)}>{t(m==='signin'?'Sign in':'Create account')}</button>)}</div>
      {mode==='signup'?<Registration options={options} onSuccess={onSuccess}/>:<ExistingAccess key={mode} mode={mode} entry={entry} options={options} onSuccess={onSuccess}/>}
      {entry==='customer'&&<div className="access-secondary"><button type="button" className="text-button" onClick={()=>setMode(mode==='activate'?'signin':'activate')}>{t(mode==='activate'?'Back to sign in':'Have an activation code?')}</button><small>{t('For an existing account prepared by the team.')}</small></div>}
    </div></section>;
}
function ExistingAccess({mode,entry,options,onSuccess}:{mode:'signin'|'activate';entry:'customer'|'employee';options:AccessOptions|null;onSuccess:()=>Promise<void>}){
  const t=usePublicText();
  const [login,setLogin]=useState(''),[password,setPassword]=useState(''),[code,setCode]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[progress,setProgress]=useState(empty);
  const active=useRef(0),running=useRef(false),sendRequest=useRef<{kind:string;id:string}|null>(null),heading=useRef<HTMLHeadingElement>(null);
  const invalidate=useCallback(()=>{active.current++;},[]);
  useEffect(()=>{const n=++active.current;heading.current?.focus();if(mode==='activate'&&sessionStorage.getItem('rt-activation-flow'))void api<Progress>('/activation/status',{flowToken:flowToken()}).then(r=>{if(n===active.current)setProgress(r);}).catch(()=>undefined);return invalidate;},[mode,invalidate]);
  const work=async(fn:(guard:<T>(path:string,body:unknown)=>Promise<T>)=>Promise<void>)=>{if(running.current)return;running.current=true;const n=++active.current;setBusy(true);setError('');const guard=async<T,>(path:string,body:unknown)=>{const r=await api<T>(path,body);if(n!==active.current)throw new HttpError(499,'This screen changed.');return r;};try{await fn(guard);}catch(e){if(n===active.current)setError(entry==='employee'&&e instanceof HttpError&&(!e.status||e.status>=500)?'Sign-in could not be confirmed. Please retry.':(e as Error).message);}finally{running.current=false;if(n===active.current)setBusy(false);}};
  const accepted=async()=>{sessionStorage.removeItem('rt-activation-flow');sessionStorage.removeItem('rt-activation-finish');setPassword('');setCode('');await onSuccess();};
  const send=(kind:'email'|'phone')=>work(async guard=>{if(sendRequest.current?.kind!==kind)sendRequest.current={kind,id:crypto.randomUUID()};const operationId=sendRequest.current.id;const r=await guard<{delivery:string;message?:string}>('/activation/'+kind,kind==='email'?{email:login,operationId}:{flowToken:flowToken(),operationId});sendRequest.current=null;setNotice(r.message??(r.delivery==='Requested'?'The provider accepted your code request. Receipt is not guaranteed.':r.delivery==='Already verified'?'This contact is already verified.':'Delivery could not be confirmed. Wait before requesting another code.'));});
  const submit=(e:React.SubmitEvent)=>{e.preventDefault();void work(async guard=>{
    if(mode==='signin'){await guard('/signin',{login,password,entry});await accepted();return;}
    if(!progress.emailVerified){setProgress(await guard<Progress>('/activation/verify-email',{email:login,code,flowToken:flowToken()}));setCode('');setNotice('Email verified. Verify the registered phone next.');return;}
    if(!progress.phoneVerified){setProgress(await guard<Progress>('/activation/verify-phone',{flowToken:flowToken(),code}));setCode('');setNotice('Contacts verified. Choose your password to activate this existing account.');return;}
    let operationId=sessionStorage.getItem('rt-activation-finish');if(!operationId){operationId=crypto.randomUUID();sessionStorage.setItem('rt-activation-finish',operationId);}
    await guard('/activate',{flowToken:flowToken(),operationId,...(!progress.hasPassword?{password}:{})});await accepted();
  });};
  const staff=entry==='employee';
  return <form onSubmit={submit} aria-busy={busy}>{!staff&&<h2 ref={heading} tabIndex={-1}>{t(mode==='signin'?'Welcome back':'Activate customer account')}</h2>}
    <HumanVerification route={mode==='signin'?'/signin':!progress.emailVerified?'/activation/email':!progress.phoneVerified?'/activation/phone':'/activate'} routes={['/signin','/activation/email','/activation/phone','/activation/verify-email','/activation/verify-phone','/activate']}/>
    {mode==='signin'?<><label>{t(staff?'Username or email':'Username, verified email or mobile')}
      {staff&&<Icon name="user"/>}<input required autoComplete="username" maxLength={254} placeholder={entry==='customer'?t('Username, you@example.com or +91…'):t('Enter your username or email')} value={login} disabled={busy} onChange={e=>setLogin(e.target.value)}/></label><PasswordField staff={staff} value={password} onChange={setPassword} disabled={busy}/></>:<>
      {!options?.verificationAvailable&&<p className="portal-notice">Existing-account activation needs both email and phone providers configured. Existing active accounts can still sign in.</p>}
      <ol className="portal-verification-steps"><li>Email: {progress.emailVerified?'Verified':'Pending'}</li><li>Phone: {progress.phoneVerified?'Verified':'Pending'}</li><li>Account: {progress.completed?'Activated':'Pending'}</li></ol>
      {!progress.emailVerified?<><label>Customer email<input required type="email" autoComplete="email" value={login} disabled={busy} onChange={e=>{setLogin(e.target.value);sendRequest.current=null;}}/></label><button type="button" className="button secondary" disabled={busy||!options?.verificationAvailable||!login.trim()} onClick={()=>void send('email')}>Send / resend email code</button></>:!progress.phoneVerified?<><p>Registered mobile: {progress.mobileHint}</p><button type="button" className="button secondary" disabled={busy||!options?.verificationAvailable} onClick={()=>void send('phone')}>Send / resend phone code</button></>:null}
      {!progress.phoneVerified?<><label>{progress.emailVerified?'Phone verification code':'One-time email activation code'}<input required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{4,10}" maxLength={10} value={code} disabled={busy} onChange={e=>setCode(e.target.value)}/></label>{options&&<small>Codes expire after {options.activationPolicy.codeSeconds/60} minutes. Wait {options.activationPolicy.resendSeconds} seconds between requests. Complete activation within {options.activationPolicy.sessionSeconds/60} minutes of verifying email.</small>}</>:!progress.hasPassword?<PasswordField create value={password} onChange={setPassword} disabled={busy}/>:<p>Your previously chosen password is saved securely. Continue to activate.</p>}
    </>}
    {notice&&<p role="status" className="portal-notice">{t(notice)}</p>}{error&&<p role="alert" className="portal-error">{t(error)}{error.startsWith('Use Customer Login')&&<a href={location.pathname+location.search.replace('entry=employee','entry=customer')}> {t('Open Customer Login')}</a>}{error.startsWith('Use Employee Login')&&<a href={location.pathname+location.search.replace('entry=customer','entry=employee')}> {t('Open Employee Login')}</a>}</p>}
    <button className="button primary" disabled={busy||(mode==='activate'&&!options?.verificationAvailable)}>{t(busy?'Please wait…':mode==='signin'?'Sign in':!progress.emailVerified?'Verify email code':!progress.phoneVerified?'Verify phone code':'Activate & sign in')}{staff&&<Icon name="arrowRight"/>}</button>
  </form>;
}
