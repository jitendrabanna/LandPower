import { useCallback, useEffect, useRef, useState } from 'react';
import { api, HttpError, when } from './api.ts';
import type { ServerCustomer } from './api.ts';
type Directory={rows:(ServerCustomer&{accountActive:boolean;hasAccount:boolean})[];total:number;page:number;pageSize:number};
export function CustomerDirectory({onRevoked}:{onRevoked:()=>void}){
  const [query,setQuery]=useState(''),[filter,setFilter]=useState(''),[page,setPage]=useState(1),[data,setData]=useState<Directory|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[refresh,setRefresh]=useState(0);
  const generation=useRef(0);
  const invalidate=useCallback(()=>{generation.current++;setData(null);setError('');},[]);
  useEffect(()=>{
    const n=++generation.current;
    void api<Directory>('/customer-directory?q='+encodeURIComponent(filter)+'&page='+page).then(r=>{if(n===generation.current)setData(r);}).catch((e:Error)=>{if(n!==generation.current)return;if(e instanceof HttpError&&[401,403].includes(e.status))onRevoked();else setError(e.message);}).finally(()=>{if(n===generation.current)setBusy(false);});
    return invalidate;
  },[filter,page,refresh,onRevoked,invalidate]);
  const changePage=(next:number)=>{invalidate();setBusy(true);setPage(next);};
  return <section className="portal-card"><div className="portal-title"><div><h2>All customers</h2><p>Authorised employee directory. Identity numbers remain masked.</p></div><button className="button secondary" disabled={busy} onClick={()=>{invalidate();setBusy(true);setRefresh(n=>n+1);}}>Refresh customers</button></div>
    <form className="portal-search" onSubmit={e=>{e.preventDefault();invalidate();setBusy(true);setFilter(query.trim());setPage(1);setRefresh(n=>n+1);}}><label>Search name, email, mobile or location<input maxLength={100} value={query} onChange={e=>setQuery(e.target.value)}/></label><button className="button secondary" disabled={busy}>Search</button></form>
    {error?<p role="alert" className="portal-error">{error}</p>:!data?<p role="status">Loading customers…</p>:<><p>{data.total} customer{data.total===1?'':'s'}{filter?' matching your search':''} · Page {data.page} of {Math.max(1,Math.ceil(data.total/data.pageSize))}</p><div className="portal-directory-scroll"><table className="portal-directory"><caption>Customer contacts and contact verification</caption><thead><tr>{['Customer','Contact email','Mobile number','Location','Aadhaar','PAN','Verification','Account','Registered'].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead><tbody>{data.rows.map(c=><tr key={c.id}><th scope="row">{c.name}<small>Ref: {c.id.slice(-8)}</small></th><td>{c.email}</td><td>{c.mobile}</td><td>{c.location||'Not recorded'}</td><td>{c.aadhaarLast4?'•••• •••• '+c.aadhaarLast4:'Not supplied'}</td><td>{c.panLast4?'••••••'+c.panLast4:'Not supplied'}</td><td>Email: {c.emailVerifiedAt?'Verified':'Not verified'}<br/>Phone: {c.phoneVerifiedAt?'Verified':'Not verified'}</td><td>{c.accountActive?'Active sign-in':c.hasAccount?'Sign-in inactive':'Awaiting activation'}</td><td>{c.createdAt?when(c.createdAt):'Not recorded'}</td></tr>)}</tbody></table></div>{!data.rows.length&&<p>No customers found.</p>}<div className="portal-tabs"><button disabled={busy||page<=1} onClick={()=>changePage(page-1)}>Previous</button><button disabled={busy||page*data.pageSize>=data.total} onClick={()=>changePage(page+1)}>Next</button></div></>}
  </section>;
}
