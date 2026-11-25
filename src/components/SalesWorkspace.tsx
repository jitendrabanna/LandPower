import { SourceBankLinks } from './BankLoans.tsx';
import { useEffect, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { DemoState, VentureId } from '../domain/types.ts';
import type { Enquiry, SalesAction } from '../domain/salesTypes.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { bookable, commercialDifferences, eligibleBookings, eventLabel, isOpen, quotationNotice, quotationSnapshot } from '../domain/sales.ts';
import { businessDate, istInput, istTimestamp, visitTime } from '../domain/salesTime.ts';
import { plotNumber } from '../domain/catalog.ts';
import { offerForPlot } from '../domain/offers.ts';
import { money } from '../utils/format.ts';
import { readSalesData } from '../services/mockSalesService.ts';
import { PlanChoice, PlanSummary, planLabel } from './PaymentSchedule.tsx';
import { Badge, PriceBreakdown } from './shared.tsx';
import { EnquiryCapture } from './EnquiryCapture.tsx';
import { Denied, SalesFeedback, SalesModal, useDirtyGuard, useSalesAction } from './SalesCommon.tsx';
import type { NavigationGuard } from './SalesCommon.tsx';

export interface SalesPreferences {selectedId:string;search:string;progress:string;ventureId:VentureId}
export function SalesWorkspace(props:{state:DemoState;store:DemoStore;preferences:SalesPreferences;onPreferences:Dispatch<SetStateAction<SalesPreferences>>;onCustomer:()=>void;onControls:()=>void;onGuard:NavigationGuard}){
  if(props.state.workspace.context.mode!=='sales')return <Denied/>;
  return <SalesWorkspaceContent {...props}/>;
}
function SalesWorkspaceContent({state,store,preferences:p,onPreferences:setP,onCustomer,onControls,onGuard}:Parameters<typeof SalesWorkspace>[0]){
  const [rows,setRows]=useState<Enquiry[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[capture,setCapture]=useState(false),[draftMessage,setDraftMessage]=useState('');
  useEffect(()=>{
    const c=new AbortController();setLoading(true);
    void readSalesData(store,{signal:c.signal}).then(r=>{if(c.signal.aborted)return;setLoading(false);if(r.ok){setRows(r.value);setError('');}else setError(r.message);});
    return()=>c.abort();
  },[state.revision,store]);
  const matching=rows.filter(e=>(!p.progress||e.progress===p.progress)&&[e.reference,e.contact.name,e.context.plot??'',e.context.venture].some(x=>x.toLowerCase().includes(p.search.toLowerCase())));
  const selected=state.sales.enquiries.find(e=>e.id===p.selectedId);
  const open=(id:string,message='')=>{const e=state.sales.enquiries.find(e=>e.id===id);setP(p=>({...p,selectedId:id,ventureId:e?.ventureId??p.ventureId}));setDraftMessage(message);setCapture(false);};
  return <main id="main" tabIndex={-1} className="main sales-main">
    <div className="sales-heading"><div><span className="eyebrow">WORKSPACE · SALES TEAM (DEMO)</span><h1>Enquiries</h1><p>A clear next step for every customer.</p></div><div className="sales-actions"><button className="button secondary" onClick={onCustomer}>View customer site</button><button className="button primary" onClick={()=>setCapture(true)}>New enquiry</button></div></div>
    <div className="sales-toolbar"><label>Search<input type="search" placeholder="Reference, customer or plot" value={p.search} onChange={e=>setP(p=>({...p,search:e.target.value}))}/></label><label>Progress<select value={p.progress} onChange={e=>setP(p=>({...p,progress:e.target.value}))}><option value="">All enquiries</option>{['New','In progress','Closed','Converted'].map(v=><option key={v}>{v}</option>)}</select></label><span role="status">{loading?'Updating…':matching.length+' enquiries'}</span></div>
    {error&&<div className="notice error" role="alert">{error}</div>}
    <div className="sales-list">{matching.map(e=>{
      const planned=state.sales.visits.find(v=>v.enquiryId===e.id&&v.status==='Planned'),shared=state.sales.quotations.find(q=>q.enquiryId===e.id&&q.status==='Shared');
      return <button key={e.id} className="sales-row" onClick={()=>open(e.id)}><span><strong>{e.reference}</strong><small>{e.contact.name}</small></span><span>{e.context.venture}<small>{e.context.plot?'Plot '+e.context.plot:'Venture enquiry'}</small></span><span><Badge status={e.progress}/><small>{e.followUpDate?(e.followUpDate<businessDate()?'Overdue · ':'Follow-up · ')+e.followUpDate:'No active follow-up'}</small></span><span><small>{planned?'Visit planned · '+visitTime(planned.scheduledAt):'No planned visit'}</small><small>{shared?'Quotation shared · '+shared.reference:'No shared quotation'}</small></span></button>;
    })}</div>
    {!matching.length&&!loading&&<section className="empty-account"><h2>{rows.length?'No matching enquiries':'Start a customer conversation'}</h2><p>{rows.length?'Try another search or progress filter.':'Customer and sales enquiries will appear here.'}</p><button className="button primary" onClick={()=>setCapture(true)}>New enquiry</button></section>}
    {capture&&<EnquiryCapture state={state} store={store} ventureId={p.ventureId} onClose={()=>setCapture(false)} onCreated={open}/>}
    {selected&&<SalesDetail key={selected.id} initial={selected} state={state} store={store} onClose={()=>setP(p=>({...p,selectedId:''}))} onGuard={onGuard} onControls={onControls} initialMessage={draftMessage}/>}
  </main>;
}
function initialDraft(e:Enquiry){return {note:'',nextAction:e.nextAction,followUpDate:e.followUpDate,message:'',reason:'',scheduled:'',location:e.context.location,instructions:'',plotId:e.plotId??'',purchaseId:'',planVersionId:''};}
function SalesDetail({initial,state,store,onClose,onGuard,onControls,initialMessage}:{initial:Enquiry;state:DemoState;store:DemoStore;onClose:()=>void;onGuard:NavigationGuard;onControls:()=>void;initialMessage:string}){
  const [loaded,setLoaded]=useState(()=>structuredClone(initial)),[draft,setDraft]=useState(()=>({...initialDraft(initial),message:initialMessage}));
  const [dirty,setDirty]=useState<string[]>(initialMessage?['message']:[]),[retained,setRetained]=useState<string[]>([]),[closeConfirm,setCloseConfirm]=useState(false);
  const action=useSalesAction(store),discard=useDirtyGuard(dirty.length>0,onGuard);
  const e=loaded,open=isOpen(e),visits=state.sales.visits.filter(v=>v.enquiryId===e.id),planned=visits.find(v=>v.status==='Planned');
  const quotes=state.sales.quotations.filter(q=>q.enquiryId===e.id),editable=quotes.find(q=>q.status==='Draft');
  const available=state.catalog.plots.filter(p=>p.ventureId===e.ventureId&&bookable(p,state));
  const preview=state.catalog.plots.find(p=>p.id===(editable?.plotId||e.plotId||draft.plotId||available[0]?.id));
  const previewTerms=preview?quotationSnapshot(state,e,preview,draft.planVersionId||(editable?.snapshot.paymentPlan?.kind==='selected'?editable.snapshot.paymentPlan.plan.versionId:undefined)):null;
  const change=(key:keyof typeof draft,value:string)=>{setDraft(d=>({...d,[key]:value}));setDirty(d=>d.includes(key)?d:[...d,key]);};
  const latest=()=>store.getSnapshot().data.sales.enquiries.find(x=>x.id===e.id)!;
  const reload=()=>{
    setRetained(dirty.map(k=>k+': '+draft[k as keyof typeof draft]));
    const record=latest();setLoaded(structuredClone(record));setDraft(initialDraft(record));setDirty([]);action.setError('');action.setSuccess('Latest saved record loaded. Previous unsaved text is retained below for comparison.');
  };
  const run=async(kind:SalesAction,fields:Record<string,unknown>,clear:string[]=[],child?:{id:string;revision:number})=>{
    const result=await action.run(kind,fields,{enquiryId:e.id,expectedRevision:e.revision,...(child?{childId:child.id,expectedChildRevision:child.revision}:{})});
    if(result){const l=latest();setLoaded(structuredClone(l));setDirty(d=>d.filter(k=>!clear.includes(k)));setDraft(d=>({...d,...Object.fromEntries(clear.map(k=>[k,k==='nextAction'?l.nextAction:k==='followUpDate'?l.followUpDate:k==='location'?l.context.location:'']))}));}
  };
  const timing=draft.scheduled||(planned?istInput(planned.scheduledAt):'');
  return <SalesModal title={e.reference+' · '+e.contact.name} onClose={()=>{if(discard.guard(onClose))onClose();}}>
    <div className="sales-detail-heading"><Badge status={e.progress}/><button className="text-button" onClick={onControls}>Demo Controls</button></div>
    <SalesFeedback {...action}/>
    {(action.error||initial.revision!==loaded.revision)&&<button className="button secondary" onClick={reload} disabled={action.busy}>Reload latest</button>}
    {retained.length>0&&<details className="retained-draft"><summary>Retained unsaved text</summary>{retained.map((text,i)=><p key={i}>{text}</p>)}</details>}
    <fieldset disabled={action.busy} className="sales-sections">
    <section><h3>Overview</h3><p><strong>{e.context.venture}</strong>{e.context.plot?' · Plot '+e.context.plot:' · Venture enquiry'}</p><p>{e.contact.email} · {e.contact.mobile}</p><small>{e.source.channel} · {visitTime(e.createdAt)}<br/>Acquisition campaign: {e.source.campaign?.title??'Not recorded'}</small>
      <div className="request-messages">{e.messages.map(m=><p key={m.id}><small>{visitTime(m.at)}</small>{m.text}</p>)}</div>
      {open&&<><label>Customer-visible request message<textarea maxLength={1000} value={draft.message} onChange={v=>change('message',v.target.value)}/></label><button className="button secondary" disabled={!draft.message.trim()} onClick={()=>void run('message',{message:draft.message},['message'])}>Add message</button></>}
      {e.linkedPurchaseId&&<p className="notice success">Verified linked purchase: <strong>{e.linkedPurchaseId}</strong> · {e.linkedAt&&visitTime(e.linkedAt)}</p>}
    </section>
    <section><h3>Bank & Loans</h3><p>Prepare a referral from this enquiry. Only the customer authorises; Finance coordinates submission.</p><SourceBankLinks state={state} store={store} origin={{kind:'enquiry',id:e.id}}/></section>
    <section><h3>Sales follow-up <small>Internal only</small></h3>
      {e.notes.map(n=><p key={n.id} className="internal-note"><small>{visitTime(n.at)}</small>{n.text}</p>)}
      {open?<><label>Internal sales note<textarea maxLength={1000} value={draft.note} onChange={v=>change('note',v.target.value)}/></label><div className="sales-columns"><label>Next action · internal<input maxLength={200} value={draft.nextAction} onChange={v=>change('nextAction',v.target.value)}/></label><label>Next follow-up · IST date<input type="date" value={draft.followUpDate} onInput={v=>change('followUpDate',v.currentTarget.value)}/></label></div><button className="button primary" disabled={!dirty.some(k=>['note','nextAction','followUpDate'].includes(k))} onClick={()=>void run('follow-up',{note:draft.note,nextAction:draft.nextAction,followUpDate:draft.followUpDate},['note','nextAction','followUpDate'])}>Save follow-up</button></>:<p>No active follow-up task.</p>}
    </section>
    <section><h3>Demo site visits</h3><p className="fineprint">Times are India Standard Time (IST). No calendar invitation or notification is sent.</p>
      {visits.map(v=><article key={v.id} className="visit-card"><Badge status={v.status}/><strong>{visitTime(v.scheduledAt)}</strong><p>{v.location} · {v.instructions}</p></article>)}
      {(open||e.progress==='Converted')&&(planned||open)&&<><div className="sales-columns"><label>Visit date and time · IST<input type="datetime-local" value={timing} onInput={v=>change('scheduled',v.currentTarget.value)}/></label><label>Meeting location<input maxLength={200} value={dirty.includes('location')?draft.location:planned?.location??draft.location} onChange={v=>change('location',v.target.value)}/></label></div><label>Meeting instructions · visible to customer<textarea maxLength={500} value={dirty.includes('instructions')?draft.instructions:planned?.instructions??draft.instructions} onChange={v=>change('instructions',v.target.value)}/></label>
      <button className="button primary" onClick={()=>void run(planned?'visit-reschedule':'visit-plan',{scheduledAt:istTimestamp(timing)??'',location:dirty.includes('location')?draft.location:planned?.location??draft.location,instructions:dirty.includes('instructions')?draft.instructions:planned?.instructions??draft.instructions},['scheduled','location','instructions'],planned)}>{planned?'Reschedule visit':'Plan demo visit'}</button>
      {planned&&<><button className="button secondary" disabled={Date.parse(planned.scheduledAt)>Date.now()} onClick={()=>void run('visit-complete',{},[],planned)}>Mark visit completed</button><label>Cancellation reason · internal<input maxLength={200} value={draft.reason} onChange={v=>change('reason',v.target.value)}/></label><button className="text-button" disabled={draft.reason.trim().length<3} onClick={()=>void run('visit-cancel',{reason:draft.reason},['reason'],planned)}>Cancel planned visit</button></>}</>}
      {e.progress==='Converted'&&!planned&&<p>No new visit can be created after conversion.</p>}
    </section>
    <section><h3>Indicative quotations</h3><p>Calculated prices only. A quotation does not hold inventory or lock a price.</p>
      {quotes.map(q=><article key={q.id} className="quotation-card"><div><strong>{q.reference} · Revision {q.documentRevision}</strong><Badge status={q.status}/></div><p>Plot {plotNumber(q.snapshot.plot)} · {money(q.snapshot.price.total)}</p><p>{quotationNotice(state,q)}</p><small>{planLabel(q.snapshot.paymentPlan)}</small><a className="text-button" href={'#quotation/'+e.id+'/'+q.id}>View/Print Demo Quotation</a></article>)}
      {open&&<>{!e.plotId&&!editable&&<label>Quotation plot<select value={draft.plotId||available[0]?.id||''} onChange={v=>change('plotId',v.target.value)}>{available.map(p=><option key={p.id} value={p.id}>Plot {plotNumber(p)} · {p.area} sq yd</option>)}</select></label>}
      {previewTerms&&preview&&<><h4>Current payment-plan preview</h4><PlanChoice state={state} ventureId={e.ventureId} price={previewTerms.price} selection={previewTerms.paymentPlan!} disabled={action.busy} onChange={selection=>change('planVersionId',selection.kind==='selected'?selection.plan.versionId:'')}/><PlanSummary selection={previewTerms.paymentPlan}/><p className="fineprint">Relative days after booking. Sales cannot edit Finance plan terms. Refresh the Draft to save this choice before sharing.</p></>}
      {editable&&<><p><strong>Draft — not shared</strong> · Saved figures</p><PriceBreakdown plot={editable.snapshot.plot} offer={editable.snapshot.offer} balance label="Saved indicative price"/><PlanSummary selection={editable.snapshot.paymentPlan}/>
      {preview&&<details open={!!action.error}><summary>Current price preview and changes</summary><ul>{commercialDifferences(editable.snapshot,previewTerms!).map(change=><li key={change}>{change}</li>)}</ul><PriceBreakdown plot={preview} offer={offerForPlot(preview,state.catalog,state.purchases)} balance label="Current indicative price"/></details>}
      <div className="sales-actions"><button className="button secondary" onClick={()=>void run('quote-refresh',{planVersionId:previewTerms?.paymentPlan?.kind==='selected'?previewTerms.paymentPlan.plan.versionId:null},['planVersionId'],editable)}>Refresh from current data</button><button className="button primary" disabled={dirty.includes('planVersionId')} onClick={()=>void run('quote-share',{},[],editable)}>Share in My Account</button></div></>}
      {!editable&&<button className="button primary" disabled={!preview||!bookable(preview,state)} onClick={()=>void run('quote-generate',{plotId:e.plotId||draft.plotId||available[0]?.id,...(draft.planVersionId?{planVersionId:draft.planVersionId}:{})},['plotId','planVersionId'])}>{quotes.length?'Create replacement Draft':'Generate indicative quotation'}</button>}</>}
    </section>
    {open&&<section><h3>Link confirmed booking</h3><p>Choose an existing successful demo booking. Linking does not take a payment or change its accepted price.</p><label>Eligible booking<select value={draft.purchaseId} onChange={v=>change('purchaseId',v.target.value)}><option value="">Select a confirmed booking</option>{eligibleBookings(state,e).map(p=><option key={p.id} value={p.id}>{p.id} · Plot {plotNumber(p.plot)} · {money(p.price.total)}</option>)}</select></label><button className="button secondary" disabled={!draft.purchaseId} onClick={()=>void run('link',{purchaseId:draft.purchaseId},['purchaseId','nextAction','followUpDate'])}>Link confirmed booking</button></section>}
    {e.progress!=='Converted'&&<section><h3>Enquiry progress</h3>{open?<><label>Closure reason · internal<input maxLength={200} value={draft.reason} onChange={v=>change('reason',v.target.value)}/></label><button className="button secondary" disabled={draft.reason.trim().length<3} onClick={()=>setCloseConfirm(true)}>Close enquiry</button></>:<button className="button secondary" onClick={()=>void run('reopen',{})}>Reopen enquiry</button>}</section>}
    <details><summary>History and internal task changes</summary><ol className="sales-timeline">{e.events.map(v=><li key={v.id}><small>{visitTime(v.at)}</small>{eventLabel[v.kind]}</li>)}</ol>{e.privateHistory.map(h=><p key={h.id}><strong>{h.action}</strong> · {visitTime(h.at)}<br/>{h.reason}<br/>Previous task: {h.previousAction||'None'} · {h.previousDate||'No date'}</p>)}{visits.flatMap(v=>v.history.filter(h=>h.reason).map((h,i)=><p key={v.id+i}>Visit {h.action} · {h.reason}</p>))}</details>
    <details><summary>Recent demo changes</summary>{state.workspace.history.filter(h=>h.entity==='enquiry'&&h.entityId===e.id).map(h=><p key={h.id}>{visitTime(h.at)} · {h.staff.name} · {h.action}</p>)}</details>
    </fieldset>
    {discard.prompt}
    {closeConfirm&&<SalesModal title="Close this enquiry?" onClose={()=>setCloseConfirm(false)}><p>{planned?'The Planned visit will also be cancelled and the active follow-up cleared.':'The active follow-up will be cleared.'} Bookings and payments are unchanged.</p><button className="button secondary" onClick={()=>setCloseConfirm(false)}>Keep open</button><button className="button primary" onClick={()=>{setCloseConfirm(false);void run('close',{reason:draft.reason},['reason','nextAction','followUpDate']);}}>Confirm close enquiry</button></SalesModal>}
  </SalesModal>;
}
