import {Comparison,PlotContext} from './InventoryComparison.tsx';
import {announceChange} from './inventoryUpdates.ts';
import {useEffect,useRef,useState} from 'react';
import {usePublicText} from '../components/usePublicText.ts';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {Icon} from '../components/Icon.tsx';
import {BOUNDARIES,DIRECTIONS,FIELD_LABELS,PLOT_TYPES,RECTANGLE,SIDES,openRequest,differences,validateChanges,valuesFor} from '../domain/plotInventory.ts';
import type {Difference,InventoryRequest,Field,InventoryPlot,PlotDetail,Values} from '../domain/plotInventory.ts';
import {RequestDialog} from './RequestDialog.tsx';
import {salesTimestamp} from './salesDates.ts';
import {api,HttpError} from './api.ts';
import type {Session} from './api.ts';

export function Status({value}:{value:string}){
 const t=usePublicText();
 return <span className="iv-badge" data-color={value}>{t(value)}</span>;
}
type Props={correction?:InventoryRequest;session:Session;initial:InventoryPlot;history:boolean;peers:InventoryPlot[];ventureName:string;
 onClose:()=>void;onSaved:(message:string,reference:string)=>void;onRevoked:()=>void};
type Mutation={ventureId:string;plotId:string;action:string;version:string;operationId:string;changes:Record<string,string>;remarks:string};

export function InventoryEditor({correction,session,initial,history,peers,ventureName,onClose,onSaved,onRevoked}:Props){
 const t=usePublicText(),[locale]=useHeaderLocale(),form=useRef<HTMLFormElement>(null),busy=useRef(false);
 const [detail,setDetail]=useState<PlotDetail>(),[draft,setDraft]=useState<Values>(()=>valuesFor(initial));
 const [remarks,setRemarks]=useState(correction?.remarks??''),[error,setError]=useState(''),[errors,setErrors]=useState<ReturnType<typeof validateChanges>>({});
 const [retry,setRetry]=useState<Mutation>(),[comparison,setComparison]=useState(false),[saving,setSaving]=useState(false);
 const [refresh,setRefresh]=useState(0),[loading,setLoading]=useState(true),[conflict,setConflict]=useState(false);
 const [activity,setActivity]=useState(history);
 const retained=useRef<Difference[]>(correction?.changes??[]);
 const {ventureId,id}=initial;
 const url='/inventory/plot?'+new URLSearchParams({venture:ventureId,plot:id});
 const plot=detail?.plot??initial,base=valuesFor(plot),changes=differences(base,draft);
 const admin=detail?.capability==='publish';
 const revising=!!correction&&plot.request?.reference===correction.reference&&plot.request.revision===correction.revision&&plot.request.status==='Returned for Correction';
 const read=detail?.capability==='view'||(correction?!revising||admin:openRequest(plot)&&!admin);
 const submitLabel=correction?'Resubmit for Approval':'Submit for Approval';
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);
  api<PlotDetail>(url,undefined,undefined,controller.signal).then(data=>{
   if(controller.signal.aborted)return;
   const next=valuesFor(data.plot);
   for(const c of retained.current)next[c.field]=c.after;
   setDraft(next);setDetail(data);setError('');setErrors({});
   if(data.plot.pending&&data.capability!=='publish')setActivity(true);
   if(correction&&data.plot.version!==correction.version)setConflict(true);
   requestAnimationFrame(()=>{
    const root=form.current;
    (root?.querySelector<HTMLElement>('[role="alert"],[name="number"]')??root?.querySelector<HTMLElement>('.iv-body'))?.focus();
   });
  }).catch(e=>{
   if(controller.signal.aborted)return;
   if(e instanceof HttpError&&[401,403,499].includes(e.status)){onRevoked();return;}
   setError('Plot details could not load.');setDetail(undefined);
  }).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>controller.abort();
 },[url,refresh,onRevoked,correction]);
 const focus=(field?:string)=>requestAnimationFrame(()=>{
  const root=form.current;
  const element=field?root?.elements.namedItem(field):root?.querySelector<HTMLElement>('[role="alert"],.iv-body');
  if(element instanceof HTMLElement)element.focus();
 });
 const update=(field:Field,v:string)=>{
  setDraft({...draft,[field]:v});setError('');setErrors({...errors,[field]:undefined});
 };
 const save=async()=>{
  if(!detail||busy.current||read||activity||loading||!changes.length)return;
  const invalid=validateChanges(plot,changes,peers,remarks);
  if(!retry&&Object.keys(invalid).length){
   setComparison(false);setErrors(invalid);focus(Object.keys(invalid)[0]);return;
  }
  if(!admin&&!comparison){setComparison(true);setError('');focus();return;}
  const payload=retry??{ventureId,plotId:id,action:correction?'resubmit':detail.capability,...(correction?{reference:correction.reference,revision:correction.revision}:{}),version:plot.version,operationId:crypto.randomUUID(),
   ...(admin?{expectedRequest:plot.request&&openRequest(plot)?plot.request.reference+'/'+plot.request.revision:null}:{}),
   changes:Object.fromEntries(changes.map(c=>[c.field,c.after])),remarks};
  busy.current=true;setSaving(true);setError('');
  try{
   const result=await api<{reference:string}>('/inventory/change',payload,session.csrf);
   announceChange(admin);
   onSaved(t(admin?'Changes saved':'Submitted for approval')+' · '+result.reference,result.reference);
  }catch(e){
   if(e instanceof HttpError&&[401,403,499].includes(e.status)){onRevoked();return;}
   if(e instanceof HttpError&&e.status===409){
    retained.current=changes;setConflict(true);setComparison(false);setRetry(undefined);
    setRefresh(n=>n+1);return;
   }
   if(!(e instanceof HttpError)||!e.status||e.status>=500){
    setRetry(payload);setError('Save could not be confirmed. Retry the same request.');focus();return;
   }
   setRetry(undefined);setComparison(false);setError(e.message);if(e.field)setErrors({[e.field]:e.message});focus(e.field);
  }finally{busy.current=false;setSaving(false);}
 };
 const close=()=>{if(!busy.current)onClose();};
 const field=(key:Field,options?:readonly string[])=>{
  const numeric=key==='area'||key==='road';
  const shared={name:key,value:draft[key],'aria-invalid':!!errors[key],onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement>)=>update(key,e.target.value)};
  return <label key={key} data-changed={draft[key]!==base[key]}>{t(FIELD_LABELS[key])}
   {correction&&correction.changes.some(c=>c.field===key)&&<small>{t('Approved value')} · {base[key]||t('Not recorded')}</small>}
   {options?<select {...shared} disabled={key==='initialStatus'&&options.length===1&&draft[key]===base[key]}>
    {draft[key]&&!options.includes(draft[key])&&<option disabled value={draft[key]}>{t(draft[key])}</option>}
    {!base[key]&&<option value="">{t('Not recorded')}</option>}
    {options.map(v=><option value={v} key={v}>{t(v)}</option>)}</select>:
   <input {...shared} type={numeric?'number':'text'} step={numeric?'any':undefined} maxLength={key==='number'?24:180} placeholder={t('Not recorded')}/>}
   {errors[key]&&<small role="alert">{t(errors[key])}</small>}
  </label>;
 };
 const title=t(comparison?(correction?'Resubmit plot changes for approval?':'Submit plot changes for approval?'):activity?'Activity':detail?.capability==='view'?'View details':correction?'Correct and resubmit':'Edit plot details');
 return <RequestDialog title={title} className={comparison?'iv-drawer ia-confirm':'iv-drawer'} onClose={close} closeLabel={t('Close')}>
  <form ref={form} onSubmit={e=>{e.preventDefault();void save();}} noValidate>
   <div className="iv-body" tabIndex={-1}>
    {comparison?<PlotContext venture={ventureName} plot={plot}/>:<div className="iv-context"><span>{ventureName} / {t('Plot {plotNumber}',{plotNumber:plot.number})}</span><Status value={plot.initialStatus}/></div>}
    {loading?<p role="status">{t('Loading…')}</p>:!detail?<p role="alert">{t(error)} <button type="button" className="iv-link" onClick={()=>setRefresh(n=>n+1)}>{t('Retry')}</button></p>:
    <>
     {error&&<p role="alert" tabIndex={-1}>{t(error)}</p>}
     {conflict&&read&&changes.length>0&&<Comparison changes={changes}/>}
     {conflict&&<p role="alert" tabIndex={-1}>{t('This plot changed. Compare your edits with the latest approved values before continuing.')}</p>}
     {plot.request&&openRequest(plot)&&<p className="iv-request">{plot.request.reference} · {t(plot.request.status)}
      {correction&&<> · {t('Revision')} {correction.revision+1}</>}{admin&&' · '+t('Saving will require fresh review of this request.')}</p>}
     {!activity&&detail?.capability==='view'&&<div className="iv-diff"><dl>
      {(Object.keys(FIELD_LABELS) as Field[]).filter(k=>base[k]).map(k=><div key={k}><dt>{t(FIELD_LABELS[k])}</dt><dd>{t(base[k])}</dd></div>)}
     </dl></div>}
     {!activity&&!read&&<>
      {!comparison&&<fieldset disabled={saving||!!retry}>
       <div className="iv-fields">
        <label className="iv-venture">{t('Venture')}<input readOnly value={ventureName}/></label>{field('number')}
        {field('area')}{field('facing',DIRECTIONS)}{field('road')}
        {field('plotType',PLOT_TYPES)}{field('initialStatus',plot.transitions)}
        <label className="iv-corner"><input type="checkbox" name="corner" checked={draft.corner==='Yes'} onChange={e=>update('corner',e.target.checked?'Yes':'No')}/>
         {t('Corner plot')} {!draft.corner&&<small>{t('Not recorded')}</small>}</label>
       </div>
       <h3>{t('Measurements and boundaries')}</h3>
       <div className="iv-fields two">
        {(plot.dimensions.startsWith('N ')?SIDES:RECTANGLE).map(k=>field(k))}
        {BOUNDARIES.map(k=>field(k))}
       </div>
       <label>{t('Remarks (internal)')}<textarea rows={2} name="remarks" maxLength={1000} value={remarks} onChange={e=>{setRemarks(e.target.value);setErrors({...errors,remarks:undefined});}}/>
        {errors.remarks&&<small role="alert">{t(errors.remarks)}</small>}</label>
      </fieldset>}
      {comparison?<Comparison changes={changes}/>:changes.length>0&&<div className="iv-diff"><strong>{changes.length} {t(changes.length===1?'change':'changes')}</strong><Comparison changes={changes}/></div>}
      {comparison&&<p className="ia-notes"><b>{t('Inventory remarks')}</b>{remarks||t('Not recorded')}</p>}
      <p className="iv-tip"><Icon name={admin?'checkCircle':'clock'}/>{t(admin?'Saving updates the approved plot immediately.':'The current plot details stay live until Admin approves your changes.')}</p>
     </>}
     {(activity||read)&&<>
      {detail.activity.map(e=><article className="iv-event" key={e.reference+e.action+e.revision}>
       <strong>{e.reference} · {t(e.status==='Superseded'?e.status:e.action==='submit'?'Submitted for approval':e.action==='resubmit'?'Resubmitted for approval':e.status)} {e.action!=='publish'&&<>· {t('Revision')} {e.revision}</>}</strong><p>{e.actor} · {salesTimestamp(e.at,locale)}</p>
       {e.action!=='publish'&&e.status!=='Superseded'&&<a className="iv-link" href={'#workspace/'+e.reference} onClick={close}>{t('View request')}</a>}
       <Comparison changes={e.changes} approved={['publish','approve'].includes(e.action)}/>{e.remarks&&<p>{t('Remarks (internal)')} · {e.remarks}</p>}
      </article>)}
      {!detail.activity.length&&<p>{t('No changes recorded.')}</p>}
     </>}
    </>}
   </div>
   <div className="iv-editor-footer">
    {!comparison&&<span>{session.name}</span>}
    {detail&&!read&&!comparison&&!retry&&<button className="iv-link" type="button" disabled={saving} onClick={()=>setActivity(!activity)}>{t(activity?'Edit plot':'Activity')}</button>}
    {comparison&&!retry&&<button type="button" disabled={saving} className="iv-btn" onClick={()=>{setComparison(false);focus('number');}}>{t('Back to edit')}</button>}
    {(!comparison||retry)&&<button type="button" className="iv-btn" disabled={saving} onClick={close}>{t(read||activity?'Close':'Cancel')}</button>}
    {detail&&!read&&!activity&&<button type="submit" className="iv-btn gold" disabled={!changes.length||saving||loading}>
     {t(saving?'Saving…':retry?'Retry':admin?'Save Changes':submitLabel)}</button>}
   </div>
  </form>
 </RequestDialog>;
}
