import {useState} from 'react';
import type {ContentTranslations,NativeLocale} from '../domain/contentTranslations.ts';
const LANGUAGES=[['te','తెలుగు'],['hi','हिन्दी'],['or','ଓଡ଼ିଆ']] as const;
/** Part of the existing Marketing editor; saving still uses its normal atomic operation. */
export function TranslationEditor({source,fields,value,onChange,disabled=false}:{source:string;fields:Record<string,{label:string;english:string;max:number}>;value:ContentTranslations|undefined;onChange(value:ContentTranslations):void;disabled?:boolean}){
 const [locale,setLocale]=useState<NativeLocale>('te'),row=value?.[locale];
 return <details className="content-translations"><summary>Public translations · తెలుగు / हिन्दी / ଓଡ଼ିଆ</summary><p>Keep project names, amounts and terms consistent with the current English source. An outdated translation falls back to current English.</p><label>Translation language<select value={locale} onChange={e=>setLocale(e.target.value as NativeLocale)}>{LANGUAGES.map(([id,name])=><option value={id} key={id} lang={id}>{name}</option>)}</select></label><p role="status">{!row?'Translation not supplied.':row.source!==source?'English source changed — translation needs updating.':'Translation matches the current source.'}</p>
 {Object.entries(fields).map(([key,field])=><label key={key}>{field.label}<small lang="en">Current English: {field.english||'(empty)'}</small><textarea lang={locale} dir="ltr" value={row?.text[key]??''} maxLength={field.max} disabled={disabled} onChange={e=>onChange({...value,[locale]:{source:row?.source??'',text:{...row?.text,[key]:e.target.value}}})}/></label>)}
 <button type="button" className="button secondary" disabled={disabled||!row||!Object.values(row.text).some(text=>text.trim())} onClick={()=>onChange({...value,[locale]:{source,text:{...row?.text}}})}>Mark this language checked against current English</button><p>Use the form’s Save action to commit these fields. Empty translations use current English.</p></details>;
}
