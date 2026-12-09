import { useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { KeyboardEvent, PointerEvent } from 'react';
import type { DemoState, Plot, PlotFilters, Venture } from '../domain/types.ts';
import { matchesFilters, plotStatusLabel, statusFor, STATUSES } from '../domain/inventory.ts';
import { plotNumber } from '../domain/catalog.ts';
import { Icon } from './Icon.tsx';
import { Modal, Badge } from './shared.tsx';
import { areaText } from '../domain/measurements.ts';
import { currentPrice } from '../domain/offers.ts';
import { money } from '../utils/format.ts';
import type { BrowseSnapshot } from '../domain/plotBrowse.ts';
import { SOURCE_URL, SOURCE_DATE } from '../domain/measurements.ts';

interface Props {
  venture: Pick<Venture,'id'|'name'|'layoutImage'>; plots: Plot[]; state?: DemoState; snapshot?:BrowseSnapshot; matchingIds?:Set<string>; filters: PlotFilters; selected?: Plot;
  onSelect: (id: string, reveal?: boolean) => void;
  onFind: (id: string) => void;
}
const INITIAL = {zoom:1,x:449.5,y:605};
function constrain(view: typeof INITIAL) {
  const zoom = Math.max(1,Math.min(5,view.zoom));
  const halfW = 899/zoom/2, halfH=770/zoom/2;
  return {zoom,x:Math.max(halfW,Math.min(899-halfW,view.x)),y:Math.max(220+halfH,Math.min(990-halfH,view.y))};
}

export function RiverOaksMap({venture,plots,state,snapshot,matchingIds,filters,selected,onSelect,onFind}:Props) {
  const status=(p:Plot)=>snapshot?.facts[p.id]?.status??statusFor(p,state!);
  const label=(p:Plot)=>snapshot?(p.sourceMissing?'Unverified · Restricted':status(p)):plotStatusLabel(p,state!);
  const matches=(p:Plot)=>matchingIds?matchingIds.has(p.id):matchesFilters(p,filters,state!);
  const total=(p:Plot)=>snapshot?snapshot.facts[p.id]?.price?.total:currentPrice(p,state!).total;
  const [hover,setHover]=useState<{id:string;x:number;y:number;pinned:boolean}|null>(null);
  const hideTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const keepHover=()=>{if(hideTimer.current)clearTimeout(hideTimer.current);};
  const closeHover=()=>{keepHover();hideTimer.current=setTimeout(()=>setHover(h=>h?.pinned?h:null),180);};
  const showHover=(plot:Plot,element:Element,pinned=false)=>{keepHover();const r=element.getBoundingClientRect();setHover({id:plot.id,x:Math.max(12,Math.min(r.right+12,window.innerWidth-318)),y:Math.max(12,Math.min(r.top,window.innerHeight-260)),pinned});};
  useEffect(()=>{const close=(e:globalThis.KeyboardEvent)=>{if(e.key==='Escape')setHover(null);};window.addEventListener('keydown',close);return()=>{window.removeEventListener('keydown',close);if(hideTimer.current)clearTimeout(hideTimer.current);};},[]);
  const hovered=plots.find(p=>p.id===hover?.id);
  const [view,setView] = useState(INITIAL);
  const [photo,setPhoto] = useState(false);
  const [expanded,setExpanded] = useState(false);
  const [query,setQuery] = useState('');
  const [message,setMessage] = useState('');
  const drag = useRef<{x:number;y:number;view:typeof INITIAL}|null>(null);
  const moved = useRef(false);
  const nodes = useRef(new Map<string,SVGGElement>());
  const pattern = useId().replaceAll(':','');
  const planPlots = plots.filter(p=>p.sitePlan);
  const zoom = (amount:number) => setView(v=>constrain({...v,zoom:v.zoom+amount}));
  const locate = (plot:Plot) => {
    const point=plot.sitePlan!.label;
    setView(constrain({zoom:3,x:point[0],y:point[1]}));
  };
  const startDrag = (event:PointerEvent<SVGSVGElement>) => {
    moved.current=false;
    if(view.zoom===1 || event.button!==0) return;
    drag.current={x:event.clientX,y:event.clientY,view};
  };
  const moveDrag = (event:PointerEvent<SVGSVGElement>) => {
    if(!drag.current) return;
    const dx=event.clientX-drag.current.x,dy=event.clientY-drag.current.y;
    if(Math.abs(dx)+Math.abs(dy)>5) {
      moved.current=true;
      if(!event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.setPointerCapture(event.pointerId);
    }
    const box=event.currentTarget.getBoundingClientRect();
    const scale=Math.min(box.width/(899/view.zoom),box.height/(770/view.zoom));
    setView(constrain({...drag.current.view,x:drag.current.view.x-dx/scale,y:drag.current.view.y-dy/scale}));
  };
  const endDrag = () => {drag.current=null;};
  const pick = (plot:Plot) => {if(!moved.current && matches(plot)){if(window.matchMedia('(max-width:760px)').matches){setHover(null);flushSync(()=>setExpanded(false));onSelect(plot.id,true);}else{onSelect(plot.id,false);setHover(null);}}};
  const keyboardPick = (event:KeyboardEvent<SVGGElement>,plot:Plot,index:number) => {
    if(event.key==='Enter'||event.key===' ') {event.preventDefault();if(!matches(plot))return;onSelect(plot.id,false);showHover(plot,event.currentTarget,true);return;}
    if(!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const step=['ArrowRight','ArrowDown'].includes(event.key)?1:-1;
    for(let offset=1;offset<=planPlots.length;offset++) {
      const next=planPlots[(index+step*offset+planPlots.length)%planPlots.length];
      if(matches(next)) {
        onSelect(next.id,false);if(view.zoom>1) locate(next);
        requestAnimationFrame(()=>nodes.current.get(next.id)?.focus());break;
      }
    }
  };
  const canvas = <>
    <div className="site-map-tools">
      <form className="plan-search" onSubmit={event=>{
        event.preventDefault();
        const number=query.trim().toLocaleLowerCase('en-IN');
        const found=planPlots.find(p=>plotNumber(p).toLocaleLowerCase('en-IN')===number);
        if(!found){setMessage('Enter an existing plot number from this venture.');return;}
        setMessage(`Plot ${plotNumber(found)} located. Filters cleared.`);onFind(found.id);locate(found);
      }}>
        <label className="sr-only" htmlFor={`find-${pattern}`}>Find plot on layout</label>
        <input id={`find-${pattern}`} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Plot no. e.g. 12" />
        <button className="button secondary" type="submit">Find plot</button>
      </form>
      <div className="plan-layer-switch" aria-label="Plan background">
        <button aria-pressed={!photo} onClick={()=>setPhoto(false)} className={!photo?'active':''}>Plan</button>
        <button aria-pressed={photo} onClick={()=>setPhoto(true)} className={photo?'active':''}>Original photo</button>
      </div>
    </div>
    <div className="plan-colour-key" aria-label="Plot colour key">
      {STATUSES.filter(value=>planPlots.some(plot=>status(plot)===value)).map(value=><span key={value}><i className={`plan-swatch ${value.toLowerCase()}`} aria-hidden="true"/>{value==='Restricted'?'Unverified / restricted':value}</span>)}
      <span><i className="plan-swatch selected" aria-hidden="true"/>Selected plot</span>
    </div>
    <div className={`site-map-viewport ${photo?'photo-layer':''}`} role="region" aria-label="River Oaks interactive layout">
      <div className="plan-zoom-controls" aria-label="Layout zoom controls">
        <button aria-label="Zoom in on layout" onClick={()=>zoom(.5)} disabled={view.zoom>=5}>+</button>
        <output aria-label="Layout zoom">{Math.round(view.zoom*100)}%</output>
        <button aria-label="Zoom out on layout" onClick={()=>zoom(-.5)} disabled={view.zoom<=1}>−</button>
        <button onClick={()=>setView(INITIAL)}>Fit plan</button>
      </div>
      <svg className="river-site-plan" viewBox={`${view.x-899/view.zoom/2} ${view.y-770/view.zoom/2} ${899/view.zoom} ${770/view.zoom}`} aria-label="River Oaks Phase-II parcel map" role="group"
        style={{touchAction:view.zoom>1?'none':'pan-y',cursor:view.zoom>1?'grab':'default'}}
        onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}>
        <defs><pattern id={pattern} width="10" height="10" patternUnits="userSpaceOnUse"><rect className="plan-restricted-fill" width="10" height="10"/><path className="plan-restricted-hatch" d="M-2 2L2 -2M0 10L10 0M8 12L12 8" strokeWidth="1.4"/></pattern></defs>
        {photo?<image href={venture.layoutImage} x="0" y="0" width="899" height="1599" />:<g className="plan-context" aria-hidden="true">
          <rect className="plan-ground" x="0" y="220" width="899" height="770"/>
          <path className="plan-road" d="M426 274L465 273L482 864L442 864Z M469 349L738 342L739 378L472 389Z M105 479L742 455L744 494L96 518Z M61 630L874 599L874 636L58 668Z M26 778L870 748L859 783L24 817Z M130 811L170 813L168 912L268 908L240 942L26 943L30 914L129 908Z"/>
          <path className="plan-park" d="M465 333L730 232L738 342L469 349Z"/>
          <path className="plan-park" d="M208 390L291 414L308 360L428 345L433 468L212 477Z"/>
          <path className="plan-utility" d="M160 368L206 382L210 479L121 480Z"/>
          <text x="647" y="306" className="plan-park-name">GREEN PARK</text>
          <text x="349" y="420" className="plan-park-name">CHILDREN PARK</text>
          <text x="169" y="455" className="plan-utility-name">UTILITY</text>
          <g className="plan-road-names"><text x="601" y="368">40 ft road</text><text x="586" y="485">40 ft road</text><text x="264" y="499">40 ft road</text><text x="650" y="627">40 ft road</text><text x="251" y="649">40 ft road</text><text x="526" y="786">40 ft road</text><text transform="translate(460 583) rotate(-90)">40 ft road</text><text transform="translate(154 865) rotate(-90)">40 ft road</text></g>
          <g transform="translate(57 365)" className="plan-compass"><circle r="26"/><path d="M0 -40L7 0L0 -7L-7 0Z"/><path d="M-37 0H37M0 -30V35"/><text y="-48">N</text><text x="44" y="4">E</text><text y="49">S</text><text x="-44" y="4">W</text></g>
        </g>}
        {planPlots.map((plot,index)=>{
          const plan=plot.sitePlan!,plotStatus=status(plot),included=matches(plot),isSelected=plot.id===selected?.id;
          return <g key={plot.id} ref={node=>{if(node)nodes.current.set(plot.id,node);else nodes.current.delete(plot.id);}}
            className={`site-parcel ${plotStatus.toLowerCase().replaceAll(' ','-')} ${isSelected?'selected':''} ${included?'':'filtered'}`}
            role="button" aria-label={`Plot ${plotNumber(plot)}, ${label(plot)}`} aria-pressed={isSelected} aria-disabled={!included}
            tabIndex={included&&(isSelected||((!selected||!matches(selected))&&plot.id===planPlots.find(matches)?.id))?0:-1} onClick={()=>pick(plot)} onKeyDown={event=>keyboardPick(event,plot,index)}
            onPointerEnter={event=>{if(event.pointerType==='mouse'&&included&&!drag.current)showHover(plot,event.currentTarget);}} onPointerLeave={closeHover} onFocus={event=>showHover(plot,event.currentTarget)} onBlur={closeHover}>
            <title>{`Plot ${plotNumber(plot)} · Original plan ${plan.number} · ${label(plot)} · ${plan.section}`}</title>
            <polygon points={plan.points.map(p=>p.join(',')).join(' ')} style={plotStatus==='Restricted'?{fill:`url(#${pattern})`}:undefined}/>
            <text x={plan.label[0]} y={plan.label[1]} style={plotNumber(plot).length>4?{fontSize:8}:undefined}>{plotNumber(plot)}</text>
          </g>;
        })}
      </svg>
    </div>
    <div className="plan-selection-strip">
      {selected?<><span><strong>Plot {plotNumber(selected)}</strong><span>{label(selected)} · {selected.sitePlan?.section}</span></span><div><button className="text-button" onClick={()=>locate(selected)}>Locate selected</button><button className="button secondary" onClick={()=>{flushSync(()=>setExpanded(false));onSelect(selected.id,true);}}>View plot details</button></div></>:<span>Select a matching parcel to review its details.</span>}
    </div>
    <p className="plan-help">Sharp vector plan at every zoom level. Hover a plot for a brief preview. Select it to review details. Zoom and drag to explore; use arrow keys on the keyboard.</p>
    <p className="plan-source">Graphical plan based on the supplied layout; boundaries and directions are approximate. Inventory and measurements: <a href={SOURCE_URL} target="_blank" rel="noreferrer">client-supplied source</a>, {SOURCE_DATE}. {plots.filter(p=>p.sourceRecord).length} source records; unverified parcels remain restricted. Saved demo allocations remain protected.</p>
    {hover&&hovered&&<div className={`plot-hover-card ${hover.pinned?'pinned':''}`} role={hover.pinned?'dialog':'tooltip'} onFocusCapture={()=>setHover(h=>h?{...h,pinned:true}:h)} aria-label={`Plot ${plotNumber(hovered)} information`} style={{left:hover.x,top:hover.y}} onPointerEnter={keepHover} onPointerLeave={closeHover}><header className="plot-hover-head"><div><span>RIVER OAKS · PHASE II</span><strong>Plot {plotNumber(hovered)}</strong></div><button className="icon-button" aria-label="Close plot information" onClick={()=>setHover(null)}><Icon name="close"/></button></header><div className="plot-hover-body"><Badge status={status(hovered)} label={label(hovered)}/><p>{hovered.sourceMissing?'Area unverified':areaText(hovered.area)+' sq yd · SUDA area'}</p><div className="plot-hover-price"><span>{snapshot?'Current public price · Demo':state!.purchases.some(p=>p.plot.id===hovered.id)?'Accepted demo price':'Calculated demo price'}</span><strong>{total(hovered)==null?'Unavailable':money(total(hovered)!)}</strong></div><button className="button primary" onClick={()=>{setHover(null);flushSync(()=>setExpanded(false));onSelect(hovered.id,true);}}>View plot details</button></div></div>}
    <p role="status" className={message?'plan-feedback':'sr-only'}>{message}</p>
  </>;
  return <section className="real-layout-card" aria-label="River Oaks layout selector">
    <div className="real-map-heading"><div><span className="eyebrow">EXPLORE THE VENTURE</span><h3><Icon name="map"/>{venture.name}</h3><p>{planPlots.length} numbered parcels · Roads, parks & compass</p></div><button className="button secondary" onClick={()=>setExpanded(true)}><Icon name="size"/>Expand layout</button></div>

    {expanded?<><div className="plan-expanded-placeholder">The layout is open in an expanded view.</div><Modal type="site-map" onClose={()=>setExpanded(false)}><div className="modal-header"><div><h2 id="dialog-title">{venture.name} layout</h2><p>Select a plot at its position on the supplied plan.</p></div><button className="icon-button" aria-label="Close expanded layout" onClick={()=>setExpanded(false)}><Icon name="close"/></button></div><div className="expanded-plan-body">{canvas}</div></Modal></>:canvas}
  </section>;
}
