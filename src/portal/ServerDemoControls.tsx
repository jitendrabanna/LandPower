import { useState } from 'react';
import type { Session } from './api.ts';
import { api } from './api.ts';

export function ServerDemoControls({session}:{session:Session}){
  const [key,setKey]=useState('booking'),[value,setValue]=useState('success'),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  if(session.role!=='admin')return null;
  return <details className="portal-card"><summary>Next simulated action</summary><p>Choose one independent control. Only its next eligible operation consumes it. Account identity is unchanged.</p><form onSubmit={e=>{e.preventDefault();if(busy)return;setBusy(true);setMessage('');void api('/workspace/scenario',{key,value},session.csrf).then(()=>setMessage('Control saved. Open or refresh the module to use it.')).catch(e=>setMessage((e as Error).message)).finally(()=>setBusy(false));}}><label>Module<select disabled={busy} value={key} onChange={e=>setKey(e.target.value)}>{['booking','inventory','marketing','sales','finance','documents','collections','bank','registration','support','management','website','administration'].map(k=><option key={k}>{k}</option>)}</select></label><label>Next result<select disabled={busy} value={value} onChange={e=>setValue(e.target.value)}><option value="success">Success</option><option value="failure">Failure</option></select></label><button className="button primary" disabled={busy}>{busy?'Saving…':'Set simulation control'}</button><p role="status">{message}</p></form></details>;
}
