import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {usePublicText} from '../components/usePublicText.ts';
import type {SalesTeamMember,SalesTeam} from '../domain/salesWorkspace.ts';
import {api} from './api.ts';

export interface Picker {anchor:HTMLButtonElement;version:string|null}
interface PickerProps {
 picker:Picker;reference:string;leadId:string;
 close:()=>void;stale:(error?:unknown)=>void;select:(team:SalesTeam,agent:SalesTeamMember)=>void;
}

export function SalesTeamPicker({picker,reference,leadId,close,stale,select}:PickerProps){
 const t=usePublicText(),panel=useRef<HTMLDivElement>(null);
 const [team,setTeam]=useState<SalesTeam|null>(null),[search,setSearch]=useState('');
 const {anchor,version}=picker;
 const callbacks=useRef({close,stale});
 callbacks.current={close,stale};
 useEffect(()=>{
  const controller=new AbortController();
  void api<SalesTeam>('/sales-workspace/team?reference='+encodeURIComponent(reference),undefined,undefined,
   AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])).then(data=>{
    if(controller.signal.aborted)return;
    if(data.version!==version)callbacks.current.stale();
    else setTeam(data);
   }).catch(e=>{if(!controller.signal.aborted)callbacks.current.stale(e);});
  return()=>controller.abort();
 },[reference,version]);
 useLayoutEffect(()=>{
  const menu=panel.current!;
  const dismiss=()=>callbacks.current.close();
  function position(){
   const rect=anchor.getBoundingClientRect(),view=window.visualViewport;
   const left=view?.offsetLeft??0,top=view?.offsetTop??0;
   const right=Math.min(document.body.getBoundingClientRect().right,left+(view?.width??window.innerWidth)),bottom=top+(view?.height??window.innerHeight);
   if(rect.bottom<top||rect.top>bottom||!anchor.isConnected){dismiss();return;}
   menu.style.maxWidth=Math.max(0,right-left-16)+'px';
   const below=bottom-rect.bottom-14,above=rect.top-top-14;
   const up=below<Math.min(344,menu.scrollHeight+2)&&above>below;
   menu.style.maxHeight=Math.min(344,Math.max(0,up?above:below))+'px';
   menu.style.top=(up?rect.top-menu.offsetHeight-6:rect.bottom+6)+'px';
   menu.style.left=Math.max(left+8,Math.min(rect.left,right-menu.offsetWidth-8))+'px';
  }
  function outside(e:Event){
   if(!menu.contains(e.target as Node)&&!anchor.contains(e.target as Node))dismiss();
  }
  position();
  const observer=new ResizeObserver(position);
  observer.observe(menu);observer.observe(anchor);
  document.addEventListener('pointerdown',outside,true);
  document.addEventListener('focusin',outside,true);
  window.addEventListener('scroll',position,true);
  window.addEventListener('resize',position);
  window.visualViewport?.addEventListener('resize',position);
  menu.focus({preventScroll:true});
  return()=>{
   observer.disconnect();
   document.removeEventListener('pointerdown',outside,true);
   document.removeEventListener('focusin',outside,true);
   window.removeEventListener('scroll',position,true);
   window.removeEventListener('resize',position);
   window.visualViewport?.removeEventListener('resize',position);
  };
 },[anchor]);
 useLayoutEffect(()=>{
  if(team)panel.current?.querySelector<HTMLElement>('input,button')?.focus({preventScroll:true});
 },[team]);
 const query=search.toLocaleLowerCase().trim();
 const matches=team?.agents.filter(a=>(a.name+' @'+a.username).toLocaleLowerCase().includes(query));
 return createPortal(<div ref={panel} className="sw-team-picker" role="dialog" tabIndex={-1}
  id={'team-'+reference} aria-label={t('My Team')+' '+reference}
  onKeyDown={e=>{
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();anchor.focus({preventScroll:true});return;}
   const controls=Array.from(e.currentTarget.querySelectorAll<HTMLElement>('input,button'));
   const i=controls.indexOf(e.target as HTMLElement);
   if(e.key==='Tab'&&(e.shiftKey?i===0:i===controls.length-1)){
    close();anchor.focus({preventScroll:true});return;
   }
   if(e.target instanceof HTMLInputElement&&!['ArrowDown','ArrowUp'].includes(e.key))return;
   const next=({ArrowDown:i+1,ArrowUp:i-1,Home:0,End:controls.length-1} as Record<string,number>)[e.key];
   if(next!==undefined&&controls.length){e.preventDefault();controls.at(next%controls.length)?.focus();}
  }}>
  <div className="sw-team-title"><strong>{t('My Team')}</strong><span>{reference}</span></div>
  {!team?<p role="status">{t('Loading your requests…')}</p>:<>
   {team.agents.length>8&&<input type="search" aria-label={t('Search team')} placeholder={t('Search team')}
    value={search} onChange={e=>setSearch(e.target.value)} autoComplete="off"/>}
   {!matches?.length&&<p role="status">{t('No matching agents.')}</p>}
   {matches?.map(agent=><button type="button" key={agent.id} onClick={()=>{
    anchor.focus({preventScroll:true});select(team,agent);
   }}>
    <span aria-hidden="true">{agent.name.trim().split(/\s+/).slice(0,2).map(n=>Array.from(n)[0]).join('')}</span>
    <span><strong>{agent.name}</strong><small>@{agent.username}</small></span>
    <span>{agent.id===leadId?'L1':'L2'}</span>
   </button>)}
  </>}
 </div>,document.body);
}
