import { useLayoutEffect, useRef, useState } from 'react';
import type { DemoStore } from '../persistence/demoStorage.ts';
import type { DemoState } from '../domain/types.ts';
import type { PublicContact } from '../domain/administrationTypes.ts';
import { loadPublicContact } from '../services/mockAdministrationService.ts';

export function PublicContactPanel({store,state}:{store:DemoStore;state:DemoState}){
  const generation=state.generation,revision=state.contactSettings?.revision??null;
  const [result,setResult]=useState<{basis:number|null;value:PublicContact}|null>(null),[retry,setRetry]=useState(0),sequence=useRef(0);
  useLayoutEffect(()=>{const id=++sequence.current,c=new AbortController();void loadPublicContact(store,{signal:c.signal}).then(value=>{const latest=store.getSnapshot().data;if(!c.signal.aborted&&id===sequence.current&&latest.generation===generation&&(latest.contactSettings?.revision??null)===revision)setResult({basis:revision,value});});return()=>{c.abort();};},[store,generation,revision,retry]);
  const value=result?.value.generation===generation&&result.basis===revision?result.value:null;
  return <section className="cms-faq public-contact" aria-label="Contact information"><h2>Contact information</h2><p className="fineprint">Demo display information · No messages or calls are sent.</p>{!value?<p role="status">Loading contact information…</p>:value.status==='UNAVAILABLE'?<div role="status"><p>Contact information is unavailable.</p><button className="button secondary" onClick={()=>setRetry(n=>n+1)}>Retry contact information</button></div>:value.status==='EMPTY'?<p>Contact information has not been configured for this demo.</p>:<dl>{value.supportEmail!==null&&<><dt>Support email</dt><dd>{value.supportEmail}</dd></>}{value.supportPhone!==null&&<><dt>Support phone</dt><dd>{value.supportPhone}</dd></>}{value.officeHoursText!==null&&<><dt>Office hours</dt><dd>{value.officeHoursText}</dd></>}</dl>}</section>;
}
