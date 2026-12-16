import {salesFilename} from '../domain/salesDocuments.ts';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {api} from './api.ts';
import {Icon} from '../components/Icon.tsx';
import {usePublicText} from '../components/usePublicText.ts';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {publicDate} from '../domain/publicLocale.ts';
import {SALES_RESPONSES} from '../domain/salesWorkspace.ts';
import type {SalesActivity,SalesActivityItem,SalesWorkflowDetail} from '../domain/salesWorkspace.ts';
import type {DisplayMessage} from '../domain/requestWorkspace.ts';
import {salesTimestamp as date} from './salesDates.ts';
import {InternalBadge} from './SalesResponse.tsx';

// Activity and Conversation share one staff-only feed. Customer messages stay
// on the existing request endpoint, with their own paging and delivery labels.
export function useSalesHistory(reference:string,revision:number){
 const [data,setData]=useState<SalesActivity|null>(null),[failed,setFailed]=useState(false);
 const [page,setPage]=useState({revision,before:null as number|null}),[reload,setReload]=useState(0);
 const before=page.revision===revision?page.before:null;
 useEffect(()=>{
  let live=true;
  setFailed(false);
  const query=new URLSearchParams({reference,...(before!==null?{before:String(before)}:{})});
  void api<SalesActivity>('/sales-workspace/activity?'+query).then(r=>{
   if(live)setData(old=>before===null?r:{...r,items:[...new Map([...(old?.items??[]),...r.items].map(item=>[item.id,item])).values()]});
  }).catch(()=>{if(live)setFailed(true);});
  return()=>{live=false;};
 },[reference,revision,before,reload]);
 const t=usePublicText();
 const controls=failed?<p role="alert">{t('Records could not load. Please retry.')} <button onClick={()=>setReload(n=>n+1)}>{t('Retry')}</button></p>
  :data?.next?<button className="text-button" onClick={()=>setPage({revision,before:data.next})}>{t('Load earlier interactions')}</button>:null;
 return {items:data?.items??[],controls};
}
type History=ReturnType<typeof useSalesHistory>;
const labels:Record<string,string>={'follow-up':'Contact recorded',correct:'Contact record corrected',reschedule:'Follow-up rescheduled','bank-prepared':'Bank preparation saved',closed:'Enquiry closed',reopened:'Enquiry reopened'};
export const responseLabel=(item:Pick<SalesActivityItem,'responseCode'|'outcome'>)=>item.responseCode?SALES_RESPONSES[item.responseCode].label:item.outcome??'';

export function SalesHistory({history,sales}:{history:History;sales:SalesWorkflowDetail}){
 const t=usePublicText(),[locale]=useHeaderLocale();
 const changes=history.items.flatMap(item=>item.ownership?[item.ownership]:[]);
 const {summary:r}=sales;
 return <>
  {history.items.map(({id,at,actor,booking})=>booking&&<article className="sw-entry sw-interaction" key={id}>
   <span><Icon name="receipt"/></span><div><header><strong>{booking.reference} · {t(booking.status==='Pending Admin Approval'?
    booking.revision>1?'Resubmitted for approval':'Submitted for approval':booking.status)}</strong><time dateTime={at}>{date(at,locale)}</time></header>
    <p>{actor} · {t('Revision')} {booking.revision}</p></div>
  </article>)}
  {history.items.map(item=>item.document&&<article className="sw-entry sw-interaction" key={item.id}>
   <span><Icon name="receipt"/></span><div><header>
    <strong>{t(item.kind==='document-removed'?'Document removed':item.kind==='document-replaced'?'Document replaced':'Document uploaded')}</strong>
    <time dateTime={item.at}>{date(item.at,locale)}</time></header>
    <p>{salesFilename(item.document)} · {t('Version {number}',{number:item.document.number})} · {item.actor}</p>
   </div></article>)}
  <section className="sw-ownership-history" aria-label={t('Assigned to')}>
   {changes.map(v=><article className="sw-entry sw-interaction" key={v.id}>
    <span><Icon name="userPlus"/></span>
    <div><header>
     <strong>{t(v.kind==='assign-self'?'{actor} assigned this enquiry to themselves.':'{actor} assigned this enquiry to {owner}.',{actor:v.actor.name,owner:v.owner.name})}</strong>
     <time dateTime={v.at}>{date(v.at,locale)}</time>
    </header>
    <p>{v.previous?.name??t('Unassigned Sales')} <Icon name="arrowRight"/> <strong>{v.owner.name}</strong></p></div>
   </article>)}
   <article className="sw-entry"><span><Icon name="layers"/></span>
    <div><header><strong>{t(r.booking?'Booking request received':'Request received')}</strong>
     <time dateTime={r.submittedAt}>{date(r.submittedAt,locale)}</time></header>
     <p>{sales.contact.name} · {r.venture.name}{r.plot.number?' · '+t('Plot {plotNumber}',{plotNumber:r.plot.number}):''}</p>
    </div>
   </article>
  </section>
  {!sales.ownerId&&<p className="sw-no-owner"><Icon name="clock"/>{t('No assignment recorded yet.')}</p>}
  {history.items.some(item=>!item.ownership&&!item.document&&!item.booking)&&<details className="sw-activity"><summary>{t('Sales activity')}</summary>
  {history.items.filter(item=>!item.ownership&&!item.document&&!item.booking).map(item=><article key={item.id}>
   <strong>{t(item.kind==='follow-up'&&item.responseCode?'Customer response':labels[item.kind]??'Request updated')}</strong> {item.channel&&<InternalBadge/>}
   <p>{item.actor} · {date(item.at,locale)}</p>
   {item.channel&&<p>{t(item.channel)} · {t(responseLabel(item))}{item.contactAt?' · '+date(item.contactAt,locale):''}</p>}
   {item.remarks&&item.kind!=='reschedule'&&<p className="sw-remarks">{item.remarks}</p>}
   {!item.channel&&item.outcome&&<p>{t(item.outcome)}</p>}
   {item.schedule==='complete'&&<p>{t('Follow-up completed')}</p>}
   {item.schedule==='clear'&&<p>{t('Follow-up cleared')}</p>}
   {item.nextAt&&<p>{t('Next follow-up')}: {date(item.nextAt,locale)}</p>}
   {item.nextDate&&<p>{t('Previously scheduled date (IST)')}: {publicDate(locale,item.nextDate)}</p>}
   {item.supersedes&&<small>{t('The previous contact record is retained in history.')}</small>}
  </article>)}
 </details>}
  {history.controls}
 </>;
}

export function SalesConversation({history,messages,controls,children,picker,resetKey}:{
 history:History;messages:DisplayMessage[];controls:ReactNode;children:ReactNode;picker:ReactNode;resetKey:number;
}){
 const t=usePublicText(),[locale]=useHeaderLocale(),list=useRef<HTMLDivElement>(null);
 const rows=[
  ...messages.map(message=>({at:message.at,message})),
  ...history.items.filter(item=>item.kind==='follow-up'||item.kind==='correct').map(item=>({at:item.at,item})),
 ].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 const latest=rows.at(-1)?.at;
 useLayoutEffect(()=>{
  const el=list.current;
  if(!el)return;
  const reveal=()=>{el.scrollTop=el.scrollHeight;};
  reveal();
  // A hidden tab or narrower viewport can change the height of every entry.
  const observer=new ResizeObserver(reveal);
  observer.observe(el);
  return()=>observer.disconnect();
 },[latest]);
 return <section className="sw-conversation" aria-label={t('Conversation')}>
  {controls}{history.controls}
  <div className="sw-timeline" ref={list} tabIndex={0} role="region" aria-label={t('Conversation')}>
   {rows.map(row=>{
    if('message' in row){
     const m=row.message;
     return <article key={'message-'+m.id} className="sw-entry">
      <span><Icon name={m.author==='system'?'layers':'chat'}/></span>
      <div><header><strong>{t(m.author==='system'?'System':m.author==='sales-recorded'?'Sales-recorded note':m.author==='history'?'Earlier message':m.author==='sales'?'Sales team':'Customer')}</strong>
       <time dateTime={m.at}>{date(m.at,locale)}</time></header>
       {m.body?<p lang={m.language??undefined}>{m.body}</p>:<p>{t('Message received. Display unavailable.')}</p>}
       {m.author!=='system'&&<small>{t(m.state)}{m.source!=='Website'?' · '+t(m.source):''}</small>}
      </div>
     </article>;
    }
    const v=row.item;
    return <article key={'interaction-'+v.id} className="sw-entry sw-interaction">
     <span><Icon name={v.channel==='Phone call'?'phone':v.channel==='Email'?'mail':v.channel==='Site visit'?'pin':'user'}/></span>
     <div><header><strong>{v.actor}</strong>{t(v.channel??'')}<InternalBadge/>
      <time dateTime={v.contactAt??v.at} title={t('Recorded by')+' '+v.actor+' · '+date(v.at,locale)}>{date(v.contactAt??v.at,locale)}</time>
     </header>
     {v.kind==='correct'&&<small>{t('Contact record corrected')}</small>}
     <p><strong>{t(responseLabel(v))}</strong></p>
     {v.remarks&&<p className="sw-remarks">{v.remarks}</p>}
     {(v.nextAt||v.nextDate||v.schedule==='complete'||v.schedule==='clear')&&<p className="sw-entry-schedule">
      <Icon name="calendar"/>{v.nextAt||v.nextDate?t('Next follow-up')+' · '+(v.nextAt?date(v.nextAt,locale):publicDate(locale,v.nextDate!)):t(v.schedule==='clear'?'Follow-up cleared':'Follow-up completed')}
     </p>}</div>
    </article>;
   })}
  </div>
  {children}
  {picker&&<details className="sw-customer-message" key={resetKey}>
   <summary><Icon name="send"/>{t('Send message to customer')}<Icon name="chevron"/></summary>
   {picker}
  </details>}
 </section>;
}
