import {useEffect,useState} from 'react';
import {useAuth} from '../portal/Auth.tsx';
import {api} from '../portal/api.ts';
import type {WebsitePlotRecord} from '../domain/websiteViews.ts';
import {usePublicText} from './usePublicText.ts';
import {useHeaderLocale} from './useHeaderLocale.ts';
import {FORMAT_LOCALES} from '../domain/publicLocale.ts';

export function PlotRecordDetails({ventureId,plotId}:{ventureId:string;plotId:string}){
 const {session}=useAuth(),t=usePublicText(),[locale]=useHeaderLocale(),[retry,setRetry]=useState(0);
 const at=(value:string)=>new Intl.DateTimeFormat(FORMAT_LOCALES[locale],{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(value))+' IST';
 const key=session?[session.id,session.accessRevision,ventureId,plotId,retry].join(':'):'';
 const [result,setResult]=useState<{key:string;data?:WebsitePlotRecord;error?:boolean}|null>(null);
 useEffect(()=>{let active=true;if(!key)return;void api<WebsitePlotRecord>('/website/plot-record?'+new URLSearchParams({venture:ventureId,plot:plotId})).then(data=>{if(active)setResult({key,data});}).catch(()=>{if(active)setResult({key,error:true});});return()=>{active=false;};},[key,ventureId,plotId]);
 if(!session)return null;
 const current=result?.key===key?result:null,data=current?.data;
 return <section className="pb-record" aria-label={t('Plot status details')}><h4>{t('Plot status details')}</h4>
 {!current?<p role="status">{t('Loading plot record…')}</p>:current.error?<p role="alert">{t('Plot record could not load.')} <button className="text-button" onClick={()=>setRetry(v=>v+1)}>{t('Retry')}</button></p>:data&&<>
 <dl><div><dt>{t('Current status')}</dt><dd>{t(data.status)}</dd></div>
 {data.source?.status==='Registered'&&<div><dt>{t('Registration date')}</dt><dd>{data.source.registrationDate||t('Not recorded')}</dd></div>}
 {['Booked','Held','Restricted'].includes(data.status)&&<div><dt>{t('Booking / block date')}</dt><dd>{data.activity.find(a=>a.to===data.status)?at(data.activity.find(a=>a.to===data.status)!.at):t('Not recorded')}</dd></div>}
 {data.privateDetails&&data.source&&data.source.status!=='Available'&&<><div><dt>{t(data.source.status==='Registered'?'Registered customer':'Booked for')}</dt><dd>{data.source.customer||t('Not recorded')}</dd></div><div><dt>{t('Document no.')}</dt><dd>{data.source.documentNumber||t('Not recorded')}</dd></div></>}
 </dl>
 {data.source&&<small>{t('Imported inventory snapshot')} · {data.source.capturedAt}</small>}
 {data.activity.length>0&&<details><summary>{t('Status activity')}</summary><ol>{data.activity.map(a=><li key={a.id}><strong>{t(a.from)} → {t(a.to)}</strong><br/><time dateTime={a.at}>{at(a.at)}</time>{a.actor&&<span><br/>{t('Changed by')}: {a.actor}</span>}</li>)}</ol></details>}
 </>}
 </section>;
}
