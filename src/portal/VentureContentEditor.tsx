import {useCallback,useEffect,useRef,useState} from 'react';
import type {Session} from './api.ts';
import {api,HttpError} from './api.ts';
import type {WebsiteAuthoringDto,WebsitePreviewDto,WebsiteContent,WebsiteInvocation,WebsiteResult,WebsiteOutcome} from '../domain/websiteTypes.ts';
import {useVentureListings} from '../components/VentureListings.tsx';
import {useMarketingText} from './useMarketingText.ts';
import {ventureRoute} from '../domain/ventureRoutes.ts';
import '../venture-content.css';
interface Editor {authoring:WebsiteAuthoringDto;preview:WebsitePreviewDto|null;generation:string;contextEpoch:number;actorId:string;history:{action:string;at:string;actor:string;versionNumber:number}[]}
export function VentureContentEditor({session,onRevoked}:{session:Session;onRevoked:()=>void}){
 const t=useMarketingText(),list=useVentureListings(),[id,setId]=useState('palm-springs'),[data,setData]=useState<Editor|null>(null),[draft,setDraft]=useState<WebsiteContent|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[showPreview,setShowPreview]=useState(false);
 const pending=useRef<{operationId:string;request:WebsiteInvocation}|null>(null),epoch=useRef(0);
 const failure=useCallback((e:unknown)=>{setError((e as Error).message);if(e instanceof HttpError&&[401,403,499].includes(e.status))onRevoked();},[onRevoked]);
 const load=useCallback(async()=>{const current=++epoch.current;setBusy(true);setShowPreview(false);try{const next=await api<Editor>('/website/content?venture='+encodeURIComponent(id));if(current!==epoch.current)return;setData(next);setDraft(next.authoring.content);}catch(e){if(current===epoch.current)failure(e);}finally{if(current===epoch.current)setBusy(false);}},[id,failure]);
 useEffect(()=>{const counter=epoch;setData(null);setDraft(null);setError('');setMessage('');setShowPreview(false);pending.current=null;void load();return()=>{counter.current++;};},[load,session.id,session.accessRevision]);
 const dirty=!!draft&&JSON.stringify(draft)!==JSON.stringify(data?.authoring.content),canChange=session.modules.includes('website-content')&&(session.role==='admin'||session.permissions?.includes('website-content:change'));
 const send=async(action:'save'|'publish')=>{
  if(!data||!draft||busy)return;setBusy(true);setError('');setMessage('');
  const current=epoch.current;
  if(!pending.current){const operationId=crypto.randomUUID(),a=data.authoring;pending.current={operationId,request:{operationId,generation:data.generation,contextEpoch:data.contextEpoch,actorId:data.actorId,action,scope:{familyId:a.familyId,kind:a.kind,ventureId:a.ventureId},expected:a.basis,...(action==='save'?{input:draft}:{review:data.preview!.review})}};}
  try{const response=await api<{result:WebsiteResult<WebsiteOutcome>}>('/website/content/change',pending.current,session.csrf);if(current!==epoch.current)return;pending.current=null;if(!response.result.ok){setError(response.result.message);return;}await load();setMessage(action==='save'?'Draft saved. Review before publishing.':'Venture content published.');try{const channel=new BroadcastChannel('land-power-public-campaign');channel.postMessage({ventureId:id});channel.close();}catch{/* Manual refresh remains available. */}}
  catch(e){if(current===epoch.current)failure(e);}finally{if(current===epoch.current)setBusy(false);}
 };
 const set=(key:'heading'|'introduction',value:string)=>setDraft(d=>d?{...d,[key]:value}:d);
 return <section className="venture-content-editor"><h1>{t('Venture content')}</h1><label>{t('Choose a venture')}<select value={id} disabled={busy||!!pending.current} onChange={e=>setId(e.target.value)}>{list.items.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
 {error&&<p role="alert">{t(error)}</p>}{message&&<p role="status">{t(message)}</p>}{!draft&&<p>{t(busy?'Loading project…':'Project details are unavailable right now.')}</p>}
 {data&&draft&&<><p>{t(data.authoring.status)} · <a href={'/'+ventureRoute(id)} target="_blank" rel="noreferrer">{t('View venture')}</a>{session.modules.includes('campaigns')&&['admin','marketing'].includes(session.role)&&<> · <a href="#gallery">{t('Manage gallery')}</a></>}</p>
 <div className="mk-content-grid"><fieldset onChange={()=>setShowPreview(false)} disabled={busy||!canChange||!!pending.current}><label>{t('Heading')}<input maxLength={120} value={draft.heading} onChange={e=>set('heading',e.target.value)}/></label><label>{t('Introduction')}<textarea maxLength={800} value={draft.introduction} onChange={e=>set('introduction',e.target.value)}/></label>
 {draft.highlights.map((text,index)=><label key={index}>{t('Highlight')} {index+1}<input maxLength={100} value={text} onChange={e=>setDraft({...draft,highlights:draft.highlights.map((v,i)=>i===index?e.target.value:v)})}/></label>)}
 {draft.page&&<>{(['tagline','supportingLine','attribution','overviewHeading','amenitiesIntroduction'] as const).map(key=><label key={key}>{t({tagline:'Tagline',supportingLine:'Supporting line',attribution:'Project attribution',overviewHeading:'Overview heading',amenitiesIntroduction:'Amenities introduction'}[key])}<input value={draft.page![key]} maxLength={key==='amenitiesIntroduction'?400:180} onChange={e=>setDraft({...draft,page:{...draft.page!,[key]:e.target.value}})}/></label>)}
 {draft.page.groups.map((g,index)=><details key={g.id}><summary>{t(g.title)}</summary><label>{t('Section heading')}<input value={g.title} maxLength={100} onChange={e=>setDraft({...draft,page:{...draft.page!,groups:draft.page!.groups.map((x,i)=>i===index?{...x,title:e.target.value}:x)}})}/></label><label>{t('One feature per line')}<textarea value={g.items.join('\n')} onChange={e=>setDraft({...draft,page:{...draft.page!,groups:draft.page!.groups.map((x,i)=>i===index?{...x,items:e.target.value.split('\n')}:x)}})}/></label></details>)}
 <label>{t('Layout description')}<textarea value={draft.page.layout.caption} maxLength={240} onChange={e=>setDraft({...draft,page:{...draft.page!,layout:{...draft.page!.layout,caption:e.target.value}}})}/></label>
 <label>{t('Location description')}<textarea value={draft.page.location.text} maxLength={400} onChange={e=>setDraft({...draft,page:{...draft.page!,location:{...draft.page!.location,text:e.target.value}}})}/></label></>}</fieldset>
 <aside className="mk-copy" aria-label={t('Draft preview')}>
   <p className="eyebrow">{t('Draft preview')}</p>
   <h2>{draft.heading}</h2>
   {draft.page?.tagline&&<strong>{draft.page.tagline}</strong>}
   <p>{draft.introduction}</p>
   <ul>{draft.highlights.filter(v=>v.trim()).map((v,i)=><li key={i}>{v}</li>)}</ul>
   <small>{dirty?t('Unsaved changes'):t(data.authoring.status)}</small>
 </aside></div>
 {data.preview&&<button className="lp-button lp-button-outline" aria-expanded={showPreview} disabled={busy||dirty} onClick={()=>setShowPreview(v=>!v)}>{t('Review saved draft')}</button>}
 {showPreview&&data.preview&&<article className="venture-content-preview"><p>{t('Draft preview')}</p><h2>{data.preview.content.heading}</h2><p>{data.preview.content.introduction}</p>{data.preview.content.highlights.map(v=><p key={v}>{v}</p>)}{data.preview.content.page&&<><p>{data.preview.content.page.tagline}</p><p>{data.preview.content.page.supportingLine}</p><p>{data.preview.content.page.attribution}</p><h3>{data.preview.content.page.overviewHeading}</h3><p>{data.preview.content.page.amenitiesIntroduction}</p>{data.preview.content.page.groups.map(g=><section key={g.id}><h3>{g.title}</h3><ul>{g.items.map(v=><li key={v}>{v}</li>)}</ul></section>)}<p>{data.preview.content.page.layout.caption}</p><p>{data.preview.content.page.location.text}</p></>}{Object.values(data.preview.validation).map(v=><p role="alert" key={v}>{v}</p>)}</article>}
 <div className="lp-actions"><button className="lp-button lp-button-outline" disabled={busy||!canChange||!dirty&&!pending.current} onClick={()=>void send(pending.current?.request.action==='publish'?'publish':'save')}>{t(pending.current?'Retry original save':'Save draft')}</button><button className="lp-button" disabled={busy||!canChange||dirty||!data.preview||!showPreview||Object.keys(data.preview.validation).length>0||!!pending.current} onClick={()=>void send('publish')}>{t('Publish reviewed draft')}</button><button className="text-button" disabled={busy} onClick={()=>{pending.current=null;void load();}}>{t('Reload saved content')}</button></div>
 <details><summary>{t('Publication history')}</summary>{data.history.map((h,i)=><p key={i}>v{h.versionNumber} · {t(h.action)} · {h.actor} · {h.at}</p>)}</details></>}
 </section>;
}
