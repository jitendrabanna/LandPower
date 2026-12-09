import { SourceBankLinks } from './BankLoans.tsx';
import { useEffect, useState } from 'react';
import type { DemoState, Plot } from '../domain/types.ts';
import type { BookingSalesContext, CustomerEnquiry } from '../domain/salesTypes.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { readCustomerEnquiries } from '../services/mockSalesService.ts';
import { bookable, eventLabel, isOpen, publicProgress, quotationNotice } from '../domain/sales.ts';
import { visitTime } from '../domain/salesTime.ts';
import { money } from '../utils/format.ts';
import { Badge } from './shared.tsx';
import { AccountTabs, Denied, SalesFeedback, useDirtyGuard, useSalesAction } from './SalesCommon.tsx';
import type { NavigationGuard } from './SalesCommon.tsx';

export function MyEnquiries({state,store,selectedId,onSelect,onContinue,onPurchase,onGuard,initialMessage=''}:{state:DemoState;store:DemoStore;selectedId:string;onSelect:(id:string)=>void;onContinue:(plot:Plot,context:BookingSalesContext)=>void;onPurchase:(id:string)=>void;onGuard:NavigationGuard;initialMessage?:string}){
  const [items,setItems]=useState<CustomerEnquiry[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    setLoading(true);
    void readCustomerEnquiries(store,{signal:controller.signal}).then(r=>{if(controller.signal.aborted)return;setLoading(false);if(r.ok){setItems(r.value);setError('');}else{setItems([]);setError(r.message);}});
    return()=>controller.abort();
  },[store,state.revision,state.profileId]);
  if(state.workspace.context.mode!=='customer')return <Denied/>;
  const e=items.find(e=>e.id===selectedId)??items.at(-1);
  return <main id="main" tabIndex={-1} className="main enquiries-main"><AccountTabs enquiries/><div className="sales-heading"><div><span className="eyebrow">MY ACCOUNT</span><h1>My Enquiries</h1><p>Your conversations, visits and indicative quotations.</p></div>{items.length>0&&<label>Choose an enquiry<select value={e?.id??''} onChange={v=>onSelect(v.target.value)}>{items.map(e=><option key={e.id} value={e.id}>{e.reference} · {e.context.venture}{e.context.plot?' · '+e.context.plot:''}</option>)}</select></label>}</div>
    {loading&&<p role="status">Updating saved enquiries…</p>}{error&&<p className="notice error" role="alert">{error}</p>}
    {!e&&!loading&&<section className="empty-account"><h2>No enquiries yet</h2><p>Ask about a venture or plot from Explore Plots. You can also book directly.</p><a className="button primary" href="#explore?mode=local">Explore Plots</a></section>}
    {e&&<CustomerEnquiryDetail key={e.id} enquiry={e} state={state} store={store} onContinue={onContinue} onPurchase={onPurchase} onGuard={onGuard} initialMessage={initialMessage}/>}
  </main>;
}
function CustomerEnquiryDetail({enquiry:e,state,store,onContinue,onPurchase,onGuard,initialMessage}: {enquiry:CustomerEnquiry;state:DemoState;store:DemoStore;onContinue:(plot:Plot,context:BookingSalesContext)=>void;onPurchase:(id:string)=>void;onGuard:NavigationGuard;initialMessage:string}){
  const [message,setMessage]=useState(initialMessage),action=useSalesAction(store);
  const [expected,setExpected]=useState(e.revision),[retained,setRetained]=useState('');
  const discard=useDirtyGuard(!!message.trim(),onGuard);
  const open=isOpen(e),plot=state.catalog.plots.find(p=>p.id===e.plotId);
  const alreadyPurchased=state.purchases.find(p=>p.profileId===state.profileId&&p.plot.id===e.plotId);
  const shared=e.quotations.find(q=>q.status==='Shared');
  return <div className="customer-enquiry-grid"><section className="sales-card">
    <div className="sales-detail-heading"><h2>{e.reference}</h2><Badge status={e.progress} label={publicProgress[e.progress]}/></div>
    <h3>{e.context.venture}{e.context.plot?' · Plot '+e.context.plot:''}</h3><p>{e.context.location}</p><p className="fineprint">An enquiry does not reserve a plot or guarantee availability.</p>
    <div className="request-messages">{e.messages.map(m=><p key={m.id}><small>{visitTime(m.at)}</small>{m.text}</p>)}</div>
    {open&&<form onSubmit={async v=>{v.preventDefault();const r=await action.run('message',{message},{enquiryId:e.id,expectedRevision:expected});if(r){setMessage('');setExpected(store.getSnapshot().data.sales.enquiries.find(x=>x.id===e.id)!.revision);}}}><label>Add a request message<textarea maxLength={1000} required value={message} onChange={v=>{if(!message)setExpected(e.revision);setMessage(v.target.value);}}/></label><SalesFeedback {...action}/>{action.error&&<button type="button" className="button secondary" onClick={()=>{setRetained(message);setExpected(e.revision);action.setError('');}}>Reload latest</button>}{retained&&<details><summary>Retained unsaved message</summary><p>{retained}</p></details>}<button className="button secondary" disabled={action.busy||!message.trim()}>Add message</button></form>}
    {e.linkedPurchaseId?<button className="button primary" onClick={()=>onPurchase(e.linkedPurchaseId!)}>View linked My Purchase</button>:open&&!shared&&plot&&bookable(plot,state)?<button className="button primary" onClick={()=>onContinue(plot,{enquiryId:e.id})}>Continue to booking</button>:null}
    {!e.linkedPurchaseId&&alreadyPurchased&&<button className="button secondary" onClick={()=>onPurchase(alreadyPurchased.id)}>View existing My Purchase</button>}
    <h3>Demo site visits</h3>{!e.visits.length&&<p>No visit arranged yet. A visit is optional.</p>}{e.visits.map(v=><article key={v.id} className="visit-card"><Badge status={v.status}/><strong>{visitTime(v.scheduledAt)}</strong><p>{v.location}</p>{v.instructions&&<p>{v.instructions}</p>}</article>)}
  </section><section className="sales-card"><h2>Bank & Loans</h2><p>Review your own exact demo packages and bank progress.</p><SourceBankLinks state={state} store={store} origin={{kind:'enquiry',id:e.id}}/><h2>Indicative quotations</h2><p>Saved quotes do not reserve a plot or lock a price.</p>
    {!e.quotations.length&&<p>No shared quotation yet. You can book directly from Explore Plots.</p>}
    {[...e.quotations].reverse().map(q=>{
      const p=state.catalog.plots.find(p=>p.id===q.plotId);
      return <article key={q.id} className="quotation-card"><div><strong>{q.reference} · Revision {q.documentRevision}</strong><Badge status={q.status}/></div><p className="quotation-amount">{money(q.snapshot.price.total)}</p><p>{quotationNotice(state,q)}</p><a className="button secondary" href={'#quotation/'+e.id+'/'+q.id}>View/Print Demo Quotation</a>{q.status==='Shared'&&open&&p&&bookable(p,state)&&<button className="button primary" onClick={()=>onContinue(p,{enquiryId:e.id,quotationId:q.id})}>Continue to booking</button>}</article>;
    })}
    {e.progress==='Closed'&&<p className="notice warning">This enquiry is closed. Shared quotations remain available for reference. Direct booking remains available in Explore Plots.</p>}
    <h3>Enquiry activity</h3><ol className="sales-timeline">{e.events.map(v=><li key={v.id}><small>{visitTime(v.at)}</small>{eventLabel[v.kind]}</li>)}</ol>
  </section>{discard.prompt}</div>;
}
