import { CustomerLookup } from './CustomerLookup.tsx';
import { useId, useState } from 'react';
import type { Customer, DemoState, ProfileId, VentureId } from '../domain/types.ts';
import { plotNumber } from '../domain/catalog.ts';
import { statusFor } from '../domain/inventory.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { SalesFeedback, SalesModal, useDirtyGuard, useSalesAction } from './SalesCommon.tsx';

export function EnquiryCapture({state,store,ventureId,plotId,sourceCampaignId,onClose,onCreated}:{state:DemoState;store:DemoStore;ventureId:VentureId;plotId?:string;sourceCampaignId?:string;onClose:()=>void;onCreated:(id:string,message?:string)=>void}){
  const staff=state.workspace.context.mode==='sales',formId=useId();
  const [customerId,setCustomerId]=useState<ProfileId|''>(staff?'':state.profileId);
  const [venture,setVenture]=useState(ventureId),[plot,setPlot]=useState(plotId??'');
  const profile=state.profiles.find(p=>p.id===customerId);
  const [contact,setContact]=useState<Customer>(()=>profile?{name:profile.name,email:profile.email,mobile:profile.mobile}:{name:'',email:'',mobile:''});
  const [message,setMessage]=useState(''),[dirty,setDirty]=useState(false),[existing,setExisting]=useState('');
  const action=useSalesAction(store),discard=useDirtyGuard(dirty);
  const selected=state.catalog.plots.find(p=>p.id===plot),v=state.catalog.ventures.find(v=>v.id===venture)!;
  const close=()=>{if(discard.guard(onClose))onClose();};
  return <SalesModal title="New enquiry" kind="capture" context={store.remote?'SALES · AUTHORISED CUSTOMER ENQUIRY':'DEMO / SIMULATED'} onClose={close} footer={<><button type="button" className="button secondary" disabled={action.busy} onClick={close}>Cancel</button><button type="submit" form={formId} className="button primary" disabled={action.busy||!customerId}>{action.busy?'Submitting…':'Submit enquiry'}</button></>}><form id={formId} onSubmit={async event=>{
    event.preventDefault();
    const result=await action.run('create',{customerId,ventureId:venture,plotId:plot||null,contact,message,...(sourceCampaignId?{campaignId:sourceCampaignId}:{})});
    if(result?.duplicate)setExisting(result.enquiryId);
    else if(result){setDirty(false);onCreated(result.enquiryId);}
  }}>
    <p>Ask about a venture or plot. An enquiry does not reserve inventory or promise availability.</p>
    <fieldset disabled={action.busy} className="sales-fields"><div className="enquiry-form-grid"><section className="enquiry-form-group"><h3>Customer details</h3>
      {store.remote&&staff?<CustomerLookup selectedName={customerId?contact.name:''} onSelect={c=>{const choose=()=>{setCustomerId(('customer-'+c.id) as ProfileId);setContact({name:c.name,email:c.email,mobile:c.mobile});setMessage('');setExisting('');setDirty(true);};if(discard.guard(choose))choose();}}/>:<label>Prepared demo customer<select required value={customerId} disabled={!staff} onChange={e=>{
        const id=e.target.value as ProfileId|'';const choose=()=>{setCustomerId(id);const p=state.profiles.find(p=>p.id===id);
        setContact(p?{name:p.name,email:p.email,mobile:p.mobile}:{name:'',email:'',mobile:''});setMessage('');setExisting('');setDirty(false);};if(discard.guard(choose))choose();
      }}><option value="">Select a customer</option>{state.profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      {(['name','email','mobile'] as const).map(k=><label key={k}>{k==='name'?'Full name · required':k==='email'?'Email · required':'Mobile · required'}<input required autoComplete={k==='mobile'?'tel':k} type={k==='email'?'email':k==='mobile'?'tel':'text'} value={contact[k]} maxLength={k==='name'?80:k==='email'?120:25} onChange={e=>{setContact(c=>({...c,[k]:e.target.value}));setDirty(true);}}/></label>)}
      <small>Contact corrections are saved only on this enquiry. The customer’s master profile stays unchanged.</small></section><section className="enquiry-form-group"><h3>Venture details</h3>      {staff?<><label>Venture · required<select value={venture} onChange={e=>{const id=e.target.value as VentureId;const choose=()=>{setVenture(id);setPlot('');setDirty(true);setExisting('');};if(discard.guard(choose))choose();}}>{state.catalog.ventures.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label><label>Plot (optional)<select value={plot} onChange={e=>{setPlot(e.target.value);setDirty(true);setExisting('');}}><option value="">Venture enquiry</option>{state.catalog.plots.filter(p=>p.ventureId===venture).map(p=><option key={p.id} value={p.id}>{plotNumber(p)} · {statusFor(p,state)}</option>)}</select></label></>:<div className="sales-context"><strong>{v.name}{selected?' · Plot '+plotNumber(selected):''}</strong><p>{v.location}</p></div>}
      {selected&&<p className="notice warning">Current availability: {statusFor(selected,state)}. Enquiring does not reserve this plot.</p>}
</section></div>
      <label className="enquiry-request">Your request · required<textarea required maxLength={1000} value={message} onChange={e=>{setMessage(e.target.value);setDirty(true);}}/></label>
    </fieldset>
    <SalesFeedback {...action}/>
    {existing?<div className="notice warning"><p>Open enquiry <strong>{existing}</strong> already exists. The text above has not been added. Open it to review and explicitly Add message.</p><button type="button" className="button primary" onClick={()=>{setDirty(false);onCreated(existing,message);}}>Open existing enquiry</button></div>:null}
  </form>{discard.prompt}</SalesModal>;
}
