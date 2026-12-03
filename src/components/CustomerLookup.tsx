import { useEffect, useRef, useState } from 'react';
import { api } from '../portal/api.ts';
import type { ServerCustomer } from '../portal/api.ts';
export function CustomerLookup({selectedName,onSelect}:{selectedName:string;onSelect:(customer:ServerCustomer)=>void}){
  const [query,setQuery]=useState(''),[rows,setRows]=useState<ServerCustomer[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[searched,setSearched]=useState(false);
  const sequence=useRef(0);
  useEffect(()=>()=>{sequence.current++;},[]);
  const search=async()=>{const n=++sequence.current;setBusy(true);setError('');try{const result=await api<ServerCustomer[]>('/customers?q='+encodeURIComponent(query));if(n===sequence.current){setRows(result);setSearched(true);}}catch(e){if(n===sequence.current)setError((e as Error).message);}finally{if(n===sequence.current)setBusy(false);}};
  return <><label>Find an existing customer<div className="enquiry-customer-search"><input type="search" value={query} placeholder="Name, email or mobile" onChange={e=>{sequence.current++;setQuery(e.target.value);setRows([]);setSearched(false);setBusy(false);}}/><button type="button" className="button secondary" disabled={busy||query.trim().length<2} onClick={()=>void search()}>{busy?'Searching…':'Search'}</button></div></label><small>Authorised account records only. Up to 50 matches; refine your search if needed.</small>{error&&<p role="alert">{error}</p>}{searched&&!rows.length&&<p role="status">No matching customers found.</p>}<ul className="enquiry-search-results">{rows.map(c=><li key={c.id}><button type="button" onClick={()=>{onSelect(c);setRows([]);setSearched(false);}}>{c.name}<small>{c.email} · {c.mobile}</small></button></li>)}</ul>{selectedName&&<div className="enquiry-selection">Selected customer: <strong>{selectedName}</strong></div>}</>;
}
