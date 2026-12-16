import {Icon} from '../components/Icon.tsx';
import {useEffect,useId,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {usePublicText} from '../components/usePublicText.ts';
import {salesBookingPlotNumber} from '../domain/salesWorkspace.ts';
import type {SalesWorkflowDetail} from '../domain/salesWorkspace.ts';
import type {Session} from './api.ts';
import {BankAssistance,IntegrationView,useIntegration} from './RequestIntegrations.tsx';

interface SalesTabsProps {
 session:Session; sales:SalesWorkflowDetail; onRevoked:()=>void; refreshKey:number; bankView:boolean;conversationKey:number;
 conversation:ReactNode; documents:ReactNode; activity:ReactNode;
 disabled:boolean; prepare:(versions:string[])=>void; requestAuthorisation:()=>void;
}

export function SalesTabs({session,sales,onRevoked,refreshKey,bankView,conversationKey,conversation,documents,activity,disabled,prepare,requestAuthorisation}:SalesTabsProps){
 const t=usePublicText(),id=useId(),[current,setCurrent]=useState('Conversation');
 const focusKey=useRef(conversationKey);
 useEffect(()=>{
  if(focusKey.current!==conversationKey&&!bankView){
   setCurrent('Conversation');focusKey.current=conversationKey;
   requestAnimationFrame(()=>document.getElementById(id+'-panel-0')?.querySelector('select')?.focus());
  }
 },[conversationKey,bankView,id]);
 const {reference}=sales;
 const integration=useIntegration(session,reference,onRevoked,refreshKey);
 const plotNumber=salesBookingPlotNumber(sales.summary);
 const tabs=[
  {label:'Conversation',content:<>{conversation}{sales.approval&&sales.documents.some(v=>v.current)&&
   <button type="button" className="ba-files-link" onClick={()=>{select('Documents');document.getElementById(id+'-tab-1')?.focus();}}>
    <Icon name="receipt"/>{t('Documents')} · {sales.documents.filter(v=>v.current).length}<span>{t('View documents')}</span><Icon name="chevron"/>
   </button>}</>},
  {label:'Documents',content:documents},
  ...(plotNumber?[{label:'Bank Assistance',content:<BankAssistance sales={sales} integration={integration}
   plotNumber={plotNumber} disabled={disabled} prepare={prepare} requestAuthorisation={requestAuthorisation}/> }]:[]),
  {label:'Activity',content:activity},
  {label:'SMS history',content:<IntegrationView summary smsOnly reference={reference} integration={integration} refreshKey={refreshKey}/>},
 ];
 const active=bankView&&plotNumber?'Bank Assistance':current;
 const select=(label:string)=>{
  const bank=label==='Bank Assistance';
  if(!bank)setCurrent(label);
  if(bank!==bankView)location.hash='#sales/'+reference+(bank?'/bank':'');
 };
 return <div className="sw-paper sw-tabs">
  <div role="tablist" aria-label={t('Sales enquiries')}>
   {tabs.map(({label},i)=><button key={label} id={id+'-tab-'+i} role="tab" type="button"
    aria-controls={id+'-panel-'+i} tabIndex={active===label?0:-1} aria-selected={active===label}
    onClick={()=>select(label)}
    onKeyDown={e=>{
     const next=({ArrowRight:(i+1)%tabs.length,ArrowLeft:(i+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1} as Record<string,number>)[e.key];
     if(next===undefined)return;
     e.preventDefault();select(tabs[next].label);document.getElementById(id+'-tab-'+next)?.focus();
    }}>{active===label&&label==='Conversation'&&<Icon name="chat"/>}{active===label&&label==='Documents'&&<Icon name="receipt"/>}{t(label)}</button>)}
  </div>
  {tabs.map(({label,content},i)=><div role="tabpanel" key={label} id={id+'-panel-'+i}
   aria-labelledby={id+'-tab-'+i} tabIndex={0} hidden={active!==label}>{content}</div>)}
 </div>;
}
