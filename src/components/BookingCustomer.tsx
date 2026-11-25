import { useEffect, useRef, useState } from 'react';
import type { Customer, CustomerErrors, DemoState, ProfileId } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { customerIdentity, newCustomerId, identityInput } from '../domain/customerDirectory.ts';
import type { CustomerSaveRequest } from '../domain/customerDirectory.ts';
import { createRequestId } from '../domain/attempts.ts';
import { validateCustomer } from '../domain/validation.ts';
import { saveBookingCustomer } from '../services/mockCustomerService.ts';
import { ProfileSelect } from './shared.tsx';
import './booking-customer.css';

export function BookingCustomer({state,store,customer,onChange,onProfile,onReady,onDirty,errors,inputs,disabled,locked}:{
  state:DemoState;store:DemoStore;customer:Customer;onChange:(customer:Customer)=>void;onProfile:(id:ProfileId)=>void;
  onReady:(ready:boolean)=>void;onDirty:(dirty:boolean)=>void;errors:CustomerErrors;
  inputs:{current:Partial<Record<keyof Customer,HTMLInputElement|null>>};disabled:boolean;locked:boolean;
}){
  const [isNew,setIsNew]=useState(false),[editing,setEditing]=useState(false),[aadhaar,setAadhaar]=useState(''),[pan,setPan]=useState('');
  const [busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false),[message,setMessage]=useState(''),[problem,setProblem]=useState('');
  const target=useRef(newCustomerId()),pending=useRef<CustomerSaveRequest|null>(null),abort=useRef<AbortController|null>(null);
  const profile=state.profiles.find(p=>p.id===state.profileId)!;
  let saved:ReturnType<typeof customerIdentity>;try{saved=customerIdentity(state,profile.id);}catch{saved=undefined;}
  const identityEditable=isNew||editing||!saved,blocked=busy||disabled||uncertain;
  const dirty=isNew||editing||!!aadhaar||!!pan||customer.name!==profile.name||customer.email!==profile.email||customer.mobile!==profile.mobile;
  useEffect(()=>()=>abort.current?.abort(),[]);
  useEffect(()=>onReady(!isNew&&!identityEditable&&!busy&&!uncertain),[isNew,identityEditable,busy,uncertain,onReady]);
  useEffect(()=>onDirty(dirty),[dirty,onDirty]);
  const choose=(newMode:boolean)=>{
    if(dirty&&!window.confirm('Discard unsaved customer details?'))return;
    setIsNew(newMode);setEditing(false);setAadhaar('');setPan('');setMessage('');setProblem('');pending.current=null;target.current=newCustomerId();
    onChange(newMode?{name:'',email:'',mobile:''}:{name:profile.name,email:profile.email,mobile:profile.mobile});
  };
  const save=async()=>{
    if(busy||disabled)return;
    setProblem('');setMessage('');
    if(!pending.current){
      const validation=validateCustomer(customer),first=(Object.keys(validation) as (keyof Customer)[])[0];
      if(first){setProblem(validation[first]!);inputs.current[first]?.focus();return;}
      try{if(identityEditable)identityInput(aadhaar,pan);}catch(e){setProblem((e as Error).message);document.getElementById(!/^\d{12}$/.test(aadhaar.replace(/[ -]/g,''))?'booking-aadhaar':'booking-pan')?.focus();return;}
      pending.current={requestId:createRequestId(),generation:state.generation,contextEpoch:state.workspace.context.epoch,actorId:state.profileId,targetId:isNew?target.current:state.profileId,expectedRevision:isNew?null:profile.revision??0,customer:{...customer},identity:identityEditable?{aadhaar,pan}:'keep'};
    }
    const r=pending.current,controller=new AbortController();abort.current=controller;setBusy(true);
    try{
      const result=await saveBookingCustomer(store,r,{signal:controller.signal}),now=store.getSnapshot().data;
      if(controller.signal.aborted||now.generation!==r.generation||now.profileId!==r.actorId||now.workspace.context.epoch!==r.contextEpoch)return;
      if(!result.ok){setProblem(result.message);setUncertain(result.code==='uncertain');if(result.code!=='uncertain')pending.current=null;return;}
      pending.current=null;setUncertain(false);setAadhaar('');setPan('');setEditing(false);setMessage('Customer saved. Review the plot and confirm the booking below.');
      if(isNew){setIsNew(false);onProfile(result.profileId);}
    }catch(e){if(!controller.signal.aborted){setUncertain(true);setProblem(e instanceof Error?e.message:'Save result not confirmed. Recover the same save.');}}
    finally{if(!controller.signal.aborted){setBusy(false);abort.current=null;}}
  };
  return <section className="booking-customer" aria-label="Booking customer">
    <fieldset className="customer-mode" disabled={blocked||locked}><legend>Customer</legend>
      <label><input type="radio" name="customer-mode" checked={!isNew} onChange={()=>choose(false)}/>Existing customer</label>
      <label><input type="radio" name="customer-mode" checked={isNew} onChange={()=>choose(true)}/>New customer</label>
    </fieldset>
    {!isNew&&<label className="customer-select"><strong>Select customer</strong><ProfileSelect profiles={state.profiles} value={state.profileId} onChange={id=>{if(!dirty||window.confirm('Discard unsaved customer details?'))onProfile(id);}} label="Booking customer" disabled={blocked||locked}/><small>{locked?'Customer is fixed to this enquiry.':'Saved details load automatically. New customers remain available here after saving.'}</small></label>}
    <div className="customer-fields">{([['name','Full name','text',80],['email','Email','email',120],['mobile','Mobile','tel',25]] as const).map(([key,label,type,max])=><div className="field" key={key}>
      <label htmlFor={`booking-${key}`}>{label}</label><div><input ref={element=>{inputs.current[key]=element;}} id={`booking-${key}`} name={key} type={type} required maxLength={max} autoComplete="off" value={customer[key]} disabled={blocked} aria-invalid={!!errors[key]} aria-describedby={`booking-${key}-hint`} onChange={e=>onChange({...customer,[key]:e.target.value})}/><small id={`booking-${key}-hint`} className={errors[key]?'field-error':'prefilled-hint'}>{errors[key]||(isNew?'Required':'Saved details · editable')}</small></div>
    </div>)}</div>
    <div className="customer-fields">
      <div className="field"><label htmlFor="booking-aadhaar">Aadhaar No. <span className="identity-required">Required</span></label><div><input id="booking-aadhaar" type={identityEditable?'text':'password'} inputMode="numeric" autoComplete="off" required={identityEditable} maxLength={14} readOnly={!identityEditable} disabled={blocked} value={identityEditable?aadhaar:`XXXXXXXX${saved?.aadhaarLast4??''}`} onChange={e=>setAadhaar(e.target.value)} aria-describedby="aadhaar-hint"/><small id="aadhaar-hint">{identityEditable?'12 digits. Use fictional demo values only.':`Saved Aadhaar ending ${saved?.aadhaarLast4}. Full number is not retained.`}</small></div></div>
      <div className="field"><label htmlFor="booking-pan">PAN No. <span className="identity-optional">Optional</span></label><div><input id="booking-pan" autoComplete="off" maxLength={10} readOnly={!identityEditable} disabled={blocked} value={identityEditable?pan:saved?.panLast4?`••••••${saved.panLast4}`:''} placeholder={identityEditable?'ABCDE1234F':'Not provided'} onChange={e=>setPan(e.target.value.toUpperCase())} aria-describedby="pan-hint"/><small id="pan-hint">{identityEditable?'Leave empty if not provided.':'Only a masked reference is retained.'}</small></div></div>
    </div>
    {!identityEditable&&<button type="button" className="text-button" disabled={blocked} onClick={()=>{setEditing(true);setAadhaar('');setPan('');setMessage('');}}>Update identity details</button>}
    {(identityEditable||uncertain)&&<div className="customer-save"><p>{isNew?'Save this customer first, then review and confirm the booking. No payment is made by saving a customer.':'Save Aadhaar and optional PAN before continuing. An empty PAN replaces any previous PAN reference.'}</p><button type="button" className="button secondary" disabled={busy||disabled} onClick={()=>void save()}>{busy?'Saving customer…':uncertain?'Recover customer save':isNew?'Save new customer & continue':'Save customer details'}</button></div>}
    {problem&&<p className="notice error" role="alert">{problem}</p>}{message&&<p className="notice" role="status">{message}</p>}
    <p className="identity-demo-note">Local demo · Format checks only; no Aadhaar or PAN verification. Do not enter real identity numbers.</p>
  </section>;
}
