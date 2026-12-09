import type { ReactNode } from 'react';
import { Icon } from './Icon.tsx';
import type { IconName } from './Icon.tsx';

/** Shared presentation only: callers retain their owning services and permissions. */
export function WorkspaceHeader({eyebrow,title,description,actions}:{eyebrow:string;title:string;description:string;actions?:ReactNode}){
  return <header className="op-heading"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{actions&&<div className="op-actions">{actions}</div>}</header>;
}
export function SummaryCard({label,value,note,icon,onClick}:{label:string;value:ReactNode;note?:ReactNode;icon:IconName;onClick?:()=>void}){
  const content=<><Icon name={icon}/><div><span>{label}</span><strong>{value}</strong>{note&&<small>{note}</small>}</div></>;
  return onClick?<button className="op-summary" onClick={onClick}>{content}</button>:<div className="op-summary">{content}</div>;
}
export function Pagination({page,total,size,onPage,unit='records'}:{page:number;total:number;size:number;onPage:(page:number)=>void;unit?:string}){
  const pages=Math.max(1,Math.ceil(total/size));return <nav className="op-pagination" aria-label="Result pages"><span>{total?`${(page-1)*size+1}–${Math.min(page*size,total)} of ${total} ${unit}`:`No ${unit}`}</span><button className="button secondary" disabled={page<=1} onClick={()=>onPage(page-1)}>Previous</button><span>Page {page} of {pages}</span><button className="button secondary" disabled={page>=pages} onClick={()=>onPage(page+1)}>Next</button></nav>;
}
