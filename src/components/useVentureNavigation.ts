import {useCallback,useEffect,useRef,useState} from 'react';

const sections=['overview','plots','amenities','gallery','location','documents','faqs'];

/** One navigation path for clicks, repeated clicks, direct links and browser history. */
export function useVentureNavigation(section:string,ventureId:string,ready:boolean){
 const [active,setActive]=useState(section||'overview');
 const pending=useRef<{id:string;until:number}|null>(null),cleanup=useRef<()=>void>(()=>{});
 const previousVenture=useRef('');
 const offset=useCallback(()=>{
  const nav=document.querySelector<HTMLElement>('.phase-section-nav');
  const height=(nav?.getBoundingClientRect().height??64)+20;
  document.querySelector<HTMLElement>('.phase-site')?.style.setProperty('--venture-section-offset',height+'px');
  return height;
 },[]);
 const jump=useCallback((id:string,smooth=true)=>{
  cleanup.current();
  const target=document.getElementById('venture-'+id),main=document.getElementById('lp-main');
  if(!target||!main||!sections.includes(id))return;
  pending.current={id,until:Date.now()+2400};setActive(id);
  let frame=0,lastHeight=main.getBoundingClientRect().height;
  const align=(behavior:ScrollBehavior)=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{
   if(pending.current?.id!==id)return;
   const top=Math.max(0,window.scrollY+target.getBoundingClientRect().top-offset());
   window.scrollTo({top,behavior});
  });};
  const observer=new ResizeObserver(()=>{
   const height=main.getBoundingClientRect().height;
   if(Math.abs(height-lastHeight)>1&&pending.current?.id===id&&Date.now()<pending.current.until)align('instant');
   lastHeight=height;
  });
  observer.observe(main);
  align(smooth&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'instant');
  const timer=window.setTimeout(()=>{pending.current=null;observer.disconnect();window.dispatchEvent(new Event('scroll'));},2400);
  cleanup.current=()=>{cancelAnimationFrame(frame);observer.disconnect();window.clearTimeout(timer);pending.current=null;};
 },[offset]);
 useEffect(()=>{
  if(!ready)return;
  const smooth=previousVenture.current===ventureId;
  previousVenture.current=ventureId;
  if(section)jump(section,smooth);else window.scrollTo({top:0,behavior:'instant'});
  return()=>cleanup.current();
 },[section,ventureId,ready,jump]);
 useEffect(()=>{
  if(!ready)return;
  let frame=0;
  const update=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{
   if(pending.current&&Date.now()<pending.current.until)return;
   const threshold=Math.max(offset()+32,window.innerHeight*.3);
   let current='overview';
   for(const id of sections){const el=document.getElementById('venture-'+id);if(el&&el.getBoundingClientRect().top<=threshold)current=id;}
   setActive(current);
  });};
  const cancel=()=>{cleanup.current();update();};
  window.addEventListener('scroll',update,{passive:true});window.addEventListener('resize',update);
  window.addEventListener('wheel',cancel,{passive:true});window.addEventListener('touchstart',cancel,{passive:true});window.addEventListener('pointerdown',cancel);window.addEventListener('keydown',cancel);
  update();
  return()=>{cancelAnimationFrame(frame);window.removeEventListener('scroll',update);window.removeEventListener('resize',update);window.removeEventListener('wheel',cancel);window.removeEventListener('touchstart',cancel);window.removeEventListener('pointerdown',cancel);window.removeEventListener('keydown',cancel);};
 },[ready,ventureId,offset]);
 return {active,jump};
}
