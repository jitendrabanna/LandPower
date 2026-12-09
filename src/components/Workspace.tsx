import { Pagination, WorkspaceHeader } from './Operational.tsx';
import { areaText } from '../domain/measurements.ts';
import { staffIdentity } from '../domain/staffAccess.ts';
import { PlotSourceDetails } from './PlotSourceDetails.tsx';
import { offerForPlot, currentPrice, pricedPlot } from '../domain/offers.ts';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Dispatch, FormEvent, SetStateAction } from 'react';
import type { DemoState, Plot, PlotPatch, StaffSaveRequest, Venture, VentureId, VenturePatch, WorkspaceResult } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { plotNumber, plotsFor } from '../domain/catalog.ts';
import { countsFor, STATUSES, statusFor } from '../domain/inventory.ts';
import { dimensionArea, entityRevision, moneyField, moneyInput, protectedPlot } from '../domain/workspace.ts';
import { createRequestId } from '../domain/attempts.ts';
import { priceFor } from '../domain/pricing.ts';
import { readWorkspaceData, readWorkspaceEntity, saveWorkspaceEntity } from '../services/mockWorkspaceService.ts';
import { money } from '../utils/format.ts';
import { Badge, Exclusions, Modal, PriceBreakdown } from './shared.tsx';
import { Icon } from './Icon.tsx';
import { bankAvailabilityFor, BANK_AVAILABILITY, hasMortgage } from '../domain/mortgage.ts';

export interface WorkspacePreferences {ventureId: VentureId; plotId: string; search: string; status: string; page?:number; sort?:string}
type Guard = (guard: (proceed?:()=>void)=>boolean) => void;
interface Props {state: DemoState; store: DemoStore; preferences:WorkspacePreferences; onPreferences:Dispatch<SetStateAction<WorkspacePreferences>>; onCustomer:()=>void; onGuard:Guard}
export function Workspace({state,store,preferences,onPreferences,onCustomer,onGuard}:Props) {
  const [editor,setEditor]=useState<{entity:'venture'|'plot';id:string}|null>(null);
  const [loading,setLoading]=useState(true),[message,setMessage]=useState('');
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    setLoading(true);
    void readWorkspaceData(store,{signal:controller.signal}).then(result=>{if(!controller.signal.aborted){setLoading(false);setMessage(result.ok?'':result.message);}});
    return ()=>controller.abort();
  },[store,preferences.ventureId,state.workspace.context.epoch,retry]);
  const venture=state.catalog.ventures.find(v=>v.id===preferences.ventureId)??state.catalog.ventures[0];
  const plots=plotsFor(venture.id,state.catalog);
  const shown=plots.filter(p=>(!preferences.status||statusFor(p,state)===preferences.status)&&plotNumber(p).toLowerCase().includes(preferences.search.trim().toLowerCase()));
  shown.sort((a,b)=>{const order=(preferences.sort==='area'?a.area-b.area:plotNumber(a).localeCompare(plotNumber(b),undefined,{numeric:true}))||a.id.localeCompare(b.id);return preferences.sort==='reverse'?-order:order;});
  const page=Math.min(preferences.page??1,Math.max(1,Math.ceil(shown.length/20)));
  const counts=countsFor(venture.id,state);
  if(state.workspace.context.mode!=='staff') return <main id="main" tabIndex={-1} className="main"><h1>Staff access required</h1><p>Choose Inventory Team (Demo) in Demo Controls to open Workspace.</p></main>;
  return <main id="main" tabIndex={-1} className="main workspace-main">
    <WorkspaceHeader eyebrow="Inventory workspace" title="Inventory" description="Keep venture details, pricing and plot availability up to date." actions={<>{!store.remote&&<button className="button secondary" onClick={onCustomer}>View customer site</button>}</>}/>
    <div className="workspace-identity" hidden={Boolean(store.remote)}><Icon name="user"/><span><strong>{staffIdentity(state).name}</strong><span>Inventory editor · Simulated staff access</span></span><span className="workspace-live">Saved changes appear in the customer site automatically.</span></div>
    <section className="workspace-venture"><div className="workspace-venture-select"><label htmlFor="workspace-venture">Venture</label><select id="workspace-venture" value={venture.id} onChange={e=>onPreferences(p=>({...p,ventureId:e.target.value as VentureId,plotId:'',search:'',status:'',page:1}))}>{state.catalog.ventures.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></div><div className="workspace-venture-copy"><h2>{venture.name}</h2><p>{venture.location} · {venture.region}</p><p>{venture.description||'No description added yet.'}</p></div><button className="button secondary" onClick={()=>setEditor({entity:'venture',id:venture.id})}>Edit venture</button></section>
    <div className="workspace-counts"><span><strong>{plots.length}</strong> Total plots</span>{STATUSES.map(s=><span key={s}><strong>{counts[s]}</strong><Badge status={s}/></span>)}</div>
    <section className="workspace-inventory" aria-label="Venture inventory"><div className="workspace-list-toolbar"><div><h2>Plot inventory</h2><p>Choose a plot to edit its details. Booked, registered and sold plots are read-only.</p></div><div className="workspace-filters"><label>Search plot number<input value={preferences.search} placeholder="e.g. 12" onChange={e=>onPreferences(p=>({...p,search:e.target.value,page:1}))}/></label><label>Status<select value={preferences.status} onChange={e=>onPreferences(p=>({...p,status:e.target.value,page:1}))}><option value="">All statuses</option>{STATUSES.map(s=><option key={s}>{s}</option>)}</select></label><label>Sort plots<select value={preferences.sort??'number'} onChange={e=>onPreferences(p=>({...p,sort:e.target.value,page:1}))}><option value="number">Plot number ↑</option><option value="reverse">Plot number ↓</option><option value="area">Area ↑</option></select></label><button className="button secondary" onClick={()=>onPreferences(p=>({...p,search:'',status:'',page:1}))}>Clear filters</button></div></div>
      <div className="workspace-load-status" role="status">{loading?'Loading current inventory…':`${shown.length} of ${plots.length} plots`}{message&&<span>{message} <button className="text-button" onClick={()=>setRetry(r=>r+1)}>Retry loading</button></span>}</div>
      <div className="workspace-table-wrap"><table className="workspace-table"><thead><tr><th>Plot</th><th>Area · sq yd</th><th>Facing</th><th>Rate / sq yd</th><th>Demo sale amount</th><th>Status</th><th><span className="sr-only">Edit details</span></th></tr></thead><tbody>{shown.slice((page-1)*20,page*20).map(plot=><tr key={plot.id} className={preferences.plotId===plot.id?'selected':''} onClick={()=>{onPreferences(p=>({...p,plotId:plot.id}));setEditor({entity:'plot',id:plot.id});}}><td data-label="Plot"><button className="plot-link" aria-label={`${protectedPlot(plot,state)?'View':'Edit'} plot ${plotNumber(plot)}`} onClick={e=>{e.stopPropagation();onPreferences(p=>({...p,plotId:plot.id}));setEditor({entity:'plot',id:plot.id});}}>{plotNumber(plot)}</button></td><td data-label="Area · sq yd">{areaText(plot.area)}</td><td data-label="Facing">{plot.facing}</td><td data-label="Rate / sq yd">{money(plot.rate)}</td><td data-label="Demo sale amount"><strong>{money(currentPrice(plot,state).total)}</strong></td><td data-label="Status"><Badge status={statusFor(plot,state)}/></td><td className="workspace-row-hint">{protectedPlot(plot,state)?'Read-only':'Edit details'}</td></tr>)}</tbody></table></div>
      <Pagination page={page} total={shown.length} size={20} unit="plots" onPage={page=>onPreferences(p=>({...p,page}))}/>
      {!shown.length&&<div className="workspace-empty"><Icon name="map"/><h3>No matching plots</h3><p>Try another number or status.</p><button className="button secondary" onClick={()=>onPreferences(p=>({...p,search:'',status:''}))}>Clear search and filter</button></div>}
    </section>
    {editor&&<InventoryEditor key={`${editor.entity}:${editor.id}`} {...editor} state={state} store={store} onClose={()=>setEditor(null)} onGuard={onGuard}/>}
  </main>;
}

type Draft = Record<string,string>;
function toDraft(entity: Venture|Plot,type:'venture'|'plot'): Draft {
  if(type==='venture') {const v=entity as Venture;return {name:v.name,location:v.location,description:v.description??''};}
  const p=entity as Plot,[length='',width='']=p.sourceRecord?['','']:p.dimensions.split(' × ');
  return {number:plotNumber(p),length,width,facing:p.facing,road:String(p.road),rate:moneyField(p.rate),premium:moneyField(p.premium),initialStatus:p.initialStatus,reason:'',...(hasMortgage(p)?{mortgageBank:p.mortgageBank??'',bankAvailability:bankAvailabilityFor(p)}:{})};
}
function draftPatch(saved: Venture|Plot,type:'venture'|'plot',draft:Draft): {changes:VenturePatch|PlotPatch;errors:Record<string,string>} {
  const original=toDraft(saved,type),changes:Record<string,unknown>={},errors:Record<string,string>={};
  for(const [key,value] of Object.entries(draft)) {
    if(key==='reason'||key==='length'||key==='width'||value===original[key]) continue;
    if(key==='rate'||key==='premium') {const amount=moneyInput(value);if(amount===null) errors[key]='Enter a valid amount with up to two decimal places.';else changes[key]=amount;}
    else if(key==='road') {changes[key]=Number(value);}
    else changes[key]=value;
  }
  if(type==='plot'&&(draft.length!==original.length||draft.width!==original.width)) changes.dimensions=`${draft.length.trim()} × ${draft.width.trim()}`;
  return {changes,errors};
}
function InventoryEditor({entity,id,state,store,onClose,onGuard}:{entity:'venture'|'plot';id:string;state:DemoState;store:DemoStore;onClose:()=>void;onGuard:Guard}) {
  const current=(entity==='plot'?state.catalog.plots.find(p=>p.id===id):state.catalog.ventures.find(v=>v.id===id))!;
  const [saved,setSaved]=useState(()=>structuredClone(current));
  const [draft,setDraft]=useState(()=>toDraft(current,entity));
  const [retained,setRetained]=useState<Draft|null>(null);
  const [busy,setBusy]=useState(false),[reloadBusy,setReloadBusy]=useState(false);
  const [feedback,setFeedback]=useState<WorkspaceResult<Venture|Plot>|null>(null);
  const [errors,setErrors]=useState<Record<string,string>>({});
  const pending=useRef<AbortController|null>(null),request=useRef<StaffSaveRequest|null>(null);
  const panel=useRef<HTMLFormElement>(null);
  const guardRef=useRef<(proceed?:()=>void)=>boolean>(()=>true);
  const discardApproved=useRef(false);
  const [discardAction,setDiscardAction]=useState<(()=>void)|null>(null);
  const dirty=JSON.stringify(draft)!==JSON.stringify(toDraft(saved,entity));
  const unsaved=dirty||(retained!==null&&JSON.stringify(retained)!==JSON.stringify(toDraft(saved,entity)));
  const readonly=entity==='plot'&&protectedPlot(current as Plot,state);
  const guard=(proceed?:()=>void)=>{if(!unsaved||discardApproved.current)return true;setDiscardAction(()=>proceed??onClose);return false;};
  guardRef.current=guard;
  useEffect(()=>{onGuard(proceed=>guardRef.current(proceed));return()=>{onGuard(()=>true);pending.current?.abort();};},[onGuard]);
  useEffect(()=>{
    if(!unsaved) return;
    const before=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
    window.addEventListener('beforeunload',before);return()=>window.removeEventListener('beforeunload',before);
  },[unsaved]);
  const close=()=>{const leave=()=>{pending.current?.abort();onClose();};if(guard(leave))leave();};
  const change=(key:string,value:string)=>{request.current=null;setDraft(d=>({...d,[key]:value,...(key==='bankAvailability'?{initialStatus:value==='Released'?'Available':'Restricted'}:{})}));setErrors(e=>({...e,[key]:''}));setFeedback(null);};
  const patch=draftPatch(saved,entity,draft);
  let preview:Plot|null=null;
  if(entity==='plot'&&!Object.keys(patch.errors).length) {
    const next={...saved,...patch.changes} as Plot;
    if('dimensions' in patch.changes) next.area=dimensionArea(next.dimensions)??0;
    try {if(next.rate>0&&priceFor(next,offerForPlot(next,state.catalog,state.purchases)).total>0) preview=next;} catch { /* A validation hint replaces an invalid preview. */ }
  }
  const submit=async(event:FormEvent)=>{
    event.preventDefault();if(pending.current||readonly) return;
    if(Object.keys(patch.errors).length) {setErrors(patch.errors);panel.current?.querySelector<HTMLInputElement>(`[name="${Object.keys(patch.errors)[0]}"]`)?.focus();return;}
    const controller=new AbortController();pending.current=controller;setBusy(true);setFeedback(null);
    const payload=request.current??{requestId:createRequestId(),generation:state.generation,actorId:staffIdentity(state).id,contextEpoch:state.workspace.context.epoch,entity,entityId:id,expectedRevision:entityRevision(saved),changes:patch.changes,reason:draft.reason};
    request.current=payload;
    const result=await saveWorkspaceEntity(store,payload,{signal:controller.signal});
    if(controller.signal.aborted) return;
    pending.current=null;setBusy(false);setFeedback(result);
    if(result.ok) {setSaved(structuredClone(result.value));setDraft(toDraft(result.value,entity));setRetained(null);setErrors({});request.current=null;}
    else {
      setErrors(result.fields??{});
      if(result.code!=='storage') request.current=null;
      if(result.fields) requestAnimationFrame(()=>panel.current?.querySelector<HTMLInputElement>(`[name="${Object.keys(result.fields!)[0]==='dimensions'?'length':Object.keys(result.fields!)[0]}"]`)?.focus());
    }
  };
  const reload=async()=>{
    if(pending.current) return;
    const controller=new AbortController();pending.current=controller;setReloadBusy(true);
    const result=await readWorkspaceEntity(store,entity,id,{signal:controller.signal});
    if(controller.signal.aborted) return;
    pending.current=null;setReloadBusy(false);
    if(result.ok) {setRetained({...draft});setSaved(structuredClone(result.value));setDraft(toDraft(result.value,entity));setErrors({});setFeedback(null);request.current=null;}
    else setFeedback(result);
  };
  const field=(key:string,label:string,options?:{type?:string;max?:number;choices?:string[];textarea?:boolean})=><label className="workspace-field" key={key}>{label}{options?.choices?<select name={key} value={draft[key]} disabled={busy||reloadBusy||readonly} onChange={e=>change(key,e.target.value)} aria-invalid={!!errors[key]} aria-describedby={errors[key]?`error-${key}`:undefined}>{options.choices.map(choice=><option key={choice}>{choice}</option>)}</select>:options?.textarea?<textarea name={key} rows={3} maxLength={options.max} value={draft[key]} disabled={busy||reloadBusy||readonly} onChange={e=>change(key,e.target.value)}/>:<input name={key} value={draft[key]} maxLength={options?.max??30} inputMode={options?.type==='decimal'?'decimal':options?.type==='number'?'numeric':undefined} disabled={busy||reloadBusy||readonly} onChange={e=>change(key,e.target.value)} aria-invalid={!!errors[key]||key==='length'&&!!errors.dimensions} aria-describedby={errors[key]?`error-${key}`:undefined}/>}{errors[key]&&<small id={`error-${key}`} className="field-error">{errors[key]}</small>}</label>;
  const entries=state.workspace.history.filter(h=>h.entityId===id&&h.entity===entity);
  return <Modal type="inventory" onClose={close}>
    <div className="modal-header"><div><span className="eyebrow">WORKSPACE · INVENTORY</span><h2 id="dialog-title">{entity==='venture'?'Edit venture':`${readonly?'View':'Edit'} plot ${plotNumber(current as Plot)}`}</h2><p>{entity==='plot'?state.catalog.ventures.find(v=>v.id===(current as Plot).ventureId)?.name:'Venture information'}</p></div><button className="icon-button" aria-label="Close editor" onClick={close}><Icon name="close"/></button></div>
    <form ref={panel} noValidate onSubmit={event=>{void submit(event);}} aria-busy={busy||reloadBusy}>
      <div className="modal-body workspace-editor-body">
        <div className="workspace-record-reference"><span>{entity==='venture'?'Venture code':'Stable plot ID'} <strong>{id}</strong></span>{entity==='plot'&&<span>Venture <strong>{(current as Plot).ventureId}</strong></span>}</div>
        {readonly&&<div className="notice warning" role="status">{statusFor(current as Plot,state)} plot · Read-only. Allocation, prices and details cannot be changed.</div>}
        {entityRevision(current)!==entityRevision(saved)&&<div className="notice warning">This record has changed since the editor opened. Your draft is retained. <button type="button" className="text-button" onClick={()=>{void reload();}} disabled={busy||reloadBusy}>Reload latest</button></div>}
        {entity==='venture'?<>{field('name','Display name',{max:100})}{field('location','Locality / city',{max:100})}{field('description','Short description',{max:400,textarea:true})}<p className="workspace-help">Edit general venture information only. Existing purchases keep their accepted details.</p></>:<>
          <div className="workspace-form-grid">{field('number','Plot number',{max:24})}{field('facing','Facing',{choices:['North','South','East','West']})}{!(saved as Plot).sourceRecord&&<>{field('length','Length · ft',{type:'number'})}{field('width','Width · ft',{type:'number'})}</>}{field('road','Road width · ft',{type:'number'})}<div className="workspace-derived"><span>{(saved as Plot).sourceRecord?'SUDA area · sq yd':'Calculated area · sq yd'}</span><strong>{areaText(preview?.area??('dimensions' in patch.changes?dimensionArea(String(patch.changes.dimensions)):(saved as Plot).area))}</strong></div></div>
          {errors.dimensions&&<p className="field-error" role="alert">{errors.dimensions}</p>}
          {(saved as Plot).sourceRecord?<><p className="workspace-help">Imported side measurements and SUDA pricing area are read-only. They are not replaced with a rectangular estimate.</p><PlotSourceDetails privateDetails plot={saved as Plot} acceptedPlot={state.purchases.find(p=>p.plot.id===saved.id)?.plot}/></>:<p className="workspace-help">Dimensions in whole feet; area = length × width ÷ 9, in whole square yards.</p>}
          <div className="workspace-form-grid">{field('rate','Rate · INR per sq yd',{type:'decimal'})}{field('premium','Fixed premium · INR',{type:'decimal'})}</div>
          {(hasMortgage(saved as Plot)&&!(saved as Plot).sourceRecord)&&<section className="workspace-price-preview" aria-label="Mortgage bank details"><h3>Mortgage bank details</h3><p>Manual demo record. No bank is contacted or verification performed.</p><div style={{marginTop:16}}>{field('mortgageBank','Mortgage bank name',{max:100})}{field('bankAvailability','Bank release status',{choices:[...BANK_AVAILABILITY]})}</div><p className="workspace-help">Released sets availability to Available. Not released keeps the plot Restricted. A reason is required for a release-status change.</p></section>}
          {readonly?<div className="workspace-field">Availability<Badge status={statusFor(current as Plot,state)}/></div>:field('initialStatus','Availability',{choices:(hasMortgage(saved as Plot)&&!(saved as Plot).sourceRecord)&&draft.bankAvailability!=='Released'?['Held','Restricted']:['Available','Held','Restricted']})}
          {(draft.initialStatus!==(saved as Plot).initialStatus||((hasMortgage(saved as Plot)&&!(saved as Plot).sourceRecord)&&draft.bankAvailability!==bankAvailabilityFor(saved as Plot)))&&field('reason','Reason for status change',{max:160,textarea:true})}
          <p className="workspace-help">Held is a manual demo status, with no reservation or automatic expiry.</p>
          <div className="workspace-price-preview"><h3>{readonly?'Accepted / protected price':'Calculated demo price'}</h3><p>{readonly?'Protected terms · Read-only':'Current applicable offer · Read-only'}</p>{preview?<PriceBreakdown plot={pricedPlot(preview,state)} offer={offerForPlot(preview,state.catalog,state.purchases)} balance/>:<p className="field-error">Enter valid dimensions and amounts to calculate the price.</p>}<Exclusions/></div>
        </>}
        {retained&&<details className="retained-draft" open><summary>Your previous unsaved draft</summary><p>Latest saved values are now shown above. Compare before deciding what to keep.</p><dl>{Object.entries(retained).filter(([k,v])=>v!==draft[k]).map(([k,v])=><div key={k}><dt>{({initialStatus:'Availability',rate:'Rate (INR/sq yd)',premium:'Premium (INR)',length:'Length (ft)',width:'Width (ft)',road:'Road (ft)'} as Record<string,string>)[k]??k}</dt><dd>{v||'—'}</dd></div>)}</dl>{!readonly&&<button type="button" className="button secondary" onClick={()=>{setDraft(retained);setFeedback(null);request.current=null;}}>Use previous draft</button>}</details>}
        {feedback&&<div className={`notice ${feedback.ok?'success':'error'}`} role={feedback.ok?'status':'alert'}>{feedback.ok?(feedback.unchanged?'No changes to save.':'Changes saved. The customer site is up to date.'):feedback.message}{!feedback.ok&&['stale','protected'].includes(feedback.code)&&entityRevision(current)===entityRevision(saved)&&<button type="button" className="text-button" disabled={busy||reloadBusy} onClick={()=>{void reload();}}>Reload latest</button>}</div>}
        <details className="workspace-history"><summary>Recent changes <span>{entries.length}</span></summary><p>Demo change history · Latest 50 grouped saves across Workspace.</p>{!entries.length?<p>No changes recorded for this record.</p>:entries.map(h=><article key={h.id}><div><strong>{h.staff.name}</strong><time>{new Date(h.at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})} IST</time></div><ul>{h.fields.map(f=><li key={f.field}><strong>{f.field}</strong><span>{f.before||'Empty'} → {f.after||'Empty'}</span></li>)}</ul>{h.reason&&<p><strong>Reason:</strong> {h.reason}</p>}</article>)}</details>
      </div>
      <footer className="modal-footer"><span className="workspace-save-status" role="status">{busy?'Saving changes…':reloadBusy?'Loading latest…':readonly?'Read-only':dirty?'Unsaved changes':'All changes saved'}</span><button type="button" className="button secondary" onClick={close}>{readonly?'Close':'Cancel'}</button>{!readonly&&<button type="submit" className="button primary" disabled={!dirty||busy||reloadBusy}>{busy?<><span className="spinner"/>Saving…</>:'Save changes'}</button>}</footer>
    </form>
    {discardAction&&<Modal type="discard" labelId="discard-title" onClose={()=>setDiscardAction(null)}><div className="modal-header"><h2 id="discard-title">Discard unsaved changes?</h2></div><div className="modal-body"><p>Your saved inventory will stay unchanged. Keep editing to review or save this draft.</p></div><footer className="modal-footer"><button className="button secondary" autoFocus onClick={()=>setDiscardAction(null)}>Keep editing</button><button className="button primary" onClick={()=>{const proceed=discardAction;discardApproved.current=true;flushSync(()=>setDiscardAction(null));pending.current?.abort();proceed();}}>Discard changes</button></footer></Modal>}
  </Modal>;
}
