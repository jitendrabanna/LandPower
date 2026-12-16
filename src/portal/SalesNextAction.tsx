import {useEffect,useState} from 'react';
import {Icon} from '../components/Icon.tsx';
import {useHeaderLocale} from '../components/useHeaderLocale.ts';
import {usePublicText} from '../components/usePublicText.ts';
import {FORMAT_LOCALES} from '../domain/publicLocale.ts';
import {followupStatus} from '../domain/salesTime.ts';
import type {FollowupStatus} from '../domain/salesTime.ts';
import type {SalesWorkflowDetail} from '../domain/salesWorkspace.ts';
import {responseLabel} from './SalesConversation.tsx';

export function useSalesMinute(){
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{
  let timer:number;
  const update=()=>{
   clearTimeout(timer);
   const time=Date.now();setNow(time);
   timer=window.setTimeout(update,60000-time%60000);
  };
  update();
  document.addEventListener('visibilitychange',update);
  window.addEventListener('focus',update);
  return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',update);window.removeEventListener('focus',update);};
 },[]);
 return now;
}

export function FollowupBadge({status}:{status:FollowupStatus}){
 const t=usePublicText();
 return <span className="sw-due" data-status={status}>
  <Icon name={status==='Completed'?'checkCircle':status==='Overdue'?'warning':'clock'}/>{t(status)}
 </span>;
}

function Remarks({text}:{text:string}){
 const t=usePublicText(),[expanded,setExpanded]=useState(false);
 const preview=Array.from(text.split('\n').slice(0,4).join('\n')).slice(0,220).join('');
 return <div className="sw-last-note">
  <strong><Icon name="chat"/>{t('Sales remarks')}</strong>
  <p className="sw-remarks">{expanded||preview===text?text:preview+'…'}</p>
  {preview!==text&&<button className="text-button" aria-expanded={expanded}
   onClick={()=>setExpanded(!expanded)}>{t(expanded?'Show less':'Show more')}</button>}
 </div>;
}

export function SalesNextAction({data}:{data:SalesWorkflowDetail}){
 const t=usePublicText(),[locale]=useHeaderLocale(),now=useSalesMinute();
 const {scheduledNext:nextAt,scheduledDate:nextDate,lastInteraction:event,lastContact,completed,contact}=data;
 const status=followupStatus({nextAt,nextDate,completed},now);
 const day=nextAt||nextDate;
 const options={numberingSystem:'latn',timeZone:'Asia/Kolkata'};
 const contactTime=(at:string)=>new Intl.DateTimeFormat(FORMAT_LOCALES[locale],{...options,
  day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true,
 }).format(new Date(at)).replace(/\b(am|pm)\b/i,part=>part.toUpperCase())+'\u00a0IST';
 const mobile=contact.mobile?.replace(/[\s()-]/g,'');
 const phone=/^\+?\d+$/.test(mobile)?mobile:'';
 const email=contact.email?.trim();
 const lastLabel=event?.outcome==='No answer'?'Last attempt':event?.outcome==='Other'?'Last interaction':'Last contact';
 const title=<><h2><Icon name="calendar"/>{t('Next action')}</h2><FollowupBadge status={status}/></>;
 const content=<>
  {day&&<div className="sw-appointment">
   <strong>{t('Next follow-up')}</strong>
   <time dateTime={day}>
    {new Intl.DateTimeFormat(FORMAT_LOCALES[locale],{...options,weekday:'short',day:'numeric',month:'short',year:'numeric'}).format(new Date(day))}
    {nextAt&&<span>{new Intl.DateTimeFormat(FORMAT_LOCALES[locale],{...options,hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(nextAt)).toUpperCase()} IST</span>}
   </time>
  </div>}
  {!event&&data.summary.progress==='New'&&<strong>{t('Contact the customer')}</strong>}
  {!['Contact the customer about the next steps.','Follow up at the scheduled time.'].includes(data.nextAction)&&<p>{t(data.nextAction)}</p>}
  {data.summary.campaign&&<p className="sw-campaign">{t('Applicable campaign · {percentage}%',{percentage:data.summary.campaign.percentage})}</p>}
  <dl>
   {event&&<>
    <div><dt>{t(lastLabel)}</dt><dd>{contactTime(event.contactAt)}</dd></div>
    <div><dt>{t('Channel')}</dt><dd>{t(event.channel)}</dd></div>
    <div className="sw-span"><dt>{t('Customer response')}</dt><dd>{t(responseLabel(event))}</dd></div>
   </>}
   <div><dt>{t('Assigned to')}</dt><dd>{data.ownerId?data.assignment:t('Unassigned Sales')}</dd></div>
   {event&&<div><dt>{t('Recorded by')}</dt><dd>{event.actor}</dd></div>}
  </dl>
  {event?.remarks&&<Remarks key={event.contactAt+event.remarks} text={event.remarks}/>}
  {lastLabel!=='Last contact'&&lastContact&&<div className="sw-last-contact">
   <strong>{t('Last contact')}</strong>
   <p>{contactTime(lastContact.contactAt)} · {t(lastContact.channel)} · {lastContact.actor}</p>
   <p>{t(responseLabel(lastContact))}</p>
  </div>}
  {(phone||email)&&<details>
   <summary>{t('Contact details')}<Icon name="chevron"/></summary>
   <div className="sw-contact-links">
    {phone&&<a className="lp-button lp-button-outline" title={contact.mobile} href={'tel:'+phone}><Icon name="phone"/>{t('Call customer')}</a>}
    {email&&<a className="lp-button lp-button-outline" title={email} href={'mailto:'+encodeURIComponent(email).replace('%40','@')}><Icon name="mail"/>{t('Email customer')}</a>}
   </div>
  </details>}
 </>;
 return <section className="sw-paper sw-next" aria-label={t('Next action')}>
  {data.approval?<details className="ba-next">
   <summary>{title}<Icon name="chevron"/>
    {day&&<time dateTime={day}>{nextAt?contactTime(nextAt):nextDate}</time>}
   </summary>{content}
  </details>:<><header>{title}</header>{content}</>}
 </section>;
}
