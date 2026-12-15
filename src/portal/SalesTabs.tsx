import {useId,useState} from 'react';
import type {ReactNode} from 'react';
import {usePublicText} from '../components/usePublicText.ts';

const tabs=['Conversation','Documents','Activity','SMS history'];
export function SalesTabs({panels}:{panels:ReactNode[]}){
 const t=usePublicText(),id=useId(),[current,setCurrent]=useState(0);
 return <div className="sw-paper sw-tabs">
  <div role="tablist" aria-label={t('Sales enquiries')}>
   {tabs.map((label,i)=><button key={label} id={id+'-tab-'+i} role="tab" type="button"
    aria-controls={id+'-panel-'+i} tabIndex={current===i?0:-1} aria-selected={current===i}
    onClick={()=>setCurrent(i)}
    onKeyDown={e=>{
     const next=({ArrowRight:(i+1)%tabs.length,ArrowLeft:(i+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1} as Record<string,number>)[e.key];
     if(next===undefined)return;
     e.preventDefault();setCurrent(next);document.getElementById(id+'-tab-'+next)?.focus();
    }}>{t(label)}</button>)}
  </div>
  {panels.map((content,i)=><div role="tabpanel" key={tabs[i]} id={id+'-panel-'+i}
   aria-labelledby={id+'-tab-'+i} tabIndex={0} hidden={current!==i}>{content}</div>)}
 </div>;
}
