import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import {Modal,Badge} from './shared.tsx';
import {usePublicText} from './usePublicText.ts';
import type {DisplayPlot} from '../domain/bookingRequest.ts';
import {plotNumber} from '../domain/catalog.ts';
import type {WebsiteBrowse} from '../domain/websiteViews.ts';

type Props={src:string;name:string;width:number;height:number;plots?:DisplayPlot[];facts?:WebsiteBrowse['facts'];selectedId?:string;matchingIds?:Set<string>;onSelect?:(id:string,reveal?:boolean)=>void;onFind?:(id:string)=>void};
export function VentureLayoutViewer(props:Props){
 const t=usePublicText(),[expanded,setExpanded]=useState(false),interactive=!!props.plots?.length;
 return <div className="venture-layout-viewer">
 {interactive?<LayoutCanvas {...props}/>:<button className="venture-layout-preview" onClick={()=>setExpanded(true)} aria-label={t('Expand layout')}><img src={props.src} alt={t('{name} numbered layout',{name:props.name})} width={props.width} height={props.height} loading="lazy"/></button>}
 <div className="venture-layout-controls"><span>{t(interactive?'Select a plot to explore its details.':'View the complete layout')}</span><button className="lp-button lp-button-outline" onClick={()=>setExpanded(true)}>{t('Expand layout')}</button></div>
 {expanded&&<Modal type="venture-layout" labelId="layout-viewer-title" onClose={()=>setExpanded(false)}><div className="venture-expanded-layout"><header><h2 id="layout-viewer-title">{props.name} · {t('Layout')}</h2><button className="lp-button lp-button-outline" onClick={()=>setExpanded(false)}>{t('Close')}</button></header><LayoutCanvas {...props} expanded onDetails={()=>{setExpanded(false);if(props.selectedId)props.onSelect?.(props.selectedId,true);}}/></div></Modal>}
 </div>;
}
function LayoutCanvas({src,name,width,height,plots=[],facts,selectedId,matchingIds,onSelect,onFind,expanded=false,onDetails}:Props&{expanded?:boolean;onDetails?:()=>void}){
 const t=usePublicText(),id=useId(),viewport=useRef<HTMLDivElement>(null),[size,setSize]=useState({width:0,height:0}),[zoom,setZoom]=useState<number|null>(null),[query,setQuery]=useState(''),[message,setMessage]=useState(''),[photo,setPhoto]=useState(false);
 const drag=useRef<{x:number;y:number;left:number;top:number;moved:boolean;pointer:number}|null>(null),moved=useRef(false),focusPoint=useRef<{x:number;y:number}|null>(null),nodes=useRef(new Map<string,SVGGElement>()),initialSelection=useRef(false);
 useEffect(()=>{const el=viewport.current;if(!el)return;const observer=new ResizeObserver(()=>{const next={width:el.clientWidth,height:el.clientHeight};setSize(old=>old.width===next.width&&old.height===next.height?old:next);});observer.observe(el);return()=>observer.disconnect();},[]);
 // A CSS-sized, permanently scrollable viewport does not depend on its contents.
 // Zoom is a true source-pixel scale: 100% = 714 × 1280 for the Palm Springs image.
 const fit=Math.max(.1,Math.min((size.width-24)/width,(size.height-24)/height,1)),scale=zoom??(size.width?Math.min(1,Math.max(.1,(size.width-24)/width)):1);
 const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
 const changeZoom=(next:number)=>{const el=viewport.current;if(!el)return;focusPoint.current={x:(el.scrollLeft+el.clientWidth/2-Math.max(12,(size.width-w)/2))/scale,y:(el.scrollTop+el.clientHeight/2-12)/scale};setZoom(Math.max(.1,Math.min(4,next)));};
 useLayoutEffect(()=>{const el=viewport.current,p=focusPoint.current;if(!el||!p)return;focusPoint.current=null;el.scrollLeft=Math.max(12,(size.width-w)/2)+p.x*scale-el.clientWidth/2;el.scrollTop=12+p.y*scale-el.clientHeight/2;},[scale,size.width,w]);
 const selected=plots.find(p=>p.id===selectedId),interactive=plots.length>0;
 useLayoutEffect(()=>{const el=viewport.current;if(!el||!size.width||initialSelection.current)return;initialSelection.current=true;if(selected?.sitePlan){el.scrollLeft=Math.max(12,(size.width-w)/2)+selected.sitePlan.label[0]*scale-el.clientWidth/2;el.scrollTop=12+selected.sitePlan.label[1]*scale-el.clientHeight/2;}},[selected,size.width,w,scale]);
 const status=(p:DisplayPlot)=>facts?.[p.id]?.status??p.initialStatus;
 const choose=(p:DisplayPlot)=>{if(moved.current||matchingIds&&!matchingIds.has(p.id))return;onSelect?.(p.id,false);};
 const locate=(p:DisplayPlot)=>{if(!p.sitePlan)return;onFind?.(p.id);focusPoint.current={x:p.sitePlan.label[0],y:p.sitePlan.label[1]};if(scale!==2)setZoom(2);else{const el=viewport.current!;el.scrollLeft=12+p.sitePlan.label[0]*scale-el.clientWidth/2;el.scrollTop=12+p.sitePlan.label[1]*scale-el.clientHeight/2;focusPoint.current=null;}setMessage('');};
 return <div className={'venture-layout-interactive'+(expanded?' is-expanded':'')}>
 <div className="venture-layout-tools">
 {interactive&&<form onSubmit={e=>{e.preventDefault();const p=plots.find(p=>plotNumber(p).toLowerCase()===query.trim().toLowerCase());if(p)locate(p);else setMessage('Enter an existing plot number from this venture.');}}><label className="sr-only" htmlFor={id}>{t('Find plot on layout')}</label><input id={id} value={query} onChange={e=>setQuery(e.target.value)} placeholder={t('Plot no. e.g. 12')} inputMode="text"/><button>{t('Find plot')}</button></form>}
 <div className="venture-zoom-buttons"><button type="button" aria-label={t('Zoom out')} disabled={scale<=.1} onClick={()=>changeZoom(scale/1.5)}>−</button><output aria-live="polite">{Math.round(scale*100)}%</output><button type="button" aria-label={t('Zoom in')} disabled={scale>=4} onClick={()=>changeZoom(scale*1.5)}>+</button><button type="button" onClick={()=>{focusPoint.current=null;setZoom(fit);viewport.current?.scrollTo(0,0);}}>{t('Fit layout')}</button><button type="button" onClick={()=>changeZoom(1)}>100%</button></div>
 {interactive&&<div className="venture-zoom-buttons"><button aria-pressed={!photo} onClick={()=>setPhoto(false)}>{t('Plan')}</button><button aria-pressed={photo} onClick={()=>setPhoto(true)}>{t('Original photo')}</button></div>}
 <a href={src} target="_blank" rel="noreferrer">{t('View original layout')}</a></div>
 {message&&<p role="alert" className="pb-note">{t(message)}</p>}
 {interactive&&<div className="venture-layout-legend">{['Available','Held','Booked','Registered','Restricted'].map(s=><span key={s}><i className={'palm-status-'+s.toLowerCase()}/>{t(s)}</span>)}</div>}
 <div ref={viewport} className="venture-layout-canvas" tabIndex={0} aria-label={t('Layout viewer. Use zoom controls and drag or scroll to move.')} onKeyDown={e=>{if(e.target!==e.currentTarget)return;if(['+','=','-','0'].includes(e.key)){e.preventDefault();if(e.key==='0'){setZoom(fit);e.currentTarget.scrollTo(0,0);}else changeZoom(scale*(e.key==='-'?1/1.5:1.5));}}}
 onPointerDown={e=>{if(e.pointerType!=='mouse'||e.button!==0)return;moved.current=false;drag.current={x:e.clientX,y:e.clientY,left:e.currentTarget.scrollLeft,top:e.currentTarget.scrollTop,moved:false,pointer:e.pointerId};}}
 onPointerMove={e=>{const d=drag.current;if(!d)return;if(Math.abs(e.clientX-d.x)+Math.abs(e.clientY-d.y)>5){d.moved=true;moved.current=true;if(!e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.setPointerCapture(e.pointerId);}if(d.moved){e.currentTarget.scrollLeft=d.left+d.x-e.clientX;e.currentTarget.scrollTop=d.top+d.y-e.clientY;}}}
 onPointerUp={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}>
 <div className="venture-layout-surface" style={{width:Math.max(w+24,size.width),height:Math.max(h+24,size.height)}}><svg viewBox={'0 0 '+width+' '+height} width={w} height={h} className={'venture-layout-drawing'+(photo?' is-photo':'')} aria-label={t('{name} numbered layout',{name})}>
 <image href={src} width={width} height={height}/>
 {plots.filter(p=>p.sitePlan?.source==='palm-springs-numbered-v1').map((p,index,all)=>{const plan=p.sitePlan!,selected=p.id===selectedId,included=!matchingIds||matchingIds.has(p.id);return <g key={p.id} ref={node=>{if(node)nodes.current.set(p.id,node);else nodes.current.delete(p.id);}} role="button" tabIndex={included&&(selected||!selectedId&&p===all.find(q=>!matchingIds||matchingIds.has(q.id)))?0:-1} aria-label={t('Plot {plotNumber}',{plotNumber:plotNumber(p)})+' · '+t(status(p))} aria-pressed={selected} aria-disabled={!included} className={'palm-parcel palm-status-'+status(p).toLowerCase()+(selected?' is-selected':'')+(!included?' is-filtered':'')} onClick={()=>choose(p)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();moved.current=false;choose(p);}if(['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(e.key)){e.preventDefault();const step=['ArrowRight','ArrowDown'].includes(e.key)?1:-1;for(let n=1;n<=all.length;n++){const next=all[(index+step*n+all.length)%all.length];if(!matchingIds||matchingIds.has(next.id)){nodes.current.get(next.id)?.focus();onSelect?.(next.id,false);break;}}}}}><title>{t('Plot {plotNumber}',{plotNumber:plotNumber(p)})+' · '+t(status(p))}</title><polygon points={plan.points.map(p=>p.join(',')).join(' ')}/><text x={plan.label[0]} y={plan.label[1]} dominantBaseline="central" textAnchor="middle">{plotNumber(p)}</text></g>;})}
 </svg></div></div>
 {expanded&&selected&&<div className="venture-layout-selection" role="status"><strong>{t('Plot {plotNumber}',{plotNumber:plotNumber(selected)})}</strong><Badge status={status(selected)} localized/><button className="lp-button" onClick={onDetails}>{t('View plot details')}</button></div>}
 </div>;
}
