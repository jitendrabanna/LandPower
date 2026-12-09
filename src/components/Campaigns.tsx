import { WorkspaceHeader } from './Operational.tsx';
import { EMPTY_PRESENTATION, readPresentation } from '../domain/campaignPresentation.ts';
import type { CampaignPresentation } from '../domain/campaignPresentation.ts';
import { promotionCopy } from '../domain/campaignPromotion.ts';
import { PromotionCreative } from './CampaignPromotion.tsx';
import { areaText } from '../domain/measurements.ts';
import { staffIdentity } from '../domain/staffAccess.ts';
import { useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { flushSync } from 'react-dom';
import type { Campaign, CampaignFields, DemoState, MarketingAction, MarketingRequest, MarketingResult, VentureId } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { allocated, campaignOffer, campaignsIn } from '../domain/offers.ts';
import { activationRequirements, campaignConflicts, campaignCounts, campaignFields, CAMPAIGN_STATES, percentInput, unallocatedTargets } from '../domain/marketing.ts';
import { createRequestId } from '../domain/attempts.ts';
import { plotNumber } from '../domain/catalog.ts';
import { statusFor } from '../domain/inventory.ts';
import { priceFor } from '../domain/pricing.ts';
import { readMarketingData, saveMarketing } from '../services/mockMarketingService.ts';
import { Badge, Exclusions, Modal, PriceBreakdown } from './shared.tsx';
import { Icon } from './Icon.tsx';
import '../marketing.css';
import { MarketingTabs } from './WebsiteContent.tsx';

export interface CampaignPreferences {ventureId:VentureId;selectedId:string;status:string}
type Guard=(guard:(proceed?:()=>void)=>boolean)=>void;
interface Props {state:DemoState;store:DemoStore;preferences:CampaignPreferences;onPreferences:Dispatch<SetStateAction<CampaignPreferences>>;onCustomer:()=>void;onControls:()=>void;onGuard:Guard}
export function Campaigns({state,store,preferences,onPreferences,onCustomer,onControls,onGuard}:Props){
  const [editor,setEditor]=useState<string|null>(null),[loading,setLoading]=useState(true),[message,setMessage]=useState(''),[retry,setRetry]=useState(0);
  useEffect(()=>{const controller=new AbortController();setLoading(true);void readMarketingData(store,{signal:controller.signal}).then(result=>{if(!controller.signal.aborted){setLoading(false);setMessage(result.ok?'':result.message);}});return()=>controller.abort();},[store,state.workspace.context.epoch,retry]);
  if(state.workspace.context.mode!=='marketing')return <main id="main" tabIndex={-1} className="main"><h1>Marketing access required</h1><p>Select Marketing Team (Demo) in Demo Controls to open Campaigns.</p></main>;
  const rows=campaignsIn(state.catalog).filter(c=>!preferences.status||c.status===preferences.status);
  const open=(id:string)=>{onPreferences(p=>({...p,selectedId:id}));setEditor(id);};
  return <main id="main" tabIndex={-1} className="main workspace-main marketing-main">
    <MarketingTabs />
    <WorkspaceHeader eyebrow="Marketing workspace" title="Campaigns" description="Prepare offers, review eligible plots and manage campaign status." actions={<>{!store.remote&&<button className="button secondary" onClick={onCustomer}>View customer site</button>}</>}/>
    <div className="workspace-identity"><Icon name="leaf"/><span><strong>{staffIdentity(state).name}</strong><span>Campaign editor · Workspace</span></span><span className="workspace-live">Active offers update the customer site automatically.</span></div>
    <section className="workspace-inventory"><div className="workspace-list-toolbar"><div><h2>Your campaigns</h2><p>Draft, preview and manage offers on selected plots.</p></div><div className="workspace-filters"><label>Campaign status<select value={preferences.status} onChange={e=>onPreferences(p=>({...p,status:e.target.value}))}><option value="">All states</option>{CAMPAIGN_STATES.map(s=><option key={s}>{s}</option>)}</select></label><button className="button primary" onClick={()=>open(`CAM-${crypto.randomUUID()}`)}>New campaign</button></div></div>
      <div className="workspace-load-status" role="status">{loading?'Loading campaigns…':`${rows.length} campaigns`}{message&&<span>{message}<button className="text-button" onClick={()=>setRetry(r=>r+1)}>Retry loading</button></span>}</div>
      <div className="workspace-table-wrap"><table className="workspace-table campaign-table"><thead><tr><th>Campaign</th><th>Venture</th><th>Discount</th><th>State</th><th>Targets</th><th>Available now</th></tr></thead><tbody>{rows.map(c=>{const count=campaignCounts(c,state);return <tr key={c.id} className={preferences.selectedId===c.id?'selected':''} onClick={()=>open(c.id)}><td data-label="Campaign"><button className="plot-link" onClick={e=>{e.stopPropagation();open(c.id);}}>{c.title}</button></td><td data-label="Venture">{state.catalog.ventures.find(v=>v.id===c.ventureId)?.name??'Not selected'}</td><td data-label="Discount">{c.discountBasisPoints===null?'Not set':`${c.discountBasisPoints/100}%`}</td><td data-label="State"><Badge status={c.status}/></td><td data-label="Targets">{count.targets}</td><td data-label="Available now">{count.available}</td></tr>;})}</tbody></table></div>
      {!rows.length&&<div className="workspace-empty"><Icon name="leaf"/><h3>{preferences.status?'No campaigns in this state':'Your first campaign starts here'}</h3><p>Create a draft, choose plots and preview the offer before activating.</p><button className="button secondary" onClick={()=>open(`CAM-${crypto.randomUUID()}`)}>New campaign</button></div>}
    </section>
    {editor&&<CampaignEditor key={editor} id={editor} state={state} store={store} ventureId={preferences.ventureId} onVenture={ventureId=>onPreferences(p=>({...p,ventureId}))} onClose={()=>setEditor(null)} onGuard={onGuard} onControls={onControls}/>}
  </main>;
}
interface Draft {presentation:CampaignPresentation;title:string;message:string;ventureId:VentureId|'';targetPlotIds:string[];percent:string}
const draftFor=(c:CampaignFields):Draft=>({presentation:readPresentation(c.presentation),title:c.title,message:c.message,ventureId:c.ventureId??'',targetPlotIds:[...c.targetPlotIds],percent:c.discountBasisPoints===null?'':String(c.discountBasisPoints/100)});
function CampaignEditor({id,state,store,ventureId,onVenture,onClose,onGuard,onControls}:{id:string;state:DemoState;store:DemoStore;ventureId:VentureId;onVenture:(id:VentureId)=>void;onClose:()=>void;onGuard:Guard;onControls:()=>void}){
  const current=campaignsIn(state.catalog).find(c=>c.id===id);
  const initial=useRef<Draft>(current?draftFor(current):{presentation:{...EMPTY_PRESENTATION},title:`${state.catalog.ventures.find(v=>v.id===ventureId)?.name} community offer`,message:'Your next chapter starts here. Explore an offer on selected plots.',ventureId,targetPlotIds:[],percent:''});
  const [saved,setSaved]=useState<Campaign|undefined>(()=>current&&structuredClone(current));
  const [draft,setDraft]=useState<Draft>(()=>structuredClone(initial.current)),[retained,setRetained]=useState<Draft|null>(null);
  const [search,setSearch]=useState(''),[example,setExample]=useState(''),[busy,setBusy]=useState(false),[feedback,setFeedback]=useState<MarketingResult<Campaign>|null>(null),[hint,setHint]=useState('');
  const [discard,setDiscard]=useState<(()=>void)|null>(null),[endConfirm,setEndConfirm]=useState(false);
  const [errors,setErrors]=useState<Record<string,string>>({});
  const pending=useRef<AbortController|null>(null),request=useRef<MarketingRequest|null>(null),guardRef=useRef<(proceed?:()=>void)=>boolean>(()=>true),approved=useRef(false);
  const dirty=JSON.stringify(draft)!==JSON.stringify(saved?draftFor(saved):initial.current),unsaved=dirty||retained!==null;
  const readonly=current?.status==='Active'||current?.status==='Ended';
  const status=current?.status??'Draft';
  const guard=(proceed?:()=>void)=>{if(!unsaved||approved.current)return true;setDiscard(()=>proceed??onClose);return false;};guardRef.current=guard;
  useEffect(()=>{onGuard(p=>guardRef.current(p));return()=>{onGuard(()=>true);pending.current?.abort();};},[onGuard]);
  useEffect(()=>{if(!unsaved)return;const before=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',before);return()=>window.removeEventListener('beforeunload',before);},[unsaved]);
  const close=()=>{const leave=()=>{pending.current?.abort();onClose();};if(guard(leave))leave();};
  const change=(patch:Partial<Draft>)=>{approved.current=false;request.current=null;setDraft(d=>({...d,...patch}));setErrors({});setFeedback(null);};
  const fields:CampaignFields={presentation:draft.presentation,title:draft.title,message:draft.message,ventureId:draft.ventureId||null,targetPlotIds:draft.targetPlotIds,discountBasisPoints:draft.percent.trim()?percentInput(draft.percent):null};
  const candidate:Campaign={...fields,id,revision:saved?.revision??0,status:saved?.status??'Draft',createdAt:saved?.createdAt??'',updatedAt:saved?.updatedAt??''};
  const missing=activationRequirements(fields,state),conflicts=campaignConflicts(fields,id,state);
  const unallocated=unallocatedTargets(fields,state),examplePlot=unallocated.find(p=>p.id===example)??unallocated.find(p=>statusFor(p,state)==='Available')??unallocated[0];
  const percentValid=!draft.percent.trim()||percentInput(draft.percent)!==null;
  let previewValid=false;if(examplePlot&&fields.discountBasisPoints!==null&&percentValid){try{previewValid=priceFor(examplePlot,campaignOffer(candidate)).total>0;}catch{/* Show validation rather than a broken preview. */}}
  const count=campaignCounts(fields,state);
  const plots=state.catalog.plots.filter(p=>p.ventureId===draft.ventureId),shown=plots.filter(p=>plotNumber(p).toLowerCase().includes(search.trim().toLowerCase()));
  const reload=async()=>{if(pending.current)return;const controller=new AbortController();pending.current=controller;setBusy(true);const result=await readMarketingData(store,{signal:controller.signal});if(controller.signal.aborted)return;pending.current=null;setBusy(false);if(result.ok){const latest=campaignsIn(result.value.catalog).find(c=>c.id===id);if(latest){setRetained(structuredClone(draft));setSaved(latest);setDraft(draftFor(latest));request.current=null;setFeedback(null);setErrors({});}}else setFeedback(result);};
  const act=async(action:MarketingAction)=>{
    if(pending.current)return;
    if(['save','activate','resume'].includes(action)&&!percentValid){setErrors({discountBasisPoints:'Use more than 0% and less than 100%, with at most two decimals.'});return;}
    const changes:Partial<CampaignFields>={};
    if(['save','activate','resume'].includes(action)){const baseline=saved?campaignFields(saved):null;for(const key of Object.keys(fields) as (keyof CampaignFields)[])if(!baseline||JSON.stringify(fields[key])!==JSON.stringify(baseline[key]))Object.assign(changes,{[key]:fields[key]});}
    const payload=request.current?.action===action?request.current:{requestId:createRequestId(),campaignId:id,expectedRevision:saved?.revision??null,generation:state.generation,actorId:staffIdentity(state).id,contextEpoch:state.workspace.context.epoch,action,changes};
    request.current=payload;const controller=new AbortController();pending.current=controller;setBusy(true);setFeedback(null);
    const result=await saveMarketing(store,payload,{signal:controller.signal});if(controller.signal.aborted)return;
    pending.current=null;setBusy(false);setFeedback(result);
    if(result.ok){setSaved(structuredClone(result.value));setDraft(draftFor(result.value));setRetained(null);setErrors({});request.current=null;if(result.value.ventureId)onVenture(result.value.ventureId);}
    else{setErrors(result.fields??{});if(result.code!=='storage')request.current=null;}
  };
  const popup=previewValid?promotionCopy(state,candidate):null;
  const stale=current&&saved&&current.revision!==saved.revision;
  const entries=state.workspace.history.filter(h=>h.entity==='campaign'&&h.entityId===id);
  return <Modal type="marketing" onClose={close}>
    <div className="modal-header"><div><span className="eyebrow">WORKSPACE · MARKETING</span><h2 id="dialog-title">{saved?'Campaign details':'New campaign'}</h2><p><Badge status={status}/> <span>Demo / Simulated</span></p></div><button className="icon-button" aria-label="Close campaign editor" onClick={close}><Icon name="close"/></button></div>
    <div className="modal-body campaign-editor-body" aria-busy={busy}>
      {readonly&&<div className="notice warning">{status==='Active'?'Active campaign · Pause before changing the title, message, venture, targets or discount.':'Ended campaign · Read-only and terminal. Accepted purchases retain their terms.'}</div>}
      {stale&&<div className="notice warning">This campaign changed since you opened it. Your draft is retained. <button className="text-button" disabled={busy} onClick={()=>void reload()}>Reload latest</button></div>}
      <div className="campaign-editor-grid"><section className="campaign-fields" aria-label="Campaign configuration">
        <label className="workspace-field">Campaign title<input name="title" maxLength={100} value={draft.title} disabled={readonly||busy} aria-invalid={!!errors.title} onChange={e=>change({title:e.target.value})}/>{errors.title&&<small className="field-error">{errors.title}</small>}</label>
        <label className="workspace-field">Customer message<textarea name="message" rows={3} maxLength={400} value={draft.message} disabled={readonly||busy} aria-invalid={!!errors.message} onChange={e=>change({message:e.target.value})}/><small>Plain text · Generated percentage and scope appear separately.</small>{errors.message&&<small className="field-error">{errors.message}</small>}</label>
        <details className="campaign-presentation"><summary>Homepage popup presentation (optional)</summary><p>Supporting copy uses Customer message. Original venture imagery and verified destinations are supplied automatically. Higher priority appears first; equal priorities use the stable campaign ID.</p>{(['eyebrow','headline','details'] as const).map(key=><label className="workspace-field" key={key}>{key==='eyebrow'?'Promotional eyebrow':key==='headline'?'Public headline':'Public offer details'}<textarea rows={key==='details'?3:1} maxLength={key==='eyebrow'?60:key==='headline'?120:1000} disabled={readonly||busy} value={draft.presentation[key]} onChange={e=>change({presentation:{...draft.presentation,[key]:e.target.value}})}/></label>)}<label className="workspace-field">Display priority<input type="number" min={0} max={999} step={1} disabled={readonly||busy} value={draft.presentation.priority} onChange={e=>change({presentation:{...draft.presentation,priority:Number(e.target.value)}})}/></label>{errors.presentation&&<p className="field-error">{errors.presentation}</p>}</details>
        <div className="workspace-form-grid"><label className="workspace-field">Venture<select value={draft.ventureId} disabled={readonly||busy} onChange={e=>{const next=e.target.value as VentureId|'';const perform=()=>{change({ventureId:next,targetPlotIds:[]});setHint('Venture changed. Previous targets were cleared.');setExample('');setSearch('');if(next)onVenture(next);};if(guard(perform))perform();}}><option value="">Select a venture</option>{state.catalog.ventures.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select>{errors.ventureId&&<small className="field-error">{errors.ventureId}</small>}</label>
        <label className="workspace-field">Discount · % of base<input name="discount" inputMode="decimal" maxLength={8} placeholder="e.g. 5" value={draft.percent} disabled={readonly||busy} aria-invalid={!!errors.discountBasisPoints||!percentValid} onChange={e=>change({percent:e.target.value})}/><small>More than 0%, less than 100% · Up to 2 decimals</small>{(errors.discountBasisPoints||!percentValid)&&<small className="field-error">{errors.discountBasisPoints||'Enter a valid percentage with up to two decimals.'}</small>}</label></div>
        <section className="target-picker" aria-label="Target plot selection"><div className="target-heading"><h3>Target plots</h3><span>{count.targets} selected · {count.available} Available now</span></div><label className="workspace-field">Search plot number<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a plot"/></label>
          {!readonly&&<div className="target-actions"><button className="text-button" disabled={busy||!plots.length} onClick={()=>change({targetPlotIds:[...new Set([...draft.targetPlotIds,...plots.filter(p=>!allocated(p,state.purchases)).map(p=>p.id)])]})}>Select all unbooked</button><button className="text-button" disabled={busy||!draft.targetPlotIds.length} onClick={()=>change({targetPlotIds:[]})}>Clear selection</button></div>}
          <div className="target-list">{shown.map(p=>{const checked=draft.targetPlotIds.includes(p.id),protectedTarget=allocated(p,state.purchases);return <label key={p.id} className={`target-row ${checked?'selected':''}`}><input type="checkbox" aria-label={`Target plot ${plotNumber(p)}`} checked={checked} disabled={readonly||busy||protectedTarget&&!checked} onChange={()=>change({targetPlotIds:checked?draft.targetPlotIds.filter(id=>id!==p.id):[...draft.targetPlotIds,p.id]})}/><span><strong>Plot {plotNumber(p)}</strong><small>{areaText(p.area)} sq yd{protectedTarget?' · Protected; no new offer coverage':''}</small></span><Badge status={statusFor(p,state)}/></label>;})}{!shown.length&&<p className="workspace-help">{plots.length?'No plots match this search.':'Choose a venture to load its plots.'}</p>}</div>
          {errors.targetPlotIds&&<p className="field-error">{errors.targetPlotIds}</p>}<p className="workspace-help">Held and Restricted targets may show indicative offers but remain unavailable. Selecting plots does not reserve them.</p>
        </section>
      </section><aside className="campaign-preview" aria-label="Inline customer preview"><span className="eyebrow">{status==='Active'&&!dirty?'ACTIVE IN DEMO':status==='Ended'?'ENDED · NOT ACTIVE':'PREVIEW - NOT ACTIVE'}</span><div className="preview-banner"><Icon name="leaf"/><h3>{draft.title||'Your campaign title'}</h3><p>{draft.message||'Add a customer-facing message.'}</p><strong>{fields.discountBasisPoints!==null&&percentValid?`${fields.discountBasisPoints/100}% off base only`:'Discount not set'}</strong><span>Offer on selected plots · {count.available} available now</span></div>
        {examplePlot?<><label className="workspace-field">Example target plot<select value={examplePlot.id} onChange={e=>setExample(e.target.value)}>{unallocated.map(p=><option key={p.id} value={p.id}>Plot {plotNumber(p)} · {statusFor(p,state)}</option>)}</select></label><Badge status={statusFor(examplePlot,state)}/>{statusFor(examplePlot,state)!=='Available'&&<p className="notice warning">Indicative preview only. This plot is unavailable for booking.</p>}{previewValid?<PriceBreakdown plot={examplePlot} offer={campaignOffer(candidate)} balance/>:<p className="workspace-help">Enter a valid discount to preview the price.</p>}</>:<div className="preview-empty"><Icon name="map"/><h3>Select an unallocated target</h3><p>Choose a plot to compare the full price breakdown. Allocated plots are not repriced here.</p></div>}
        {popup&&<details><summary>Preview homepage popup</summary><p>Staff preview — not automatic public display.</p><div className="cp-staff-preview"><PromotionCreative promotion={popup} preview/></div></details>}
        <Exclusions/><p className="workspace-help">This preview uses the candidate offer alone. It does not add to another campaign or change live data.</p>
        {!readonly&&(missing.length>0||conflicts.length>0)&&<div className="preview-requirements"><h3>Before activation</h3>{missing.length>0&&<ul>{missing.map(m=><li key={m}>{m}</li>)}</ul>}{conflicts.length>0&&<><strong>Active target conflicts</strong><ul>{conflicts.map(c=><li key={c}>{c}</li>)}</ul><p>Change targets, or explicitly pause/end the other campaign.</p></>}</div>}
      </aside></div>
      {hint&&<p role="status">{hint}</p>}
      {retained&&<details className="retained-draft" open><summary>Your previous unsaved draft</summary><p>Latest saved values are shown above. Compare before choosing what to keep.</p><dl><div><dt>Title</dt><dd>{retained.title}</dd></div><div><dt>Message</dt><dd>{retained.message||'Not set'}</dd></div><div><dt>Venture</dt><dd>{state.catalog.ventures.find(v=>v.id===retained.ventureId)?.name??'Not selected'}</dd></div><div><dt>Discount</dt><dd>{retained.percent||'Not set'}%</dd></div><div><dt>Targets</dt><dd>{retained.targetPlotIds.map(id=>plotNumber(state.catalog.plots.find(p=>p.id===id)!)).join(', ')||'None'}</dd></div></dl>{!readonly&&<button className="button secondary" onClick={()=>change(retained)}>Use previous draft</button>}<button className="text-button" onClick={()=>setRetained(null)}>Discard retained draft</button></details>}
      {feedback&&<div className={`notice ${feedback.ok?'success':'error'}`} role={feedback.ok?'status':'alert'}>{feedback.ok?(feedback.unchanged?'No changes to save.':`Campaign ${feedback.value.status.toLowerCase()}. Changes saved in the demo.`):feedback.message}{!feedback.ok&&feedback.code==='stale'&&!stale&&<button className="text-button" disabled={busy} onClick={()=>void reload()}>Reload latest</button>}</div>}
      <details className="campaign-record"><summary>Campaign reference</summary><dl><div><dt>Campaign ID</dt><dd>{id}</dd></div><div><dt>Created</dt><dd>{saved?new Date(saved.createdAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}):'Not saved'}</dd></div><div><dt>Last saved</dt><dd>{saved?new Date(saved.updatedAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}):'Not saved'}</dd></div></dl></details>
      <details className="workspace-history"><summary>Recent changes <span>{entries.length}</span></summary><p>Demo change history · Latest 50 grouped entries across Workspace.</p>{!entries.length?<p>No changes recorded for this campaign.</p>:entries.map(h=><article key={h.id}><div><strong>{h.staff.name} · {h.action}</strong><time>{new Date(h.at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</time></div><ul>{h.fields.map(f=><li key={f.field}><strong>{f.field}</strong><span>{f.before||'Empty'} → {f.after||'Empty'}</span></li>)}</ul></article>)}</details>
    </div>
    <footer className="modal-footer campaign-footer">{!store.remote&&<button className="text-button" disabled={busy} onClick={onControls}>Demo Controls</button>}<span role="status">{busy?'Saving action…':unsaved?'Unsaved changes':saved?'Saved in demo':'Not saved'}</span><button className="button secondary" onClick={close}>Close</button>
      {(status==='Draft'||status==='Paused')&&<><button className="button secondary" disabled={busy||!!saved&&!dirty} onClick={()=>void act('save')}>{status==='Draft'?'Save draft':'Save changes'}</button>{status==='Paused'&&<button className="text-button" disabled={busy} onClick={()=>setEndConfirm(true)}>End</button>}<button className="button primary" disabled={busy} onClick={()=>void act(status==='Paused'?'resume':'activate')}>{status==='Paused'?'Resume in demo':'Activate in demo'}</button></>}
      {status==='Active'&&<><button className="text-button" disabled={busy} onClick={()=>setEndConfirm(true)}>End</button><button className="button primary" disabled={busy} onClick={()=>void act('pause')}>Pause</button></>}
    </footer>
    {discard&&<Modal type="discard" labelId="campaign-discard-title" onClose={()=>setDiscard(null)}><div className="modal-header"><h2 id="campaign-discard-title">Discard unsaved edits?</h2></div><div className="modal-body"><p>Saved campaigns remain unchanged. Changing the venture also clears incompatible plot selections.</p></div><footer className="modal-footer"><button className="button secondary" autoFocus onClick={()=>setDiscard(null)}>Keep editing</button><button className="button primary" onClick={()=>{const proceed=discard;approved.current=true;flushSync(()=>setDiscard(null));pending.current?.abort();proceed();}}>Discard changes</button></footer></Modal>}
    {endConfirm&&<Modal type="discard" labelId="campaign-end-title" onClose={()=>setEndConfirm(false)}><div className="modal-header"><h2 id="campaign-end-title">End this campaign?</h2></div><div className="modal-body"><p>This removes its live offer and cannot be resumed. Accepted purchases keep their terms.</p></div><footer className="modal-footer"><button className="button secondary" autoFocus onClick={()=>setEndConfirm(false)}>Cancel</button><button className="button primary" onClick={()=>{setEndConfirm(false);void act('end');}}>End campaign</button></footer></Modal>}
  </Modal>;
}
